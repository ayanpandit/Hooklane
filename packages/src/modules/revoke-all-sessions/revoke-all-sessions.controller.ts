import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../../config/prisma.js";
import { COOKIE_NAME, COOKIE_OPTIONS } from "../../utils/cookie.js";

export async function revokeAllSessionsHandler(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user?.id;

  if (userId) {
    await prisma.session.updateMany({
      where: { userId, revoked: false },
      data: { revoked: true },
    });
  }

  reply.clearCookie(COOKIE_NAME, COOKIE_OPTIONS);

  return reply.status(200).send({
    success: true,
    message: "All sessions have been revoked. Please sign in again.",
  });
}
