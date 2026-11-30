import { prisma } from "../../config/prisma.js";
import { redactSensitiveData } from "../../utils/crypto.js";

export interface RecordApiLogInput {
  requestId: string;
  projectId: string;
  credentialId?: string | null;
  method: string;
  endpoint: string;
  statusCode: number;
  latencyMs: number;
  errorCode?: string | null;
  safeMetadata?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export const loggingService = {
  /**
   * Records API compatibility / playground / operational logs with guaranteed secret redaction.
   */
  async recordApiLog(input: RecordApiLogInput): Promise<void> {
    try {
      const cleanedMeta = input.safeMetadata
        ? (redactSensitiveData(input.safeMetadata) as object)
        : undefined;

      await prisma.apiLog.create({
        data: {
          requestId: input.requestId,
          projectId: input.projectId,
          credentialId: input.credentialId ?? null,
          method: input.method.toUpperCase(),
          endpoint: input.endpoint,
          statusCode: input.statusCode,
          latencyMs: Math.max(0, Math.round(input.latencyMs)),
          errorCode: input.errorCode ?? null,
          safeMetadata: cleanedMeta,
          ipAddress: input.ipAddress ?? null,
          userAgent: input.userAgent ? input.userAgent.slice(0, 250) : null,
        },
      });
    } catch (err) {
      console.error("[LoggingService] Failed to persist API log:", err);
    }
  },

  async listApiLogs(
    projectId: string,
    opts: { page?: number; limit?: number; statusCode?: number; method?: string }
  ) {
    const page = Math.max(1, opts.page || 1);
    const limit = Math.min(100, Math.max(1, opts.limit || 25));
    const where: Record<string, unknown> = { projectId };
    if (opts.statusCode) where.statusCode = opts.statusCode;
    if (opts.method) where.method = opts.method.toUpperCase();

    const [items, total] = await Promise.all([
      prisma.apiLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          credential: {
            select: { id: true, name: true, keyPrefix: true },
          },
        },
      }),
      prisma.apiLog.count({ where }),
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

  async listDomainEvents(
    projectId: string,
    opts: { page?: number; limit?: number; eventType?: string }
  ) {
    const page = Math.max(1, opts.page || 1);
    const limit = Math.min(100, Math.max(1, opts.limit || 25));
    const where: Record<string, unknown> = { projectId };
    if (opts.eventType) where.eventType = opts.eventType;

    const [items, total] = await Promise.all([
      prisma.domainEvent.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.domainEvent.count({ where }),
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
};
