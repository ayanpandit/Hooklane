import Fastify from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import { config } from "./config/env.js";
// Import dedicated route modules
import { signupRoutes } from "./modules/signup/signup.routes.js";
import { verifyEmailRoutes } from "./modules/verify-email/verify-email.routes.js";
import { loginRoutes } from "./modules/login/login.routes.js";
import { forgotPasswordRoutes } from "./modules/forgot-password/forgot-password.routes.js";
import { resetPasswordRoutes } from "./modules/reset-password/reset-password.routes.js";
import { logoutRoutes } from "./modules/logout/logout.routes.js";
import { revokeAllSessionsRoutes } from "./modules/revoke-all-sessions/revoke-all-sessions.routes.js";
import { meRoutes } from "./modules/me/me.routes.js";
const app = Fastify({
    logger: true,
    trustProxy: true,
});
// Setup Rate Limiting for DDoS & Brute-force protection
await app.register(rateLimit, {
    max: 100,
    timeWindow: "1 minute",
    errorResponseBuilder: () => ({
        success: false,
        error: "Too many requests. Please slow down and try again later.",
    }),
});
// Setup CORS for frontend communication
await app.register(cors, {
    origin: [config.corsOrigin, "http://localhost:3000", "http://127.0.0.1:3000"],
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
});
// Setup Cookie parsing
await app.register(cookie);
// Health check endpoint
app.get("/health", async () => {
    return { status: "ok", timestamp: new Date().toISOString() };
});
// Register all Auth API routes under /api/auth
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
// Start server
async function start() {
    try {
        await app.listen({ port: config.port, host: "0.0.0.0" });
        console.log(`🚀 Hooklane Auth Server running on http://localhost:${config.port}`);
    }
    catch (err) {
        app.log.error(err);
        process.exit(1);
    }
}
start();
