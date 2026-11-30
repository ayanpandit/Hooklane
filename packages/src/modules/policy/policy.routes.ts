import { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/auth.js";
import { requireProjectOwnership } from "../../middleware/projectAuth.js";
import { getPolicyHandler, updatePolicyHandler } from "./policy.controller.js";

export async function policyRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);
  fastify.addHook("preHandler", requireProjectOwnership);

  fastify.get("/:projectId/policy", getPolicyHandler);
  fastify.put("/:projectId/policy", updatePolicyHandler);
}
