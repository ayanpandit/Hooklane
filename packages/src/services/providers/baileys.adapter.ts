import makeWASocket, {
  AnyMessageContent,
  Browsers,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  WAMessage,
  WAMessageStatus,
  WASocket,
} from "@whiskeysockets/baileys";
import { Boom } from "@hapi/boom";
import P from "pino";
import QRCode from "qrcode";
import { config } from "../../config/env.js";
import { AppError } from "../../utils/errors.js";
import { normalizePhoneNumber } from "../../utils/crypto.js";
import { clearPrismaAuthState, usePrismaAuthState } from "./baileysAuthState.js";
import {
  NormalizedInboundMessage,
  NormalizedOutboundMessage,
  ProviderCapabilities,
  ProviderLifecycleCallbacks,
  ProviderSendResult,
} from "./types.js";

export const BAILEYS_CAPABILITIES: ProviderCapabilities = {
  provider: "BAILEYS",
  label: "WhatsApp Web (Baileys Multi-Device)",
  supportsQrLinking: true,
  supportsPairingCode: true,
  supportsText: true,
  supportsImage: true,
  supportsDocument: true,
  supportsAudio: true,
  supportsVideo: true,
  supportsInteractive: false,
  supportsTemplate: false,
  supportsDeliveryReceipts: true,
  supportsReadReceipts: true,
  limitations: [
    "Meta Cloud API registered Business Templates (type: 'template') are not natively supported on WhatsApp Web linked sessions.",
    "WhatsApp Cloud interactive reply button / list message payloads (type: 'interactive') are rejected unless switched to Meta Cloud API.",
    "Uses unofficial WhatsApp Web Multi-Device protocol; subject to WhatsApp Web connection rate limits and session health.",
  ],
};

function waIdToJid(waId: string): string {
  return `${waId}@s.whatsapp.net`;
}

function mapBaileysStatus(status: number | null | undefined): "SENT" | "DELIVERED" | "READ" | "FAILED" | null {
  switch (status) {
    case WAMessageStatus.ERROR:
      return "FAILED";
    case WAMessageStatus.SERVER_ACK:
      return "SENT";
    case WAMessageStatus.DELIVERY_ACK:
      return "DELIVERED";
    case WAMessageStatus.READ:
    case WAMessageStatus.PLAYED:
      return "READ";
    default:
      return null;
  }
}

export class BaileysProviderAdapter {
  getCapabilities(): ProviderCapabilities {
    return BAILEYS_CAPABILITIES;
  }

  async connect(
    connectionId: string,
    callbacks: ProviderLifecycleCallbacks,
    options?: { pairingPhoneNumber?: string }
  ): Promise<WASocket> {
    if (!config.baileysEnabled) {
      throw new AppError("Baileys provider is disabled on this server.", 503, "PROVIDER_DISABLED");
    }

    const { state, saveCreds } = await usePrismaAuthState(connectionId);
    const { version } = await fetchLatestBaileysVersion().catch(() => ({
      version: [2, 3000, 1023223821] as [number, number, number],
    }));

    const silentLogger = P({ level: "silent" });

    const sock = makeWASocket({
      version,
      auth: state,
      logger: silentLogger,
      browser: Browsers.appropriate("Hooklane"),
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      generateHighQualityLinkPreview: false,
      connectTimeoutMs: 30_000,
      defaultQueryTimeoutMs: 30_000,
    });

    let pairingRequested = false;

    sock.ev.on("creds.update", async () => {
      await saveCreds().catch((err) => {
        console.error(`[Baileys:${connectionId}] Failed persisting creds:`, err);
      });
    });

    sock.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          const qrDataUrl = await QRCode.toDataURL(qr, {
            width: 300,
            margin: 2,
            color: { dark: "#111111", light: "#FFFFFF" },
          });
          const expiresAt = new Date(Date.now() + 60_000);
          await callbacks.onQr(qr, qrDataUrl, expiresAt);
        } catch (err) {
          console.error(`[Baileys:${connectionId}] QR generation error:`, err);
        }

        // Optional phone number pairing flow before registration completes
        if (options?.pairingPhoneNumber && !pairingRequested && !sock.authState.creds.registered) {
          pairingRequested = true;
          const cleanPhone = normalizePhoneNumber(options.pairingPhoneNumber);
          if (cleanPhone && callbacks.onPairingCode) {
            try {
              const code = await sock.requestPairingCode(cleanPhone);
              await callbacks.onPairingCode(code);
            } catch (err) {
              console.error(`[Baileys:${connectionId}] Pairing code request failed:`, err);
            }
          }
        }
      }

      if (connection === "open") {
        const jid = sock.user?.id || "";
        const phoneNumber = normalizePhoneNumber(jid) || undefined;
        await callbacks.onConnected({
          jid: jid || undefined,
          phoneNumber,
          displayName: sock.user?.name || undefined,
        });
      }

      if (connection === "close") {
        const boomErr = lastDisconnect?.error as Boom | undefined;
        const statusCode = boomErr?.output?.statusCode;
        const isLoggedOut =
          statusCode === DisconnectReason.loggedOut ||
          statusCode === DisconnectReason.badSession ||
          statusCode === DisconnectReason.forbidden ||
          statusCode === DisconnectReason.multideviceMismatch;

        const shouldReconnect =
          !isLoggedOut && statusCode !== DisconnectReason.connectionReplaced;

        if (isLoggedOut) {
          await clearPrismaAuthState(connectionId);
        }

        await callbacks.onDisconnected({
          shouldReconnect,
          isLoggedOut,
          reason: boomErr?.message || "Connection closed",
          statusCode,
        });
      }
    });

    sock.ev.on("messages.upsert", async ({ messages, type }) => {
      if (type !== "notify") return;

      for (const waMsg of messages) {
        // Skip outgoing echoes, protocol notifications, and WhatsApp status broadcasts
        const remoteJid = waMsg.key?.remoteJid || "";
        if (!remoteJid || remoteJid === "status@broadcast" || waMsg.key?.fromMe) continue;
        if (!waMsg.message) continue;

        const normalized = await this.normalizeInboundMessage(sock, waMsg);
        if (normalized) {
          await callbacks.onInboundMessage(normalized).catch((err) => {
            console.error(`[Baileys:${connectionId}] Inbound handler failed:`, err);
          });
        }
      }
    });

    sock.ev.on("messages.update", async (updates) => {
      for (const upd of updates) {
        if (!upd.key?.id) continue;
        const mappedStatus = mapBaileysStatus(upd.update?.status);
        if (!mappedStatus) continue;

        await callbacks
          .onStatusUpdate({
            providerMessageId: upd.key.id,
            status: mappedStatus,
            timestampMs: Date.now(),
          })
          .catch((err) => {
            console.error(`[Baileys:${connectionId}] Status update handler failed:`, err);
          });
      }
    });

    return sock;
  }

  async normalizeInboundMessage(sock: WASocket, waMsg: WAMessage): Promise<NormalizedInboundMessage | null> {
    const key = waMsg.key;
    const rawJid = key.remoteJidAlt || key.remoteJid || "";
    const fromWaId = normalizePhoneNumber(rawJid) || rawJid.split("@")[0];
    if (!fromWaId) return null;

    const msgContent = waMsg.message;
    if (!msgContent) return null;

    // Unwrap ephemeral/viewOnce containers if present
    const inner =
      msgContent.ephemeralMessage?.message ||
      msgContent.viewOnceMessage?.message ||
      msgContent.viewOnceMessageV2?.message ||
      msgContent;

    const timestampSec =
      typeof waMsg.messageTimestamp === "number"
        ? waMsg.messageTimestamp
        : Number(waMsg.messageTimestamp?.toString() || Math.floor(Date.now() / 1000));
    const timestampMs = timestampSec * 1000;

    let type: NormalizedInboundMessage["type"] = "UNKNOWN";
    let content: Record<string, unknown> = {};
    let mediaBuffer: Buffer | undefined;
    let mediaMimeType: string | undefined;
    let mediaFileName: string | undefined;

    if (inner.conversation || inner.extendedTextMessage?.text) {
      type = "TEXT";
      const body = inner.conversation || inner.extendedTextMessage?.text || "";
      content = { text: { body } };
    } else if (inner.imageMessage) {
      type = "IMAGE";
      mediaMimeType = inner.imageMessage.mimetype || "image/jpeg";
      content = {
        image: {
          caption: inner.imageMessage.caption || undefined,
          mime_type: mediaMimeType,
        },
      };
      mediaBuffer = await this.safeDownloadMedia(sock, waMsg);
    } else if (inner.documentMessage || inner.documentWithCaptionMessage?.message?.documentMessage) {
      const doc = inner.documentMessage || inner.documentWithCaptionMessage?.message?.documentMessage;
      type = "DOCUMENT";
      mediaMimeType = doc?.mimetype || "application/octet-stream";
      mediaFileName = doc?.fileName || undefined;
      content = {
        document: {
          caption: doc?.caption || undefined,
          filename: mediaFileName,
          mime_type: mediaMimeType,
        },
      };
      mediaBuffer = await this.safeDownloadMedia(sock, waMsg);
    } else if (inner.audioMessage) {
      type = "AUDIO";
      mediaMimeType = inner.audioMessage.mimetype || "audio/ogg";
      content = {
        audio: {
          ptt: Boolean(inner.audioMessage.ptt),
          seconds: inner.audioMessage.seconds || undefined,
          mime_type: mediaMimeType,
        },
      };
      mediaBuffer = await this.safeDownloadMedia(sock, waMsg);
    } else if (inner.videoMessage) {
      type = "VIDEO";
      mediaMimeType = inner.videoMessage.mimetype || "video/mp4";
      content = {
        video: {
          caption: inner.videoMessage.caption || undefined,
          mime_type: mediaMimeType,
        },
      };
      mediaBuffer = await this.safeDownloadMedia(sock, waMsg);
    } else if (inner.buttonsResponseMessage || inner.listResponseMessage) {
      type = "INTERACTIVE";
      content = {
        interactive: {
          button_reply: inner.buttonsResponseMessage
            ? {
                id: inner.buttonsResponseMessage.selectedButtonId,
                title: inner.buttonsResponseMessage.selectedDisplayText,
              }
            : undefined,
          list_reply: inner.listResponseMessage
            ? {
                id: inner.listResponseMessage.singleSelectReply?.selectedRowId,
                title: inner.listResponseMessage.title,
              }
            : undefined,
        },
      };
    } else {
      return null;
    }

    return {
      providerMessageId: key.id || `baileys_${Date.now()}`,
      fromWaId,
      fromJid: rawJid,
      senderName: waMsg.pushName || undefined,
      type,
      content,
      mediaBuffer,
      mediaMimeType,
      mediaFileName,
      timestampMs,
      rawPayload: {
        key: { id: key.id, remoteJid: rawJid },
        pushName: waMsg.pushName || null,
        messageTimestamp: timestampSec,
        type,
      },
    };
  }

  private async safeDownloadMedia(sock: WASocket, waMsg: WAMessage): Promise<Buffer | undefined> {
    try {
      const buf = await downloadMediaMessage(
        waMsg,
        "buffer",
        {},
        {
          reuploadRequest: sock.updateMediaMessage,
          logger: sock.logger,
        }
      );
      return Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
    } catch {
      return undefined;
    }
  }

  async sendMessage(sock: WASocket, msg: NormalizedOutboundMessage): Promise<ProviderSendResult> {
    if (!sock || sock.ws.isClosed || !sock.user) {
      throw new AppError(
        "WhatsApp Web socket is not connected. Scan the QR code first.",
        503,
        "CONNECTION_UNAVAILABLE"
      );
    }

    if (msg.type === "TEMPLATE") {
      throw new AppError(
        "WhatsApp Web (Baileys) does not support official Meta Business Templates. Connect Meta Cloud API to send templates.",
        400,
        "UNSUPPORTED_BY_PROVIDER",
        { provider: "BAILEYS", unsupportedType: "template" }
      );
    }

    if (msg.type === "INTERACTIVE") {
      throw new AppError(
        "Interactive Cloud button/list payloads require Meta Cloud API provider.",
        400,
        "UNSUPPORTED_BY_PROVIDER",
        { provider: "BAILEYS", unsupportedType: "interactive" }
      );
    }

    const jid = waIdToJid(msg.toWaId);
    let content: AnyMessageContent;

    switch (msg.type) {
      case "TEXT": {
        content = { text: msg.textBody || "" };
        break;
      }
      case "IMAGE": {
        const media = msg.mediaBuffer || (msg.mediaUrl ? { url: msg.mediaUrl } : undefined);
        if (!media) throw new AppError("Image media buffer or URL required.", 400, "MISSING_MEDIA");
        content = {
          image: media,
          caption: msg.caption,
          ...(msg.mimeType ? { mimetype: msg.mimeType } : {}),
        };
        break;
      }
      case "DOCUMENT": {
        const media = msg.mediaBuffer || (msg.mediaUrl ? { url: msg.mediaUrl } : undefined);
        if (!media) throw new AppError("Document media buffer or URL required.", 400, "MISSING_MEDIA");
        content = {
          document: media,
          mimetype: msg.mimeType || "application/pdf",
          fileName: msg.fileName || "document",
          caption: msg.caption,
        };
        break;
      }
      case "AUDIO": {
        const media = msg.mediaBuffer || (msg.mediaUrl ? { url: msg.mediaUrl } : undefined);
        if (!media) throw new AppError("Audio media buffer or URL required.", 400, "MISSING_MEDIA");
        content = {
          audio: media,
          mimetype: msg.mimeType || "audio/mp4",
          ptt: msg.mimeType === "audio/ogg",
        };
        break;
      }
      case "VIDEO": {
        const media = msg.mediaBuffer || (msg.mediaUrl ? { url: msg.mediaUrl } : undefined);
        if (!media) throw new AppError("Video media buffer or URL required.", 400, "MISSING_MEDIA");
        content = {
          video: media,
          caption: msg.caption,
          ...(msg.mimeType ? { mimetype: msg.mimeType } : {}),
        };
        break;
      }
      default:
        throw new AppError(`Unsupported message type: ${msg.type}`, 400, "UNSUPPORTED_MESSAGE_TYPE");
    }

    try {
      const sent = await sock.sendMessage(jid, content);
      const stanzaId = sent?.key?.id;
      if (!stanzaId) {
        throw new AppError("WhatsApp did not confirm message dispatch.", 502, "PROVIDER_ERROR");
      }
      return {
        providerMessageId: stanzaId,
        toWaId: msg.toWaId,
        rawResponse: { stanzaId, jid },
      };
    } catch (err) {
      if (err instanceof AppError) throw err;
      const errMsg = err instanceof Error ? err.message : "Failed sending via WhatsApp Web socket.";
      const isRate = errMsg.toLowerCase().includes("rate") || errMsg.toLowerCase().includes("overlimit");
      throw new AppError(
        errMsg,
        isRate ? 429 : 502,
        isRate ? "RATE_LIMITED_BY_WHATSAPP" : "PROVIDER_ERROR"
      );
    }
  }
}

export const baileysAdapter = new BaileysProviderAdapter();
