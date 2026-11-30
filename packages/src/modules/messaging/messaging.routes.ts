import { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/auth.js";
import { requireProjectOwnership } from "../../middleware/projectAuth.js";
import {
  downloadDashboardMediaHandler,
  listContactsHandler,
  listMessagesHandler,
  sandboxSendHandler,
  updateContactOptOutHandler,
  uploadDashboardMediaHandler,
} from "./messaging.controller.js";

export async function messagingRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);
  fastify.addHook("preHandler", requireProjectOwnership);

  fastify.get("/:projectId/messages", listMessagesHandler);
  fastify.post("/:projectId/sandbox/send", sandboxSendHandler);
  fastify.post("/:projectId/media", uploadDashboardMediaHandler);
  fastify.get("/:projectId/media/:mediaId", downloadDashboardMediaHandler);
  fastify.get("/:projectId/contacts", listContactsHandler);
  fastify.patch("/:projectId/contacts/:contactId", updateContactOptOutHandler);
}
