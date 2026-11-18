# Frontend Integration Guide for Hooklane

This document outlines how the Next.js frontend (`apps`) communicates with the Fastify authentication backend (`packages`), manages session tokens, and renders user-specific states.

---

## 1. Environment Configuration

In `apps/.env.local`:
```env
NEXT_PUBLIC_API_URL=http://localhost:4000
```

When building or running in production, point `NEXT_PUBLIC_API_URL` to your production backend URL.

---

## 2. Authentication Helper Layer (`apps/lib/auth.ts`)

All API communication, token attachments, and local user caching are centralized in `apps/lib/auth.ts`:

- **`apiRequest<T>(endpoint, options)`**:
  - Automatically prepends `NEXT_PUBLIC_API_URL`.
  - Attaches `Authorization: Bearer <token>` if present.
  - Automatically includes `credentials: "include"` so cross-origin HTTP-only cookies are preserved.
  - Safely extracts JSON and unifies error messages.
- **`getStoredUser()`**:
  - Safely retrieves the cached user object (`id`, `name`, `email`, `isEmailVerified`) from `localStorage`.
- **`setStoredUser(user, token?)`**:
  - Saves or clears user profile and token in browser storage.

---

## 3. UI Component Flow & Dynamic User Header

### 3.1. Landing Page Navigation Header (`apps/components/landing/LandingPage.tsx`)

On page load:
1. `LandingPage` reads `getStoredUser()` for instant rendering (zero layout shift).
2. It simultaneously fires `apiRequest("/api/auth/me")` in the background:
   - If the session is valid, it refreshes the state and profile.
   - If the backend returns `401 Unauthorized` (e.g. session was revoked or expired), it clears `localStorage` and resets the UI state.
3. **When Logged Out:**
   - Displays the pill button: `Start building` (links to `/login`).
4. **When Logged In:**
   - Replaces the `Start building` button with:
     - Avatar circle displaying user's initial.
     - User's full name.
     - Chevron opening an account menu.
     - **Sign out** button: Calls `POST /api/auth/logout`, clears local storage, and resets UI.
     - **Revoke all sessions** button: Calls `POST /api/auth/revoke-all-sessions`.

---

## 4. Frontend Route Mapping

| Route | Component | Integration Action |
|---|---|---|
| `/` | `LandingPage.tsx` | Displays dynamic user account button or "Start building". |
| `/login` | `LoginPage.tsx` | Submits to `POST /api/auth/login`. On success, stores token and redirects to `/`. |
| `/signup` | `SignupPage.tsx` | Submits to `POST /api/auth/signup`. Displays confirmation to check email. |
| `/forgot-password` | `ForgotPasswordPage.tsx` | Submits to `POST /api/auth/forgot-password`. Confirms reset email dispatched. |
| `/verify-email` | `verify-email/page.tsx` | Reads `?token=...` from URL, calls `POST /api/auth/verify-email`, shows success state. |
| `/reset-password` | `reset-password/page.tsx` | Reads `?token=...`, allows typing new password, calls `POST /api/auth/reset-password`. |

---

## 5. Running Full-Stack in Development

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

Visit `http://localhost:3000`. You can test registration, verification, sign-in, and observe your name displayed on the top right of the landing page.
