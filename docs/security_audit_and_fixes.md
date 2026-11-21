# Security Audit, Threat Model & Bug Fix Report

This document records the comprehensive security review, threat modeling, bug identification, and fixes applied to the Hooklane authentication system (`packages/` backend and `apps/` frontend).

---

## Security Architecture (Current)

A summary of all security controls active in the current codebase:

| Control | Implementation |
|---|---|
| **CORS** | Single-origin allowlist driven by `FRONTEND_URL` env var. Backend rejects cross-origin requests from any other origin. |
| **Rate limiting** | 100 requests/minute globally via `@fastify/rate-limit`. Custom error response on 429. |
| **Security headers — backend** | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `X-XSS-Protection: 0` (disabled in favour of CSP), `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera/mic/geo off), `Strict-Transport-Security` (production only, `max-age=31536000; includeSubDomains`). |
| **Security headers — frontend** | CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-XSS-Protection: 0` applied at Next.js layer via `next.config.ts`. |
| **Cookie** | `HttpOnly` (no JS access), `SameSite=Strict` (production) / `SameSite=Lax` (development), `Secure` flag in production, `Path=/`. Shared `COOKIE_OPTIONS` constant ensures set/clear attributes always match. |
| **Session tokens** | JWT signed with HS256, stored in PostgreSQL `Session` table, revocable server-side, 7-day default expiry (configurable via `SESSION_EXPIRY`). |
| **Password hashing** | bcrypt with cost factor 10. 72-character max enforced before hashing (bcrypt silently truncates beyond this limit). |
| **Timing-safe comparison** | `dummyCompare(password)` executes a full bcrypt comparison against a pre-computed hash when the requested user does not exist — prevents user enumeration via response latency. |
| **Token hashing** | Verification and password-reset tokens stored in DB as SHA-256 hashes. Raw tokens delivered exclusively via email. |
| **Body size limit** | 1 MB maximum request body enforced by Fastify `bodyLimit`. |
| **Request timeout** | 10-second `AbortSignal.timeout` on all client-side API calls. |
| **In-memory session token** | Frontend JWT held in a module-level variable (not `localStorage` / `sessionStorage`). Survives SPA navigation; not persisted across full reloads (HttpOnly cookie provides cross-reload persistence). |
| **Input sanitization** | Emails trimmed, lowercased, and validated against RFC 5322 regex. Passwords length-guarded before bcrypt. |
| **Next.js API proxy** | All `/api/*` traffic proxied through Next.js. Backend URL (`NEXT_PUBLIC_API_URL`) never reaches the browser — not present in any client-side bundle. |

---

## 1. The Refresh-Persistence Bug

### 1.1. Symptom
After successfully logging in, clicking **"Sign out"** or **"Revoke all sessions"** caused the user's name to disappear from the header, but refreshing the page caused the name to reappear.

### 1.2. Root Cause Analysis
1. **Cookie Eviction Attribute Mismatch:**
   - In `login.controller.ts`, the session cookie was set with:
     ```ts
     reply.setCookie("session_token", sessionToken, {
       path: "/",
       httpOnly: true,
       sameSite: "lax",
       secure: process.env.NODE_ENV === "production",
       expires: expiresAt,
     });
     ```
   - In `logout.controller.ts`, the cookie was cleared with:
     ```ts
     reply.clearCookie("session_token", { path: "/" });
     ```
   - Standard browser security models (RFC 6265bis) require cookie clearing requests to match the origin, `path`, `httpOnly`, `sameSite`, and `secure` attributes. Because the eviction attributes did not match, the browser refused to evict the cookie.
2. **Blocking Authentication Pre-handler on Logout:**
   - `logout.routes.ts` previously used `{ preHandler: [authenticate] }`. If the session was already expired or had a minor header mismatch, `authenticate` sent a `401 Unauthorized` before reaching `logoutHandler`, leaving the cookie intact.
3. **Frontend Re-hydration Loop:**
   - On page refresh, `apps/components/landing/LandingPage.tsx` sent `GET /api/auth/me` with `credentials: "include"`.
   - The browser forwarded the uncleared cookie to the server. Because the session in the database was either not revoked or verified via cookie, `/api/auth/me` returned `200 OK` with user data.
   - The frontend re-saved the user into `localStorage` and restored the name in the header.

### 1.3. Resolution Applied
- Standardized `COOKIE_NAME` and `COOKIE_OPTIONS` in `packages/src/utils/cookie.ts`.
- `logoutHandler` now explicitly clears the cookie with matching `httpOnly`, `sameSite: "lax"`, and `path: "/"` parameters.
- Removed the blocking pre-handler from `/logout` so that logout requests always evict cookies and revoke any identifiable session.
- Added client-side token-guarding in `apps/lib/auth.ts`: session JWT is now held in memory (not localStorage). `LandingPage.tsx` checks in-memory state before firing `/api/auth/me`.

---

## 2. Threat Modeling: Attacks & Defensive Remediations

| # | Attack Vector | OWASP / CWE | Severity | Status |
|---|---|---|---|---|
| 1 | Credential Stuffing & Brute Force | OWASP A07:2021 | High | **Fixed** |
| 2 | Timing Attack (User Enumeration) | CWE-208 | Medium | **Fixed** |
| 3 | Bcrypt CPU Starvation (Algorithmic DoS) | CWE-400 | Medium | **Fixed** |
| 4 | Plaintext Token Compromise at Rest | OWASP A02:2021 | High | **Fixed** |
| 5 | Email Syntax & CRLF Injection | CWE-93 | Medium | **Fixed** |
| 6 | Cross-Device Stale Session Hijacking | OWASP A01:2021 | High | **Fixed** |
| 7 | Cross-Site Request Forgery (CSRF) | OWASP A01:2021 | Medium | **Mitigated** |
| 8 | Multi-Device Revocation Failure | CWE-613 | Medium | **Fixed** |

---

## 3. Vulnerability Details & Fix Implementation

### Attack 1: Credential Stuffing & Brute Force
- **Risk:** Automated bots flooding `/api/auth/login` or `/api/auth/signup` with dictionary attacks.
- **Defensive Fix:** Integrated `@fastify/rate-limit` with global limits (100 req/min) and custom error response builders.

### Attack 2: User Enumeration via Response Latency
- **Risk:** Bcrypt password hashing takes ~80ms. Previously, if an email did not exist in the database, the server returned `401 Unauthorized` in ~1ms. Attackers could measure network latency to identify valid registered user emails.
- **Defensive Fix:** Introduced `dummyCompare(password)` in `packages/src/utils/hash.ts`. When a user is not found, the server executes a dummy bcrypt comparison against a pre-computed hash, ensuring constant-time responses.

### Attack 3: Bcrypt CPU Starvation DoS
- **Risk:** Bcrypt is intentionally CPU-intensive. Sending extremely long passwords (e.g. 50,000+ characters) locks Node's thread pool and starves the event loop.
- **Defensive Fix:** Strict validation enforced in `signup.controller.ts`, `login.controller.ts`, and `reset-password.controller.ts`:
  ```ts
  if (password.length > 72) {
    return reply.status(400).send({ success: false, error: "Password cannot exceed 72 characters." });
  }
  ```

### Attack 4: Token Storage in Plaintext
- **Risk:** If the database backup or read replicas are breached, plaintext verification tokens and password reset tokens could allow attackers to hijack or verify accounts.
- **Defensive Fix:** Added `hashToken(token)` (SHA-256) in `packages/src/utils/token.ts`. Tokens stored in PostgreSQL are hashed, while raw tokens are delivered exclusively to the user's verified email.

### Attack 5: Email Syntax & Header Injection
- **Risk:** Malformed emails or emails with newline characters (`\r\n`) can attempt header injection or cause database anomalies.
- **Defensive Fix:** Enforced strict RFC 5322 regex validation and normalized all inputs to lowercase and trimmed strings prior to query execution.

### Attack 6: Password Reset Session Invalidation
- **Risk:** If a user resets a compromised password, active sessions on an attacker's machine could previously remain active.
- **Defensive Fix:** `resetPasswordHandler` now explicitly revokes all active database sessions (`revoked: true`) for that user upon successful password reset.

---

## 4. Verification & Testing Procedure

1. **Logout Test:**
   - Log in at `http://localhost:3000/login`.
   - Verify user avatar and name appear on the landing page.
   - Click user dropdown → **Sign out**.
   - Reload browser (`Cmd + R` / `F5`).
   - The user name remains gone and the **"Start building"** button is displayed.
2. **Revoke All Sessions Test:**
   - Log in across two different browser profiles or tabs.
   - Click **Revoke all sessions** in one profile.
   - Reload both profiles: both sessions are terminated and return to the logged-out state.
