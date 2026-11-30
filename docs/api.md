# Hooklane Complete API Reference

Base URLs:
- **Dashboard & Auth Management APIs (`/api/*`)**: Proxied via Next.js (`http://localhost:3000/api/...` → Fastify `http://localhost:4000/api/...`), authenticated via `Authorization: Bearer <jwt>` OR HTTP-only `session_token` cookie. Enforces strict project ownership (`requireProjectOwnership`).
- **Developer Chatbot Compatibility APIs (`/v1/*`)**: Directly compatible endpoint surface (`http://localhost:4000/v1/...` or proxied `http://localhost:3000/v1/...`), authenticated via project-scoped API key (`Authorization: Bearer hl_live_...` or `X-Api-Key`).

---

## 1. Authentication APIs (`/api/auth/*`)

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `POST` | `/api/auth/signup` | Public | Register developer account & dispatch email verification token. |
| `POST` / `GET` | `/api/auth/verify-email` | Public | Verify account email token (`?token=...` or JSON body). |
| `POST` | `/api/auth/login` | Public | Authenticate credentials, issue JWT & `session_token` HttpOnly cookie. |
| `POST` | `/api/auth/forgot-password` | Public | Request 1-hour password reset email (constant-time response). |
| `POST` | `/api/auth/reset-password` | Public | Reset password & revoke all prior sessions. |
| `POST` | `/api/auth/logout` | Cookie / JWT | Revoke current session and clear cookie. |
| `POST` | `/api/auth/revoke-all-sessions` | Cookie / JWT | Revoke all active sessions across devices. |
| `GET` | `/api/auth/me` | Required | Fetch authenticated user profile. |

---

## 2. Projects APIs (`/api/projects/*`)

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/projects` | List all projects owned by authenticated user (includes connection summary). |
| `POST` | `/api/projects` | Create project (`{ "name": "My Bot" }`) and provision default `Connection` + `ProjectPolicy`. |
| `GET` | `/api/projects/:id` | Fetch single owned project details. |
| `PATCH` | `/api/projects/:id` | Rename owned project (`{ "name": "New Name" }`). |
| `DELETE` | `/api/projects/:id` | Close active sockets, purge project media objects, and cascade delete DB records. |

---

## 3. WhatsApp Connection & Provider APIs

### `GET /api/projects/:projectId/connection`
Returns project `connection` state (`phoneNumberId`, `externalPhoneNumberId`, `provider`, `status`, `runtimeConnected`, `phoneNumber`, `displayName`, `qrCodeData`, `qrExpiresAt`, `lastError`, `capabilities`, `recentEvents`) plus `supportedProviders` capability manifests.

### `POST /api/projects/:projectId/connection/connect`
- **Baileys (WhatsApp Web QR / Pairing):**
  ```json
  { "provider": "BAILEYS", "pairingPhoneNumber": "919876543210", "resetAuth": false }
  ```
- **Meta Cloud API (Verified against Graph API before activating):**
  ```json
  {
    "provider": "META_CLOUD",
    "meta": {
      "phoneNumberId": "104928172635412",
      "accessToken": "EAA...",
      "wabaId": "...",
      "verifyToken": "...",
      "appSecret": "..."
    }
  }
  ```

### `POST /api/projects/:projectId/connection/disconnect`
Body: `{ "logout": true | false }`. Disconnects socket cleanly; `logout: true` runs `sock.logout()` and wipes encrypted session keys.

### `GET /api/projects/:projectId/connection/events`
Server-Sent Events (`text/event-stream`) emitting `snapshot`, `connection.qr_ready`, `connection.pairing_code`, `connection.connected`, `connection.disconnected`, `message.received`, `message.sent`, `message.delivered`, `message.read`, `message.failed`.

### Official Meta Cloud Inbound Callback
- `GET /api/providers/meta/webhook/:projectId`: Meta `hub.verify_token` verification handshake.
- `POST /api/providers/meta/webhook/:projectId`: Ingests Meta Graph API inbound messages & status updates (validates `X-Hub-Signature-256` when `appSecret` is configured).

---

## 4. API Credentials Management (`/api/projects/:projectId/credentials`)

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/projects/:projectId/credentials` | List project API keys (masked prefixes only), `phoneNumberId`, and scopes. |
| `POST` | `/api/projects/:projectId/credentials` | Create key (`{ "name": "...", "scopes": [...], "expiresInDays": 30 }`). Returns raw `apiKey` **once**. |
| `POST` | `/api/projects/:projectId/credentials/:credentialId/rotate` | Atomically revoke old key and issue fresh secret **once**. |
| `POST` | `/api/projects/:projectId/credentials/:credentialId/revoke` | Immediately revoke credential. |

---

## 5. Messaging Sandbox, History, Media & Contacts

- `GET /api/projects/:projectId/messages?page=1&limit=30&direction=&status=&contact=` — Paginated message history with contact and media metadata.
- `POST /api/projects/:projectId/sandbox/send` — Sends real message via shared `MessagingCore` (`{ to, type, text | image | document | audio | video }`).
- `POST /api/projects/:projectId/media` — Multipart file upload (up to 16 MB; MIME whitelist + binary header inspection).
- `GET /api/projects/:projectId/media/:mediaId` — Download project-owned media asset.
- `GET /api/projects/:projectId/contacts` — List tracked recipients/senders and opt-out consent state.
- `PATCH /api/projects/:projectId/contacts/:contactId` — Toggle contact `{ "optedOut": true | false }`.

---

## 6. WhatsApp API Compatibility Layer (`/v1/*`)

Requires `Authorization: Bearer hl_live_...` header (or `X-Api-Key`). Scoped strictly to owning project.

### `GET /v1/:phoneNumberId` *(Scope: `messages:read`)*
Returns instance profile, connection status, and active provider capability contract.

### `POST /v1/:phoneNumberId/messages` *(Scope: `messages:send`)*
Optional headers: `Idempotency-Key`, `X-Hooklane-Source: playground`.

```json
{
  "messaging_product": "whatsapp",
  "recipient_type": "individual",
  "to": "919876543210",
  "type": "text",
  "text": { "body": "Hello from Hooklane!" }
}
```
Supports types: `text`, `image`, `document`, `audio`, `video`, and (when using `META_CLOUD`) `interactive` and `template`.

**Success Response (`200 OK`):**
```json
{
  "messaging_product": "whatsapp",
  "contacts": [{ "input": "919876543210", "wa_id": "919876543210" }],
  "messages": [{ "id": "wamid_or_stanza_id", "hooklane_message_id": "uuid", "message_status": "sent" }]
}
```

**Compatibility Error Structure:**
```json
{
  "error": {
    "message": "WhatsApp Web (Baileys) does not support official Meta Business Templates.",
    "type": "HooklaneApiException",
    "code": 100,
    "fbtrace_id": "hl_tr_...",
    "hooklane_code": "UNSUPPORTED_BY_PROVIDER"
  }
}
```

### `GET /v1/:phoneNumberId/messages/:messageId` *(Scope: `messages:read`)*
Inspect delivery timestamps (`sentAt`, `deliveredAt`, `readAt`, `failedAt`) and status.

### `POST /v1/:phoneNumberId/media` & `GET /v1/media/:mediaId`
Multipart upload (`media:write`) and download (`media:read`).

---

## 7. Webhooks, Logs & Policy APIs

- **Webhooks (`/api/projects/:projectId/webhooks`)**: `GET`, `POST` (returns HMAC `whsec_...` secret once), `PATCH /:webhookId`, `DELETE /:webhookId`, `POST /:webhookId/rotate-secret`, `POST /:webhookId/test`.
- **Deliveries**: `GET /api/projects/:projectId/webhooks/deliveries`, `POST /api/projects/:projectId/webhooks/deliveries/:deliveryId/replay`.
- **Logs**: `GET /api/projects/:projectId/logs/api`, `GET /api/projects/:projectId/logs/events`.
- **Policy**: `GET /api/projects/:projectId/policy`, `PUT /api/projects/:projectId/policy` (`rateLimitPerMinute`, `dailyMessageQuota`, `duplicateWindowSeconds`, `enforceOptOut`, `circuitBreakerThreshold`, `paused`, `resetCircuitBreaker`, `allowedRecipients`, `blockedRecipients`).
- **Health**: `GET /health` returns database, Redis/queue mode, and runtime socket counts.
