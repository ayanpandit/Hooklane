import { FastifyRequest, FastifyReply } from "fastify";
import { verifySessionToken } from "../utils/token.js";
import { prisma } from "../config/prisma.js";

declare module "fastify" {
  interface FastifyRequest {
    user?: {
      id: string;
      email: string;
      name: string;
      isEmailVerified: boolean;
    };
    sessionId?: string;
  }
}

export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  let token: string | undefined;

  const authHeader = request.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.substring(7).trim();
  } else if (request.cookies?.session_token) {
    token = request.cookies.session_token.trim();
  }

  if (!token) {
    return reply.status(401).send({
      success: false,
      error: "Authentication required. Please sign in.",
    });
  }

  const payload = verifySessionToken(token);
  if (!payload) {
    return reply.status(401).send({
      success: false,
      error: "Invalid or expired session token.",
    });
  }

  const session = await prisma.session.findUnique({
    where: { id: payload.sessionId },
    include: { user: true },
  });

  if (!session || session.revoked || session.expiresAt < new Date()) {
    return reply.status(401).send({
      success: false,
      error: "Session has expired or was revoked. Please log in again.",
    });
  }

  request.user = {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    isEmailVerified: session.user.isEmailVerified,
  };
  request.sessionId = session.id;
}
