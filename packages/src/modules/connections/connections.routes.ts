import { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/auth.js";
import { requireProjectOwnership } from "../../middleware/projectAuth.js";
import {
  connectWhatsAppHandler,
  disconnectWhatsAppHandler,
  getConnectionHandler,
  receiveMetaWebhookHandler,
  streamConnectionEventsHandler,
  verifyMetaWebhookHandler,
} from "./connections.controller.js";

export async function connectionsRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);
  fastify.addHook("preHandler", requireProjectOwnership);

  fastify.get("/:projectId/connection", getConnectionHandler);
  fastify.post("/:projectId/connection/connect", connectWhatsAppHandler);
  fastify.post("/:projectId/connection/disconnect", disconnectWhatsAppHandler);
  fastify.get("/:projectId/connection/events", streamConnectionEventsHandler);
}

export async function metaProviderWebhookRoutes(fastify: FastifyInstance) {
  fastify.get("/meta/webhook/:projectId", verifyMetaWebhookHandler);
  fastify.post("/meta/webhook/:projectId", receiveMetaWebhookHandler);
}
