# Frontend Integration Guide for Hooklane

This document outlines how the Next.js frontend (`apps`) communicates with the Fastify authentication backend (`packages`), manages session tokens, and renders user-specific states.

---

## 1. Environment Configuration

Create `apps/.env.local` (never committed — Next.js reads this automatically):

```env
NEXT_PUBLIC_API_URL=http://localhost:4000
```

> **Important:** `NEXT_PUBLIC_API_URL` is used exclusively by the **Next.js server-side proxy** to forward requests to the backend. It is **never exposed to the browser** — the browser only ever sees `http://localhost:3000` (the Next.js origin). Do not use this variable in client-side code directly.

---

## 2. Next.js API Proxy (`next.config.ts`)

All browser API calls are routed through Next.js `rewrites`, which transparently forward them to the backend. The browser never sees or knows the backend URL.

```
Browser → GET /api/auth/me (port 3000)
       → Next.js rewrites → Backend at NEXT_PUBLIC_API_URL/api/auth/me (port 4000)
       ← Response proxied back to browser
```

**How rewrites work in `next.config.ts`:**

```ts
// next.config.ts (simplified)
const nextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.NEXT_PUBLIC_API_URL}/api/:path*`,
      },
    ];
  },
};
```

This means:
- All `fetch("/api/auth/login")` calls from the browser hit Next.js at port 3000.
- Next.js (server-side) proxies the request to the Fastify backend at port 4000.
- The backend URL (`NEXT_PUBLIC_API_URL`) is a **server-only secret** — it never appears in bundled JavaScript sent to the browser.

---

## 3. Authentication Helper Layer (`apps/lib/auth.ts`)

All API communication and session management are centralized in `apps/lib/auth.ts`:

- **`apiRequest<T>(endpoint, options)`**:
  - Calls `/api/*` paths relative to the browser origin — the Next.js proxy handles routing to the backend.
  - Automatically includes `credentials: "include"` so the browser sends the HttpOnly session cookie on every request.
  - Attaches `X-Requested-With: XMLHttpRequest` header for CSRF mitigation.
  - Enforces a **10-second timeout** via `AbortSignal.timeout(10_000)`.
  - Safely extracts JSON and unifies error messages.

- **Session token (in memory):**
  - The JWT returned by `/api/auth/login` is stored **in-memory only** (a module-level variable), never in `localStorage` or `sessionStorage`.
  - This eliminates XSS-based token theft from storage APIs.
  - The token survives page navigation (single-page transitions) but **not** a full browser reload — the HttpOnly cookie provides persistence across reloads.

- **`getStoredUser()` / `setStoredUser(user, token?)`**:
  - Manages the in-memory user profile and session token.
  - Clears state on logout or 401 responses.

---

## 4. Security Headers (Next.js Layer)

The following security headers are applied at the Next.js layer (via `next.config.ts` or middleware):

| Header | Value / Purpose |
|---|---|
| `Content-Security-Policy` | Restricts script, style, and frame sources; blocks inline scripts |
| `X-Frame-Options` | `DENY` — prevents clickjacking via iframe embedding |
| `X-Content-Type-Options` | `nosniff` — prevents MIME-type sniffing |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | Disables unused browser features (camera, mic, geolocation) |
| `X-XSS-Protection` | `0` — explicitly disabled in favour of CSP (modern best practice) |

---

## 5. UI Component Flow & Dynamic User Header

### 5.1. Landing Page Navigation Header (`apps/components/landing/LandingPage.tsx`)

On page load:
1. `LandingPage` checks in-memory token/user for instant rendering (zero layout shift).
2. It simultaneously fires `apiRequest("/api/auth/me")` in the background:
   - If the session is valid, it refreshes the in-memory state and profile.
   - If the backend returns `401 Unauthorized` (session revoked or expired), it clears in-memory state and resets the UI.
3. **When Logged Out:**
   - Displays the pill button: `Start building` (links to `/login`).
4. **When Logged In:**
   - Replaces the `Start building` button with:
     - Avatar circle displaying user's initial.
     - User's full name.
     - Chevron opening an account menu.
     - **Sign out** button: Calls `POST /api/auth/logout`, clears in-memory state, resets UI.
     - **Revoke all sessions** button: Calls `POST /api/auth/revoke-all-sessions`.

---

## 6. Frontend Route Mapping

All pages are self-contained in the `apps/app/` directory according to standard Next.js App Router conventions:

| Route | File Path | Integration Action |
|---|---|---|
| `/` | `app/page.tsx` | Hero landing page. Displays dynamic user account button or "Start building". |
| `/login` | `app/login/page.tsx` | Split-screen branded login page (`AuthSplitLayout`). Submits to `POST /api/auth/login`. On success, stores token in memory and redirects to `/projects`. |
| `/signup` | `app/signup/page.tsx` | Split-screen branded registration page (`AuthSplitLayout`). Submits to `POST /api/auth/signup`. Displays confirmation to check email. |
| `/forgot-password` | `app/forgot-password/page.tsx` | Split-screen branded reset request page. Submits to `POST /api/auth/forgot-password`. Confirms reset email dispatched. |
| `/verify-email` | `app/verify-email/page.tsx` | Reads `?token=...` from URL, calls `POST /api/auth/verify-email`, shows success/error verification status. |
| `/reset-password` | `app/reset-password/page.tsx` | Reads `?token=...`, allows typing new password, calls `POST /api/auth/reset-password`. |
| `/projects` | `app/projects/page.tsx` | Fetches `GET /api/projects` + `GET /api/auth/me` in parallel. Displays project cards. Create via modal (`POST /api/projects` accepting project name only) → redirects to `/dashboard/[id]/console`. Clicking a card also navigates to its console. Delete via three-dot menu + confirmation (`DELETE /api/projects/:id`). Requires auth — redirects to `/login` if session invalid. |
| `/dashboard/[projectId]/console` | `app/dashboard/[projectId]/console/page.tsx` | Console index redirecting to `/console/connection`. Wrapped by `console/layout.tsx` featuring `WhatsApp Console` title, instance indicator, and `ConsoleSplitter` sub-navigation tabs. |
| `/dashboard/[projectId]/console/connection` | `app/dashboard/[projectId]/console/connection/page.tsx` | WhatsApp Connection page (`this page is for WhatsApp Connection`). Dedicated for QR pairing, session management, and provider configuration. |
| `/dashboard/[projectId]/console/credentials` | `app/dashboard/[projectId]/console/credentials/page.tsx` | API Credentials page (`this page is for API Credentials`). Dedicated for Phone Number ID, access token management, key creation, rotation, and revocation. |
| `/dashboard/[projectId]/console/sandbox` | `app/dashboard/[projectId]/console/sandbox/page.tsx` | Messaging Sandbox page (`this page is for Messaging Sandbox`). Dedicated for simulating customer test messages and automated webhook event delivery. |
| `/dashboard/[projectId]/console/playground` | `app/dashboard/[projectId]/console/playground/page.tsx` | API Playground page (`this page is for API Playground`). Dedicated for real-time API execution, header inspection, and cURL generation. |
| `/dashboard/[projectId]/settings` | `app/dashboard/[projectId]/settings/page.tsx` | Settings page ("this is setting page") inside the hero-styled dashboard layout. |

---

## 7. Running Full-Stack in Development

### Terminal 1: Backend API (Port 4000)
```bash
cd packages
npm run dev
```

### Terminal 2: Frontend Next.js (Port 3000)
```bash
cd apps
npm run dev
```

Visit `http://localhost:3000`. All API calls from the browser are automatically proxied to the backend at `http://localhost:4000`. You can test registration, verification, sign-in, and observe your name displayed on the top right of the landing page.
