import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { hashPassword } from "../src/utils/hash.js";
import {
  clearPrismaAuthState,
  hasPrismaAuthCreds,
  usePrismaAuthState,
} from "../src/services/providers/baileysAuthState.js";
import { metaCloudAdapter } from "../src/services/providers/metaCloud.adapter.js";
import { baileysAdapter } from "../src/services/providers/baileys.adapter.js";
import { queueManager } from "../src/infrastructure/queue.js";
import { closeRedis } from "../src/config/redis.js";

describe("Encrypted Baileys AuthState, Meta Adapter Parser & BullMQ Health", () => {
  let userId: string;
  let projectId: string;
  let connectionId: string;

  beforeAll(async () => {
    const user = await prisma.user.create({
      data: {
        email: `prov_test_${crypto.randomBytes(4).toString("hex")}@hooklane.test`,
        name: "Provider Test User",
        passwordHash: await hashPassword("StrongPass123!"),
        isEmailVerified: true,
      },
    });
    userId = user.id;

    const project = await prisma.project.create({
      data: { userId, name: "AuthState Test Project" },
    });
    projectId = project.id;

    const conn = await prisma.connection.create({
      data: {
        projectId,
        phoneNumberId: `hl_${projectId.replace(/-/g, "").slice(0, 12)}`,
        provider: "BAILEYS",
        status: "DISCONNECTED",
      },
    });
    connectionId = conn.id;
  });

  afterAll(async () => {
    await queueManager.shutdown();
    await closeRedis();
    if (userId) await prisma.user.deleteMany({ where: { id: userId } });
  });

  it("persists Baileys auth credentials & Signal keys AES-256-GCM encrypted in PostgreSQL", async () => {
    expect(await hasPrismaAuthCreds(connectionId)).toBe(false);

    const store1 = await usePrismaAuthState(connectionId);
    store1.state.creds.registrationId = 998877;
    await store1.saveCreds();
    await store1.state.keys.set({
      "lid-mapping": { "919876543210": "123456@lid" },
      "session": { "test-peer": Uint8Array.from([1, 2, 3, 4]) },
    });

    expect(await hasPrismaAuthCreds(connectionId)).toBe(true);

    // Ensure DB rows hold ciphertext only, never raw values
    const rawRow = await prisma.connectionSession.findFirst({
      where: { connectionId, category: "lid-mapping", keyId: "919876543210" },
    });
    expect(rawRow?.encryptedValue.startsWith("v1:")).toBe(true);
    expect(rawRow?.encryptedValue).not.toContain("123456@lid");

    // Rehydrate in fresh store instance
    const store2 = await usePrismaAuthState(connectionId);
    expect(store2.state.creds.registrationId).toBe(998877);
    const loadedLid = await store2.state.keys.get("lid-mapping", ["919876543210"]);
    expect(loadedLid["919876543210"]).toBe("123456@lid");
    const loadedSession = await store2.state.keys.get("session", ["test-peer"]);
    expect(Array.from(loadedSession["test-peer"])).toEqual([1, 2, 3, 4]);

    // Logout cleanup deletes all session rows
    await clearPrismaAuthState(connectionId);
    expect(await hasPrismaAuthCreds(connectionId)).toBe(false);
  });

  it("parses authentic Meta Cloud API inbound messages and delivery receipts accurately", () => {
    const parsed = metaCloudAdapter.parseWebhookPayload({
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ wa_id: "919876543210", profile: { name: "Neha" } }],
                messages: [
                  {
                    from: "919876543210",
                    id: "wamid.meta_in_01",
                    timestamp: "1730000000",
                    type: "text",
                    text: { body: "Hi Hooklane" },
                  },
                ],
                statuses: [
                  {
                    id: "wamid.meta_out_01",
                    status: "delivered",
                    timestamp: "1730000005",
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    expect(parsed.inboundMessages).toHaveLength(1);
    expect(parsed.inboundMessages[0]).toMatchObject({
      providerMessageId: "wamid.meta_in_01",
      fromWaId: "919876543210",
      senderName: "Neha",
      type: "TEXT",
      content: { text: { body: "Hi Hooklane" } },
    });

    expect(parsed.statusUpdates).toHaveLength(1);
    expect(parsed.statusUpdates[0]).toMatchObject({
      providerMessageId: "wamid.meta_out_01",
      status: "DELIVERED",
    });
  });

  it("reports genuine Baileys capability limitations honestly and boots /health cleanly", async () => {
    const caps = baileysAdapter.getCapabilities();
    expect(caps.supportsQrLinking).toBe(true);
    expect(caps.supportsTemplate).toBe(false);
    expect(caps.supportsInteractive).toBe(false);

    const app = await createApp({ logger: false, startBackground: true });
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("ok");
    expect(body.services.database).toBe("up");
    expect(["bullmq-redis", "async-fallback"]).toContain(body.services.queue.mode);
    await app.close();
  });
});
