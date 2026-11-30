import { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/auth.js";
import { requireProjectOwnership } from "../../middleware/projectAuth.js";
import { listApiLogsHandler, listEventLogsHandler } from "./logs.controller.js";

export async function logsRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);
  fastify.addHook("preHandler", requireProjectOwnership);

  fastify.get("/:projectId/logs/api", listApiLogsHandler);
  fastify.get("/:projectId/logs/events", listEventLogsHandler);
}
