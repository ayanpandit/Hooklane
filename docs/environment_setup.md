# Environment Setup

## Backend (`packages/`)

Create `packages/.env` (never committed):

| Variable | Description | Example |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@host/db?sslmode=require` |
| `PORT` | Backend port | `4000` |
| `FRONTEND_URL` | Frontend origin — used for CORS allowlist | `http://localhost:3000` |
| `JWT_SECRET` | Secret for signing session JWTs — must be long & random in production | `change-me-in-production` |
| `SESSION_EXPIRY` | Session lifetime (e.g. `7d`, `24h`) | `7d` |
| `EMAIL_VERIFICATION_EXPIRY` | Verification link lifetime | `24h` |
| `PASSWORD_RESET_EXPIRY` | Reset link lifetime | `1h` |
| `BREVO_API_KEY` | Brevo (email provider) API key | `xkeysib-...` |
| `BREVO_SENDER_EMAIL` | Verified sender address in Brevo | `support@yourdomain.com` |

> **Note**: Only one frontend URL variable is needed — `FRONTEND_URL`. It is used for both CORS and email link generation.

## Frontend (`apps/`)

Create `apps/.env.local` (never committed — Next.js reads this automatically):

| Variable | Description | Example |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Backend base URL — used by Next.js server-side proxy only. The browser never sees this URL. | `http://localhost:4000` |

A `.env.example` file is committed as a template. Copy it:
```bash
cp apps/.env.example apps/.env.local
```

## Production Deployment

- Set `NODE_ENV=production` on both servers.
- Backend: set `FRONTEND_URL` to your production frontend domain (e.g., `https://app.hooklane.dev`).
- Frontend: set `NEXT_PUBLIC_API_URL` to your production backend URL (e.g., `https://api.hooklane.dev`).
- Ensure cookies are served over HTTPS — the `Secure` flag and `HSTS` header are automatically applied when `NODE_ENV=production`.
