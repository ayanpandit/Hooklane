import Fastify from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import { config } from "./config/env.js";
import { signupRoutes } from "./modules/signup/signup.routes.js";
import { verifyEmailRoutes } from "./modules/verify-email/verify-email.routes.js";
import { loginRoutes } from "./modules/login/login.routes.js";
import { forgotPasswordRoutes } from "./modules/forgot-password/forgot-password.routes.js";
import { resetPasswordRoutes } from "./modules/reset-password/reset-password.routes.js";
import { logoutRoutes } from "./modules/logout/logout.routes.js";
import { revokeAllSessionsRoutes } from "./modules/revoke-all-sessions/revoke-all-sessions.routes.js";
import { meRoutes } from "./modules/me/me.routes.js";
import { projectsRoutes } from "./modules/projects/projects.routes.js";
const isProduction = process.env.NODE_ENV === "production";
const app = Fastify({
    logger: true,
    trustProxy: true,
    bodyLimit: 1_048_576, // 1 MB max body — prevents payload flooding
});
// --- Security Headers ---
app.addHook("onSend", async (request, reply) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("X-Frame-Options", "DENY");
    reply.header("X-XSS-Protection", "0"); // Modern browsers: disable legacy XSS auditor (use CSP instead)
    reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
    reply.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (isProduction) {
        reply.header("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
    }
});
// --- Rate Limiting (DDoS & Brute-force) ---
await app.register(rateLimit, {
    max: 100,
    timeWindow: "1 minute",
    errorResponseBuilder: () => ({
        success: false,
        error: "Too many requests. Please slow down and try again later.",
    }),
});
// --- CORS: only allow the configured frontend origin ---
await app.register(cors, {
    origin: config.frontendUrl,
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
});
// --- Cookie Parsing ---
await app.register(cookie);
// --- Health Check ---
app.get("/health", async () => ({
    status: "ok",
    timestamp: new Date().toISOString(),
}));
// --- Auth Routes ---
await app.register(async (api) => {
    await api.register(signupRoutes);
    await api.register(verifyEmailRoutes);
    await api.register(loginRoutes);
    await api.register(forgotPasswordRoutes);
    await api.register(resetPasswordRoutes);
    await api.register(logoutRoutes);
    await api.register(revokeAllSessionsRoutes);
    await api.register(meRoutes);
}, { prefix: "/api/auth" });
// --- Projects Routes ---
await app.register(projectsRoutes, { prefix: "/api/projects" });
// --- Start Server ---
async function start() {
    try {
        await app.listen({ port: config.port, host: "0.0.0.0" });
        console.log(`🚀 Hooklane Auth Server running on http://localhost:${config.port}`);
        console.log(`🔒 Accepting requests from: ${config.frontendUrl}`);
    }
    catch (err) {
        app.log.error(err);
        process.exit(1);
    }
}
start();
