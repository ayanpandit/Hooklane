import { FastifyRequest, FastifyReply } from "fastify";
import { formatDashboardError } from "../../utils/errors.js";
import { WEBHOOK_SUBSCRIBABLE_EVENTS } from "../../services/events/eventBus.service.js";
import { webhookService } from "../../services/webhooks/webhook.service.js";

interface ProjectParams {
  projectId: string;
}

interface WebhookParams extends ProjectParams {
  webhookId: string;
}

interface DeliveryParams extends ProjectParams {
  deliveryId: string;
}

export async function listWebhooksHandler(
  request: FastifyRequest<{ Params: ProjectParams }>,
  reply: FastifyReply
) {
  try {
    const webhooks = await webhookService.listWebhooks(request.params.projectId);
    return reply.status(200).send({
      success: true,
      data: {
        webhooks,
        supportedEvents: WEBHOOK_SUBSCRIBABLE_EVENTS,
      },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function createWebhookHandler(
  request: FastifyRequest<{
    Params: ProjectParams;
    Body: { url?: string; description?: string; events?: string[] };
  }>,
  reply: FastifyReply
) {
  try {
    const body = request.body || {};
    const { webhook, rawSecret } = await webhookService.createWebhook({
      projectId: request.params.projectId,
      url: body.url || "",
      description: body.description,
      events: body.events,
    });
    return reply.status(201).send({
      success: true,
      message: "Webhook registered. Store your signing secret securely — it will only be shown once.",
      data: {
        webhook,
        signingSecret: rawSecret,
      },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function updateWebhookHandler(
  request: FastifyRequest<{
    Params: WebhookParams;
    Body: { url?: string; description?: string; events?: string[]; isActive?: boolean };
  }>,
  reply: FastifyReply
) {
  try {
    const webhook = await webhookService.updateWebhook(
      request.params.projectId,
      request.params.webhookId,
      request.body || {}
    );
    return reply.status(200).send({
      success: true,
      data: { webhook },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function rotateWebhookSecretHandler(
  request: FastifyRequest<{ Params: WebhookParams }>,
  reply: FastifyReply
) {
  try {
    const { webhook, rawSecret } = await webhookService.rotateSecret(
      request.params.projectId,
      request.params.webhookId
    );
    return reply.status(200).send({
      success: true,
      message: "Webhook signing secret rotated.",
      data: {
        webhook,
        signingSecret: rawSecret,
      },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function deleteWebhookHandler(
  request: FastifyRequest<{ Params: WebhookParams }>,
  reply: FastifyReply
) {
  try {
    await webhookService.deleteWebhook(request.params.projectId, request.params.webhookId);
    return reply.status(200).send({
      success: true,
      message: "Webhook deleted.",
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function testWebhookHandler(
  request: FastifyRequest<{ Params: WebhookParams }>,
  reply: FastifyReply
) {
  try {
    const delivery = await webhookService.sendTestWebhook(
      request.params.projectId,
      request.params.webhookId
    );
    return reply.status(200).send({
      success: true,
      data: { delivery },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function listDeliveriesHandler(
  request: FastifyRequest<{
    Params: ProjectParams;
    Querystring: { page?: string; limit?: string; status?: string; webhookId?: string };
  }>,
  reply: FastifyReply
) {
  try {
    const q = request.query || {};
    const result = await webhookService.listDeliveries(request.params.projectId, {
      page: q.page ? Number(q.page) : undefined,
      limit: q.limit ? Number(q.limit) : undefined,
      status: q.status,
      webhookId: q.webhookId,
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

export async function replayDeliveryHandler(
  request: FastifyRequest<{ Params: DeliveryParams }>,
  reply: FastifyReply
) {
  try {
    const delivery = await webhookService.replayDelivery(
      request.params.projectId,
      request.params.deliveryId
    );
    return reply.status(200).send({
      success: true,
      message: "Webhook delivery replayed.",
      data: { delivery },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}
