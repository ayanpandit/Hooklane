import { FastifyInstance } from "fastify";
import { loginHandler } from "./login.controller.js";

export async function loginRoutes(fastify: FastifyInstance) {
  fastify.post("/login", loginHandler);
}
