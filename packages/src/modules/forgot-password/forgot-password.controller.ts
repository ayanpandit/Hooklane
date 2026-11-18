import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../../config/prisma.js";
import { generateSecureToken, hashToken } from "../../utils/token.js";
import { sendPasswordResetEmail } from "../../utils/email.js";
import { config } from "../../config/env.js";

interface ForgotPasswordBody {
  email?: string;
}

export async function forgotPasswordHandler(
  request: FastifyRequest<{ Body: ForgotPasswordBody }>,
  reply: FastifyReply
) {
  const { email } = request.body || {};

  if (!email) {
    return reply.status(400).send({
      success: false,
      error: "Email is required.",
    });
  }

  const normalizedEmail = email.toLowerCase().trim();
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  // Always return identical success message to prevent user enumeration
  if (!user) {
    return reply.status(200).send({
      success: true,
      message: "If that email exists in our system, a password reset link has been sent.",
    });
  }

  const rawToken = generateSecureToken();
  const hashedToken = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + config.passwordResetExpiryHours * 60 * 60 * 1000);

  // Invalidate any existing unused reset tokens for this user
  await prisma.passwordResetToken.updateMany({
    where: { userId: user.id, used: false },
    data: { used: true },
  });

  // Store hashed token for cryptographic defense
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      token: hashedToken,
      expiresAt,
    },
  });

  await sendPasswordResetEmail(user.email, user.name, rawToken);

  return reply.status(200).send({
    success: true,
    message: "If that email exists in our system, a password reset link has been sent.",
  });
}
