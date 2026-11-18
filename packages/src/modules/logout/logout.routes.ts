import { FastifyInstance } from "fastify";
import { logoutHandler } from "./logout.controller.js";

export async function logoutRoutes(fastify: FastifyInstance) {
  fastify.post("/logout", logoutHandler);
}
