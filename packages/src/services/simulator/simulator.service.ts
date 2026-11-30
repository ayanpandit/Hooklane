import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/errors.js";
import { connectionService } from "../connection/connection.service.js";
import { messagingService, SendMessageCommand } from "../messaging/messaging.service.js";
import { getProviderCapabilities } from "../providers/registry.js";

export interface WhatsAppCompatSendPayload {
  messaging_product?: string;
  recipient_type?: string;
  to?: string;
  type?: string;
  text?: { body?: string; preview_url?: boolean };
  image?: { id?: string; link?: string; caption?: string };
  document?: { id?: string; link?: string; caption?: string; filename?: string };
  audio?: { id?: string; link?: string };
  video?: { id?: string; link?: string; caption?: string };
  interactive?: Record<string, unknown>;
  template?: Record<string, unknown>;
}

const SUPPORTED_COMPAT_TYPES = new Set([
  "text",
  "image",
  "document",
  "audio",
  "video",
  "interactive",
  "template",
]);

export const simulatorService = {
  /**
   * Resolves a project's connection and verifies that the target `:phoneNumberId`
   * matches the authenticated credential's project. Enforces strict tenant isolation.
   */
  async resolveAndAuthorizePhoneNumberId(projectId: string, phoneNumberIdParam: string) {
    const conn = await connectionService.ensureConnection(projectId);
    const matchesPrimary = conn.phoneNumberId === phoneNumberIdParam;
    const matchesExternal =
      Boolean(conn.externalPhoneNumberId) && conn.externalPhoneNumberId === phoneNumberIdParam;

    if (!matchesPrimary && !matchesExternal) {
      throw new AppError(
        `Phone Number ID '${phoneNumberIdParam}' does not match this API credential's project.`,
        403,
        "PHONE_NUMBER_PROJECT_MISMATCH"
      );
    }

    return conn;
  },

  async getPhoneProfile(projectId: string, phoneNumberIdParam: string) {
    const conn = await this.resolveAndAuthorizePhoneNumberId(projectId, phoneNumberIdParam);
    const capabilities = getProviderCapabilities(conn.provider);

    return {
      id: conn.phoneNumberId,
      external_phone_number_id: conn.externalPhoneNumberId,
      display_phone_number: conn.phoneNumber || null,
      verified_name: conn.displayName || null,
      provider: conn.provider,
      connection_status: conn.status,
      capabilities,
    };
  },

  async sendCompatMessage(params: {
    projectId: string;
    phoneNumberIdParam: string;
    body: WhatsAppCompatSendPayload;
    idempotencyKey?: string;
    source?: "API" | "PLAYGROUND";
  }) {
    await this.resolveAndAuthorizePhoneNumberId(params.projectId, params.phoneNumberIdParam);

    const payload = params.body || {};
    if (payload.messaging_product && payload.messaging_product !== "whatsapp") {
      throw new AppError(
        "Unsupported messaging_product. Expected 'whatsapp'.",
        400,
        "INVALID_MESSAGING_PRODUCT"
      );
    }

    if (!payload.to || typeof payload.to !== "string") {
      throw new AppError("Recipient field 'to' is required.", 400, "MISSING_RECIPIENT");
    }

    const type = (payload.type || "text").toLowerCase();
    if (!SUPPORTED_COMPAT_TYPES.has(type)) {
      throw new AppError(
        `Unsupported message type '${payload.type}'.`,
        400,
        "UNSUPPORTED_MESSAGE_TYPE"
      );
    }

    const result = await messagingService.sendMessage({
      projectId: params.projectId,
      source: params.source || "API",
      to: payload.to,
      type: type as SendMessageCommand["type"],
      text: payload.text?.body !== undefined ? { body: payload.text.body, preview_url: payload.text.preview_url } : undefined,
      image: payload.image,
      document: payload.document,
      audio: payload.audio,
      video: payload.video,
      interactive: payload.interactive,
      template: payload.template,
      idempotencyKey: params.idempotencyKey,
    });

    const compatId = result.message.providerMessageId || `wamid.hl_${result.message.id.replace(/-/g, "")}`;

    return {
      statusCode: result.idempotentReplay ? 200 : 200,
      idempotentReplay: result.idempotentReplay,
      messageId: result.message.id,
      response: {
        messaging_product: "whatsapp",
        contacts: [
          {
            input: payload.to,
            wa_id: result.waId,
          },
        ],
        messages: [
          {
            id: compatId,
            hooklane_message_id: result.message.id,
            message_status: result.message.status.toLowerCase(),
          },
        ],
      },
    };
  },

  async getMessageStatus(projectId: string, phoneNumberIdParam: string, messageIdOrProviderId: string) {
    await this.resolveAndAuthorizePhoneNumberId(projectId, phoneNumberIdParam);

    const msg = await prisma.message.findFirst({
      where: {
        projectId,
        OR: [{ id: messageIdOrProviderId }, { providerMessageId: messageIdOrProviderId }],
      },
      select: {
        id: true,
        providerMessageId: true,
        direction: true,
        type: true,
        recipientOrSender: true,
        status: true,
        errorCode: true,
        errorMessage: true,
        sentAt: true,
        deliveredAt: true,
        readAt: true,
        failedAt: true,
        createdAt: true,
      },
    });

    if (!msg) {
      throw new AppError("Message not found for this project.", 404, "MESSAGE_NOT_FOUND");
    }

    return msg;
  },
};
