import { Queue, Worker, Job } from "bullmq";
import { Redis } from "ioredis";
import { config } from "../config/env.js";
import { ensureRedisConnected } from "../config/redis.js";

export interface WebhookJobData {
  deliveryId: string;
}

type WebhookProcessor = (deliveryId: string) => Promise<void>;

/**
 * Coordinates BullMQ background queues (Redis-backed) with a deterministic
 * in-process timer fallback when Redis is temporarily unavailable.
 */
class QueueManager {
  private webhookQueue: Queue<WebhookJobData> | null = null;
  private webhookWorker: Worker<WebhookJobData> | null = null;
  private queueConnection: Redis | null = null;
  private workerConnection: Redis | null = null;
  private processor: WebhookProcessor | null = null;
  private initialized = false;
  private bullActive = false;

  async initWebhookQueue(processor: WebhookProcessor): Promise<{ mode: "bullmq" | "fallback" }> {
    this.processor = processor;
    if (this.initialized) {
      return { mode: this.bullActive ? "bullmq" : "fallback" };
    }

    const redisReady = await ensureRedisConnected();
    if (!redisReady) {
      this.initialized = true;
      this.bullActive = false;
      return { mode: "fallback" };
    }

    try {
      this.queueConnection = new Redis(config.redisUrl, { maxRetriesPerRequest: null });
      this.workerConnection = new Redis(config.redisUrl, { maxRetriesPerRequest: null });

      this.webhookQueue = new Queue<WebhookJobData>("hooklane-webhook-delivery", {
        connection: this.queueConnection,
        defaultJobOptions: {
          removeOnComplete: 500,
          removeOnFail: 500,
        },
      });

      this.webhookWorker = new Worker<WebhookJobData>(
        "hooklane-webhook-delivery",
        async (job: Job<WebhookJobData>) => {
          if (this.processor) {
            await this.processor(job.data.deliveryId);
          }
        },
        {
          connection: this.workerConnection,
          concurrency: 10,
        }
      );

      this.webhookWorker.on("error", (err) => {
        console.error("[BullMQ Webhook Worker Error]", err.message);
      });

      this.initialized = true;
      this.bullActive = true;
      return { mode: "bullmq" };
    } catch (err) {
      console.warn("[QueueManager] Falling back to in-process async dispatcher:", err);
      this.initialized = true;
      this.bullActive = false;
      return { mode: "fallback" };
    }
  }

  async enqueueWebhookDelivery(deliveryId: string, delayMs = 0): Promise<void> {
    if (this.bullActive && this.webhookQueue) {
      await this.webhookQueue.add(
        "deliver",
        { deliveryId },
        {
          delay: delayMs > 0 ? delayMs : undefined,
          jobId: `${deliveryId}-${Date.now()}`,
        }
      );
      return;
    }

    // Async fallback non-blocking dispatch when BullMQ is not initialized
    if (this.processor) {
      const timer = setTimeout(() => {
        this.processor?.(deliveryId).catch((err) => {
          console.error(`[Webhook Fallback Error] delivery=${deliveryId}:`, err);
        });
      }, Math.max(0, delayMs));
      timer.unref();
    }
  }

  getStatus() {
    return {
      initialized: this.initialized,
      mode: this.bullActive ? "bullmq-redis" : "async-fallback",
    };
  }

  async shutdown(): Promise<void> {
    if (this.webhookWorker) {
      await this.webhookWorker.close().catch(() => {});
      this.webhookWorker = null;
    }
    if (this.webhookQueue) {
      await this.webhookQueue.close().catch(() => {});
      this.webhookQueue = null;
    }
    if (this.workerConnection) {
      await this.workerConnection.quit().catch(() => this.workerConnection?.disconnect());
      this.workerConnection = null;
    }
    if (this.queueConnection) {
      await this.queueConnection.quit().catch(() => this.queueConnection?.disconnect());
      this.queueConnection = null;
    }
    this.initialized = false;
    this.bullActive = false;
  }
}

export const queueManager = new QueueManager();
