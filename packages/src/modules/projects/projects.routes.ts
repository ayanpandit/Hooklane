import { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/auth.js";
import {
  listProjectsHandler,
  getProjectHandler,
  createProjectHandler,
  updateProjectHandler,
  deleteProjectHandler,
} from "./projects.controller.js";

export async function projectsRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);

  fastify.get("/", listProjectsHandler);
  fastify.get("/:id", getProjectHandler);
  fastify.post("/", createProjectHandler);
  fastify.patch("/:id", updateProjectHandler);
  fastify.delete("/:id", deleteProjectHandler);
}
