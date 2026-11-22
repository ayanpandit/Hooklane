import { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/auth.js";
import {
  listProjectsHandler,
  createProjectHandler,
  deleteProjectHandler,
} from "./projects.controller.js";

export async function projectsRoutes(fastify: FastifyInstance) {
  // All project routes require authentication
  fastify.addHook("preHandler", authenticate);

  fastify.get("/", listProjectsHandler);
  fastify.post("/", createProjectHandler);
  fastify.delete("/:id", deleteProjectHandler);
}
