# WhatsApp Connection Service

- **Source File:** `packages/src/services/connection/connection.service.ts`
- **HTTP Module:** `packages/src/modules/connections/connections.controller.ts`, `connections.routes.ts`
- **Database Models:** `Connection`, `ConnectionSession`, `DomainEvent`

---

## 1. Purpose & Scope

The WhatsApp Connection Service owns the entire establishment, authentication/pairing, status tracking, and termination lifecycle of each project's WhatsApp channel.

Every Hooklane project maps cleanly 1:1 to a `Connection` record (`projectId` unique constraint) assigned a deterministic `phoneNumberId` (`hl_<12-char project hex prefix>`).

---

## 2. Supported Providers & Selection Evaluation

| Provider | Protocol | Capabilities | Selection Rationale & Caveats |
|---|---|---|---|
| **Baileys (`BAILEYS`)** | WhatsApp Web Multi-Device WebSocket (`@whiskeysockets/baileys@7.0.0-rc14`) | QR linking, 8-char Phone Pairing Code, Text, Image, Document, Audio, Video, Delivery & Read receipts | Pure Node.js/TypeScript ESM with zero headless Chromium overhead; supports modern Signal LID mapping. Subject to WhatsApp Web protocol limitations (no Meta registered Business Templates or Cloud interactive buttons). |
| **Meta Cloud API (`META_CLOUD`)** | Official HTTPS Meta Graph API (`v21.0`) | Permanent System Token verification, Text, Media upload/send, Interactive buttons/lists, Registered Templates, Signed inbound webhooks | Official production channel with zero unofficial-client risk; requires Meta Business App setup and verified Phone Number ID. |

---

## 3. Connection State Machine

```text
DISCONNECTED ──▶ CONNECTING ──▶ QR_READY ──(QR Scan)──▶ CONNECTED
      ▲              │             │                         │
      │              ▼             ▼                         ▼
  LOGGED_OUT ◀─── ERROR ◀──── (QR Expired)            RECONNECTING (<= 5 attempts)
```

- **Strict Honesty Rule:** Hooklane **never** fabricates QR codes or reports `CONNECTED` before receiving a genuine open handshake (`connection === "open"` in Baileys, or `200 OK` phone verification from `graph.facebook.com` in Meta Cloud API).

---

## 4. Security & Persistence

- Baileys Signal keys (`creds`, `pre-key`, `session`, `sender-key`, `app-state-sync-key`, `lid-mapping`) are persisted in `connection_sessions` encrypted at rest with **AES-256-GCM** (`usePrismaAuthState`), isolated per `connectionId`.
- Meta Cloud API tokens, `appSecret`, and `verifyToken` are stored AES-256-GCM encrypted in `Connection.encryptedConfig`.
- Disconnecting with `logout: true` calls `sock.logout()`, terminates WebSockets, wipes `ConnectionSession` rows, and transitions to `LOGGED_OUT`.

---

## 5. Real-Time Dashboard Streaming (SSE)

`GET /api/projects/:projectId/connection/events` streams Server-Sent Events (`snapshot`, `connection.connecting`, `connection.qr_ready`, `connection.pairing_code`, `connection.connected`, `connection.disconnected`) pushed instantaneously from `EventBusService`.
