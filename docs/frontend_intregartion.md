# Frontend Integration Guide for Hooklane

This document describes how the Next.js 16 frontend (`apps/`) connects to the Fastify backend (`packages/`) through server-side proxy rewrites, SSE live streams, and REST APIs.

---

## 1. Environment & Reverse Proxy (`apps/next.config.ts`)

`apps/.env.local` sets:
```env
NEXT_PUBLIC_API_URL=http://localhost:4000
```

`apps/next.config.ts` transparently forwards BOTH dashboard APIs and `/v1/*` API Playground requests server-side:
- `/api/:path*` → `${NEXT_PUBLIC_API_URL}/api/:path*`
- `/v1/:path*` → `${NEXT_PUBLIC_API_URL}/v1/:path*`

The browser communicates strictly with origin `http://localhost:3000`.

---

## 2. Unified Client Request Helper (`apps/lib/auth.ts`)

`apiRequest<T>(endpoint, options)` manages:
- In-memory JWT storage (`_sessionToken`) + HttpOnly cookie session persistence across page loads.
- Automatic `X-Requested-With: XMLHttpRequest` CSRF mitigation header.
- Automatic `FormData` multipart handling (omits `Content-Type: application/json` when uploading media files).
- Structured extraction of `{ success, data, error, code }` responses and `AbortSignal.timeout`.

---

## 3. Connected Frontend Routes (`apps/app/`)

| Route | Implementation Details |
|---|---|
| `/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email` | Editorial hero & split-screen authentication flows connected to `/api/auth/*`. |
| `/projects` | Lists projects (`GET /api/projects`), modal creation (`POST /api/projects`), redirect to `/dashboard/[projectId]/console`, cascade delete (`DELETE /api/projects/:id`). |
| `/dashboard/[projectId]/console/layout.tsx` | Live header badge driven by `GET /api/projects/:id/connection` + real-time `EventSource` SSE `/api/projects/:id/connection/events` and `ConsoleSplitter` sub-nav tabs (`01`–`06`). |
| `/console/connection` (**01**) | Real WhatsApp Web (Baileys) QR / pairing linking, Meta Cloud API configuration & credential verification, SSE live QR & connection status updates, capability contract table, and connection event log. |
| `/console/credentials` (**02**) | Project `PHONE_NUMBER_ID` copy card, Chatbot Base URL snippet, API key creation with scopes & expiry, one-time secret display, key rotation, and revocation. |
| `/console/sandbox` (**03**) | Real outbound test composer (`POST /api/projects/:id/sandbox/send`), media upload (`POST /api/projects/:id/media`), live inbound/outbound feed updated via SSE, and request/response inspector. |
| `/console/playground` (**04**) | Live API Playground hitting real `/v1/:phoneNumberId/*` endpoints with preset payloads, editable Bearer auth & Idempotency-Key headers, status/latency/header inspector, cURL generator, and recent `api_logs` table. |
| `/console/webhooks` (**05**) | Endpoint registration with SSRF checks, event subscriptions, one-time HMAC `whsec_...` display, secret rotation, test ping, delivery logs table, and manual replay. |
| `/console/logs` (**06**) | Paginated inspector across API Logs, Domain Events, and full Message History. |
| `/settings` | Project renaming (`PATCH /api/projects/:id`), daily quota & circuit breaker dashboard, Policy Engine settings (`PUT /api/projects/:id/policy`), contact opt-out table (`PATCH /api/projects/:id/contacts/:contactId`), and Danger Zone deletion. |
