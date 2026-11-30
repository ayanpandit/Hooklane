# Logging & Observability Service

- **Source Files:**
  - `packages/src/services/logs/logging.service.ts`
  - `packages/src/modules/logs/logs.controller.ts`, `logs.routes.ts`
  - `packages/src/utils/crypto.ts` (`redactSensitiveData`)
- **Database Models:** `ApiLog`, `DomainEvent`, `WebhookDelivery`

---

## 1. Responsibilities

Provides structured, tenant-isolated observability across API executions (`/v1/*` and `/sandbox/send`), domain lifecycle events, and asynchronous webhook delivery tracking without leaking credentials or sensitive payloads.

---

## 2. Recorded Telemetry

- **`ApiLog` (`api_logs`):**
  - `requestId` / trace ID (`hl_tr_...`)
  - `projectId` & nullable `credentialId`
  - `method`, `endpoint`, `statusCode`, `latencyMs`
  - Classified `errorCode`
  - `safeMetadata` (type, masked phone `91********10`, messageId, source)
- **`DomainEvent` (`domain_events`):**
  - Chronological ledger of `message.*`, `connection.*`, `credential.*`, and `webhook.*` state transitions.

---

## 3. Secret Redaction Guarantees

Every metadata object passes through `redactSensitiveData(...)` prior to persistence:
- Keys matching `authorization`, `cookie`, `token`, `secret`, `password`, `api_key`, `encryptedConfig`, `encryptedSecret` are replaced with `[REDACTED]`.
- Raw string tokens starting with `hl_live_`, `whsec_`, or `Bearer ` are masked.
- Recipient numbers inside operational logs use `maskPhoneNumber`.
