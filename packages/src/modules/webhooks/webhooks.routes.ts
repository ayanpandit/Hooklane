import { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/auth.js";
import { requireProjectOwnership } from "../../middleware/projectAuth.js";
import {
  createWebhookHandler,
  deleteWebhookHandler,
  listDeliveriesHandler,
  listWebhooksHandler,
  replayDeliveryHandler,
  rotateWebhookSecretHandler,
  testWebhookHandler,
  updateWebhookHandler,
} from "./webhooks.controller.js";

export async function webhooksRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);
  fastify.addHook("preHandler", requireProjectOwnership);

  fastify.get("/:projectId/webhooks", listWebhooksHandler);
  fastify.post("/:projectId/webhooks", createWebhookHandler);
  fastify.patch("/:projectId/webhooks/:webhookId", updateWebhookHandler);
  fastify.delete("/:projectId/webhooks/:webhookId", deleteWebhookHandler);
  fastify.post("/:projectId/webhooks/:webhookId/rotate-secret", rotateWebhookSecretHandler);
  fastify.post("/:projectId/webhooks/:webhookId/test", testWebhookHandler);

  fastify.get("/:projectId/webhooks/deliveries", listDeliveriesHandler);
  fastify.post("/:projectId/webhooks/deliveries/:deliveryId/replay", replayDeliveryHandler);
}
