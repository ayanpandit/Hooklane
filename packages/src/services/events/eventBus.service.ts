import { EventEmitter } from "node:events";
import { DomainEvent } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { redactSensitiveData } from "../../utils/crypto.js";

export type HooklaneEventType =
  | "message.received"
  | "message.sent"
  | "message.delivered"
  | "message.read"
  | "message.failed"
  | "connection.qr_ready"
  | "connection.connected"
  | "connection.disconnected"
  | "connection.error"
  | "credential.created"
  | "credential.rotated"
  | "credential.revoked"
  | "webhook.test";

export const WEBHOOK_SUBSCRIBABLE_EVENTS: HooklaneEventType[] = [
  "message.received",
  "message.sent",
  "message.delivered",
  "message.read",
  "message.failed",
  "connection.connected",
  "connection.disconnected",
];

type WebhookDispatcher = (event: DomainEvent) => Promise<void>;

export interface LiveStreamMessage {
  eventType: string;
  projectId: string;
  data: unknown;
  timestamp: string;
}

/**
 * Coordinates durable domain event persistence, in-process SSE broadcasting
 * for connected dashboard clients, and non-blocking webhook fan-out.
 */
class EventBusService {
  private readonly emitter = new EventEmitter();
  private webhookDispatcher: WebhookDispatcher | null = null;

  constructor() {
    this.emitter.setMaxListeners(500);
  }

  registerWebhookDispatcher(dispatcher: WebhookDispatcher): void {
    this.webhookDispatcher = dispatcher;
  }

  /**
   * Broadcasts an ephemeral live signal (such as QR updates or transient connection steps)
   * directly to connected SSE clients without inflating the durable event table.
   */
  publishLiveSignal(projectId: string, eventType: string, data: unknown): void {
    const payload: LiveStreamMessage = {
      eventType,
      projectId,
      data,
      timestamp: new Date().toISOString(),
    };
    this.emitter.emit(`project:${projectId}`, payload);
  }

  subscribeProjectStream(
    projectId: string,
    listener: (msg: LiveStreamMessage) => void
  ): () => void {
    const channel = `project:${projectId}`;
    this.emitter.on(channel, listener);
    return () => {
      this.emitter.off(channel, listener);
    };
  }

  /**
   * Persists a durable DomainEvent, notifies live SSE listeners, and dispatches webhooks asynchronously.
   */
  async emitDomainEvent(params: {
    projectId: string;
    eventType: HooklaneEventType;
    aggregateType: "message" | "connection" | "credential" | "webhook";
    aggregateId: string;
    payload: Record<string, unknown>;
    dispatchWebhook?: boolean;
  }): Promise<DomainEvent> {
    const sanitizedPayload = redactSensitiveData(params.payload) as object;

    const event = await prisma.domainEvent.create({
      data: {
        projectId: params.projectId,
        eventType: params.eventType,
        aggregateType: params.aggregateType,
        aggregateId: params.aggregateId,
        payload: sanitizedPayload,
      },
    });

    this.publishLiveSignal(params.projectId, params.eventType, {
      eventId: event.id,
      aggregateType: event.aggregateType,
      aggregateId: event.aggregateId,
      payload: event.payload,
    });

    if (params.dispatchWebhook !== false && this.webhookDispatcher) {
      // Never block the request or messaging loop on webhook fanout
      Promise.resolve(this.webhookDispatcher(event)).catch((err) => {
        console.error(`[EventBus] Failed dispatching webhook for event ${event.id}:`, err);
      });
    }

    return event;
  }
}

export const eventBus = new EventBusService();
