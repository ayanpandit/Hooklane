import { prisma } from "../../config/prisma.js";
import { hashPassword } from "../../utils/hash.js";
import { generateSecureToken, hashToken } from "../../utils/token.js";
import { sendVerificationEmail } from "../../utils/email.js";
import { config } from "../../config/env.js";
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
export async function signupHandler(request, reply) {
    const { email, password, name } = request.body || {};
    if (!email || !password || !name) {
        return reply.status(400).send({
            success: false,
            error: "Name, email, and password are required.",
        });
    }
    const normalizedEmail = email.toLowerCase().trim();
    if (!EMAIL_REGEX.test(normalizedEmail)) {
        return reply.status(400).send({
            success: false,
            error: "Please enter a valid email address.",
        });
    }
    if (password.length < 8) {
        return reply.status(400).send({
            success: false,
            error: "Password must be at least 8 characters long.",
        });
    }
    // Prevent Bcrypt CPU exhaustion attack
    if (password.length > 72) {
        return reply.status(400).send({
            success: false,
            error: "Password cannot exceed 72 characters.",
        });
    }
    const existingUser = await prisma.user.findUnique({
        where: { email: normalizedEmail },
    });
    if (existingUser) {
        return reply.status(409).send({
            success: false,
            error: "An account with this email already exists.",
        });
    }
    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({
        data: {
            email: normalizedEmail,
            name: name.trim(),
            passwordHash,
            isEmailVerified: false,
        },
    });
    const rawToken = generateSecureToken();
    const hashedToken = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + config.emailVerificationExpiryHours * 60 * 60 * 1000);
    // Store SHA-256 hashed token for security at rest
    await prisma.verificationToken.create({
        data: {
            userId: user.id,
            token: hashedToken,
            expiresAt,
        },
    });
    // Send raw token in the link
    await sendVerificationEmail(user.email, user.name, rawToken);
    return reply.status(201).send({
        success: true,
        message: "Registration successful. Please check your email to verify your account.",
        data: {
            userId: user.id,
            email: user.email,
            name: user.name,
        },
    });
}
