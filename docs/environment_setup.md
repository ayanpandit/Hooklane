# Environment Setup

## Backend (`packages/`)

Create `packages/.env` (never committed; see [`packages/.env.example`](file:///Users/ayan/Projects/Hooklane/packages/.env.example)):

| Variable | Description | Default / Example |
|---|---|---|
| `PORT` | Backend Fastify HTTP port | `4000` |
| `NODE_ENV` | Runtime environment (`development` or `production`) | `development` |
| `FRONTEND_URL` | Frontend origin — used for CORS allowlist and verification email links | `http://localhost:3000` |
| `DATABASE_URL` | PostgreSQL connection string (Neon pooler + SSL) | `postgresql://user:pass@host/db?sslmode=require` |
| `JWT_SECRET` | Secret for signing session JWTs (required in production) | `change-me-32-chars-min` |
| `ENCRYPTION_KEY` | 32-byte key used for AES-256-GCM encryption of WhatsApp session keys, Meta tokens & webhook secrets | `change-me-32-byte-encryption-key` |
| `SESSION_EXPIRY` | Auth session lifetime | `7d` |
| `EMAIL_VERIFICATION_EXPIRY_HOURS` | Verification link lifetime in hours | `24` |
| `PASSWORD_RESET_EXPIRY_HOURS` | Password reset link lifetime in hours | `1` |
| `BREVO_API_KEY` | Brevo transactional email API key (falls back to console log in dev if unset) | `xkeysib-...` |
| `BREVO_SENDER_EMAIL` | Verified sender address in Brevo | `support@hooklane.dev` |
| `REDIS_URL` | Redis URL used by BullMQ webhook delivery worker and rate limiting | `redis://127.0.0.1:6379` |
| `MEDIA_STORAGE_DIR` | Directory root for partitioned project media object storage | `./storage/media` |
| `MAX_MEDIA_SIZE_BYTES` | Maximum accepted media upload size in bytes | `16777216` (16 MB) |
| `WEBHOOK_TIMEOUT_MS` | Webhook HTTP delivery timeout in ms | `10000` |
| `WEBHOOK_MAX_ATTEMPTS` | Maximum delivery attempts before marking webhook delivery failed | `5` |
| `ALLOW_LOCALHOST_WEBHOOKS` | Development-only override permitting localhost webhooks (forced `false` in production) | `false` |
| `BAILEYS_ENABLED` | Enable or disable WhatsApp Web Multi-Device (Baileys) provider | `true` |
| `META_GRAPH_VERSION` | Meta Graph API version used by `META_CLOUD` provider | `v21.0` |

> **Note**: Only one frontend origin variable (`FRONTEND_URL`) is needed in `packages/.env`.

---

## Frontend (`apps/`)

Create `apps/.env.local` (never committed):

| Variable | Description | Example |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Backend base URL — used exclusively by Next.js server-side rewrites (`/api/:path*` and `/v1/:path*`). Never leaked to client bundles. | `http://localhost:4000` |

```bash
cp apps/.env.example apps/.env.local
```

---

## Infrastructure Prerequisites

1. **PostgreSQL 16+** (Neon Serverless configured via `DATABASE_URL`):
   ```bash
   cd packages
   npx prisma db push
   npx prisma generate
   ```
2. **Redis** (optional in local fallback mode, required for BullMQ persistence):
   ```bash
   brew services start redis   # or docker run -p 6379:6379 redis:7-alpine
   ```
3. **Production Deployment Checklist:**
   - Set `NODE_ENV=production` on both apps and packages.
   - Generate distinct cryptographically random `JWT_SECRET` and `ENCRYPTION_KEY`.
   - Enforce HTTPS so HSTS (`Strict-Transport-Security`), `Secure` cookies, and HTTPS-only webhook policies engage automatically.
