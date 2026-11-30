import crypto from "node:crypto";
import { Connection, MessageSource, MessageStatus, MessageType } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { mediaStorage, SUPPORTED_MEDIA_MIMES, validateMediaBuffer } from "../../infrastructure/storage.js";
import { AppError } from "../../utils/errors.js";
import { maskPhoneNumber, normalizePhoneNumber } from "../../utils/crypto.js";
import { connectionService } from "../connection/connection.service.js";
import { eventBus } from "../events/eventBus.service.js";
import { policyService } from "../policy/policy.service.js";
import { NormalizedInboundMessage, NormalizedOutboundMessage, ProviderStatusUpdate } from "../providers/types.js";

export interface SendMessageCommand {
  projectId: string;
  source: MessageSource;
  to: string;
  type: "text" | "image" | "document" | "audio" | "video" | "interactive" | "template";
  text?: { body: string; preview_url?: boolean };
  image?: { id?: string; link?: string; caption?: string };
  document?: { id?: string; link?: string; caption?: string; filename?: string };
  audio?: { id?: string; link?: string };
  video?: { id?: string; link?: string; caption?: string };
  interactive?: Record<string, unknown>;
  template?: Record<string, unknown>;
  idempotencyKey?: string;
}

const STATUS_RANK: Record<MessageStatus, number> = {
  QUEUED: 1,
  SENT: 2,
  DELIVERED: 3,
  READ: 4,
  FAILED: 5,
  RECEIVED: 2,
};

const STOP_KEYWORDS = new Set(["STOP", "UNSUBSCRIBE", "OPT OUT", "OPTOUT", "CANCEL"]);

function toDbMessageType(type: SendMessageCommand["type"]): MessageType {
  return type.toUpperCase() as MessageType;
}

export const messagingService = {
  /**
   * Initializes runtime hooks on ConnectionService so inbound messages and status
   * updates flow directly into MessagingCore.
   */
  init(): void {
    connectionService.registerMessageHandlers({
      onInboundMessage: async (connection, inbound) => {
        await this.handleProviderInbound(connection, inbound);
      },
      onStatusUpdate: async (connection, statusUpdate) => {
        await this.handleProviderStatusUpdate(connection, statusUpdate);
      },
    });
  },

  async uploadMediaAsset(params: {
    projectId: string;
    buffer: Buffer;
    mimeType: string;
    fileName?: string;
    direction?: "INBOUND" | "OUTBOUND";
  }) {
    const conn = await connectionService.ensureConnection(params.projectId);
    const { mimeType, sha256 } = validateMediaBuffer(params.buffer, params.mimeType);
    const ext = SUPPORTED_MEDIA_MIMES[mimeType]?.ext || "bin";
    const assetId = crypto.randomUUID();
    const storageKey = await mediaStorage.putObject(params.projectId, assetId, ext, params.buffer);

    return prisma.mediaAsset.create({
      data: {
        id: assetId,
        projectId: params.projectId,
        provider: conn.provider,
        mimeType,
        fileName: params.fileName?.slice(0, 180) || `${assetId}.${ext}`,
        sizeBytes: params.buffer.length,
        sha256,
        storageKey,
        direction: params.direction || "OUTBOUND",
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });
  },

  async getMediaAsset(projectId: string, mediaId: string) {
    const asset = await prisma.mediaAsset.findFirst({
      where: { id: mediaId, projectId },
    });
    if (!asset) {
      throw new AppError("Media asset not found.", 404, "MEDIA_NOT_FOUND");
    }
    const buffer = await mediaStorage.getObject(asset.storageKey);
    return { asset, buffer };
  },

  /**
   * Centralized outbound sending pipeline used by both `/v1/:phoneNumberId/messages`
   * and Dashboard Messaging Sandbox. Guarantees identical policy, persistence,
   * provider execution, and webhook event handling.
   */
  async sendMessage(cmd: SendMessageCommand) {
    const conn = await connectionService.ensureConnection(cmd.projectId);

    // 1. Idempotency replay guard
    const idempotencyKey = cmd.idempotencyKey?.trim() || undefined;
    if (idempotencyKey) {
      const existing = await prisma.message.findUnique({
        where: { projectId_idempotencyKey: { projectId: cmd.projectId, idempotencyKey } },
      });
      if (existing) {
        return {
          message: existing,
          waId: existing.recipientOrSender,
          idempotentReplay: true,
        };
      }
    }

    // 2. Validate normalized message payload & extract media reference
    const normalizedType = cmd.type;
    let fingerprint = "";
    let mediaUrl: string | undefined;
    let localMediaId: string | undefined;
    let mediaBuffer: Buffer | undefined;
    let mediaMimeType: string | undefined;
    let mediaFileName: string | undefined;
    let contentSummary: Record<string, unknown> = {};

    if (normalizedType === "text") {
      const body = cmd.text?.body?.trim();
      if (!body || body.length > 4096) {
        throw new AppError("text.body is required (1-4096 characters).", 400, "INVALID_PAYLOAD");
      }
      fingerprint = body;
      contentSummary = { text: { body, preview_url: Boolean(cmd.text?.preview_url) } };
    } else if (["image", "document", "audio", "video"].includes(normalizedType)) {
      const block = (cmd[normalizedType as "image" | "document" | "audio" | "video"] || {}) as {
        id?: string;
        link?: string;
        caption?: string;
        filename?: string;
      };
      if (!block.id && !block.link) {
        throw new AppError(`${normalizedType}.id or ${normalizedType}.link is required.`, 400, "INVALID_PAYLOAD");
      }
      if (block.id) {
        const loaded = await this.getMediaAsset(cmd.projectId, block.id);
        localMediaId = loaded.asset.id;
        mediaBuffer = loaded.buffer;
        mediaMimeType = loaded.asset.mimeType;
        mediaFileName = block.filename || loaded.asset.fileName || undefined;
      } else if (block.link) {
        mediaUrl = block.link;
        mediaFileName = block.filename;
      }
      fingerprint = `${block.id || block.link}:${block.caption || ""}`;
      contentSummary = {
        [normalizedType]: {
          id: localMediaId,
          link: mediaUrl,
          caption: block.caption,
          filename: mediaFileName,
        },
      };
    } else if (normalizedType === "interactive") {
      if (!cmd.interactive || typeof cmd.interactive !== "object") {
        throw new AppError("interactive payload object is required.", 400, "INVALID_PAYLOAD");
      }
      fingerprint = JSON.stringify(cmd.interactive);
      contentSummary = { interactive: cmd.interactive };
    } else if (normalizedType === "template") {
      if (!cmd.template || typeof cmd.template !== "object" || !cmd.template.name) {
        throw new AppError("template payload with name is required.", 400, "INVALID_PAYLOAD");
      }
      fingerprint = JSON.stringify(cmd.template);
      contentSummary = { template: cmd.template };
    } else {
      throw new AppError(`Unsupported message type '${normalizedType}'.`, 400, "UNSUPPORTED_MESSAGE_TYPE");
    }

    // 3. Enforce centralized Security & Messaging Policy Engine
    const { normalizedWaId } = await policyService.enforceOutboundPolicy({
      projectId: cmd.projectId,
      recipientRaw: cmd.to,
      messageType: normalizedType,
      fingerprintPayload: fingerprint,
      mediaUrl,
    });

    // 4. Upsert contact record
    const contact = await prisma.contact.upsert({
      where: { projectId_waId: { projectId: cmd.projectId, waId: normalizedWaId } },
      update: { lastOutboundAt: new Date() },
      create: { projectId: cmd.projectId, waId: normalizedWaId, lastOutboundAt: new Date() },
    });

    // 5. Create initial QUEUED message record
    const dbMessage = await prisma.message.create({
      data: {
        projectId: cmd.projectId,
        connectionId: conn.id,
        contactId: contact.id,
        mediaId: localMediaId || null,
        direction: "OUTBOUND",
        source: cmd.source,
        provider: conn.provider,
        idempotencyKey: idempotencyKey || null,
        recipientOrSender: normalizedWaId,
        type: toDbMessageType(normalizedType),
        content: contentSummary as object,
        status: "QUEUED",
      },
    });

    // 6. Execute via active Provider Adapter
    const outboundRequest: NormalizedOutboundMessage = {
      toWaId: normalizedWaId,
      type: toDbMessageType(normalizedType) as NormalizedOutboundMessage["type"],
      textBody: cmd.text?.body?.trim(),
      previewUrl: Boolean(cmd.text?.preview_url),
      mediaBuffer,
      mediaUrl,
      mimeType: mediaMimeType,
      fileName: mediaFileName,
      caption:
        normalizedType === "image"
          ? cmd.image?.caption
          : normalizedType === "document"
            ? cmd.document?.caption
            : normalizedType === "video"
              ? cmd.video?.caption
              : undefined,
      interactive: cmd.interactive,
      template: cmd.template,
    };

    try {
      const sendResult = await connectionService.dispatchViaProvider(conn, outboundRequest);
      await policyService.recordProviderSuccess(cmd.projectId);

      const updated = await prisma.message.update({
        where: { id: dbMessage.id },
        data: {
          providerMessageId: sendResult.providerMessageId,
          status: "SENT",
          sentAt: new Date(),
        },
      });

      await eventBus.emitDomainEvent({
        projectId: cmd.projectId,
        eventType: "message.sent",
        aggregateType: "message",
        aggregateId: updated.id,
        payload: {
          messageId: updated.id,
          providerMessageId: updated.providerMessageId,
          provider: updated.provider,
          to: normalizedWaId,
          type: updated.type.toLowerCase(),
          status: "sent",
          source: cmd.source,
        },
      });

      return {
        message: updated,
        waId: normalizedWaId,
        idempotentReplay: false,
      };
    } catch (err) {
      const appErr = err instanceof AppError ? err : new AppError("Provider send failed", 502, "PROVIDER_ERROR");
      await policyService.recordProviderFailure(cmd.projectId, appErr.code);

      const failed = await prisma.message.update({
        where: { id: dbMessage.id },
        data: {
          status: "FAILED",
          errorCode: appErr.code,
          errorMessage: appErr.message,
          failedAt: new Date(),
        },
      });

      await eventBus.emitDomainEvent({
        projectId: cmd.projectId,
        eventType: "message.failed",
        aggregateType: "message",
        aggregateId: failed.id,
        payload: {
          messageId: failed.id,
          to: maskPhoneNumber(normalizedWaId),
          type: failed.type.toLowerCase(),
          status: "failed",
          errorCode: appErr.code,
          errorMessage: appErr.message,
        },
      });

      throw appErr;
    }
  },

  /**
   * Handles genuine inbound WhatsApp messages normalized by any provider adapter.
   */
  async handleProviderInbound(connection: Connection, inbound: NormalizedInboundMessage): Promise<void> {
    // 1. Deduplicate against existing inbound providerMessageId
    const duplicate = await prisma.message.findFirst({
      where: {
        connectionId: connection.id,
        providerMessageId: inbound.providerMessageId,
        direction: "INBOUND",
      },
      select: { id: true },
    });
    if (duplicate) return;

    // 2. Store inbound media asset if buffer is present and valid
    let mediaAssetId: string | null = null;
    if (inbound.mediaBuffer && inbound.mediaMimeType) {
      try {
        const asset = await this.uploadMediaAsset({
          projectId: connection.projectId,
          buffer: inbound.mediaBuffer,
          mimeType: inbound.mediaMimeType,
          fileName: inbound.mediaFileName,
          direction: "INBOUND",
        });
        mediaAssetId = asset.id;
      } catch {
        // Persist message metadata even if binary exceeds policy cap or fails validation
      }
    }

    // 3. Check automatic STOP opt-out consent handling
    const textUpper =
      typeof (inbound.content?.text as { body?: string } | undefined)?.body === "string"
        ? (inbound.content.text as { body: string }).body.trim().toUpperCase()
        : "";
    const isOptOutKeyword = STOP_KEYWORDS.has(textUpper);
    const isOptInKeyword = textUpper === "START" || textUpper === "SUBSCRIBE";

    // 4. Upsert contact
    const contact = await prisma.contact.upsert({
      where: {
        projectId_waId: { projectId: connection.projectId, waId: inbound.fromWaId },
      },
      update: {
        jid: inbound.fromJid || undefined,
        profileName: inbound.senderName || undefined,
        lastInboundAt: new Date(inbound.timestampMs),
        ...(isOptOutKeyword ? { optedOut: true, optedOutAt: new Date() } : {}),
        ...(isOptInKeyword ? { optedOut: false, optedOutAt: null } : {}),
      },
      create: {
        projectId: connection.projectId,
        waId: inbound.fromWaId,
        jid: inbound.fromJid || null,
        profileName: inbound.senderName || null,
        lastInboundAt: new Date(inbound.timestampMs),
        optedOut: isOptOutKeyword,
        optedOutAt: isOptOutKeyword ? new Date() : null,
      },
    });

    // 5. Persist normalized inbound message
    const contentWithMedia = mediaAssetId
      ? { ...inbound.content, hooklane_media_id: mediaAssetId }
      : inbound.content;

    const saved = await prisma.message.create({
      data: {
        projectId: connection.projectId,
        connectionId: connection.id,
        contactId: contact.id,
        mediaId: mediaAssetId,
        direction: "INBOUND",
        source: "PROVIDER_INBOUND",
        provider: connection.provider,
        providerMessageId: inbound.providerMessageId,
        recipientOrSender: inbound.fromWaId,
        type: inbound.type as MessageType,
        content: contentWithMedia as object,
        rawPayload: inbound.rawPayload as object,
        status: "RECEIVED",
      },
    });

    // 6. Emit normalized domain event + async webhook fanout
    await eventBus.emitDomainEvent({
      projectId: connection.projectId,
      eventType: "message.received",
      aggregateType: "message",
      aggregateId: saved.id,
      payload: {
        messageId: saved.id,
        providerMessageId: saved.providerMessageId,
        provider: connection.provider,
        phoneNumberId: connection.phoneNumberId,
        from: inbound.fromWaId,
        senderName: inbound.senderName || null,
        type: inbound.type.toLowerCase(),
        content: contentWithMedia,
        mediaId: mediaAssetId,
        timestamp: new Date(inbound.timestampMs).toISOString(),
      },
    });
  },

  /**
   * Processes monotonic message status updates (SENT -> DELIVERED -> READ / FAILED).
   */
  async handleProviderStatusUpdate(connection: Connection, update: ProviderStatusUpdate): Promise<void> {
    const msg = await prisma.message.findFirst({
      where: {
        connectionId: connection.id,
        providerMessageId: update.providerMessageId,
      },
    });
    if (!msg) return;

    const targetStatus = update.status as MessageStatus;
    if (msg.status !== "FAILED" && STATUS_RANK[targetStatus] <= STATUS_RANK[msg.status] && targetStatus !== "FAILED") {
      return;
    }

    const now = new Date(update.timestampMs);
    await prisma.message.update({
      where: { id: msg.id },
      data: {
        status: targetStatus,
        ...(targetStatus === "DELIVERED" ? { deliveredAt: now } : {}),
        ...(targetStatus === "READ" ? { readAt: now } : {}),
        ...(targetStatus === "FAILED"
          ? { failedAt: now, errorMessage: update.errorMessage || "Delivery failed by provider" }
          : {}),
      },
    });

    const eventType =
      targetStatus === "DELIVERED"
        ? "message.delivered"
        : targetStatus === "READ"
          ? "message.read"
          : targetStatus === "FAILED"
            ? "message.failed"
            : "message.sent";

    await eventBus.emitDomainEvent({
      projectId: connection.projectId,
      eventType,
      aggregateType: "message",
      aggregateId: msg.id,
      payload: {
        messageId: msg.id,
        providerMessageId: msg.providerMessageId,
        status: targetStatus.toLowerCase(),
        to: msg.recipientOrSender,
        timestamp: now.toISOString(),
      },
    });
  },

  async listMessages(
    projectId: string,
    opts: { page?: number; limit?: number; direction?: string; status?: string; contact?: string }
  ) {
    const page = Math.max(1, opts.page || 1);
    const limit = Math.min(100, Math.max(1, opts.limit || 30));

    const where: Record<string, unknown> = { projectId };
    if (opts.direction) where.direction = opts.direction.toUpperCase();
    if (opts.status) where.status = opts.status.toUpperCase();
    if (opts.contact) {
      const clean = normalizePhoneNumber(opts.contact);
      where.recipientOrSender = clean ? { contains: clean } : { contains: opts.contact.trim() };
    }

    const [items, total] = await Promise.all([
      prisma.message.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          contact: { select: { id: true, waId: true, profileName: true, optedOut: true } },
          mediaAsset: { select: { id: true, mimeType: true, fileName: true, sizeBytes: true } },
        },
      }),
      prisma.message.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  },

  async listContacts(projectId: string) {
    return prisma.contact.findMany({
      where: { projectId },
      orderBy: [{ lastInboundAt: "desc" }, { updatedAt: "desc" }],
      take: 100,
    });
  },

  async updateContactOptOut(projectId: string, contactId: string, optedOut: boolean) {
    const contact = await prisma.contact.findFirst({
      where: { id: contactId, projectId },
    });
    if (!contact) {
      throw new AppError("Contact not found.", 404, "CONTACT_NOT_FOUND");
    }
    return prisma.contact.update({
      where: { id: contact.id },
      data: {
        optedOut,
        optedOutAt: optedOut ? new Date() : null,
      },
    });
  },
};
