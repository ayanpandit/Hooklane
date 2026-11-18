import { prisma } from "../../config/prisma.js";
import { comparePassword, dummyCompare } from "../../utils/hash.js";
import { parseExpiryToMs, signSessionToken } from "../../utils/token.js";
import { config } from "../../config/env.js";
import { COOKIE_NAME, COOKIE_OPTIONS } from "../../utils/cookie.js";
export async function loginHandler(request, reply) {
    const { email, password } = request.body || {};
    if (!email || !password) {
        return reply.status(400).send({
            success: false,
            error: "Email and password are required.",
        });
    }
    // Prevent bcrypt CPU exhaustion DoS
    if (password.length > 72) {
        return reply.status(400).send({
            success: false,
            error: "Invalid email or password.",
        });
    }
    const normalizedEmail = email.toLowerCase().trim();
    const user = await prisma.user.findUnique({
        where: { email: normalizedEmail },
    });
    // Mitigate timing attack user enumeration
    if (!user) {
        await dummyCompare(password);
        return reply.status(401).send({
            success: false,
            error: "Invalid email or password.",
        });
    }
    const isPasswordValid = await comparePassword(password, user.passwordHash);
    if (!isPasswordValid) {
        return reply.status(401).send({
            success: false,
            error: "Invalid email or password.",
        });
    }
    const sessionDurationMs = parseExpiryToMs(config.sessionExpiry);
    const expiresAt = new Date(Date.now() + sessionDurationMs);
    const session = await prisma.session.create({
        data: {
            userId: user.id,
            token: "",
            expiresAt,
            userAgent: request.headers["user-agent"] || null,
            ipAddress: request.ip || null,
        },
    });
    const sessionToken = signSessionToken({
        userId: user.id,
        sessionId: session.id,
    });
    await prisma.session.update({
        where: { id: session.id },
        data: { token: sessionToken },
    });
    reply.setCookie(COOKIE_NAME, sessionToken, {
        ...COOKIE_OPTIONS,
        expires: expiresAt,
    });
    return reply.status(200).send({
        success: true,
        message: "Logged in successfully.",
        data: {
            token: sessionToken,
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                isEmailVerified: user.isEmailVerified,
            },
        },
    });
}
