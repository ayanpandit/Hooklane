import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../config/prisma.js";

declare module "fastify" {
  interface FastifyRequest {
    project?: {
      id: string;
      userId: string;
      name: string;
    };
  }
}

/**
 * Enforces strict project-level tenant isolation on authenticated dashboard routes.
 * Verifies the project specified by `:projectId` exists and belongs to `request.user`.
 */
export async function requireProjectOwnership(
  request: FastifyRequest<{ Params: { projectId: string } }>,
  reply: FastifyReply
) {
  const userId = request.user?.id;
  const projectId = request.params?.projectId;

  if (!userId) {
    return reply.status(401).send({
      success: false,
      error: "Authentication required.",
    });
  }

  if (!projectId || typeof projectId !== "string") {
    return reply.status(400).send({
      success: false,
      error: "Valid projectId parameter is required.",
    });
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, userId: true, name: true },
  });

  if (!project) {
    return reply.status(404).send({
      success: false,
      error: "Project not found.",
    });
  }

  if (project.userId !== userId) {
    return reply.status(403).send({
      success: false,
      error: "Access denied: project belongs to another user.",
    });
  }

  request.project = project;
}
