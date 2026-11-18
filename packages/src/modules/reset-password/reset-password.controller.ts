import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../../config/prisma.js";
import { hashPassword } from "../../utils/hash.js";
import { hashToken } from "../../utils/token.js";

interface ResetPasswordBody {
  token?: string;
  password?: string;
}

export async function resetPasswordHandler(
  request: FastifyRequest<{ Body: ResetPasswordBody }>,
  reply: FastifyReply
) {
  const { token, password } = request.body || {};

  if (!token || !password) {
    return reply.status(400).send({
      success: false,
      error: "Token and new password are required.",
    });
  }

  if (password.length < 8) {
    return reply.status(400).send({
      success: false,
      error: "Password must be at least 8 characters long.",
    });
  }

  if (password.length > 72) {
    return reply.status(400).send({
      success: false,
      error: "Password cannot exceed 72 characters.",
    });
  }

  const hashedToken = hashToken(token);

  let record = await prisma.passwordResetToken.findUnique({
    where: { token: hashedToken },
  });

  if (!record) {
    record = await prisma.passwordResetToken.findUnique({
      where: { token },
    });
  }

  if (!record || record.used || record.expiresAt < new Date()) {
    return reply.status(400).send({
      success: false,
      error: "Invalid or expired password reset token.",
    });
  }

  const passwordHash = await hashPassword(password);

  await prisma.user.update({
    where: { id: record.userId },
    data: { passwordHash },
  });

  await prisma.passwordResetToken.update({
    where: { id: record.id },
    data: { used: true },
  });

  // Revoke all existing sessions for security across all devices
  await prisma.session.updateMany({
    where: { userId: record.userId, revoked: false },
    data: { revoked: true },
  });

  return reply.status(200).send({
    success: true,
    message: "Password has been successfully updated. Please sign in with your new password.",
  });
}
