# Shared Messaging Core Service

- **Source File:** `packages/src/services/messaging/messaging.service.ts`
- **Database Models:** `Message`, `Contact`, `MediaAsset`

---

## 1. Single-Engine Principle

All Hooklane outbound and inbound messaging flows through `messagingService`:
- **External Chatbot API (`POST /v1/:phoneNumberId/messages`)** → `source: API`
- **Dashboard API Playground** → `source: PLAYGROUND`
- **Dashboard Messaging Sandbox (`POST /api/projects/:projectId/sandbox/send`)** → `source: SANDBOX`
- **Incoming Provider Messages** → `source: PROVIDER_INBOUND`

There is no separate messaging engine for testing vs production.

---

## 2. Outbound Execution Pipeline (`sendMessage`)

1. **Idempotency Replay:** Checks `(projectId, idempotencyKey)` unique constraint; returns persisted record cleanly if already processed.
2. **Payload & Media Resolution:** Validates text bounds (`1-4096` chars), resolves internal `MediaAsset` buffers or remote HTTPS media links.
3. **Policy Gate:** Calls `policyService.enforceOutboundPolicy(...)` (pause switch, circuit breaker, E.164 check, allow/block lists, opt-out check, SSRF URL verification, per-minute rate limit, daily quota, sliding duplicate window).
4. **Contact Tracking & Pre-Persistence:** Upserts `Contact` and saves initial `Message` row with `status: QUEUED`.
5. **Provider Dispatch:** Executes `connectionService.dispatchViaProvider(...)`.
6. **Status Commit & Event Emission:**
   - On provider confirmation: resets policy failure counters, updates `Message` to `SENT` with real `providerMessageId`, emits `message.sent`.
   - On failure: updates `Message` to `FAILED` with classified `errorCode` / `errorMessage`, increments circuit breaker failure streak, emits `message.failed`, and propagates `AppError`.

---

## 3. Inbound & Status Receipt Pipeline

- **`handleProviderInbound`**: Deduplicates against `(connectionId, providerMessageId)`, downloads and validates inbound media assets into `MediaStorage`, auto-handles `STOP` / `UNSUBSCRIBE` / `START` consent keywords on `Contact.optedOut`, saves `Message` (`RECEIVED`), and triggers `message.received` webhooks asynchronously.
- **`handleProviderStatusUpdate`**: Enforces monotonic status progression (`QUEUED < SENT < DELIVERED < READ`, preventing stale acks from downgrading later states) and emits `message.delivered`, `message.read`, or `message.failed`.
