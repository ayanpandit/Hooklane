# Security & Messaging Policy Service

- **Source Files:**
  - `packages/src/services/policy/policy.service.ts`
  - `packages/src/utils/crypto.ts`
  - `packages/src/middleware/projectAuth.ts`
  - `packages/src/modules/policy/policy.controller.ts`, `policy.routes.ts`
- **Database Models:** `ProjectPolicy`, `Contact`

---

## 1. Purpose

Centralizes anti-abuse guardrails, tenant isolation, recipient hygiene, consent compliance, rate controls, and provider reliability protections across both `/v1/*` API calls and the Dashboard Sandbox.

---

## 2. Safeguards Enforced Before Outbound Send (`enforceOutboundPolicy`)

1. **Emergency Pause Check:** Rejects immediately with `403 PROJECT_MESSAGING_PAUSED` if paused.
2. **Circuit Breaker:** Automatically trips for 2 minutes (`503 CIRCUIT_BREAKER_OPEN`) after `circuitBreakerThreshold` (default `5`) consecutive transient provider failures (`PROVIDER_ERROR`, `CONNECTION_UNAVAILABLE`, `RATE_LIMITED_BY_WHATSAPP`), protecting WhatsApp sessions from sustained error loops.
3. **E.164 Validation:** Strips non-digits and enforces 7–15 digit phone bounds (`400 INVALID_RECIPIENT`).
4. **Allowlist / Blocklist Enforcement:** Restricts sends against project-configured `allowedRecipients` and `blockedRecipients`.
5. **Opt-Out Consent Compliance:** When `enforceOptOut` is enabled (default `true`), inbound messages matching `STOP` / `UNSUBSCRIBE` / `OPT OUT` mark `Contact.optedOut = true`, automatically blocking future promotional/API sends (`403 RECIPIENT_OPTED_OUT`) unless re-subscribed (`START`).
6. **External Media SSRF Guard:** Validates external media URLs before forwarding to providers.
7. **Sliding Rate Limit & Daily Quota:** Enforces `rateLimitPerMinute` (Redis atomic counter with in-memory fallback) and `dailyMessageQuota`.
8. **Duplicate-Send Protection:** Computes SHA-256 `(projectId, waId, type, payload)` hashes inside a configurable `duplicateWindowSeconds` sliding lock (`409 DUPLICATE_MESSAGE_BLOCKED`) unless explicitly deduplicated with `Idempotency-Key`.

---

## 3. Operational Disclaimer

Hooklane enforces technical controls to lower spam, burst, and duplicate traffic patterns, **not** immunity from Meta or WhatsApp platform enforcement. Account standing ultimately depends on recipient consent and WhatsApp Terms compliance.
