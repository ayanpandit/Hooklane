import { FastifyRequest, FastifyReply } from "fastify";
import crypto from "node:crypto";
import { AppError, formatMetaCompatError } from "../../utils/errors.js";
import { maskPhoneNumber, normalizePhoneNumber } from "../../utils/crypto.js";
import { loggingService } from "../../services/logs/logging.service.js";
import { messagingService } from "../../services/messaging/messaging.service.js";
import { simulatorService, WhatsAppCompatSendPayload } from "../../services/simulator/simulator.service.js";

interface PhoneParams {
  phoneNumberId: string;
}

interface MessageLookupParams extends PhoneParams {
  messageId: string;
}

interface MediaIdParams {
  mediaId: string;
}

export async function getPhoneProfileHandler(
  request: FastifyRequest<{ Params: PhoneParams }>,
  reply: FastifyReply
) {
  const startedAt = Date.now();
  const traceId = `hl_tr_${crypto.randomBytes(6).toString("hex")}`;
  const cred = request.apiCredential!;

  try {
    const profile = await simulatorService.getPhoneProfile(
      cred.projectId,
      request.params.phoneNumberId
    );
    await loggingService.recordApiLog({
      requestId: traceId,
      projectId: cred.projectId,
      credentialId: cred.id,
      method: "GET",
      endpoint: `/v1/${request.params.phoneNumberId}`,
      statusCode: 200,
      latencyMs: Date.now() - startedAt,
      safeMetadata: { provider: profile.provider, status: profile.connection_status },
      ipAddress: request.ip,
      userAgent: request.headers["user-agent"],
    });
    return reply.status(200).send(profile);
  } catch (err) {
    const formatted = formatMetaCompatError(err, traceId);
    await loggingService.recordApiLog({
      requestId: traceId,
      projectId: cred.projectId,
      credentialId: cred.id,
      method: "GET",
      endpoint: `/v1/${request.params.phoneNumberId}`,
      statusCode: formatted.statusCode,
      latencyMs: Date.now() - startedAt,
      errorCode: formatted.body.error.hooklane_code,
      safeMetadata: { error: formatted.body.error.message },
      ipAddress: request.ip,
      userAgent: request.headers["user-agent"],
    });
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function sendCompatMessageHandler(
  request: FastifyRequest<{ Params: PhoneParams; Body: WhatsAppCompatSendPayload }>,
  reply: FastifyReply
) {
  const startedAt = Date.now();
  const traceId = `hl_tr_${crypto.randomBytes(6).toString("hex")}`;
  const cred = request.apiCredential!;
  const headerSource = request.headers["x-hooklane-source"];
  const source = headerSource === "playground" ? "PLAYGROUND" : "API";
  const rawIdempotency = request.headers["idempotency-key"];
  const idempotencyKey = typeof rawIdempotency === "string" ? rawIdempotency : undefined;

  try {
    const result = await simulatorService.sendCompatMessage({
      projectId: cred.projectId,
      phoneNumberIdParam: request.params.phoneNumberId,
      body: request.body || {},
      idempotencyKey,
      source,
    });

    const cleanTo = normalizePhoneNumber(request.body?.to || "");
    await loggingService.recordApiLog({
      requestId: traceId,
      projectId: cred.projectId,
      credentialId: cred.id,
      method: "POST",
      endpoint: `/v1/${request.params.phoneNumberId}/messages`,
      statusCode: result.statusCode,
      latencyMs: Date.now() - startedAt,
      safeMetadata: {
        source,
        type: request.body?.type || "text",
        toMasked: cleanTo ? maskPhoneNumber(cleanTo) : undefined,
        messageId: result.messageId,
        idempotentReplay: result.idempotentReplay,
      },
      ipAddress: request.ip,
      userAgent: request.headers["user-agent"],
    });

    reply.header("X-Hooklane-Trace-Id", traceId);
    return reply.status(result.statusCode).send(result.response);
  } catch (err) {
    const formatted = formatMetaCompatError(err, traceId);
    await loggingService.recordApiLog({
      requestId: traceId,
      projectId: cred.projectId,
      credentialId: cred.id,
      method: "POST",
      endpoint: `/v1/${request.params.phoneNumberId}/messages`,
      statusCode: formatted.statusCode,
      latencyMs: Date.now() - startedAt,
      errorCode: formatted.body.error.hooklane_code,
      safeMetadata: {
        source,
        type: request.body?.type || "text",
        error: formatted.body.error.message,
      },
      ipAddress: request.ip,
      userAgent: request.headers["user-agent"],
    });
    reply.header("X-Hooklane-Trace-Id", traceId);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function getCompatMessageStatusHandler(
  request: FastifyRequest<{ Params: MessageLookupParams }>,
  reply: FastifyReply
) {
  const traceId = `hl_tr_${crypto.randomBytes(6).toString("hex")}`;
  const cred = request.apiCredential!;
  try {
    const msg = await simulatorService.getMessageStatus(
      cred.projectId,
      request.params.phoneNumberId,
      request.params.messageId
    );
    return reply.status(200).send(msg);
  } catch (err) {
    const formatted = formatMetaCompatError(err, traceId);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function uploadCompatMediaHandler(
  request: FastifyRequest<{ Params: PhoneParams }>,
  reply: FastifyReply
) {
  const startedAt = Date.now();
  const traceId = `hl_tr_${crypto.randomBytes(6).toString("hex")}`;
  const cred = request.apiCredential!;

  try {
    await simulatorService.resolveAndAuthorizePhoneNumberId(
      cred.projectId,
      request.params.phoneNumberId
    );

    const file = await request.file();
    if (!file) {
      throw new AppError("Multipart 'file' field is required.", 400, "MISSING_FILE");
    }
    const buffer = await file.toBuffer();
    const asset = await messagingService.uploadMediaAsset({
      projectId: cred.projectId,
      buffer,
      mimeType: file.mimetype,
      fileName: file.filename,
      direction: "OUTBOUND",
    });

    await loggingService.recordApiLog({
      requestId: traceId,
      projectId: cred.projectId,
      credentialId: cred.id,
      method: "POST",
      endpoint: `/v1/${request.params.phoneNumberId}/media`,
      statusCode: 200,
      latencyMs: Date.now() - startedAt,
      safeMetadata: { mediaId: asset.id, mimeType: asset.mimeType, sizeBytes: asset.sizeBytes },
      ipAddress: request.ip,
      userAgent: request.headers["user-agent"],
    });

    return reply.status(200).send({ id: asset.id });
  } catch (err) {
    const formatted = formatMetaCompatError(err, traceId);
    await loggingService.recordApiLog({
      requestId: traceId,
      projectId: cred.projectId,
      credentialId: cred.id,
      method: "POST",
      endpoint: `/v1/${request.params.phoneNumberId}/media`,
      statusCode: formatted.statusCode,
      latencyMs: Date.now() - startedAt,
      errorCode: formatted.body.error.hooklane_code,
      safeMetadata: { error: formatted.body.error.message },
      ipAddress: request.ip,
      userAgent: request.headers["user-agent"],
    });
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function getCompatMediaHandler(
  request: FastifyRequest<{ Params: MediaIdParams }>,
  reply: FastifyReply
) {
  const traceId = `hl_tr_${crypto.randomBytes(6).toString("hex")}`;
  const cred = request.apiCredential!;

  try {
    const { asset, buffer } = await messagingService.getMediaAsset(
      cred.projectId,
      request.params.mediaId
    );
    reply.header("Content-Type", asset.mimeType);
    reply.header("X-Hooklane-Media-Sha256", asset.sha256);
    if (asset.fileName) {
      reply.header("Content-Disposition", `inline; filename="${asset.fileName.replace(/"/g, "")}"`);
    }
    return reply.status(200).send(buffer);
  } catch (err) {
    const formatted = formatMetaCompatError(err, traceId);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}
