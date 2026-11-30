import { FastifyRequest, FastifyReply } from "fastify";
import { AppError, formatDashboardError } from "../../utils/errors.js";
import { messagingService, SendMessageCommand } from "../../services/messaging/messaging.service.js";
import { connectionService } from "../../services/connection/connection.service.js";
import { loggingService } from "../../services/logs/logging.service.js";

interface ProjectParams {
  projectId: string;
}

interface MediaParams extends ProjectParams {
  mediaId: string;
}

interface ContactParams extends ProjectParams {
  contactId: string;
}

interface SandboxSendBody {
  to?: string;
  type?: SendMessageCommand["type"];
  text?: { body: string; preview_url?: boolean };
  image?: { id?: string; link?: string; caption?: string };
  document?: { id?: string; link?: string; caption?: string; filename?: string };
  audio?: { id?: string; link?: string };
  video?: { id?: string; link?: string; caption?: string };
  interactive?: Record<string, unknown>;
  template?: Record<string, unknown>;
  idempotencyKey?: string;
}

export async function listMessagesHandler(
  request: FastifyRequest<{
    Params: ProjectParams;
    Querystring: { page?: string; limit?: string; direction?: string; status?: string; contact?: string };
  }>,
  reply: FastifyReply
) {
  try {
    const q = request.query || {};
    const result = await messagingService.listMessages(request.params.projectId, {
      page: q.page ? Number(q.page) : undefined,
      limit: q.limit ? Number(q.limit) : undefined,
      direction: q.direction,
      status: q.status,
      contact: q.contact,
    });

    return reply.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function sandboxSendHandler(
  request: FastifyRequest<{ Params: ProjectParams; Body: SandboxSendBody }>,
  reply: FastifyReply
) {
  const startedAt = Date.now();
  const projectId = request.params.projectId;
  const body = request.body || {};

  try {
    if (!body.to) {
      throw new AppError("Recipient phone number ('to') is required.", 400, "MISSING_RECIPIENT");
    }
    const type = (body.type || "text") as SendMessageCommand["type"];

    const result = await messagingService.sendMessage({
      projectId,
      source: "SANDBOX",
      to: body.to,
      type,
      text: body.text,
      image: body.image,
      document: body.document,
      audio: body.audio,
      video: body.video,
      interactive: body.interactive,
      template: body.template,
      idempotencyKey: body.idempotencyKey,
    });

    const latencyMs = Date.now() - startedAt;

    await loggingService.recordApiLog({
      requestId: request.id,
      projectId,
      method: "POST",
      endpoint: `/api/projects/${projectId}/sandbox/send`,
      statusCode: 200,
      latencyMs,
      safeMetadata: {
        source: "SANDBOX",
        type,
        messageId: result.message.id,
        status: result.message.status,
      },
      ipAddress: request.ip,
      userAgent: request.headers["user-agent"],
    });

    return reply.status(200).send({
      success: true,
      data: {
        message: result.message,
        latencyMs,
        compatResponse: {
          messaging_product: "whatsapp",
          contacts: [{ input: body.to, wa_id: result.waId }],
          messages: [{ id: result.message.providerMessageId || result.message.id }],
        },
      },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    const latencyMs = Date.now() - startedAt;

    await loggingService.recordApiLog({
      requestId: request.id,
      projectId,
      method: "POST",
      endpoint: `/api/projects/${projectId}/sandbox/send`,
      statusCode: formatted.statusCode,
      latencyMs,
      errorCode: formatted.body.code,
      safeMetadata: { source: "SANDBOX", error: formatted.body.error },
      ipAddress: request.ip,
      userAgent: request.headers["user-agent"],
    });

    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function uploadDashboardMediaHandler(
  request: FastifyRequest<{ Params: ProjectParams }>,
  reply: FastifyReply
) {
  try {
    const file = await request.file();
    if (!file) {
      throw new AppError("Multipart file field is required.", 400, "MISSING_FILE");
    }
    const buffer = await file.toBuffer();
    const asset = await messagingService.uploadMediaAsset({
      projectId: request.params.projectId,
      buffer,
      mimeType: file.mimetype,
      fileName: file.filename,
      direction: "OUTBOUND",
    });

    return reply.status(201).send({
      success: true,
      data: {
        media: {
          id: asset.id,
          mimeType: asset.mimeType,
          fileName: asset.fileName,
          sizeBytes: asset.sizeBytes,
          sha256: asset.sha256,
          createdAt: asset.createdAt,
        },
      },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function downloadDashboardMediaHandler(
  request: FastifyRequest<{ Params: MediaParams }>,
  reply: FastifyReply
) {
  try {
    const { asset, buffer } = await messagingService.getMediaAsset(
      request.params.projectId,
      request.params.mediaId
    );
    reply.header("Content-Type", asset.mimeType);
    if (asset.fileName) {
      reply.header("Content-Disposition", `inline; filename="${asset.fileName.replace(/"/g, "")}"`);
    }
    return reply.status(200).send(buffer);
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function listContactsHandler(
  request: FastifyRequest<{ Params: ProjectParams }>,
  reply: FastifyReply
) {
  try {
    const [contacts, conn] = await Promise.all([
      messagingService.listContacts(request.params.projectId),
      connectionService.ensureConnection(request.params.projectId),
    ]);
    return reply.status(200).send({
      success: true,
      data: {
        contacts,
        capabilities: connectionService.getCapabilitiesForConnection(conn),
      },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function updateContactOptOutHandler(
  request: FastifyRequest<{ Params: ContactParams; Body: { optedOut?: boolean } }>,
  reply: FastifyReply
) {
  try {
    if (typeof request.body?.optedOut !== "boolean") {
      throw new AppError("optedOut boolean is required.", 400, "INVALID_PAYLOAD");
    }
    const contact = await messagingService.updateContactOptOut(
      request.params.projectId,
      request.params.contactId,
      request.body.optedOut
    );
    return reply.status(200).send({
      success: true,
      data: { contact },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}
