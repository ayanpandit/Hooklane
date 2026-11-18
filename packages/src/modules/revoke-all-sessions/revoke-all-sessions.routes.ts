import { FastifyInstance } from "fastify";
import { revokeAllSessionsHandler } from "./revoke-all-sessions.controller.js";
import { authenticate } from "../../middleware/auth.js";

export async function revokeAllSessionsRoutes(fastify: FastifyInstance) {
  fastify.post("/revoke-all-sessions", { preHandler: [authenticate] }, revokeAllSessionsHandler);
}
