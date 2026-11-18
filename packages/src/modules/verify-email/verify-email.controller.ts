import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../../config/prisma.js";
import { hashToken } from "../../utils/token.js";

interface VerifyEmailBody {
  token?: string;
}

interface VerifyEmailQuery {
  token?: string;
}

export async function verifyEmailHandler(
  request: FastifyRequest<{ Body: VerifyEmailBody; Querystring: VerifyEmailQuery }>,
  reply: FastifyReply
) {
  const token = request.body?.token || request.query?.token;

  if (!token) {
    return reply.status(400).send({
      success: false,
      error: "Verification token is required.",
    });
  }

  const hashedToken = hashToken(token);

  // Check both hashed token and raw token for compatibility
  let record = await prisma.verificationToken.findUnique({
    where: { token: hashedToken },
  });

  if (!record) {
    record = await prisma.verificationToken.findUnique({
      where: { token },
    });
  }

  if (!record) {
    return reply.status(400).send({
      success: false,
      error: "Invalid or expired verification token.",
    });
  }

  if (record.expiresAt < new Date()) {
    await prisma.verificationToken.delete({ where: { id: record.id } });
    return reply.status(400).send({
      success: false,
      error: "Verification token has expired. Please request a new one.",
    });
  }

  await prisma.user.update({
    where: { id: record.userId },
    data: { isEmailVerified: true },
  });

  await prisma.verificationToken.delete({
    where: { id: record.id },
  });

  return reply.status(200).send({
    success: true,
    message: "Email verified successfully. You can now log in.",
  });
}
