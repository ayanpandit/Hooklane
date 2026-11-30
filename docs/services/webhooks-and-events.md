# Webhook & Event Service

- **Source Files:**
  - `packages/src/services/events/eventBus.service.ts`
  - `packages/src/services/webhooks/webhook.service.ts`
  - `packages/src/infrastructure/queue.ts`
  - `packages/src/modules/webhooks/webhooks.controller.ts`, `webhooks.routes.ts`
- **Database Models:** `DomainEvent`, `WebhookEndpoint`, `WebhookDelivery`

---

## 1. Event-Driven Architecture

Every significant operational state change records an immutable `DomainEvent` via `eventBus.emitDomainEvent(...)`, broadcasts a real-time SSE update to connected dashboard clients, and non-blockingly fans out delivery tasks to matching active `WebhookEndpoint` subscriptions.

### Subscribable Webhook Events
- `message.received`
- `message.sent`
- `message.delivered`
- `message.read`
- `message.failed`
- `connection.connected`
- `connection.disconnected`

---

## 2. Asynchronous Queue & Retry Schedule

- Backed by **BullMQ + Redis** (`hooklane-webhook-delivery` queue, concurrency `10`) with an automatic non-blocking `setTimeout` fallback if Redis restarts transiently.
- Unique constraint `@@unique([webhookId, eventId])` prevents duplicate delivery creation for the same event+endpoint.
- Exponential backoff retry schedule on non-2xx HTTP status or network timeout (`10s` default):
  `Attempt 1 → +5s → +30s → +2m → +10m → +30m` (up to `maxAttempts: 5`), then transitions cleanly to `FAILED`.

---

## 3. Security & Signing

- **SSRF Validation:** Both registration (`createWebhook`/`updateWebhook`) and pre-flight delivery (`processDelivery`) resolve DNS records via `validateOutboundUrl` and block `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, IPv6 loopback/ULA, embedded credentials, HTTP redirects (`redirect: "error"`), and non-HTTPS URLs in production.
- **HMAC-SHA256 Signing:** Webhook signing secrets (`whsec_...`) are encrypted with AES-256-GCM at rest and used to compute:
  - `X-Hooklane-Timestamp`: Unix epoch seconds
  - `X-Hooklane-Signature-256`: `t=<ts>,v1=<hex(HMAC_SHA256(secret, "<ts>.<rawBody>"))>`
  - `X-Hub-Signature-256`: `sha256=<hex(HMAC_SHA256(secret, rawBody))>`
- **Replay & Test Ping:** Developers can inspect response codes, latency, and truncated error payloads and manually replay any delivery via `POST .../deliveries/:deliveryId/replay`.
