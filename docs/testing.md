# Testing & Verification Guide

## 1. Test Commands

### Backend Automated Suite (`packages/`)
```bash
cd packages
npm test
```

### Type Checking & Production Builds
```bash
# Backend TypeScript compilation
npm --prefix packages run build

# Frontend Next.js 16 Turbopack build
npm --prefix apps run build
```

---

## 2. Automated Test Coverage

The backend test suite (`packages/tests/*.test.ts`) executes **Vitest** against a real Fastify instance (`createApp` + `app.inject()`) and real **Neon PostgreSQL**:

1. **`security-crypto.test.ts`**:
   - AES-256-GCM encryption/decryption & tamper rejection.
   - HMAC-SHA256 webhook signature generation & constant-time comparison.
   - Private/loopback/link-local metadata IP detection & SSRF URL blocking (`127.0.0.1`, `localhost`, `169.254.169.254`, `10.x`, `::1`, embedded URL credentials).
   - E.164 phone number normalization & phone masking.
   - Recursive log secret redaction.
   - Media MIME & binary magic-byte header validation.
2. **`credentials-and-isolation.test.ts`**:
   - Multi-tenant project isolation across all endpoints (`403 Forbidden` cross-user attempts).
   - Scoped credential generation (`hl_live_...`), SHA-256 hashed persistence, scope checks (`403 INSUFFICIENT_SCOPE`), cross-project `:phoneNumberId` protection (`403 PHONE_NUMBER_PROJECT_MISMATCH`), atomic rotation, and immediate revocation (`401`).
3. **`messaging-policy-simulator.test.ts`**:
   - Genuine failure (`503 CONNECTION_UNAVAILABLE`) and `FAILED` persistence when disconnected.
   - Meta-compatible `POST /v1/:phoneNumberId/messages` execution through shared Messaging Core, `Idempotency-Key` deduplication, sliding duplicate-send window blocking (`409`), redacted `ApiLog` verification, inbound deduplication, `STOP` consent auto opt-out (`403 RECIPIENT_OPTED_OUT`), monotonic `SENT -> READ` status progression, multipart media upload/download, and Circuit Breaker tripping (`503 CIRCUIT_BREAKER_OPEN`).
4. **`webhooks-and-auth.test.ts`**:
   - SSRF URL rejection on webhook registration.
   - Real local HTTP receiver verification: validates signed HMAC payloads (`X-Hooklane-Signature-256`), HTTP `500` failure detection + retry scheduling (`RETRYING`), and manual delivery replay (`DELIVERED` on `200 OK`).

---

## 3. External Provider Testing Boundaries

- Live WhatsApp Web QR scanning and live Meta Graph API delivery require an external WhatsApp mobile device / registered Meta Business System User token and active WhatsApp servers.
- In automated CI tests (`messaging-policy-simulator.test.ts`), database persistence, Fastify HTTP contracts, policy gates, event emission, and log sanitization execute unmocked against real PostgreSQL, while only the final external socket/provider network call (`connectionService.dispatchViaProvider`) is stubbed at the boundary to simulate provider stanza IDs and transient provider failures deterministically.
- Real live Baileys QR handshaking and Meta Cloud API calls must be exercised interactively via `/dashboard/[projectId]/console/connection` against real credentials.
