import { FastifyInstance } from "fastify";
import { meHandler } from "./me.controller.js";
import { authenticate } from "../../middleware/auth.js";

export async function meRoutes(fastify: FastifyInstance) {
  fastify.get("/me", { preHandler: [authenticate] }, meHandler);
}
