import { Redis } from "ioredis";
import { config } from "./env.js";

let sharedRedis: Redis | null = null;
let redisAvailable = false;

/**
 * Returns a shared Redis client configured for BullMQ and rate-limit coordination.
 * Uses lazy connection and non-blocking error handling so the API can report degraded
 * queue health instead of crashing if Redis restarts transiently.
 */
export function getRedisClient(): Redis {
  if (!sharedRedis) {
    sharedRedis = new Redis(config.redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: true,
      retryStrategy(times) {
        if (times > 5) return null;
        return Math.min(times * 250, 2000);
      },
    });

    sharedRedis.on("ready", () => {
      redisAvailable = true;
    });

    sharedRedis.on("error", () => {
      redisAvailable = false;
    });

    sharedRedis.on("close", () => {
      redisAvailable = false;
    });
  }
  return sharedRedis;
}

export async function ensureRedisConnected(): Promise<boolean> {
  try {
    const client = getRedisClient();
    if (client.status === "ready") {
      redisAvailable = true;
      return true;
    }
    if (client.status === "wait") {
      await client.connect();
    }
    const pong = await client.ping();
    redisAvailable = pong === "PONG";
    return redisAvailable;
  } catch {
    redisAvailable = false;
    return false;
  }
}

export function isRedisAvailable(): boolean {
  return redisAvailable && sharedRedis?.status === "ready";
}

export async function closeRedis(): Promise<void> {
  if (sharedRedis) {
    try {
      await sharedRedis.quit();
    } catch {
      sharedRedis.disconnect();
    }
    sharedRedis = null;
    redisAvailable = false;
  }
}
