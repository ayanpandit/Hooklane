import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../../config/prisma.js";

interface CreateProjectBody {
  name?: string;
  description?: string;
}

// GET /api/projects — list all projects for the authenticated user
export async function listProjectsHandler(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const projects = await prisma.project.findMany({
    where: { userId: request.user!.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      description: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return reply.status(200).send({ success: true, data: { projects } });
}

// POST /api/projects — create a new project
export async function createProjectHandler(
  request: FastifyRequest<{ Body: CreateProjectBody }>,
  reply: FastifyReply
) {
  const { name, description } = request.body ?? {};

  if (!name || typeof name !== "string" || name.trim().length === 0) {
    return reply.status(400).send({
      success: false,
      error: "Project name is required.",
    });
  }

  const trimmedName = name.trim();
  if (trimmedName.length > 100) {
    return reply.status(400).send({
      success: false,
      error: "Project name must be 100 characters or fewer.",
    });
  }

  const project = await prisma.project.create({
    data: {
      userId: request.user!.id,
      name: trimmedName,
      description: description?.trim() ?? null,
    },
    select: {
      id: true,
      name: true,
      description: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return reply.status(201).send({ success: true, data: { project } });
}

// DELETE /api/projects/:id — hard delete project and all related data (cascade)
export async function deleteProjectHandler(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const { id } = request.params;

  // Verify the project belongs to the authenticated user before deleting
  const project = await prisma.project.findUnique({
    where: { id },
    select: { userId: true },
  });

  if (!project) {
    return reply.status(404).send({
      success: false,
      error: "Project not found.",
    });
  }

  if (project.userId !== request.user!.id) {
    return reply.status(403).send({
      success: false,
      error: "You do not have permission to delete this project.",
    });
  }

  await prisma.project.delete({ where: { id } });

  return reply.status(200).send({
    success: true,
    message: "Project deleted successfully.",
  });
}
