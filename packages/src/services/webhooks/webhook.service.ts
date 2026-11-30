import crypto from "node:crypto";
import { DomainEvent } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { config } from "../../config/env.js";
import { queueManager } from "../../infrastructure/queue.js";
import { AppError } from "../../utils/errors.js";
import {
  decryptSecret,
  encryptSecret,
  signMetaHubSignature,
  signWebhookPayload,
  validateOutboundUrl,
} from "../../utils/crypto.js";
import { eventBus, WEBHOOK_SUBSCRIBABLE_EVENTS } from "../events/eventBus.service.js";

const RETRY_DELAYS_MS = [5_000, 30_000, 120_000, 600_000, 1_800_000];
const ALLOWED_WEBHOOK_EVENT_SET = new Set<string>(WEBHOOK_SUBSCRIBABLE_EVENTS);

function generateWebhookSecret(): { rawSecret: string; secretPrefix: string; encryptedSecret: string } {
  const rawSecret = `whsec_${crypto.randomBytes(24).toString("hex")}`;
  return {
    rawSecret,
    secretPrefix: rawSecret.slice(0, 14),
    encryptedSecret: encryptSecret(rawSecret),
  };
}

function validateSubscribedEvents(events?: string[]): string[] {
  if (!events || events.length === 0) return [...WEBHOOK_SUBSCRIBABLE_EVENTS];
  const valid = events.filter((e) => ALLOWED_WEBHOOK_EVENT_SET.has(e));
  if (valid.length === 0) {
    throw new AppError("Select at least one supported webhook event.", 400, "INVALID_WEBHOOK_EVENTS", {
      supportedEvents: WEBHOOK_SUBSCRIBABLE_EVENTS,
    });
  }
  return Array.from(new Set(valid));
}

export const webhookService = {
  async init(): Promise<void> {
    await queueManager.initWebhookQueue(async (deliveryId) => {
      await this.processDelivery(deliveryId);
    });

    eventBus.registerWebhookDispatcher(async (event) => {
      await this.dispatchForEvent(event);
    });
  },

  async listWebhooks(projectId: string) {
    return prisma.webhookEndpoint.findMany({
      where: { projectId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        projectId: true,
        url: true,
        description: true,
        secretPrefix: true,
        events: true,
        isActive: true,
        failureCount: true,
        lastDeliveredAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  },

  async createWebhook(input: {
    projectId: string;
    url: string;
    description?: string;
    events?: string[];
  }) {
    if (!input.url || typeof input.url !== "string") {
      throw new AppError("Webhook URL is required.", 400, "INVALID_WEBHOOK_URL");
    }

    const ssrf = await validateOutboundUrl(input.url);
    if (!ssrf.valid || !ssrf.url) {
      throw new AppError(ssrf.error || "Invalid webhook URL.", 400, "SSRF_URL_BLOCKED");
    }

    const existingCount = await prisma.webhookEndpoint.count({
      where: { projectId: input.projectId },
    });
    if (existingCount >= 10) {
      throw new AppError("Maximum of 10 webhook endpoints per project.", 400, "WEBHOOK_LIMIT_REACHED");
    }

    const events = validateSubscribedEvents(input.events);
    const { rawSecret, secretPrefix, encryptedSecret } = generateWebhookSecret();

    const webhook = await prisma.webhookEndpoint.create({
      data: {
        projectId: input.projectId,
        url: ssrf.url.toString(),
        description: input.description?.trim().slice(0, 160) || null,
        encryptedSecret,
        secretPrefix,
        events,
        isActive: true,
      },
      select: {
        id: true,
        projectId: true,
        url: true,
        description: true,
        secretPrefix: true,
        events: true,
        isActive: true,
        failureCount: true,
        lastDeliveredAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return { webhook, rawSecret };
  },

  async updateWebhook(
    projectId: string,
    webhookId: string,
    input: { url?: string; description?: string; events?: string[]; isActive?: boolean }
  ) {
    const existing = await prisma.webhookEndpoint.findFirst({
      where: { id: webhookId, projectId },
    });
    if (!existing) {
      throw new AppError("Webhook endpoint not found.", 404, "WEBHOOK_NOT_FOUND");
    }

    let sanitizedUrl: string | undefined;
    if (input.url !== undefined) {
      const ssrf = await validateOutboundUrl(input.url);
      if (!ssrf.valid || !ssrf.url) {
        throw new AppError(ssrf.error || "Invalid webhook URL.", 400, "SSRF_URL_BLOCKED");
      }
      sanitizedUrl = ssrf.url.toString();
    }

    const events = input.events !== undefined ? validateSubscribedEvents(input.events) : undefined;

    return prisma.webhookEndpoint.update({
      where: { id: webhookId },
      data: {
        ...(sanitizedUrl ? { url: sanitizedUrl } : {}),
        ...(input.description !== undefined
          ? { description: input.description.trim().slice(0, 160) || null }
          : {}),
        ...(events ? { events } : {}),
        ...(input.isActive !== undefined ? { isActive: Boolean(input.isActive) } : {}),
      },
      select: {
        id: true,
        projectId: true,
        url: true,
        description: true,
        secretPrefix: true,
        events: true,
        isActive: true,
        failureCount: true,
        lastDeliveredAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  },

  async rotateSecret(projectId: string, webhookId: string) {
    const existing = await prisma.webhookEndpoint.findFirst({
      where: { id: webhookId, projectId },
    });
    if (!existing) {
      throw new AppError("Webhook endpoint not found.", 404, "WEBHOOK_NOT_FOUND");
    }

    const { rawSecret, secretPrefix, encryptedSecret } = generateWebhookSecret();

    const webhook = await prisma.webhookEndpoint.update({
      where: { id: webhookId },
      data: { encryptedSecret, secretPrefix },
      select: {
        id: true,
        projectId: true,
        url: true,
        description: true,
        secretPrefix: true,
        events: true,
        isActive: true,
        failureCount: true,
        lastDeliveredAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return { webhook, rawSecret };
  },

  async deleteWebhook(projectId: string, webhookId: string): Promise<void> {
    const existing = await prisma.webhookEndpoint.findFirst({
      where: { id: webhookId, projectId },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError("Webhook endpoint not found.", 404, "WEBHOOK_NOT_FOUND");
    }
    await prisma.webhookEndpoint.delete({ where: { id: webhookId } });
  },

  async dispatchForEvent(event: DomainEvent): Promise<void> {
    const endpoints = await prisma.webhookEndpoint.findMany({
      where: {
        projectId: event.projectId,
        isActive: true,
        events: { has: event.eventType },
      },
    });

    if (endpoints.length === 0) return;

    await Promise.all(
      endpoints.map(async (ep) => {
        try {
          const delivery = await prisma.webhookDelivery.upsert({
            where: { webhookId_eventId: { webhookId: ep.id, eventId: event.id } },
            update: {},
            create: {
              projectId: event.projectId,
              webhookId: ep.id,
              eventId: event.id,
              status: "PENDING",
              maxAttempts: config.webhookMaxAttempts,
            },
          });

          if (delivery.attemptNumber === 0 && delivery.status === "PENDING") {
            await queueManager.enqueueWebhookDelivery(delivery.id);
          }
        } catch (err) {
          console.error(`[WebhookService] Error queueing delivery for webhook=${ep.id}:`, err);
        }
      })
    );
  },

  async sendTestWebhook(projectId: string, webhookId: string) {
    const ep = await prisma.webhookEndpoint.findFirst({
      where: { id: webhookId, projectId },
    });
    if (!ep) {
      throw new AppError("Webhook endpoint not found.", 404, "WEBHOOK_NOT_FOUND");
    }

    const event = await eventBus.emitDomainEvent({
      projectId,
      eventType: "webhook.test",
      aggregateType: "webhook",
      aggregateId: ep.id,
      dispatchWebhook: false,
      payload: {
        ping: true,
        webhookId: ep.id,
        message: "Hooklane webhook test ping",
      },
    });

    const delivery = await prisma.webhookDelivery.create({
      data: {
        projectId,
        webhookId: ep.id,
        eventId: event.id,
        status: "PENDING",
        maxAttempts: 1,
      },
    });

    await this.processDelivery(delivery.id);

    return prisma.webhookDelivery.findUnique({
      where: { id: delivery.id },
      include: { event: true, webhook: { select: { id: true, url: true } } },
    });
  },

  async listDeliveries(
    projectId: string,
    opts: { page?: number; limit?: number; status?: string; webhookId?: string }
  ) {
    const page = Math.max(1, opts.page || 1);
    const limit = Math.min(100, Math.max(1, opts.limit || 25));

    const where: Record<string, unknown> = { projectId };
    if (opts.status) where.status = opts.status;
    if (opts.webhookId) where.webhookId = opts.webhookId;

    const [items, total] = await Promise.all([
      prisma.webhookDelivery.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          webhook: { select: { id: true, url: true, secretPrefix: true } },
          event: { select: { id: true, eventType: true, aggregateType: true, aggregateId: true, createdAt: true } },
        },
      }),
      prisma.webhookDelivery.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  },

  async replayDelivery(projectId: string, deliveryId: string) {
    const delivery = await prisma.webhookDelivery.findFirst({
      where: { id: deliveryId, projectId },
    });
    if (!delivery) {
      throw new AppError("Webhook delivery record not found.", 404, "DELIVERY_NOT_FOUND");
    }

    await prisma.webhookDelivery.update({
      where: { id: delivery.id },
      data: {
        status: "PENDING",
        attemptNumber: 0,
        nextRetryAt: null,
        errorMessage: null,
      },
    });

    await this.processDelivery(delivery.id);

    return prisma.webhookDelivery.findUnique({
      where: { id: delivery.id },
      include: {
        webhook: { select: { id: true, url: true } },
        event: { select: { id: true, eventType: true } },
      },
    });
  },

  /**
   * Executes a single HTTP POST delivery attempt with SSRF validation, HMAC signature headers,
   * strict timeout enforcement, and exponential backoff scheduling on failure.
   */
  async processDelivery(deliveryId: string): Promise<void> {
    const delivery = await prisma.webhookDelivery.findUnique({
      where: { id: deliveryId },
      include: {
        webhook: true,
        event: true,
      },
    });

    if (!delivery || !delivery.webhook || !delivery.event) return;
    if (delivery.status === "DELIVERED") return;
    if (!delivery.webhook.isActive && delivery.event.eventType !== "webhook.test") {
      await prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: { status: "FAILED", errorMessage: "Webhook endpoint is disabled." },
      });
      return;
    }

    const nextAttempt = delivery.attemptNumber + 1;
    const startMs = Date.now();

    // Re-validate SSRF right before making network request (prevents DNS rebinding)
    const ssrf = await validateOutboundUrl(delivery.webhook.url);
    if (!ssrf.valid) {
      await prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          attemptNumber: nextAttempt,
          status: "FAILED",
          errorMessage: `SSRF guard blocked delivery: ${ssrf.error}`,
        },
      });
      return;
    }

    const secret = decryptSecret(delivery.webhook.encryptedSecret);
    const timestampSec = Math.floor(Date.now() / 1000);
    const bodyObject = {
      id: delivery.event.id,
      event: delivery.event.eventType,
      project_id: delivery.projectId,
      created_at: delivery.event.createdAt.toISOString(),
      data: delivery.event.payload,
    };
    const rawBody = JSON.stringify(bodyObject);
    const hooklaneSig = signWebhookPayload(secret, timestampSec, rawBody);
    const metaHubSig = signMetaHubSignature(secret, rawBody);

    let httpStatus: number | null = null;
    let responseBody: string | null = null;
    let errorMessage: string | null = null;

    try {
      const response = await fetch(delivery.webhook.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "Hooklane-Webhooks/1.0",
          "X-Hooklane-Event": delivery.event.eventType,
          "X-Hooklane-Event-Id": delivery.event.id,
          "X-Hooklane-Delivery-Id": delivery.id,
          "X-Hooklane-Timestamp": String(timestampSec),
          "X-Hooklane-Signature-256": hooklaneSig,
          "X-Hub-Signature-256": metaHubSig,
        },
        body: rawBody,
        redirect: "error", // Prevent HTTP 30x redirects bypassing SSRF check
        signal: AbortSignal.timeout(config.webhookTimeoutMs),
      });

      httpStatus = response.status;
      const text = await response.text().catch(() => "");
      responseBody = text.slice(0, 2048);

      if (response.ok) {
        const latencyMs = Date.now() - startMs;
        await prisma.$transaction([
          prisma.webhookDelivery.update({
            where: { id: delivery.id },
            data: {
              attemptNumber: nextAttempt,
              status: "DELIVERED",
              httpStatus,
              latencyMs,
              responseBody,
              errorMessage: null,
              nextRetryAt: null,
              deliveredAt: new Date(),
            },
          }),
          prisma.webhookEndpoint.update({
            where: { id: delivery.webhookId },
            data: {
              failureCount: 0,
              lastDeliveredAt: new Date(),
            },
          }),
        ]);
        return;
      }

      errorMessage = `Endpoint returned HTTP ${response.status}`;
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : "Network error during webhook delivery";
    }

    const latencyMs = Date.now() - startMs;
    const shouldRetry = nextAttempt < delivery.maxAttempts;
    const backoffDelay =
      RETRY_DELAYS_MS[Math.min(nextAttempt - 1, RETRY_DELAYS_MS.length - 1)] || 1_800_000;
    const nextRetryAt = shouldRetry ? new Date(Date.now() + backoffDelay) : null;

    await prisma.$transaction([
      prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          attemptNumber: nextAttempt,
          status: shouldRetry ? "RETRYING" : "FAILED",
          httpStatus,
          latencyMs,
          responseBody,
          errorMessage: errorMessage?.slice(0, 500) || null,
          nextRetryAt,
        },
      }),
      prisma.webhookEndpoint.update({
        where: { id: delivery.webhookId },
        data: { failureCount: { increment: 1 } },
      }),
    ]);

    if (shouldRetry) {
      await queueManager.enqueueWebhookDelivery(delivery.id, backoffDelay);
    }
  },
};
