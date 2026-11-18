import { FastifyInstance } from "fastify";
import { signupHandler } from "./signup.controller.js";

export async function signupRoutes(fastify: FastifyInstance) {
  fastify.post("/signup", signupHandler);
}
