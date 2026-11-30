import { FastifyRequest, FastifyReply } from "fastify";
import { formatDashboardError } from "../../utils/errors.js";
import {
  credentialsService,
  DEFAULT_CREDENTIAL_SCOPES,
} from "../../services/credentials/credentials.service.js";
import { eventBus } from "../../services/events/eventBus.service.js";
import { connectionService } from "../../services/connection/connection.service.js";

interface ProjectParams {
  projectId: string;
}

interface CredentialParams extends ProjectParams {
  credentialId: string;
}

interface CreateCredentialBody {
  name?: string;
  scopes?: string[];
  expiresInDays?: number | null;
}

export async function listCredentialsHandler(
  request: FastifyRequest<{ Params: ProjectParams }>,
  reply: FastifyReply
) {
  try {
    const [credentials, connection] = await Promise.all([
      credentialsService.listByProject(request.params.projectId),
      connectionService.ensureConnection(request.params.projectId),
    ]);

    return reply.status(200).send({
      success: true,
      data: {
        phoneNumberId: connection.phoneNumberId,
        externalPhoneNumberId: connection.externalPhoneNumberId,
        availableScopes: DEFAULT_CREDENTIAL_SCOPES,
        credentials,
      },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function createCredentialHandler(
  request: FastifyRequest<{ Params: ProjectParams; Body: CreateCredentialBody }>,
  reply: FastifyReply
) {
  try {
    const body = request.body || {};
    const { credential, rawKey } = await credentialsService.createCredential({
      projectId: request.params.projectId,
      name: body.name || "",
      scopes: body.scopes,
      expiresInDays: body.expiresInDays,
    });

    await eventBus.emitDomainEvent({
      projectId: request.params.projectId,
      eventType: "credential.created",
      aggregateType: "credential",
      aggregateId: credential.id,
      dispatchWebhook: false,
      payload: {
        credentialId: credential.id,
        name: credential.name,
        keyPrefix: credential.keyPrefix,
        scopes: credential.scopes,
      },
    });

    return reply.status(201).send({
      success: true,
      message: "API key generated. Copy it now — it will not be shown again.",
      data: {
        credential,
        apiKey: rawKey,
      },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function rotateCredentialHandler(
  request: FastifyRequest<{ Params: CredentialParams }>,
  reply: FastifyReply
) {
  try {
    const { credential, rawKey } = await credentialsService.rotateCredential(
      request.params.projectId,
      request.params.credentialId
    );

    await eventBus.emitDomainEvent({
      projectId: request.params.projectId,
      eventType: "credential.rotated",
      aggregateType: "credential",
      aggregateId: credential.id,
      dispatchWebhook: false,
      payload: {
        credentialId: credential.id,
        rotatedFromId: credential.rotatedFromId,
        keyPrefix: credential.keyPrefix,
      },
    });

    return reply.status(200).send({
      success: true,
      message: "API key rotated. Copy your new secret immediately.",
      data: {
        credential,
        apiKey: rawKey,
      },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function revokeCredentialHandler(
  request: FastifyRequest<{ Params: CredentialParams }>,
  reply: FastifyReply
) {
  try {
    const credential = await credentialsService.revokeCredential(
      request.params.projectId,
      request.params.credentialId
    );

    await eventBus.emitDomainEvent({
      projectId: request.params.projectId,
      eventType: "credential.revoked",
      aggregateType: "credential",
      aggregateId: credential.id,
      dispatchWebhook: false,
      payload: {
        credentialId: credential.id,
        keyPrefix: credential.keyPrefix,
      },
    });

    return reply.status(200).send({
      success: true,
      message: "API credential revoked.",
      data: { credential },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}
