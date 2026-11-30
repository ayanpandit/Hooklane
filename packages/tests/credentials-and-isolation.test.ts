import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import crypto from "node:crypto";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { signSessionToken } from "../src/utils/token.js";
import { hashPassword } from "../src/utils/hash.js";

describe("API Credentials, Project Isolation & Auth Regression", () => {
  let app: FastifyInstance;
  let userAId: string;
  let userAToken: string;
  let projectAId: string;
  let phoneNumberIdA: string;

  let userBId: string;
  let userBToken: string;
  let projectBId: string;
  let phoneNumberIdB: string;

  async function createVerifiedTestUser(label: string) {
    const email = `test_${label}_${crypto.randomBytes(4).toString("hex")}@hooklane.test`;
    const passwordHash = await hashPassword("TestPass123!");
    const user = await prisma.user.create({
      data: {
        email,
        name: `Test ${label}`,
        passwordHash,
        isEmailVerified: true,
      },
    });
    const session = await prisma.session.create({
      data: {
        userId: user.id,
        token: `tmp_${crypto.randomBytes(12).toString("hex")}`,
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });
    const token = signSessionToken({ userId: user.id, sessionId: session.id });
    await prisma.session.update({ where: { id: session.id }, data: { token } });
    return { userId: user.id, token };
  }

  beforeAll(async () => {
    app = await createApp({ logger: false, startBackground: false });
    const userA = await createVerifiedTestUser("userA");
    const userB = await createVerifiedTestUser("userB");
    userAId = userA.userId;
    userAToken = userA.token;
    userBId = userB.userId;
    userBToken = userB.token;

    const createARes = await app.inject({
      method: "POST",
      url: "/api/projects",
      headers: { Authorization: `Bearer ${userAToken}` },
      payload: { name: "Tenant A Project" },
    });
    expect(createARes.statusCode).toBe(201);
    projectAId = createARes.json().data.project.id;

    const connARes = await app.inject({
      method: "GET",
      url: `/api/projects/${projectAId}/connection`,
      headers: { Authorization: `Bearer ${userAToken}` },
    });
    expect(connARes.statusCode).toBe(200);
    phoneNumberIdA = connARes.json().data.connection.phoneNumberId;

    const createBRes = await app.inject({
      method: "POST",
      url: "/api/projects",
      headers: { Authorization: `Bearer ${userBToken}` },
      payload: { name: "Tenant B Project" },
    });
    expect(createBRes.statusCode).toBe(201);
    projectBId = createBRes.json().data.project.id;

    const connBRes = await app.inject({
      method: "GET",
      url: `/api/projects/${projectBId}/connection`,
      headers: { Authorization: `Bearer ${userBToken}` },
    });
    phoneNumberIdB = connBRes.json().data.connection.phoneNumberId;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [userAId, userBId].filter(Boolean) } },
    });
    await app.close();
  });

  it("enforces strict cross-tenant project isolation across all dashboard modules", async () => {
    const protectedEndpoints = [
      { method: "GET" as const, url: `/api/projects/${projectAId}/connection` },
      { method: "GET" as const, url: `/api/projects/${projectAId}/credentials` },
      { method: "GET" as const, url: `/api/projects/${projectAId}/messages` },
      { method: "GET" as const, url: `/api/projects/${projectAId}/webhooks` },
      { method: "GET" as const, url: `/api/projects/${projectAId}/logs/api` },
      { method: "GET" as const, url: `/api/projects/${projectAId}/policy` },
      { method: "GET" as const, url: `/api/projects/${projectAId}` },
    ];

    for (const ep of protectedEndpoints) {
      const res = await app.inject({
        method: ep.method,
        url: ep.url,
        headers: { Authorization: `Bearer ${userBToken}` },
      });
      expect(res.statusCode, `Expected 403 for User B calling ${ep.url}`).toBe(403);
    }
  });

  it("creates, hashes, scopes, rotates, and revokes API credentials safely", async () => {
    // 1. Create scoped key (read-only)
    const createRes = await app.inject({
      method: "POST",
      url: `/api/projects/${projectAId}/credentials`,
      headers: { Authorization: `Bearer ${userAToken}` },
      payload: {
        name: "Read Only Bot Key",
        scopes: ["messages:read"],
        expiresInDays: 30,
      },
    });
    expect(createRes.statusCode).toBe(201);
    const { apiKey: readOnlyKey, credential } = createRes.json().data;
    expect(readOnlyKey).toMatch(/^hl_live_/);

    // Ensure plaintext key is NOT stored in DB
    const dbCred = await prisma.apiCredential.findUnique({ where: { id: credential.id } });
    expect(dbCred?.keyHash).not.toBe(readOnlyKey);
    expect(dbCred?.keyHash).toHaveLength(64);

    // 2. GET /v1/:phoneNumberId succeeds with messages:read
    const profileOk = await app.inject({
      method: "GET",
      url: `/v1/${phoneNumberIdA}`,
      headers: { Authorization: `Bearer ${readOnlyKey}` },
    });
    expect(profileOk.statusCode).toBe(200);
    expect(profileOk.json().id).toBe(phoneNumberIdA);

    // 3. Cross-project phoneNumberId access fails with 403
    const crossProject = await app.inject({
      method: "GET",
      url: `/v1/${phoneNumberIdB}`,
      headers: { Authorization: `Bearer ${readOnlyKey}` },
    });
    expect(crossProject.statusCode).toBe(403);
    expect(crossProject.json().error.hooklane_code).toBe("PHONE_NUMBER_PROJECT_MISMATCH");

    // 4. Sending message with read-only scope fails with 403 INSUFFICIENT_SCOPE
    const scopeFail = await app.inject({
      method: "POST",
      url: `/v1/${phoneNumberIdA}/messages`,
      headers: { Authorization: `Bearer ${readOnlyKey}` },
      payload: {
        messaging_product: "whatsapp",
        to: "919876543210",
        type: "text",
        text: { body: "Should fail scope" },
      },
    });
    expect(scopeFail.statusCode).toBe(403);
    expect(scopeFail.json().error.hooklane_code).toBe("INSUFFICIENT_SCOPE");

    // 5. Rotate key -> old key invalid immediately, new key works
    const rotateRes = await app.inject({
      method: "POST",
      url: `/api/projects/${projectAId}/credentials/${credential.id}/rotate`,
      headers: { Authorization: `Bearer ${userAToken}` },
    });
    expect(rotateRes.statusCode).toBe(200);
    const rotatedKey = rotateRes.json().data.apiKey;
    const rotatedCredId = rotateRes.json().data.credential.id;
    expect(rotatedKey).not.toBe(readOnlyKey);

    const oldKeyRejected = await app.inject({
      method: "GET",
      url: `/v1/${phoneNumberIdA}`,
      headers: { Authorization: `Bearer ${readOnlyKey}` },
    });
    expect(oldKeyRejected.statusCode).toBe(401);

    const newKeyAccepted = await app.inject({
      method: "GET",
      url: `/v1/${phoneNumberIdA}`,
      headers: { Authorization: `Bearer ${rotatedKey}` },
    });
    expect(newKeyAccepted.statusCode).toBe(200);

    // 6. Revoke rotated key -> returns 401
    const revokeRes = await app.inject({
      method: "POST",
      url: `/api/projects/${projectAId}/credentials/${rotatedCredId}/revoke`,
      headers: { Authorization: `Bearer ${userAToken}` },
    });
    expect(revokeRes.statusCode).toBe(200);

    const revokedRejected = await app.inject({
      method: "GET",
      url: `/v1/${phoneNumberIdA}`,
      headers: { Authorization: `Bearer ${rotatedKey}` },
    });
    expect(revokedRejected.statusCode).toBe(401);
  });
});
