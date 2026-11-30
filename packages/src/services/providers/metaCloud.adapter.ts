import { config } from "../../config/env.js";
import { AppError } from "../../utils/errors.js";
import { normalizePhoneNumber } from "../../utils/crypto.js";
import {
  NormalizedInboundMessage,
  NormalizedOutboundMessage,
  ProviderCapabilities,
  ProviderSendResult,
  ProviderStatusUpdate,
} from "./types.js";

export interface MetaCloudCredentials {
  accessToken: string;
  phoneNumberId: string;
  wabaId?: string;
  appSecret?: string;
  verifyToken?: string;
}

export const META_CLOUD_CAPABILITIES: ProviderCapabilities = {
  provider: "META_CLOUD",
  label: "Meta WhatsApp Cloud API (Official)",
  supportsQrLinking: false,
  supportsPairingCode: false,
  supportsText: true,
  supportsImage: true,
  supportsDocument: true,
  supportsAudio: true,
  supportsVideo: true,
  supportsInteractive: true,
  supportsTemplate: true,
  supportsDeliveryReceipts: true,
  supportsReadReceipts: true,
  limitations: [
    "Requires an official Meta Business App, Graph API permanent access token, and verified Phone Number ID.",
    "Sending messages outside the 24-hour customer service window requires pre-approved WhatsApp Business Templates.",
  ],
};

export class MetaCloudProviderAdapter {
  getCapabilities(): ProviderCapabilities {
    return META_CLOUD_CAPABILITIES;
  }

  /**
   * Verifies real credentials directly against Meta Graph API before marking CONNECTED.
   */
  async verifyCredentials(creds: MetaCloudCredentials): Promise<{
    phoneNumberId: string;
    displayPhoneNumber?: string;
    verifiedName?: string;
    qualityRating?: string;
  }> {
    if (!creds.accessToken || !creds.phoneNumberId) {
      throw new AppError("Meta accessToken and phoneNumberId are required.", 400, "INVALID_META_CONFIG");
    }

    const url = `https://graph.facebook.com/${config.metaGraphVersion}/${encodeURIComponent(
      creds.phoneNumberId
    )}?fields=id,display_phone_number,verified_name,quality_rating`;

    let res: Response;
    try {
      res = await fetch(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${creds.accessToken}`,
        },
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err) {
      throw new AppError(
        err instanceof Error ? `Failed contacting Meta Graph API: ${err.message}` : "Failed contacting Meta Graph API.",
        502,
        "PROVIDER_ERROR"
      );
    }

    const json = (await res.json().catch(() => ({}))) as {
      id?: string;
      display_phone_number?: string;
      verified_name?: string;
      quality_rating?: string;
      error?: { message?: string; code?: number };
    };

    if (!res.ok || !json.id) {
      throw new AppError(
        json.error?.message || "Meta Cloud API rejected the provided phoneNumberId or accessToken.",
        res.status === 401 || res.status === 403 ? 401 : 400,
        "META_VERIFICATION_FAILED"
      );
    }

    return {
      phoneNumberId: json.id,
      displayPhoneNumber: json.display_phone_number,
      verifiedName: json.verified_name,
      qualityRating: json.quality_rating,
    };
  }

  async uploadMedia(
    creds: MetaCloudCredentials,
    buffer: Buffer,
    mimeType: string,
    fileName?: string
  ): Promise<string> {
    const form = new FormData();
    form.append("messaging_product", "whatsapp");
    const blob = new Blob([new Uint8Array(buffer)], { type: mimeType });
    form.append("file", blob, fileName || "upload");

    const url = `https://graph.facebook.com/${config.metaGraphVersion}/${encodeURIComponent(
      creds.phoneNumberId
    )}/media`;

    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${creds.accessToken}` },
      body: form,
      signal: AbortSignal.timeout(20_000),
    });

    const json = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
    if (!res.ok || !json.id) {
      throw new AppError(
        json.error?.message || "Failed uploading media to Meta Graph API.",
        502,
        "MEDIA_UPLOAD_FAILED"
      );
    }
    return json.id;
  }

  async sendMessage(
    creds: MetaCloudCredentials,
    msg: NormalizedOutboundMessage
  ): Promise<ProviderSendResult> {
    const url = `https://graph.facebook.com/${config.metaGraphVersion}/${encodeURIComponent(
      creds.phoneNumberId
    )}/messages`;

    const payload: Record<string, unknown> = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: msg.toWaId,
      type: msg.type.toLowerCase(),
    };

    if (msg.type === "TEXT") {
      payload.text = {
        preview_url: Boolean(msg.previewUrl),
        body: msg.textBody || "",
      };
    } else if (msg.type === "INTERACTIVE") {
      payload.interactive = msg.interactive;
    } else if (msg.type === "TEMPLATE") {
      payload.template = msg.template;
    } else {
      const kind = msg.type.toLowerCase();
      let mediaId = msg.providerMediaId;
      if (!mediaId && !msg.mediaUrl && msg.mediaBuffer) {
        mediaId = await this.uploadMedia(
          creds,
          msg.mediaBuffer,
          msg.mimeType || "application/octet-stream",
          msg.fileName
        );
      }
      if (!mediaId && !msg.mediaUrl) {
        throw new AppError(`Missing media reference or URL for ${kind}.`, 400, "MISSING_MEDIA");
      }
      const block: Record<string, unknown> = mediaId ? { id: mediaId } : { link: msg.mediaUrl };
      if (msg.caption && kind !== "audio") block.caption = msg.caption;
      if (msg.fileName && kind === "document") block.filename = msg.fileName;
      payload[kind] = block;
    }

    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (err) {
      throw new AppError(
        err instanceof Error ? `Meta API request failed: ${err.message}` : "Meta API request failed.",
        502,
        "PROVIDER_ERROR"
      );
    }

    const json = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      contacts?: Array<{ wa_id?: string }>;
      error?: { message?: string; code?: number };
    };

    if (!res.ok || !json.messages?.[0]?.id) {
      const code = res.status === 429 ? "RATE_LIMITED_BY_WHATSAPP" : "PROVIDER_ERROR";
      throw new AppError(
        json.error?.message || `Meta Cloud API failed with HTTP ${res.status}`,
        res.status >= 400 && res.status < 500 ? res.status : 502,
        code
      );
    }

    return {
      providerMessageId: json.messages[0].id,
      toWaId: json.contacts?.[0]?.wa_id || msg.toWaId,
      rawResponse: json as unknown as Record<string, unknown>,
    };
  }

  /**
   * Parses an authentic Meta Cloud Webhook notification payload into normalized
   * Hooklane inbound messages and status updates.
   */
  parseWebhookPayload(body: Record<string, unknown>): {
    inboundMessages: NormalizedInboundMessage[];
    statusUpdates: ProviderStatusUpdate[];
  } {
    const inboundMessages: NormalizedInboundMessage[] = [];
    const statusUpdates: ProviderStatusUpdate[] = [];

    const entries = Array.isArray(body.entry) ? body.entry : [];
    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const value = change?.value;
        if (!value) continue;

        const contactMap = new Map<string, string>();
        if (Array.isArray(value.contacts)) {
          for (const c of value.contacts) {
            if (c.wa_id && c.profile?.name) contactMap.set(c.wa_id, c.profile.name);
          }
        }

        if (Array.isArray(value.messages)) {
          for (const m of value.messages) {
            const fromWaId = normalizePhoneNumber(m.from);
            if (!fromWaId) continue;
            const rawType = String(m.type || "unknown").toUpperCase();
            const type = (
              ["TEXT", "IMAGE", "DOCUMENT", "AUDIO", "VIDEO", "INTERACTIVE"].includes(rawType)
                ? rawType
                : "UNKNOWN"
            ) as NormalizedInboundMessage["type"];

            inboundMessages.push({
              providerMessageId: String(m.id || `meta_${Date.now()}`),
              fromWaId,
              senderName: contactMap.get(m.from),
              type,
              content: { [String(m.type || "unknown")]: m[String(m.type || "unknown")] || {} },
              timestampMs: Number(m.timestamp || Math.floor(Date.now() / 1000)) * 1000,
              rawPayload: m as Record<string, unknown>,
            });
          }
        }

        if (Array.isArray(value.statuses)) {
          for (const s of value.statuses) {
            const rawStatus = String(s.status || "").toUpperCase();
            if (!["SENT", "DELIVERED", "READ", "FAILED"].includes(rawStatus)) continue;
            statusUpdates.push({
              providerMessageId: String(s.id),
              status: rawStatus as ProviderStatusUpdate["status"],
              timestampMs: Number(s.timestamp || Math.floor(Date.now() / 1000)) * 1000,
              errorMessage: Array.isArray(s.errors) ? s.errors[0]?.title || s.errors[0]?.message : undefined,
            });
          }
        }
      }
    }

    return { inboundMessages, statusUpdates };
  }
}

export const metaCloudAdapter = new MetaCloudProviderAdapter();
