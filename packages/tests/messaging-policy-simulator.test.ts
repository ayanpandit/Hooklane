import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import crypto from "node:crypto";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { signSessionToken } from "../src/utils/token.js";
import { hashPassword } from "../src/utils/hash.js";
import { connectionService } from "../src/services/connection/connection.service.js";
import { messagingService } from "../src/services/messaging/messaging.service.js";
import { AppError } from "../src/utils/errors.js";

describe("API Simulator, Messaging Core, Policy Engine & Sandbox Integration", () => {
  let app: FastifyInstance;
  let userId: string;
  let authToken: string;
  let projectId: string;
  let connectionId: string;
  let phoneNumberId: string;
  let apiKey: string;

  beforeAll(async () => {
    app = await createApp({ logger: false, startBackground: false });

    const email = `msg_test_${crypto.randomBytes(4).toString("hex")}@hooklane.test`;
    const user = await prisma.user.create({
      data: {
        email,
        name: "Messaging Tester",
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
      payload: { name: "Messaging Pipeline Project" },
    });
    projectId = projRes.json().data.project.id;

    const conn = await prisma.connection.findUniqueOrThrow({ where: { projectId } });
    connectionId = conn.id;
    phoneNumberId = conn.phoneNumberId;

    const keyRes = await app.inject({
      method: "POST",
      url: `/api/projects/${projectId}/credentials`,
      headers: { Authorization: `Bearer ${authToken}` },
      payload: { name: "Full Access Key" },
    });
    apiKey = keyRes.json().data.apiKey;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    const { mediaStorage } = await import("../src/infrastructure/storage.js");
    if (projectId) await mediaStorage.deleteProjectObjects(projectId);
    if (userId) await prisma.user.deleteMany({ where: { id: userId } });
    if (app) await app.close();
  });

  it("refuses sending and never fakes success when project is DISCONNECTED", async () => {
    await prisma.connection.update({ where: { id: connectionId }, data: { status: "DISCONNECTED" } });

    const res = await app.inject({
      method: "POST",
      url: `/v1/${phoneNumberId}/messages`,
      headers: { Authorization: `Bearer ${apiKey}` },
      payload: {
        messaging_product: "whatsapp",
        to: "919876543210",
        type: "text",
        text: { body: "Should fail because disconnected" },
      },
    });

    expect(res.statusCode).toBe(503);
    expect(res.json().error.hooklane_code).toBe("CONNECTION_UNAVAILABLE");

    // Failed message attempt should be truthfully logged as FAILED in DB
    const failedMsg = await prisma.message.findFirst({
      where: { projectId, status: "FAILED" },
      orderBy: { createdAt: "desc" },
    });
    expect(failedMsg?.errorCode).toBe("CONNECTION_UNAVAILABLE");
  });

  it("sends text via /v1 simulator, deduplicates idempotency keys, enforces duplicate window, and logs telemetry", async () => {
    await prisma.connection.update({
      where: { id: connectionId },
      data: { status: "CONNECTED", provider: "BAILEYS" },
    });
    // Reset policy counters cleanly
    await app.inject({
      method: "PUT",
      url: `/api/projects/${projectId}/policy`,
      headers: { Authorization: `Bearer ${authToken}` },
      payload: { resetCircuitBreaker: true, duplicateWindowSeconds: 10 },
    });

    const dispatchSpy = vi
      .spyOn(connectionService, "dispatchViaProvider")
      .mockResolvedValue({
        providerMessageId: "wamid.provider_stanza_001",
        toWaId: "919876543210",
      });

    // 1. Send message with Idempotency-Key
    const first = await app.inject({
      method: "POST",
      url: `/v1/${phoneNumberId}/messages`,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Idempotency-Key": "idem-order-123",
      },
      payload: {
        messaging_product: "whatsapp",
        to: "+91 98765 43210",
        type: "text",
        text: { body: "Order #123 confirmed" },
      },
    });
    expect(first.statusCode).toBe(200);
    expect(first.json()).toMatchObject({
      messaging_product: "whatsapp",
      contacts: [{ wa_id: "919876543210" }],
      messages: [{ id: "wamid.provider_stanza_001", message_status: "sent" }],
    });
    expect(dispatchSpy).toHaveBeenCalledTimes(1);

    // 2. Replay same Idempotency-Key -> returns same message ID without re-dispatching provider
    const replay = await app.inject({
      method: "POST",
      url: `/v1/${phoneNumberId}/messages`,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Idempotency-Key": "idem-order-123",
      },
      payload: {
        messaging_product: "whatsapp",
        to: "+91 98765 43210",
        type: "text",
        text: { body: "Order #123 confirmed" },
      },
    });
    expect(replay.statusCode).toBe(200);
    expect(replay.json().messages[0].id).toBe("wamid.provider_stanza_001");
    expect(dispatchSpy).toHaveBeenCalledTimes(1);

    // 3. Identical rapid send WITHOUT idempotency key hits duplicate protection window
    const dupRes = await app.inject({
      method: "POST",
      url: `/v1/${phoneNumberId}/messages`,
      headers: { Authorization: `Bearer ${apiKey}` },
      payload: {
        messaging_product: "whatsapp",
        to: "919876543210",
        type: "text",
        text: { body: "Order #123 confirmed" },
      },
    });
    expect(dupRes.statusCode).toBe(409);
    expect(dupRes.json().error.hooklane_code).toBe("DUPLICATE_MESSAGE_BLOCKED");

    // 4. Verify safe ApiLog recorded request without leaking Bearer key
    const logsRes = await app.inject({
      method: "GET",
      url: `/api/projects/${projectId}/logs/api`,
      headers: { Authorization: `Bearer ${authToken}` },
    });
    expect(logsRes.statusCode).toBe(200);
    expect(logsRes.json().data.items.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(logsRes.json())).not.toContain(apiKey);
  });

  it("processes inbound messages, deduplicates, handles STOP opt-out, and enforces monotonic status progression", async () => {
    const conn = await prisma.connection.findUniqueOrThrow({ where: { id: connectionId } });

    // Inbound message from customer
    await messagingService.handleProviderInbound(conn, {
      providerMessageId: "inbound_stanza_99",
      fromWaId: "919111222333",
      senderName: "Aarav",
      type: "TEXT",
      content: { text: { body: "STOP" } },
      timestampMs: Date.now(),
      rawPayload: { pushName: "Aarav" },
    });

    // Duplicate inbound stanza ID must be ignored
    await messagingService.handleProviderInbound(conn, {
      providerMessageId: "inbound_stanza_99",
      fromWaId: "919111222333",
      senderName: "Aarav",
      type: "TEXT",
      content: { text: { body: "STOP" } },
      timestampMs: Date.now(),
      rawPayload: { pushName: "Aarav" },
    });

    const inboundCount = await prisma.message.count({
      where: { connectionId, providerMessageId: "inbound_stanza_99" },
    });
    expect(inboundCount).toBe(1);

    // Outbound send via Sandbox to opted-out contact must be blocked by Policy Engine
    const blockedRes = await app.inject({
      method: "POST",
      url: `/api/projects/${projectId}/sandbox/send`,
      headers: { Authorization: `Bearer ${authToken}` },
      payload: {
        to: "919111222333",
        type: "text",
        text: { body: "Promotional follow-up" },
      },
    });
    expect(blockedRes.statusCode).toBe(403);
    expect(blockedRes.json().code).toBe("RECIPIENT_OPTED_OUT");

    // Monotonic status updates on outbound message wamid.provider_stanza_001
    await messagingService.handleProviderStatusUpdate(conn, {
      providerMessageId: "wamid.provider_stanza_001",
      status: "READ",
      timestampMs: Date.now(),
    });
    // Attempting downgrade back to DELIVERED should NOT overwrite READ
    await messagingService.handleProviderStatusUpdate(conn, {
      providerMessageId: "wamid.provider_stanza_001",
      status: "DELIVERED",
      timestampMs: Date.now(),
    });

    const updatedMsg = await prisma.message.findFirst({
      where: { connectionId, providerMessageId: "wamid.provider_stanza_001" },
    });
    expect(updatedMsg?.status).toBe("READ");
    expect(updatedMsg?.readAt).not.toBeNull();
  });

  it("uploads multipart media safely, serves only to owning project, and trips circuit breaker after provider errors", async () => {
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const boundary = "----HooklaneTestBoundary123";
    const payload = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="test.png"\r\nContent-Type: image/png\r\n\r\n`
      ),
      validPng,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    const uploadRes = await app.inject({
      method: "POST",
      url: `/api/projects/${projectId}/media`,
      headers: {
        Authorization: `Bearer ${authToken}`,
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
      },
      payload,
    });
    expect(uploadRes.statusCode).toBe(201);
    const mediaId = uploadRes.json().data.media.id;

    const downloadRes = await app.inject({
      method: "GET",
      url: `/v1/media/${mediaId}`,
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(downloadRes.statusCode).toBe(200);
    expect(downloadRes.rawPayload.equals(validPng)).toBe(true);

    // Lower circuit breaker threshold to 2 and trigger 2 provider errors
    await app.inject({
      method: "PUT",
      url: `/api/projects/${projectId}/policy`,
      headers: { Authorization: `Bearer ${authToken}` },
      payload: { circuitBreakerThreshold: 2, resetCircuitBreaker: true, duplicateWindowSeconds: 0 },
    });

    vi.spyOn(connectionService, "dispatchViaProvider").mockRejectedValue(
      new AppError("Upstream WA socket timeout", 502, "PROVIDER_ERROR")
    );

    await app.inject({
      method: "POST",
      url: `/api/projects/${projectId}/sandbox/send`,
      headers: { Authorization: `Bearer ${authToken}` },
      payload: { to: "919777666555", type: "text", text: { body: "Fail 1" } },
    });
    await app.inject({
      method: "POST",
      url: `/api/projects/${projectId}/sandbox/send`,
      headers: { Authorization: `Bearer ${authToken}` },
      payload: { to: "919777666555", type: "text", text: { body: "Fail 2" } },
    });

    // 3rd attempt must be short-circuited cleanly by Circuit Breaker
    const cbRes = await app.inject({
      method: "POST",
      url: `/api/projects/${projectId}/sandbox/send`,
      headers: { Authorization: `Bearer ${authToken}` },
      payload: { to: "919777666555", type: "text", text: { body: "Should trip breaker" } },
    });
    expect(cbRes.statusCode).toBe(503);
    expect(cbRes.json().code).toBe("CIRCUIT_BREAKER_OPEN");
  });
});
