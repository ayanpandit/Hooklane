# Hooklane Database Schema Documentation

This document describes the PostgreSQL database architecture used by Hooklane via **Prisma ORM v6** on Neon PostgreSQL.

---

## 1. Entity Relationship Overview

```text
User ──┬──< Session
       ├──< VerificationToken
       ├──< PasswordResetToken
       └──< Project ──┬── 1:1 ── Connection ──┬──< ConnectionSession (AES-256-GCM Signal Keys)
                      │                       └──< Message
                      ├── 1:1 ── ProjectPolicy
                      ├──< ApiCredential ──────< ApiLog
                      ├──< Contact ────────────< Message
                      ├──< MediaAsset ─────────< Message
                      ├──< WebhookEndpoint ────< WebhookDelivery
                      ├──< DomainEvent ────────< WebhookDelivery
                      └──< ApiLog
```

All tenant resources cascade on `Project` deletion (`onDelete: Cascade`), ensuring zero orphaned credentials, session keys, logs, or deliveries when a project is deleted.

---

## 2. Core Identity & Project Tables

- **`users`**: `id`, `email` (unique), `name`, `passwordHash` (bcrypt), `isEmailVerified`, timestamps.
- **`sessions`**: `id`, `userId`, `token` (unique), `expiresAt`, `revoked`, `userAgent`, `ipAddress`.
- **`verification_tokens`**: SHA-256 hashed one-time email verification tokens.
- **`password_reset_tokens`**: SHA-256 hashed one-time reset tokens (`used` flag).
- **`projects`**: `id`, `userId`, `name` (1–100 chars), timestamps.

---

## 3. WhatsApp Platform & Messaging Tables

### 3.1. `connections`
Maps `1:1` per project (`projectId` unique):
- `phoneNumberId` (`hl_<12hex>` unique Hooklane instance identifier)
- `externalPhoneNumberId` (Meta Cloud API Phone Number ID when `provider = META_CLOUD`)
- `provider`: `BAILEYS` | `META_CLOUD`
- `status`: `DISCONNECTED` | `CONNECTING` | `QR_READY` | `CONNECTED` | `RECONNECTING` | `LOGGED_OUT` | `ERROR`
- `phoneNumber`, `jid`, `displayName`, `qrCodeData`, `qrExpiresAt`
- `encryptedConfig` (AES-256-GCM encrypted Meta credentials JSON)
- `capabilities` (JSON capability contract), `reconnectAttempts`, `lastConnectedAt`, `lastDisconnectedAt`, `lastError`.

### 3.2. `connection_sessions`
AES-256-GCM encrypted Baileys v7 Multi-Device state (`creds`, `pre-key`, `session`, `sender-key`, `app-state-sync-key`, `lid-mapping`, etc.) keyed by `@@unique([connectionId, category, keyId])`.

### 3.3. `api_credentials`
- `keyPrefix` (`hl_live_xxxxxxxx`), `keyHash` (unique SHA-256 hex digest — plaintext never stored)
- `scopes` (`messages:send`, `messages:read`, `media:read`, `media:write`, `webhooks:manage`)
- `status` (`ACTIVE` | `REVOKED`), `expiresAt`, `lastUsedAt`, `usageCount`, `rotatedFromId`, `revokedAt`.

### 3.4. `contacts`
- `@@unique([projectId, waId])`, `jid`, `profileName`, `optedOut`, `optedOutAt`, `lastInboundAt`, `lastOutboundAt`.

### 3.5. `media_assets`
- `provider`, `mimeType`, `fileName`, `sizeBytes`, `sha256`, `storageKey` (unique object storage path `{projectId}/{assetId}.{ext}`), `direction` (`INBOUND` | `OUTBOUND`), `expiresAt`.

### 3.6. `messages`
- `direction` (`INBOUND` | `OUTBOUND`), `source` (`API` | `SANDBOX` | `PLAYGROUND` | `PROVIDER_INBOUND`)
- `provider`, `providerMessageId`, `idempotencyKey` (`@@unique([projectId, idempotencyKey])`)
- `recipientOrSender`, `type` (`TEXT` | `IMAGE` | `DOCUMENT` | `AUDIO` | `VIDEO` | `INTERACTIVE` | `TEMPLATE` | `UNKNOWN`)
- `content`, `rawPayload`, `status` (`QUEUED` | `SENT` | `DELIVERED` | `READ` | `FAILED` | `RECEIVED`)
- `errorCode`, `errorMessage`, `sentAt`, `deliveredAt`, `readAt`, `failedAt`.

### 3.7. `webhook_endpoints`
- `url`, `description`, `encryptedSecret` (AES-256-GCM), `secretPrefix`, `events[]`, `isActive`, `failureCount`, `lastDeliveredAt`.

### 3.8. `domain_events`
- Immutable event log (`eventType`, `aggregateType`, `aggregateId`, `payload`).

### 3.9. `webhook_deliveries`
- `@@unique([webhookId, eventId])`, `attemptNumber`, `maxAttempts`, `status` (`PENDING` | `DELIVERED` | `RETRYING` | `FAILED`), `httpStatus`, `latencyMs`, `responseBody`, `errorMessage`, `nextRetryAt`, `deliveredAt`.

### 3.10. `api_logs`
- `requestId`, `projectId`, `credentialId`, `method`, `endpoint`, `statusCode`, `latencyMs`, `errorCode`, `safeMetadata` (secret-redacted), `ipAddress`, `userAgent`.

### 3.11. `project_policies`
- `projectId` (unique), `rateLimitPerMinute`, `dailyMessageQuota`, `duplicateWindowSeconds`, `enforceOptOut`, `circuitBreakerThreshold`, `circuitBreakerOpenUntil`, `consecutiveFailures`, `paused`, `allowedRecipients[]`, `blockedRecipients[]`.

---

## 4. Schema Sync Commands

```bash
cd packages
npx prisma db push
npx prisma generate
```
