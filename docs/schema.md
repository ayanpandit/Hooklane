# Hooklane Database Schema Documentation

This document describes the PostgreSQL database architecture used by Hooklane, hosted on Neon DB with connection pooling and SSL enabled.

---

## 1. Connection & Infrastructure

- **Engine:** PostgreSQL 16+ (Neon Serverless)
- **ORM:** Prisma Client v6
- **Connection Parameter:** Connection pooling (`-pooler.ap-southeast-1.aws.neon.tech`) with `sslmode=require` and `channel_binding=require`.

```env
DATABASE_URL="postgresql://neondb_owner:npg_sijL1uJ6UqHg@ep-proud-breeze-a1eykmcj-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
```

---

## 2. Entity Relationship Overview

```
┌──────────────────┐       1:N       ┌──────────────────┐
│      User        ├─────────────────┤     Session      │
│                  │                 │                  │
└────────┬─────────┘                 └──────────────────┘
         │
         │ 1:N
         ├───────────────────────────┬───────────────────────────┐
         │                           │                           │
┌────────┴─────────┐        ┌────────┴─────────┐       ┌────────┴─────────┐
│VerificationToken │        │PasswordResetToken│       │     Project      │
└──────────────────┘        └──────────────────┘       └──────────────────┘
```

---

## 3. Detailed Data Models

### 3.1. `users` Table

Stores core developer identities and credentials.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `TEXT (UUID)` | Primary Key | Unique user identifier (`uuid()`) |
| `email` | `TEXT` | Unique, Not Null | User login email (stored lowercased) |
| `name` | `TEXT` | Not Null | Developer's full name / organization name |
| `passwordHash` | `TEXT` | Not Null | Bcrypt hashed password (10 salt rounds) |
| `isEmailVerified`| `BOOLEAN` | Default: `false` | Email verification flag |
| `createdAt` | `TIMESTAMP` | Default: `now()` | Record creation timestamp |
| `updatedAt` | `TIMESTAMP` | Auto-updating | Record last updated timestamp |

---

### 3.2. `sessions` Table

Manages stateful session tracking, token verification, and revocation across devices.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `TEXT (UUID)` | Primary Key | Unique session record ID |
| `userId` | `TEXT (UUID)` | Foreign Key -> `users(id)` | Cascades on user deletion |
| `token` | `TEXT` | Unique, Not Null | Signed JWT session token |
| `expiresAt` | `TIMESTAMP` | Not Null | Session expiration timestamp (configured by `SESSION_EXPIRY`) |
| `revoked` | `BOOLEAN` | Default: `false` | If `true`, the session is revoked immediately |
| `userAgent` | `TEXT` | Nullable | Client device/browser user agent string |
| `ipAddress` | `TEXT` | Nullable | Client IP address |
| `createdAt` | `TIMESTAMP` | Default: `now()` | Login / session issue timestamp |
| `updatedAt` | `TIMESTAMP` | Auto-updating | Last activity / refresh |

**Indexes:**
- `@@index([userId])` — Fast lookup of all user sessions during multi-device revokes.
- `@@index([token])` — Quick validation on authenticated API requests.

---

### 3.3. `verification_tokens` Table

Manages one-time tokens for account email verification.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `TEXT (UUID)` | Primary Key | Unique token identifier |
| `userId` | `TEXT (UUID)` | Foreign Key -> `users(id)` | Cascades on user deletion |
| `token` | `TEXT` | Unique, Not Null | High-entropy crypto hex token (64 chars) |
| `expiresAt` | `TIMESTAMP` | Not Null | Expiry timestamp (configured via `EMAIL_VERIFICATION_EXPIRY_HOURS`, default 24h) |
| `createdAt` | `TIMESTAMP` | Default: `now()` | Token issuance timestamp |

**Indexes:**
- `@@index([userId])`
- `@@index([token])`

---

### 3.4. `password_reset_tokens` Table

Manages one-time tokens for password reset workflows.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `TEXT (UUID)` | Primary Key | Unique token identifier |
| `userId` | `TEXT (UUID)` | Foreign Key -> `users(id)` | Cascades on user deletion |
| `token` | `TEXT` | Unique, Not Null | High-entropy crypto hex token (64 chars) |
| `expiresAt` | `TIMESTAMP` | Not Null | Expiration timestamp (default: 1 hour) |
| `used` | `BOOLEAN` | Default: `false` | Flags whether this token has already been consumed |
| `createdAt` | `TIMESTAMP` | Default: `now()` | Token issuance timestamp |

**Indexes:**
- `@@index([userId])`
- `@@index([token])`

---

### 3.5. `projects` Table

Stores developer projects, each scoped to a single authenticated user.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `TEXT (UUID)` | Primary Key | Unique project identifier (`uuid()`) |
| `userId` | `TEXT (UUID)` | Foreign Key → `users(id)`, CASCADE delete | Owner of the project |
| `name` | `TEXT` | Not Null, max 100 chars | Project display name |
| `description` | `TEXT` | Nullable | Optional project description |
| `createdAt` | `TIMESTAMP` | Default: `now()` | Record creation timestamp |
| `updatedAt` | `TIMESTAMP` | Auto-updating | Record last updated timestamp |

**Indexes:**
- `@@index([userId])` — Fast lookup of all projects belonging to a user.

**Table name:** `projects`

> **Note:** The stale tables `connection_logs`, `connections`, `domain_events`, and `messages` were removed from the database during a cleanup (`prisma db push --accept-data-loss`). They are no longer present in the schema or database.

---

## 4. Prisma Migration & Sync Commands

```bash
# Push schema changes to Neon DB
cd packages
npx prisma db push

# Re-generate the client
npx prisma generate
```
