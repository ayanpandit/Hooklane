# Hooklane Auth API Specification & Postman Testing Guide

Base URL (via Next.js proxy): `http://localhost:3000`  
Protocol: `HTTP / JSON`  
Authentication: `Bearer <token>` in `Authorization` header OR HTTP-only cookie (`session_token`)

> **Note:** All API calls go through the Next.js frontend proxy. Direct backend access: `http://localhost:4000` (internal only).

---

## Number-Wise API Index

1. [API 1: User Signup](#api-1-user-signup) — `POST /api/auth/signup`
2. [API 2: Verify Email](#api-2-verify-email) — `POST /api/auth/verify-email`
3. [API 3: User Login](#api-3-user-login) — `POST /api/auth/login`
4. [API 4: Forgot Password](#api-4-forgot-password) — `POST /api/auth/forgot-password`
5. [API 5: Reset Password](#api-5-reset-password) — `POST /api/auth/reset-password`
6. [API 6: User Logout](#api-6-user-logout) — `POST /api/auth/logout`
7. [API 7: Revoke All Sessions](#api-7-revoke-all-sessions) — `POST /api/auth/revoke-all-sessions`
8. [API 8: Get Authenticated User Profile](#api-8-get-authenticated-user-profile) — `GET /api/auth/me`

---

### API 1: User Signup

Creates a new developer account, creates a verification token, and dispatches an onboarding verification email via Brevo.

- **Method:** `POST`
- **Endpoint:** `/api/auth/signup`
- **Headers:** `Content-Type: application/json`

#### Request Body
```json
{
  "name": "Jane Doe",
  "email": "jane@example.com",
  "password": "StrongPassword123!"
}
```

#### Response (201 Created)
```json
{
  "success": true,
  "message": "Registration successful. Please check your email to verify your account.",
  "data": {
    "userId": "b4e4f9b8-...",
    "email": "jane@example.com",
    "name": "Jane Doe"
  }
}
```

#### Error Responses
- **400 Bad Request:** Missing fields or password under 8 characters.
- **409 Conflict:** `"An account with this email already exists."`

---

### API 2: Verify Email

Validates the one-time verification token sent to the user's email and marks `isEmailVerified: true`.

- **Method:** `POST` (or `GET`)
- **Endpoint:** `/api/auth/verify-email`
- **Headers:** `Content-Type: application/json`

#### Request Body
```json
{
  "token": "4f9c6d3a8e7b..."
}
```
*Note: Also supports `GET /api/auth/verify-email?token=4f9c6d3a8e7b...` for direct browser links.*

#### Response (200 OK)
```json
{
  "success": true,
  "message": "Email verified successfully. You can now log in."
}
```

#### Error Responses
- **400 Bad Request:** Missing token or token expired/invalid.

---

### API 3: User Login

Authenticates user credentials, generates a new active `Session` in PostgreSQL with configurable lifetime (`SESSION_EXPIRY`), sets an HTTP-only cookie, and returns a signed JWT.

- **Method:** `POST`
- **Endpoint:** `/api/auth/login`
- **Headers:** `Content-Type: application/json`

#### Request Body
```json
{
  "email": "jane@example.com",
  "password": "StrongPassword123!"
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "message": "Logged in successfully.",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": "b4e4f9b8-...",
      "email": "jane@example.com",
      "name": "Jane Doe",
      "isEmailVerified": true
    }
  }
}
```
*Sets cookie: `session_token=<jwt>; Path=/; HttpOnly; SameSite=Lax`*

#### Error Responses
- **400 Bad Request:** Missing email or password.
- **401 Unauthorized:** Invalid email or password.

---

### API 4: Forgot Password

Dispatches a password reset link with a 1-hour expiration token via Brevo to the user's email.

- **Method:** `POST`
- **Endpoint:** `/api/auth/forgot-password`
- **Headers:** `Content-Type: application/json`

#### Request Body
```json
{
  "email": "jane@example.com"
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "message": "If that email exists in our system, a password reset link has been sent."
}
```

---

### API 5: Reset Password

Consumes the reset token, updates the bcrypt password hash in PostgreSQL, marks the token as used, and invalidates all prior sessions for security.

- **Method:** `POST`
- **Endpoint:** `/api/auth/reset-password`
- **Headers:** `Content-Type: application/json`

#### Request Body
```json
{
  "token": "7a8b9c0d1e2f...",
  "password": "NewSecurePassword456!"
}
```

#### Response (200 OK)
```json
{
  "success": true,
  "message": "Password has been successfully updated. Please sign in with your new password."
}
```

#### Error Responses
- **400 Bad Request:** Token invalid, expired, already used, or password too short.

---

### API 6: User Logout

Revokes the current session record in the database and clears the browser session cookie.

- **Method:** `POST`
- **Endpoint:** `/api/auth/logout`
- **Headers:**
  - `Authorization: Bearer <token>` (or cookie)

#### Response (200 OK)
```json
{
  "success": true,
  "message": "Logged out successfully."
}
```

---

### API 7: Revoke All Sessions

Security endpoint to terminate all active sessions across all devices for the authenticated developer.

- **Method:** `POST`
- **Endpoint:** `/api/auth/revoke-all-sessions`
- **Headers:**
  - `Authorization: Bearer <token>` (or cookie)

#### Response (200 OK)
```json
{
  "success": true,
  "message": "All sessions have been revoked. Please sign in again."
}
```

---

### API 8: Get Authenticated User Profile

Fetches the currently authenticated user's profile and validates session validity against the database.

- **Method:** `GET`
- **Endpoint:** `/api/auth/me`
- **Headers:**
  - `Authorization: Bearer <token>` (or cookie)

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "b4e4f9b8-...",
      "email": "jane@example.com",
      "name": "Jane Doe",
      "isEmailVerified": true
    }
  }
}
```

#### Error Responses
- **401 Unauthorized:** Missing or revoked session token.

---

## 4. Postman Integration & Step-by-Step Testing

### Setting Up Postman Environment
Create an environment named **Hooklane Local** with variables:
- `baseUrl`: `http://localhost:4000`
- `token`: *(leave empty initially, populated by login)*

### Step 1: Register User
- **POST** `{{baseUrl}}/api/auth/signup`
- Body (`raw JSON`):
  ```json
  {
    "name": "Ayan",
    "email": "developer@hooklane.com",
    "password": "SuperSecretPassword123"
  }
  ```
- Send request. In console or your email, copy the verification token.

### Step 2: Verify Email
- **POST** `{{baseUrl}}/api/auth/verify-email`
- Body:
  ```json
  {
    "token": "<token-from-step-1>"
  }
  ```

### Step 3: Login & Save Token
- **POST** `{{baseUrl}}/api/auth/login`
- Body:
  ```json
  {
    "email": "developer@hooklane.com",
    "password": "SuperSecretPassword123"
  }
  ```
- Under **Tests** tab in Postman, add:
  ```javascript
  const res = pm.response.json();
  if (res.data && res.data.token) {
    pm.environment.set("token", res.data.token);
  }
  ```
- Send request. `token` is now automatically stored.

### Step 4: Verify Auth Profile
- **GET** `{{baseUrl}}/api/auth/me`
- Under **Auth** tab: Select **Bearer Token**, enter `{{token}}`.
- Send request → should return user profile.

### Step 5: Logout
- **POST** `{{baseUrl}}/api/auth/logout`
- Under **Auth** tab: **Bearer Token** `{{token}}`.
- Send request. Subsequent calls to `/api/auth/me` will return `401 Unauthorized`.

---

## Projects API

All project endpoints require authentication (Bearer token or `session_token` cookie).

### List Projects

- **Method:** `GET`
- **Endpoint:** `/api/projects`
- **Auth:** Required

#### Response (200 OK)
```json
{
  "success": true,
  "data": {
    "projects": [
      {
        "id": "uuid",
        "name": "My Bot",
        "description": "A WhatsApp support bot",
        "createdAt": "2024-01-01T00:00:00.000Z",
        "updatedAt": "2024-01-01T00:00:00.000Z"
      }
    ]
  }
}
```

---

### Create Project

- **Method:** `POST`
- **Endpoint:** `/api/projects`
- **Auth:** Required
- **Headers:** `Content-Type: application/json`

#### Request Body
```json
{
  "name": "My WhatsApp Bot",
  "description": "Optional project description"
}
```

#### Response (201 Created)
```json
{
  "success": true,
  "data": {
    "project": {
      "id": "uuid",
      "name": "My WhatsApp Bot",
      "description": "Optional project description",
      "createdAt": "2024-01-01T00:00:00.000Z",
      "updatedAt": "2024-01-01T00:00:00.000Z"
    }
  }
}
```

#### Error Responses
- **400 Bad Request:** Missing or empty name, name exceeds 100 characters.
- **401 Unauthorized:** Not authenticated.

---

### Delete Project

- **Method:** `DELETE`
- **Endpoint:** `/api/projects/:id`
- **Auth:** Required

#### Response (200 OK)
```json
{
  "success": true,
  "message": "Project deleted successfully."
}
```

#### Error Responses
- **403 Forbidden:** Project does not belong to the authenticated user.
- **404 Not Found:** Project ID does not exist.
