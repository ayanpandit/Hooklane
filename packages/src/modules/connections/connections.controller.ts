import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../../config/prisma.js";
import { formatDashboardError } from "../../utils/errors.js";
import { safeEqual, signMetaHubSignature } from "../../utils/crypto.js";
import { connectionService } from "../../services/connection/connection.service.js";
import { eventBus, LiveStreamMessage } from "../../services/events/eventBus.service.js";
import { messagingService } from "../../services/messaging/messaging.service.js";
import { metaCloudAdapter } from "../../services/providers/metaCloud.adapter.js";
import { listAllProviderCapabilities } from "../../services/providers/registry.js";

interface ProjectParams {
  projectId: string;
}

interface ConnectBody {
  provider?: "BAILEYS" | "META_CLOUD";
  pairingPhoneNumber?: string;
  resetAuth?: boolean;
  meta?: {
    accessToken?: string;
    phoneNumberId?: string;
    wabaId?: string;
    appSecret?: string;
    verifyToken?: string;
  };
}

interface DisconnectBody {
  logout?: boolean;
}

export async function getConnectionHandler(
  request: FastifyRequest<{ Params: ProjectParams }>,
  reply: FastifyReply
) {
  try {
    const connection = await connectionService.getConnectionView(request.params.projectId);
    return reply.status(200).send({
      success: true,
      data: {
        connection,
        supportedProviders: listAllProviderCapabilities(),
      },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function connectWhatsAppHandler(
  request: FastifyRequest<{ Params: ProjectParams; Body: ConnectBody }>,
  reply: FastifyReply
) {
  try {
    const body = request.body || {};
    const provider = body.provider || "BAILEYS";

    if (provider === "META_CLOUD") {
      if (!body.meta?.accessToken || !body.meta?.phoneNumberId) {
        return reply.status(400).send({
          success: false,
          error: "meta.accessToken and meta.phoneNumberId are required for Meta Cloud API.",
        });
      }
      const connection = await connectionService.connectMetaCloud(request.params.projectId, {
        accessToken: body.meta.accessToken.trim(),
        phoneNumberId: body.meta.phoneNumberId.trim(),
        wabaId: body.meta.wabaId?.trim(),
        appSecret: body.meta.appSecret?.trim(),
        verifyToken: body.meta.verifyToken?.trim(),
      });
      return reply.status(200).send({
        success: true,
        message: "Meta Cloud API connected and verified.",
        data: { connection },
      });
    }

    const connection = await connectionService.connectBaileys(request.params.projectId, {
      pairingPhoneNumber: body.pairingPhoneNumber?.trim(),
      resetAuth: Boolean(body.resetAuth),
    });

    return reply.status(200).send({
      success: true,
      message: "WhatsApp Web connection initiated.",
      data: { connection },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function disconnectWhatsAppHandler(
  request: FastifyRequest<{ Params: ProjectParams; Body: DisconnectBody }>,
  reply: FastifyReply
) {
  try {
    const logout = Boolean(request.body?.logout);
    const connection = await connectionService.disconnect(request.params.projectId, logout);
    return reply.status(200).send({
      success: true,
      message: logout
        ? "Disconnected and cleared stored WhatsApp session keys."
        : "Disconnected active WhatsApp session.",
      data: { connection },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

/**
 * Server-Sent Events (SSE) stream pushing live QR code refreshes, connection
 * status changes, and real-time inbound/outbound message updates to the dashboard.
 */
export async function streamConnectionEventsHandler(
  request: FastifyRequest<{ Params: ProjectParams }>,
  reply: FastifyReply
) {
  const { projectId } = request.params;
  const origin = request.headers.origin;

  reply.raw.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    ...(origin ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Credentials": "true" } : {}),
  });

  const writeSse = (event: string, data: unknown) => {
    if (reply.raw.destroyed) return;
    reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  // Emit initial snapshot
  const snapshot = await connectionService.getConnectionView(projectId).catch(() => null);
  if (snapshot) {
    writeSse("snapshot", snapshot);
  }

  const unsubscribe = eventBus.subscribeProjectStream(projectId, (msg: LiveStreamMessage) => {
    writeSse(msg.eventType, msg);
  });

  const heartbeat = setInterval(() => {
    if (!reply.raw.destroyed) {
      reply.raw.write(": ping\n\n");
    }
  }, 20_000);
  heartbeat.unref();

  request.raw.on("close", () => {
    clearInterval(heartbeat);
    unsubscribe();
  });

  return reply;
}

/**
 * Public Meta Cloud API Webhook Verification endpoint (GET).
 */
export async function verifyMetaWebhookHandler(
  request: FastifyRequest<{
    Params: ProjectParams;
    Querystring: { "hub.mode"?: string; "hub.verify_token"?: string; "hub.challenge"?: string };
  }>,
  reply: FastifyReply
) {
  const conn = await prisma.connection.findUnique({ where: { projectId: request.params.projectId } });
  if (!conn) return reply.status(404).send("Project not found");

  const metaCreds = connectionService.getDecryptedMetaConfig(conn);
  const mode = request.query["hub.mode"];
  const token = request.query["hub.verify_token"];
  const challenge = request.query["hub.challenge"];

  if (mode === "subscribe" && metaCreds?.verifyToken && token && safeEqual(token, metaCreds.verifyToken)) {
    return reply.status(200).type("text/plain").send(challenge || "");
  }

  return reply.status(403).send("Webhook verification token mismatch");
}

/**
 * Public Meta Cloud API Inbound Event Ingestion endpoint (POST).
 */
export async function receiveMetaWebhookHandler(
  request: FastifyRequest<{ Params: ProjectParams; Body: Record<string, unknown> }>,
  reply: FastifyReply
) {
  const conn = await prisma.connection.findUnique({ where: { projectId: request.params.projectId } });
  if (!conn || conn.provider !== "META_CLOUD") {
    return reply.status(404).send({ success: false, error: "Meta Cloud connection not configured." });
  }

  const metaCreds = connectionService.getDecryptedMetaConfig(conn);
  if (metaCreds?.appSecret) {
    const signature = request.headers["x-hub-signature-256"];
    const rawBody = JSON.stringify(request.body || {});
    const expected = signMetaHubSignature(metaCreds.appSecret, rawBody);
    if (typeof signature !== "string" || !safeEqual(signature, expected)) {
      return reply.status(401).send({ success: false, error: "Invalid Meta webhook signature." });
    }
  }

  const { inboundMessages, statusUpdates } = metaCloudAdapter.parseWebhookPayload(request.body || {});
  for (const inbound of inboundMessages) {
    await messagingService.handleProviderInbound(conn, inbound);
  }
  for (const upd of statusUpdates) {
    await messagingService.handleProviderStatusUpdate(conn, upd);
  }

  return reply.status(200).send({ success: true });
}
