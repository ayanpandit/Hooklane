import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../../config/prisma.js";
import { connectionService } from "../../services/connection/connection.service.js";
import { policyService } from "../../services/policy/policy.service.js";
import { mediaStorage } from "../../infrastructure/storage.js";

interface ProjectBody {
  name?: string;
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
      createdAt: true,
      updatedAt: true,
      connection: {
        select: {
          phoneNumberId: true,
          provider: true,
          status: true,
          phoneNumber: true,
        },
      },
    },
  });

  return reply.status(200).send({ success: true, data: { projects } });
}

// GET /api/projects/:id — get a single owned project
export async function getProjectHandler(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const { id } = request.params;
  const project = await prisma.project.findUnique({
    where: { id },
    select: {
      id: true,
      userId: true,
      name: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!project) {
    return reply.status(404).send({ success: false, error: "Project not found." });
  }
  if (project.userId !== request.user!.id) {
    return reply.status(403).send({ success: false, error: "Access denied." });
  }

  return reply.status(200).send({
    success: true,
    data: {
      project: {
        id: project.id,
        name: project.name,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
      },
    },
  });
}

// POST /api/projects — create a new project and provision connection + policy defaults
export async function createProjectHandler(
  request: FastifyRequest<{ Body: ProjectBody }>,
  reply: FastifyReply
) {
  const { name } = request.body ?? {};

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
    },
    select: {
      id: true,
      name: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  await Promise.all([
    connectionService.ensureConnection(project.id),
    policyService.ensurePolicy(project.id),
  ]);

  return reply.status(201).send({ success: true, data: { project } });
}

// PATCH /api/projects/:id — rename owned project
export async function updateProjectHandler(
  request: FastifyRequest<{ Params: { id: string }; Body: ProjectBody }>,
  reply: FastifyReply
) {
  const { id } = request.params;
  const { name } = request.body ?? {};

  if (!name || typeof name !== "string" || name.trim().length === 0) {
    return reply.status(400).send({ success: false, error: "Project name is required." });
  }

  const trimmedName = name.trim();
  if (trimmedName.length > 100) {
    return reply.status(400).send({
      success: false,
      error: "Project name must be 100 characters or fewer.",
    });
  }

  const existing = await prisma.project.findUnique({
    where: { id },
    select: { userId: true },
  });

  if (!existing) {
    return reply.status(404).send({ success: false, error: "Project not found." });
  }
  if (existing.userId !== request.user!.id) {
    return reply.status(403).send({ success: false, error: "Access denied." });
  }

  const project = await prisma.project.update({
    where: { id },
    data: { name: trimmedName },
    select: {
      id: true,
      name: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return reply.status(200).send({ success: true, data: { project } });
}

// DELETE /api/projects/:id — close active sockets, remove media files, hard delete DB cascade
export async function deleteProjectHandler(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const { id } = request.params;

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

  // Stop any live socket and purge stored media assets before cascading DB deletion
  await connectionService.teardownProject(id);
  await mediaStorage.deleteProjectObjects(id);
  await prisma.project.delete({ where: { id } });

  return reply.status(200).send({
    success: true,
    message: "Project deleted successfully.",
  });
}
