import { FastifyRequest, FastifyReply } from "fastify";
import crypto from "node:crypto";
import { credentialsService, VerifiedCredential } from "../services/credentials/credentials.service.js";
import { formatMetaCompatError } from "../utils/errors.js";

declare module "fastify" {
  interface FastifyRequest {
    apiCredential?: VerifiedCredential;
  }
}

/**
 * Authenticates external developer API requests (`/v1/*`) using project-scoped Bearer API keys.
 * Supports optional permission scope checking.
 */
export function authenticateApiKey(requiredScope?: string) {
  return async function apiKeyGuard(request: FastifyRequest, reply: FastifyReply) {
    const traceId = `hl_tr_${crypto.randomBytes(6).toString("hex")}`;
    const authHeader = request.headers.authorization;
    const altHeader = request.headers["x-api-key"];

    let rawKey: string | undefined;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      rawKey = authHeader.slice(7).trim();
    } else if (typeof altHeader === "string" && altHeader.trim().length > 0) {
      rawKey = altHeader.trim();
    }

    if (!rawKey) {
      const formatted = formatMetaCompatError(
        {
          name: "AppError",
          message: "Missing API key. Supply Authorization: Bearer <hl_live_...> header.",
          statusCode: 401,
          code: "MISSING_API_KEY",
          metaSubcode: 463,
        } as unknown,
        traceId
      );
      return reply.status(401).send(formatted.body);
    }

    try {
      const verified = await credentialsService.verifyApiKey(rawKey, requiredScope);
      request.apiCredential = verified;
    } catch (err) {
      const formatted = formatMetaCompatError(err, traceId);
      return reply.status(formatted.statusCode).send(formatted.body);
    }
  };
}
