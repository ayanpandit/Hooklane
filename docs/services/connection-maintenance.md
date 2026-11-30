# Connection Maintenance Service

- **Source File:** `packages/src/services/connection/connection.service.ts` (`startMaintenance`, `runHealthSweep`, `scheduleReconnect`, `teardownProject`, `shutdownAll`)
- **Auth State Store:** `packages/src/services/providers/baileysAuthState.ts`

---

## 1. Purpose

The Connection Maintenance Service ensures active WhatsApp Multi-Device connections remain healthy across transient network drops, server restarts, QR expirations, and project deletions—without duplicating socket bootstrap logic.

---

## 2. Responsibilities & Lifecycle

1. **Startup Session Restoration (`startMaintenance`):**
   - Queries `connections` where `provider = 'BAILEYS'` and `status IN ('CONNECTED', 'RECONNECTING')`.
   - Verifies stored encrypted Signal credentials exist via `hasPrismaAuthCreds(connectionId)`.
   - Schedules staggered socket reconnections (`idx * 400ms`) so boot recovery does not spike outbound WebSocket negotiations.
2. **Bounded Exponential Reconnection (`scheduleReconnect`):**
   - Inspects `@hapi/boom` disconnect status codes from Baileys.
   - Permanent closures (`DisconnectReason.loggedOut`, `badSession`, `forbidden`, `multideviceMismatch`) immediately purge session material and mark `LOGGED_OUT` without infinite reconnect loops.
   - Standard WhatsApp post-pairing restart (`statusCode === 515`) reconnects cleanly after `1000ms`; transient drops back off exponentially (`2s -> 4s -> 8s -> 16s -> 30s`) up to `MAX_RECONNECT_ATTEMPTS = 5`.
3. **Periodic Health Sweep (`runHealthSweep`):**
   - Runs every 45 seconds (`unref()`'d interval).
   - Expires unscanned `QR_READY` records past `qrExpiresAt` cleanly to `DISCONNECTED`.
   - Monitors active `WASocket` WebSocket state (`sock.ws.isClosed`).
4. **Project Deletion & Graceful Process Shutdown:**
   - `teardownProject(projectId)` clears reconnect timers and terminates live sockets prior to PostgreSQL cascade deletion.
   - `shutdownAll()` runs on `SIGINT`/`SIGTERM`, gracefully closing WebSockets while preserving encrypted session state in PostgreSQL so the next server start restores sessions cleanly.
