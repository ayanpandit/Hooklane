import crypto from "node:crypto";
import { prisma } from "../../config/prisma.js";
import { hashToken } from "../../utils/token.js";
import { AppError } from "../../utils/errors.js";

export const DEFAULT_CREDENTIAL_SCOPES = [
  "messages:send",
  "messages:read",
  "media:read",
  "media:write",
  "webhooks:manage",
] as const;

export const ALLOWED_CREDENTIAL_SCOPES = new Set<string>(DEFAULT_CREDENTIAL_SCOPES);

export interface CreateCredentialInput {
  projectId: string;
  name: string;
  scopes?: string[];
  expiresInDays?: number | null;
}

export interface CredentialSummary {
  id: string;
  projectId: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  status: string;
  expiresAt: Date | null;
  lastUsedAt: Date | null;
  usageCount: number;
  rotatedFromId: string | null;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface VerifiedCredential {
  id: string;
  projectId: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
}

function generateRawApiKey(): { rawKey: string; keyPrefix: string; keyHash: string } {
  const randomPart = crypto.randomBytes(24).toString("hex"); // 48 chars = 192 bits entropy
  const rawKey = `hl_live_${randomPart}`;
  const keyPrefix = rawKey.slice(0, 16); // e.g. "hl_live_a1b2c3d4"
  const keyHash = hashToken(rawKey);
  return { rawKey, keyPrefix, keyHash };
}

function normalizeScopes(scopes?: string[]): string[] {
  if (!scopes || scopes.length === 0) return [...DEFAULT_CREDENTIAL_SCOPES];
  const filtered = scopes.filter((s) => typeof s === "string" && ALLOWED_CREDENTIAL_SCOPES.has(s));
  if (filtered.length === 0) {
    throw new AppError("At least one valid scope is required.", 400, "INVALID_SCOPES", {
      allowedScopes: Array.from(ALLOWED_CREDENTIAL_SCOPES),
    });
  }
  return Array.from(new Set(filtered));
}

export const credentialsService = {
  async listByProject(projectId: string): Promise<CredentialSummary[]> {
    return prisma.apiCredential.findMany({
      where: { projectId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        projectId: true,
        name: true,
        keyPrefix: true,
        scopes: true,
        status: true,
        expiresAt: true,
        lastUsedAt: true,
        usageCount: true,
        rotatedFromId: true,
        revokedAt: true,
        createdAt: true,
      },
    });
  },

  async createCredential(input: CreateCredentialInput): Promise<{
    credential: CredentialSummary;
    rawKey: string;
  }> {
    const trimmedName = input.name?.trim();
    if (!trimmedName || trimmedName.length > 80) {
      throw new AppError("Credential name is required (1-80 characters).", 400, "INVALID_CREDENTIAL_NAME");
    }

    const scopes = normalizeScopes(input.scopes);

    let expiresAt: Date | null = null;
    if (input.expiresInDays !== undefined && input.expiresInDays !== null) {
      if (!Number.isFinite(input.expiresInDays) || input.expiresInDays < 1 || input.expiresInDays > 3650) {
        throw new AppError("expiresInDays must be between 1 and 3650.", 400, "INVALID_EXPIRY");
      }
      expiresAt = new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000);
    }

    const activeCount = await prisma.apiCredential.count({
      where: { projectId: input.projectId, status: "ACTIVE" },
    });
    if (activeCount >= 25) {
      throw new AppError("Maximum of 25 active API credentials per project reached.", 400, "CREDENTIAL_LIMIT_REACHED");
    }

    const { rawKey, keyPrefix, keyHash } = generateRawApiKey();

    const credential = await prisma.apiCredential.create({
      data: {
        projectId: input.projectId,
        name: trimmedName,
        keyPrefix,
        keyHash,
        scopes,
        status: "ACTIVE",
        expiresAt,
      },
      select: {
        id: true,
        projectId: true,
        name: true,
        keyPrefix: true,
        scopes: true,
        status: true,
        expiresAt: true,
        lastUsedAt: true,
        usageCount: true,
        rotatedFromId: true,
        revokedAt: true,
        createdAt: true,
      },
    });

    return { credential, rawKey };
  },

  async rotateCredential(
    projectId: string,
    credentialId: string
  ): Promise<{ credential: CredentialSummary; rawKey: string }> {
    const existing = await prisma.apiCredential.findFirst({
      where: { id: credentialId, projectId },
    });

    if (!existing) {
      throw new AppError("API credential not found.", 404, "CREDENTIAL_NOT_FOUND");
    }

    if (existing.status === "REVOKED") {
      throw new AppError("Cannot rotate an already revoked credential.", 400, "CREDENTIAL_REVOKED");
    }

    const { rawKey, keyPrefix, keyHash } = generateRawApiKey();
    const now = new Date();

    const [, rotated] = await prisma.$transaction([
      prisma.apiCredential.update({
        where: { id: existing.id },
        data: { status: "REVOKED", revokedAt: now },
      }),
      prisma.apiCredential.create({
        data: {
          projectId,
          name: existing.name,
          keyPrefix,
          keyHash,
          scopes: existing.scopes,
          status: "ACTIVE",
          expiresAt: existing.expiresAt,
          rotatedFromId: existing.id,
        },
        select: {
          id: true,
          projectId: true,
          name: true,
          keyPrefix: true,
          scopes: true,
          status: true,
          expiresAt: true,
          lastUsedAt: true,
          usageCount: true,
          rotatedFromId: true,
          revokedAt: true,
          createdAt: true,
        },
      }),
    ]);

    return { credential: rotated, rawKey };
  },

  async revokeCredential(projectId: string, credentialId: string): Promise<CredentialSummary> {
    const existing = await prisma.apiCredential.findFirst({
      where: { id: credentialId, projectId },
    });

    if (!existing) {
      throw new AppError("API credential not found.", 404, "CREDENTIAL_NOT_FOUND");
    }

    if (existing.status === "REVOKED") {
      return existing;
    }

    return prisma.apiCredential.update({
      where: { id: existing.id },
      data: { status: "REVOKED", revokedAt: new Date() },
      select: {
        id: true,
        projectId: true,
        name: true,
        keyPrefix: true,
        scopes: true,
        status: true,
        expiresAt: true,
        lastUsedAt: true,
        usageCount: true,
        rotatedFromId: true,
        revokedAt: true,
        createdAt: true,
      },
    });
  },

  /**
   * Verifies a presented raw Bearer key against hashed DB records, enforcing status,
   * expiry, and optional required scope, then increments safe usage telemetry.
   */
  async verifyApiKey(rawKey: string, requiredScope?: string): Promise<VerifiedCredential> {
    if (!rawKey || !rawKey.startsWith("hl_live_") || rawKey.length < 32) {
      throw new AppError("Invalid API key format.", 401, "INVALID_API_KEY", undefined, 463);
    }

    const keyHash = hashToken(rawKey);
    const cred = await prisma.apiCredential.findUnique({
      where: { keyHash },
    });

    if (!cred) {
      throw new AppError("Invalid API key.", 401, "INVALID_API_KEY", undefined, 463);
    }

    if (cred.status !== "ACTIVE") {
      throw new AppError("API key has been revoked.", 401, "API_KEY_REVOKED", undefined, 463);
    }

    if (cred.expiresAt && cred.expiresAt < new Date()) {
      throw new AppError("API key has expired.", 401, "API_KEY_EXPIRED", undefined, 463);
    }

    if (requiredScope && !cred.scopes.includes(requiredScope)) {
      throw new AppError(
        `API key lacks required permission scope '${requiredScope}'.`,
        403,
        "INSUFFICIENT_SCOPE",
        { requiredScope }
      );
    }

    // Fire-and-forget usage metric increment (non-blocking)
    prisma.apiCredential
      .update({
        where: { id: cred.id },
        data: {
          lastUsedAt: new Date(),
          usageCount: { increment: 1 },
        },
      })
      .catch(() => {});

    return {
      id: cred.id,
      projectId: cred.projectId,
      name: cred.name,
      keyPrefix: cred.keyPrefix,
      scopes: cred.scopes,
    };
  },
};
