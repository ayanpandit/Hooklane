import { FastifyInstance } from "fastify";
import { resetPasswordHandler } from "./reset-password.controller.js";

export async function resetPasswordRoutes(fastify: FastifyInstance) {
  fastify.post("/reset-password", resetPasswordHandler);
}
