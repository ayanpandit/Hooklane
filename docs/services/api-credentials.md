# API Credentials Service

- **Source File:** `packages/src/services/credentials/credentials.service.ts`
- **HTTP Module:** `packages/src/modules/credentials/credentials.controller.ts`, `credentials.routes.ts`
- **Auth Middleware:** `packages/src/middleware/apiKeyAuth.ts`
- **Database Model:** `ApiCredential` (`api_credentials`)

---

## 1. Security Model

Hooklane issues project-scoped Bearer API tokens formatted as `hl_live_<48-hex-chars>` (192 bits of cryptographic entropy).

- **Zero Plaintext Storage:** Only the SHA-256 digest (`keyHash`) and non-sensitive display prefix (`keyPrefix = hl_live_xxxxxxxx`) are persisted in PostgreSQL.
- **One-Time Reveal:** Raw secrets are returned in HTTP JSON responses **exclusively once** upon key creation (`POST`) or key rotation (`POST .../rotate`), and never logged.
- **Project Isolation:** Keys resolve strictly to `credential.projectId`, and `simulatorService` verifies that `/v1/:phoneNumberId/*` matches the project's owned connection.

---

## 2. Scopes & Lifecycle

Supported scopes:
- `messages:send` — dispatch outbound messages via `/v1/:phoneNumberId/messages`
- `messages:read` — read phone capability profiles and message delivery statuses
- `media:write` — upload outbound media files
- `media:read` — download stored inbound/outbound media assets
- `webhooks:manage` — manage programmatic webhook subscriptions

Supported operations:
1. **Create:** Up to 25 active credentials per project with optional `expiresInDays` (`1..3650`).
2. **Rotate:** Atomically revokes the existing key inside a Prisma `$transaction`, generates a fresh hashed credential carrying `rotatedFromId`, and returns the new secret once.
3. **Revoke:** Immediately sets `status: REVOKED` and `revokedAt`, causing `verifyApiKey` to reject requests with HTTP `401`.
4. **Usage Tracking:** Atomically updates `usageCount` and `lastUsedAt` without blocking the request path.
