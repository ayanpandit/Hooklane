import crypto from "node:crypto";
import { ProjectPolicy } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { getRedisClient, isRedisAvailable } from "../../config/redis.js";
import { AppError } from "../../utils/errors.js";
import { normalizePhoneNumber, validateOutboundUrl } from "../../utils/crypto.js";

// In-memory fallback sliding windows when Redis is temporarily unavailable
const memoryRateWindows = new Map<string, number[]>();
const memoryDupHashes = new Map<string, number>();

export interface OutboundPolicyCheckInput {
  projectId: string;
  recipientRaw: string;
  messageType: string;
  fingerprintPayload: string;
  mediaUrl?: string;
}

export interface PolicyUpdateInput {
  rateLimitPerMinute?: number;
  dailyMessageQuota?: number;
  duplicateWindowSeconds?: number;
  enforceOptOut?: boolean;
  circuitBreakerThreshold?: number;
  paused?: boolean;
  resetCircuitBreaker?: boolean;
  allowedRecipients?: string[];
  blockedRecipients?: string[];
}

export const policyService = {
  async ensurePolicy(projectId: string): Promise<ProjectPolicy> {
    return prisma.projectPolicy.upsert({
      where: { projectId },
      update: {},
      create: { projectId },
    });
  },

  async updatePolicy(projectId: string, input: PolicyUpdateInput): Promise<ProjectPolicy> {
    await this.ensurePolicy(projectId);

    if (
      input.rateLimitPerMinute !== undefined &&
      (!Number.isInteger(input.rateLimitPerMinute) || input.rateLimitPerMinute < 1 || input.rateLimitPerMinute > 600)
    ) {
      throw new AppError("rateLimitPerMinute must be an integer between 1 and 600.", 400, "INVALID_POLICY");
    }

    if (
      input.dailyMessageQuota !== undefined &&
      (!Number.isInteger(input.dailyMessageQuota) || input.dailyMessageQuota < 1 || input.dailyMessageQuota > 100000)
    ) {
      throw new AppError("dailyMessageQuota must be an integer between 1 and 100000.", 400, "INVALID_POLICY");
    }

    if (
      input.duplicateWindowSeconds !== undefined &&
      (!Number.isInteger(input.duplicateWindowSeconds) || input.duplicateWindowSeconds < 0 || input.duplicateWindowSeconds > 300)
    ) {
      throw new AppError("duplicateWindowSeconds must be an integer between 0 and 300.", 400, "INVALID_POLICY");
    }

    if (
      input.circuitBreakerThreshold !== undefined &&
      (!Number.isInteger(input.circuitBreakerThreshold) || input.circuitBreakerThreshold < 2 || input.circuitBreakerThreshold > 50)
    ) {
      throw new AppError("circuitBreakerThreshold must be between 2 and 50.", 400, "INVALID_POLICY");
    }

    const normalizeList = (list?: string[]) => {
      if (!list) return undefined;
      const out: string[] = [];
      for (const raw of list) {
        const clean = normalizePhoneNumber(raw);
        if (clean) out.push(clean);
      }
      return Array.from(new Set(out));
    };

    return prisma.projectPolicy.update({
      where: { projectId },
      data: {
        ...(input.rateLimitPerMinute !== undefined ? { rateLimitPerMinute: input.rateLimitPerMinute } : {}),
        ...(input.dailyMessageQuota !== undefined ? { dailyMessageQuota: input.dailyMessageQuota } : {}),
        ...(input.duplicateWindowSeconds !== undefined ? { duplicateWindowSeconds: input.duplicateWindowSeconds } : {}),
        ...(input.enforceOptOut !== undefined ? { enforceOptOut: Boolean(input.enforceOptOut) } : {}),
        ...(input.circuitBreakerThreshold !== undefined ? { circuitBreakerThreshold: input.circuitBreakerThreshold } : {}),
        ...(input.paused !== undefined ? { paused: Boolean(input.paused) } : {}),
        ...(input.resetCircuitBreaker ? { circuitBreakerOpenUntil: null, consecutiveFailures: 0 } : {}),
        ...(input.allowedRecipients !== undefined ? { allowedRecipients: normalizeList(input.allowedRecipients) } : {}),
        ...(input.blockedRecipients !== undefined ? { blockedRecipients: normalizeList(input.blockedRecipients) } : {}),
      },
    });
  },

  /**
   * Central security & messaging policy gate invoked before any outbound WhatsApp dispatch.
   * Enforces pause switches, circuit breaker, recipient hygiene, opt-out compliance,
   * allow/block lists, SSRF protection for external media links, rate limiting, daily quotas,
   * and sliding-window duplicate send suppression.
   */
  async enforceOutboundPolicy(input: OutboundPolicyCheckInput): Promise<{ normalizedWaId: string }> {
    const policy = await this.ensurePolicy(input.projectId);

    if (policy.paused) {
      throw new AppError(
        "Outbound messaging is currently paused by project policy.",
        403,
        "PROJECT_MESSAGING_PAUSED"
      );
    }

    if (policy.circuitBreakerOpenUntil && policy.circuitBreakerOpenUntil > new Date()) {
      throw new AppError(
        `Messaging circuit breaker is temporarily open due to consecutive provider errors until ${policy.circuitBreakerOpenUntil.toISOString()}.`,
        503,
        "CIRCUIT_BREAKER_OPEN",
        { openUntil: policy.circuitBreakerOpenUntil.toISOString() }
      );
    }

    const normalizedWaId = normalizePhoneNumber(input.recipientRaw);
    if (!normalizedWaId) {
      throw new AppError(
        "Invalid recipient phone number. Provide an E.164 phone number (7 to 15 digits).",
        400,
        "INVALID_RECIPIENT"
      );
    }

    // Blocklist check
    if (policy.blockedRecipients.includes(normalizedWaId)) {
      throw new AppError(
        "Recipient is present on the project's blocked recipients list.",
        403,
        "RECIPIENT_BLOCKED"
      );
    }

    // Allowlist check (if configured, restrict exclusively to allowlist)
    if (policy.allowedRecipients.length > 0 && !policy.allowedRecipients.includes(normalizedWaId)) {
      throw new AppError(
        "Recipient is not in the project's configured allowed recipients list.",
        403,
        "RECIPIENT_NOT_ALLOWLISTED"
      );
    }

    // Contact opt-out compliance check
    if (policy.enforceOptOut) {
      const contact = await prisma.contact.findUnique({
        where: { projectId_waId: { projectId: input.projectId, waId: normalizedWaId } },
        select: { optedOut: true },
      });
      if (contact?.optedOut) {
        throw new AppError(
          "Recipient has opted out of receiving messages from this project.",
          403,
          "RECIPIENT_OPTED_OUT"
        );
      }
    }

    // External media URL SSRF verification
    if (input.mediaUrl) {
      const ssrfResult = await validateOutboundUrl(input.mediaUrl, {
        allowLocalhost: false,
        requireHttpsInProd: true,
      });
      if (!ssrfResult.valid) {
        throw new AppError(
          `Blocked media URL: ${ssrfResult.error}`,
          400,
          "INVALID_MEDIA_URL"
        );
      }
    }

    // Per-minute rate limit enforcement
    await this.checkRateLimit(input.projectId, policy.rateLimitPerMinute);

    // Daily quota enforcement
    const startOfUtcDay = new Date();
    startOfUtcDay.setUTCHours(0, 0, 0, 0);
    const todaySent = await prisma.message.count({
      where: {
        projectId: input.projectId,
        direction: "OUTBOUND",
        createdAt: { gte: startOfUtcDay },
      },
    });
    if (todaySent >= policy.dailyMessageQuota) {
      throw new AppError(
        `Daily outbound message quota (${policy.dailyMessageQuota}) reached for this project.`,
        429,
        "DAILY_QUOTA_EXCEEDED"
      );
    }

    // Duplicate-send protection window
    if (policy.duplicateWindowSeconds > 0) {
      const dupHash = crypto
        .createHash("sha256")
        .update(`${input.projectId}:${normalizedWaId}:${input.messageType}:${input.fingerprintPayload}`)
        .digest("hex");
      await this.checkAndMarkDuplicate(dupHash, policy.duplicateWindowSeconds);
    }

    return { normalizedWaId };
  },

  async checkRateLimit(projectId: string, maxPerMinute: number): Promise<void> {
    if (isRedisAvailable()) {
      const redis = getRedisClient();
      const bucketKey = `hl:rl:${projectId}:${Math.floor(Date.now() / 60_000)}`;
      const count = await redis.incr(bucketKey);
      if (count === 1) {
        await redis.expire(bucketKey, 65);
      }
      if (count > maxPerMinute) {
        throw new AppError(
          `Project messaging rate limit exceeded (${maxPerMinute}/minute).`,
          429,
          "RATE_LIMIT_EXCEEDED"
        );
      }
      return;
    }

    const now = Date.now();
    const cutoff = now - 60_000;
    const recent = (memoryRateWindows.get(projectId) || []).filter((ts) => ts > cutoff);
    if (recent.length >= maxPerMinute) {
      throw new AppError(
        `Project messaging rate limit exceeded (${maxPerMinute}/minute).`,
        429,
        "RATE_LIMIT_EXCEEDED"
      );
    }
    recent.push(now);
    memoryRateWindows.set(projectId, recent);
  },

  async checkAndMarkDuplicate(hash: string, windowSeconds: number): Promise<void> {
    if (isRedisAvailable()) {
      const redis = getRedisClient();
      const setOk = await redis.set(`hl:dup:${hash}`, "1", "EX", windowSeconds, "NX");
      if (!setOk) {
        throw new AppError(
          `Duplicate message detected within ${windowSeconds}s protection window.`,
          409,
          "DUPLICATE_MESSAGE_BLOCKED"
        );
      }
      return;
    }

    const now = Date.now();
    const existingExpiry = memoryDupHashes.get(hash);
    if (existingExpiry && existingExpiry > now) {
      throw new AppError(
        `Duplicate message detected within ${windowSeconds}s protection window.`,
        409,
        "DUPLICATE_MESSAGE_BLOCKED"
      );
    }
    memoryDupHashes.set(hash, now + windowSeconds * 1000);
    // Prune expired entries opportunistically
    if (memoryDupHashes.size > 5000) {
      for (const [k, exp] of memoryDupHashes.entries()) {
        if (exp <= now) memoryDupHashes.delete(k);
      }
    }
  },

  async recordProviderSuccess(projectId: string): Promise<void> {
    await prisma.projectPolicy
      .updateMany({
        where: {
          projectId,
          OR: [{ consecutiveFailures: { gt: 0 } }, { circuitBreakerOpenUntil: { not: null } }],
        },
        data: { consecutiveFailures: 0, circuitBreakerOpenUntil: null },
      })
      .catch(() => {});
  },

  async recordProviderFailure(projectId: string, errorCode: string): Promise<void> {
    // Only provider/transport failures trip the circuit breaker (not user input validation)
    const transientOrProviderCodes = new Set([
      "PROVIDER_ERROR",
      "CONNECTION_UNAVAILABLE",
      "MEDIA_UPLOAD_FAILED",
      "RATE_LIMITED_BY_WHATSAPP",
    ]);
    if (!transientOrProviderCodes.has(errorCode)) return;

    const policy = await this.ensurePolicy(projectId);
    const nextFailures = policy.consecutiveFailures + 1;
    const shouldTrip = nextFailures >= policy.circuitBreakerThreshold;

    await prisma.projectPolicy.update({
      where: { projectId },
      data: {
        consecutiveFailures: nextFailures,
        ...(shouldTrip
          ? { circuitBreakerOpenUntil: new Date(Date.now() + 2 * 60_000) } // 2 min cool-off
          : {}),
      },
    });
  },
};
