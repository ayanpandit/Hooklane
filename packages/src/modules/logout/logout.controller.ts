import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../../config/prisma.js";
import { verifySessionToken } from "../../utils/token.js";
import { COOKIE_NAME, COOKIE_OPTIONS } from "../../utils/cookie.js";

export async function logoutHandler(request: FastifyRequest, reply: FastifyReply) {
  let token: string | undefined;

  const authHeader = request.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.substring(7);
  } else if (request.cookies?.[COOKIE_NAME]) {
    token = request.cookies[COOKIE_NAME];
  }

  // Revoke session in DB if token exists
  if (token) {
    const payload = verifySessionToken(token);
    if (payload?.sessionId) {
      await prisma.session.update({
        where: { id: payload.sessionId },
        data: { revoked: true },
      }).catch(() => null);
    }
  }

  // Explicitly clear the cookie with matching attributes
  reply.clearCookie(COOKIE_NAME, COOKIE_OPTIONS);

  return reply.status(200).send({
    success: true,
    message: "Logged out successfully.",
  });
}
