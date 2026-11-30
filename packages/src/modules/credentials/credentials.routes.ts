import { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/auth.js";
import { requireProjectOwnership } from "../../middleware/projectAuth.js";
import {
  createCredentialHandler,
  listCredentialsHandler,
  revokeCredentialHandler,
  rotateCredentialHandler,
} from "./credentials.controller.js";

export async function credentialsRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);
  fastify.addHook("preHandler", requireProjectOwnership);

  fastify.get("/:projectId/credentials", listCredentialsHandler);
  fastify.post("/:projectId/credentials", createCredentialHandler);
  fastify.post("/:projectId/credentials/:credentialId/rotate", rotateCredentialHandler);
  fastify.post("/:projectId/credentials/:credentialId/revoke", revokeCredentialHandler);
}
