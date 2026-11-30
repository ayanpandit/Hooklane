import Fastify, { FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import multipart from "@fastify/multipart";
import { config } from "./config/env.js";
import { prisma } from "./config/prisma.js";
import { isRedisAvailable } from "./config/redis.js";
import { queueManager } from "./infrastructure/queue.js";
import { connectionService } from "./services/connection/connection.service.js";
import { messagingService } from "./services/messaging/messaging.service.js";
import { webhookService } from "./services/webhooks/webhook.service.js";

import { signupRoutes } from "./modules/signup/signup.routes.js";
import { verifyEmailRoutes } from "./modules/verify-email/verify-email.routes.js";
import { loginRoutes } from "./modules/login/login.routes.js";
import { forgotPasswordRoutes } from "./modules/forgot-password/forgot-password.routes.js";
import { resetPasswordRoutes } from "./modules/reset-password/reset-password.routes.js";
import { logoutRoutes } from "./modules/logout/logout.routes.js";
import { revokeAllSessionsRoutes } from "./modules/revoke-all-sessions/revoke-all-sessions.routes.js";
import { meRoutes } from "./modules/me/me.routes.js";
import { projectsRoutes } from "./modules/projects/projects.routes.js";
import {
  connectionsRoutes,
  metaProviderWebhookRoutes,
} from "./modules/connections/connections.routes.js";
import { credentialsRoutes } from "./modules/credentials/credentials.routes.js";
import { messagingRoutes } from "./modules/messaging/messaging.routes.js";
import { webhooksRoutes } from "./modules/webhooks/webhooks.routes.js";
import { logsRoutes } from "./modules/logs/logs.routes.js";
import { policyRoutes } from "./modules/policy/policy.routes.js";
import { v1CompatRoutes } from "./modules/v1/v1.routes.js";

export interface BuildAppOptions {
  logger?: boolean;
  startBackground?: boolean;
}

export async function createApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const isProduction = config.isProduction;

  const app = Fastify({
    logger: options.logger ?? !process.env.VITEST,
    trustProxy: true,
    bodyLimit: 2_097_152, // 2 MB JSON payload cap
  });

  // Wire messaging core callbacks immediately
  messagingService.init();

  if (options.startBackground !== false) {
    await webhookService.init();
  }

  // --- Security Headers ---
  app.addHook("onSend", async (_request, reply) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("X-Frame-Options", "DENY");
    reply.header("X-XSS-Protection", "0");
    reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
    reply.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (isProduction) {
      reply.header("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
    }
  });

  // --- Global Rate Limiting ---
  await app.register(rateLimit, {
    max: 150,
    timeWindow: "1 minute",
    errorResponseBuilder: () => ({
      success: false,
      error: "Too many requests. Please slow down and try again later.",
    }),
  });

  // --- Single-Origin CORS Allowlist ---
  await app.register(cors, {
    origin: config.frontendUrl,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Api-Key",
      "X-Requested-With",
      "Idempotency-Key",
      "X-Hooklane-Source",
    ],
  });

  // --- Cookie & Multipart Support ---
  await app.register(cookie);
  await app.register(multipart, {
    limits: {
      fileSize: config.maxMediaSizeBytes,
      files: 1,
    },
  });

  // --- Health Check ---
  app.get("/health", async () => {
    let dbOk = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch {
      dbOk = false;
    }

    return {
      status: dbOk ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      services: {
        database: dbOk ? "up" : "down",
        redis: isRedisAvailable() ? "up" : "fallback",
        queue: queueManager.getStatus(),
        connections: connectionService.getRuntimeStats(),
      },
    };
  });

  // --- Auth Routes ---
  await app.register(
    async (authApi) => {
      await authApi.register(signupRoutes);
      await authApi.register(verifyEmailRoutes);
      await authApi.register(loginRoutes);
      await authApi.register(forgotPasswordRoutes);
      await authApi.register(resetPasswordRoutes);
      await authApi.register(logoutRoutes);
      await authApi.register(revokeAllSessionsRoutes);
      await authApi.register(meRoutes);
    },
    { prefix: "/api/auth" }
  );

  // --- Projects & Console Domain Routes ---
  await app.register(projectsRoutes, { prefix: "/api/projects" });
  await app.register(connectionsRoutes, { prefix: "/api/projects" });
  await app.register(credentialsRoutes, { prefix: "/api/projects" });
  await app.register(messagingRoutes, { prefix: "/api/projects" });
  await app.register(webhooksRoutes, { prefix: "/api/projects" });
  await app.register(logsRoutes, { prefix: "/api/projects" });
  await app.register(policyRoutes, { prefix: "/api/projects" });

  // --- Official Provider Inbound Webhooks ---
  await app.register(metaProviderWebhookRoutes, { prefix: "/api/providers" });

  // --- Developer API Compatibility Layer ---
  await app.register(v1CompatRoutes, { prefix: "/v1" });

  return app;
}
