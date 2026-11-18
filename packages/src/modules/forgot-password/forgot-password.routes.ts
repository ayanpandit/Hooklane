import { FastifyInstance } from "fastify";
import { forgotPasswordHandler } from "./forgot-password.controller.js";

export async function forgotPasswordRoutes(fastify: FastifyInstance) {
  fastify.post("/forgot-password", forgotPasswordHandler);
}
