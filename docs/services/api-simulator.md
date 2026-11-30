# API Compatibility Simulator Service

- **Source Files:**
  - `packages/src/services/simulator/simulator.service.ts`
  - `packages/src/modules/v1/v1.controller.ts`, `v1.routes.ts`
- **Auth Middleware:** `packages/src/middleware/apiKeyAuth.ts`

---

## 1. Objective

Provides a Meta WhatsApp Cloud API compatible HTTP surface at `/v1/{PHONE_NUMBER_ID}/*` so developers can point existing chatbots directly at Hooklane by swapping `WHATSAPP_API_URL` and `Authorization` credentials.

---

## 2. Implemented Compatibility Endpoints

| Endpoint | Scope Required | Purpose |
|---|---|---|
| `GET /v1/:phoneNumberId` | `messages:read` | Returns active provider, status, linked phone number, and supported capabilities manifest. |
| `POST /v1/:phoneNumberId/messages` | `messages:send` | Accepts Meta Cloud payload schema (`messaging_product: "whatsapp"`, `to`, `type`, `text`/`image`/`document`/`audio`/`video`/`interactive`/`template`), honors `Idempotency-Key` header, delegates to `MessagingCore`, returns `{ messaging_product, contacts, messages }` or Meta-compatible `{ error: { message, type, code, fbtrace_id, hooklane_code } }`. |
| `GET /v1/:phoneNumberId/messages/:messageId` | `messages:read` | Looks up normalized delivery state (`queued`, `sent`, `delivered`, `read`, `failed`) by internal ID or provider stanza ID. |
| `POST /v1/:phoneNumberId/media` | `media:write` | Accepts `multipart/form-data` uploads up to 16 MB, validates magic-byte signatures, persists encrypted/isolated asset, and returns `{ id }`. |
| `GET /v1/media/:mediaId` | `media:read` | Streams project-owned media bytes with verified `Content-Type` and `X-Hooklane-Media-Sha256`. |

---

## 3. Tenant & Error Mapping

`resolveAndAuthorizePhoneNumberId` matches the URL parameter against either the project's Hooklane `phoneNumberId` or its configured Meta `externalPhoneNumberId`, rejecting mismatched project access with `403 PHONE_NUMBER_PROJECT_MISMATCH`. Every `/v1/*` request writes a redacted trace entry to `api_logs` and sets `X-Hooklane-Trace-Id`.
