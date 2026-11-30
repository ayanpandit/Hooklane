import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import http from "node:http";
import crypto from "node:crypto";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { config } from "../src/config/env.js";
import { signSessionToken } from "../src/utils/token.js";
import { hashPassword } from "../src/utils/hash.js";
import { signWebhookPayload } from "../src/utils/crypto.js";
import { webhookService } from "../src/services/webhooks/webhook.service.js";
import * as cryptoUtils from "../src/utils/crypto.js";

describe("Webhook Registration, Signing, Delivery, Retry & Replay", () => {
  let app: FastifyInstance;
  let userId: string;
  let authToken: string;
  let projectId: string;
  let server: http.Server;
  let serverUrl: string;
  let nextStatus = 200;
  const receivedRequests: Array<{ headers: http.IncomingHttpHeaders; body: string }> = [];

  beforeAll(async () => {
    app = await createApp({ logger: false, startBackground: false });

    server = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        receivedRequests.push({
          headers: req.headers,
          body: Buffer.concat(chunks).toString("utf8"),
        });
        res.statusCode = nextStatus;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ received: nextStatus < 300 }));
      });
    });

    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address();
    if (addr && typeof addr === "object") {
      serverUrl = `http://127.0.0.1:${addr.port}/hook`;
    }

    const email = `wh_test_${crypto.randomBytes(4).toString("hex")}@hooklane.test`;
    const user = await prisma.user.create({
      data: {
        email,
        name: "Webhook Tester",
        passwordHash: await hashPassword("StrongPass123!"),
        isEmailVerified: true,
      },
    });
    userId = user.id;

    const session = await prisma.session.create({
      data: {
        userId,
        token: `tmp_${crypto.randomBytes(12).toString("hex")}`,
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });
    authToken = signSessionToken({ userId, sessionId: session.id });
    await prisma.session.update({ where: { id: session.id }, data: { token: authToken } });

    const projRes = await app.inject({
      method: "POST",
      url: "/api/projects",
      headers: { Authorization: `Bearer ${authToken}` },
      payload: { name: "Webhook Project" },
    });
    projectId = projRes.json().data.project.id;
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await prisma.user.deleteMany({ where: { id: userId } });
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await app.close();
  });

  it("blocks SSRF private URLs during registration by default", async () => {
    const ssrfRes = await app.inject({
      method: "POST",
      url: `/api/projects/${projectId}/webhooks`,
      headers: { Authorization: `Bearer ${authToken}` },
      payload: { url: "http://169.254.169.254/latest/meta-data" },
    });
    expect(ssrfRes.statusCode).toBe(400);
    expect(ssrfRes.json().code).toBe("SSRF_URL_BLOCKED");
  });

  it("delivers signed HMAC events, schedules retries on 500, and supports manual replay", async () => {
    // Permit localhost ONLY for this local mock HTTP receiver verification
    const origAllow = config.allowLocalhostWebhooks;
    config.allowLocalhostWebhooks = true;
    vi.spyOn(cryptoUtils, "validateOutboundUrl").mockResolvedValue({
      valid: true,
      url: new URL(serverUrl),
      resolvedIps: ["127.0.0.1"],
    });

    try {
      const regRes = await app.inject({
        method: "POST",
        url: `/api/projects/${projectId}/webhooks`,
        headers: { Authorization: `Bearer ${authToken}` },
        payload: {
          url: serverUrl,
          description: "Local Receiver",
          events: ["message.received", "message.sent"],
        },
      });
      expect(regRes.statusCode).toBe(201);
      const { webhook, signingSecret } = regRes.json().data;
      expect(signingSecret).toMatch(/^whsec_/);

      // 1. Trigger failing delivery (HTTP 500)
      nextStatus = 500;
      const failTestRes = await app.inject({
        method: "POST",
        url: `/api/projects/${projectId}/webhooks/${webhook.id}/test`,
        headers: { Authorization: `Bearer ${authToken}` },
      });
      expect(failTestRes.statusCode).toBe(200);
      const failedDelivery = failTestRes.json().data.delivery;
      expect(failedDelivery.status).toBe("FAILED"); // maxAttempts for test ping is 1
      expect(failedDelivery.httpStatus).toBe(500);

      // Verify HMAC cryptographic signature received by our HTTP endpoint
      const req1 = receivedRequests[receivedRequests.length - 1];
      const sigHeader = req1.headers["x-hooklane-signature-256"] as string;
      const tsHeader = Number(req1.headers["x-hooklane-timestamp"]);
      expect(sigHeader).toBe(signWebhookPayload(signingSecret, tsHeader, req1.body));

      // 2. Recover endpoint & replay delivery manually -> DELIVERED (200)
      nextStatus = 200;
      const replayRes = await app.inject({
        method: "POST",
        url: `/api/projects/${projectId}/webhooks/deliveries/${failedDelivery.id}/replay`,
        headers: { Authorization: `Bearer ${authToken}` },
      });
      expect(replayRes.statusCode).toBe(200);
      expect(replayRes.json().data.delivery.status).toBe("DELIVERED");
      expect(replayRes.json().data.delivery.httpStatus).toBe(200);

      // 3. Also test multi-attempt RETRYING state directly via DomainEvent fanout
      nextStatus = 502;
      const evt = await prisma.domainEvent.create({
        data: {
          projectId,
          eventType: "message.sent",
          aggregateType: "message",
          aggregateId: crypto.randomUUID(),
          payload: { test: true },
        },
      });
      const pendingDelivery = await prisma.webhookDelivery.create({
        data: {
          projectId,
          webhookId: webhook.id,
          eventId: evt.id,
          status: "PENDING",
          maxAttempts: 5,
        },
      });
      await webhookService.processDelivery(pendingDelivery.id);
      const retryingRow = await prisma.webhookDelivery.findUnique({
        where: { id: pendingDelivery.id },
      });
      expect(retryingRow?.status).toBe("RETRYING");
      expect(retryingRow?.attemptNumber).toBe(1);
      expect(retryingRow?.nextRetryAt).not.toBeNull();
    } finally {
      config.allowLocalhostWebhooks = origAllow;
    }
  });
});
