# Hooklane Repository & Folder Structure Documentation

This document maps the entire Hooklane codebase across **frontend** (`apps/`), **backend** (`packages/`), and **documentation** (`docs/`).

---

## 1. Visual Directory Tree

```text
Hooklane/
├── README.md                               # Product overview, roadmap & index
├── docs/
│   ├── api.md                              # Complete Auth, Dashboard & /v1 Compatibility API spec
│   ├── architecture.md                     # End-to-end Mermaid system & flow architecture
│   ├── environment_setup.md                # Backend & Frontend environment configuration guide
│   ├── folder_structure.md                 # This repository map
│   ├── frontend_intregartion.md            # Next.js proxy, auth helpers, SSE & console integration
│   ├── schema.md                           # PostgreSQL / Prisma 16-model data dictionary
│   ├── security_audit_and_fixes.md         # Security architecture & threat model
│   ├── testing.md                          # Test commands, automated coverage & provider bounds
│   ├── the_product.md                      # Product requirements & roadmap
│   └── services/                           # Dedicated docs for every backend service
│       ├── api-credentials.md
│       ├── api-simulator.md
│       ├── connection-maintenance.md
│       ├── logging-and-observability.md
│       ├── media-infrastructure.md
│       ├── messaging-core.md
│       ├── policy-and-security.md
│       ├── provider-adapter.md
│       ├── webhooks-and-events.md
│       └── whatsapp-connection.md
│
├── apps/                                   # Frontend Workspace (Next.js 16 + Turbopack + Tailwind v4)
│   ├── .env.example / .env.local
│   ├── next.config.ts                      # Security headers + reverse proxy (/api/* & /v1/*)
│   ├── package.json
│   ├── public/                             # logo.png, hooklane.svg
│   ├── lib/auth.ts                         # In-memory JWT, HttpOnly cookies, FormData & apiRequest()
│   └── app/
│       ├── layout.tsx / globals.css / page.tsx
│       ├── _components/
│       │   ├── AuthSplitLayout.tsx
│       │   ├── ConsoleSplitter.tsx         # Console subnav tabs (01-06) + divider
│       │   └── Splitter.tsx
│       ├── signup/, login/, forgot-password/, reset-password/, verify-email/
│       ├── projects/page.tsx               # Project CRUD workspace
│       └── dashboard/[projectId]/
│           ├── layout.tsx                  # Dashboard shell & sidebar
│           ├── settings/page.tsx           # Rename, Quota, Circuit Breaker, Policy Engine, Opt-Outs
│           └── console/
│               ├── layout.tsx              # Live SSE status header + ConsoleSplitter
│               ├── page.tsx                # Index redirect to /console/connection
│               ├── connection/page.tsx     # 01: Baileys QR/Pairing & Meta Cloud Setup + SSE
│               ├── credentials/page.tsx    # 02: API Key Creation, Scopes, Rotation & Revocation
│               ├── sandbox/page.tsx        # 03: Real Message Composer, Media Upload & Live Feed
│               ├── playground/page.tsx     # 04: Live /v1 Request Runner, Headers, Latency & cURL
│               ├── webhooks/page.tsx       # 05: Webhook Registration, Test Ping, Deliveries & Replay
│               ├── logs/page.tsx           # 06: API Logs, Domain Events & Message History
│               └── [slug aliases]/         # whatsapp-connection, api-credentials, messaging-sandbox, api-playground
│
└── packages/                               # Backend Workspace (Fastify v5 + Prisma v6 + Baileys v7)
    ├── .env.example / .env
    ├── package.json
    ├── tsconfig.json
    ├── vitest.config.ts                    # Vitest test configuration
    ├── prisma/schema.prisma                # 16 PostgreSQL models (Auth, WhatsApp, Messaging, Webhooks, Logs)
    ├── tests/
    │   ├── security-crypto.test.ts
    │   ├── credentials-and-isolation.test.ts
    │   ├── messaging-policy-simulator.test.ts
    │   ├── webhooks-and-auth.test.ts
    │   └── provider-authstate-queue.test.ts
    └── src/
        ├── app.ts                          # Fastify app builder & route registration
        ├── server.ts                       # Server bootstrap, session maintenance & graceful shutdown
        ├── config/
        │   ├── env.ts                      # Typed configuration & production secret guards
        │   ├── prisma.ts                   # Shared PrismaClient singleton
        │   └── redis.ts                    # ioredis lazy client & health helpers
        ├── middleware/
        │   ├── auth.ts                     # Session JWT/cookie authentication guard
        │   ├── projectAuth.ts              # Cross-tenant project ownership guard
        │   └── apiKeyAuth.ts               # Bearer hl_live_... & scope enforcement for /v1/*
        ├── infrastructure/
        │   ├── queue.ts                    # BullMQ Redis worker queue with async fallback
        │   └── storage.ts                  # Project-partitioned MediaStorageBackend & validation
        ├── utils/
        │   ├── cookie.ts                   # Standardized cookie security attributes
        │   ├── crypto.ts                   # AES-256-GCM, HMAC signing, DNS-resolving SSRF guard & redaction
        │   ├── email.ts                    # Brevo verification/reset email sender
        │   ├── errors.ts                   # AppError, Dashboard JSON & Meta compat error formatters
        │   ├── hash.ts                     # Bcrypt password hashing & timing-safe compare
        │   └── token.ts                    # Secure random tokens, SHA-256 digest & JWT utilities
        ├── services/
        │   ├── connection/connection.service.ts       # Connection & Maintenance orchestration
        │   ├── credentials/credentials.service.ts     # API key lifecycle & SHA-256 verification
        │   ├── events/eventBus.service.ts             # DomainEvent persistence & SSE broadcasting
        │   ├── logs/logging.service.ts                # Secret-redacted API & Event log queries
        │   ├── messaging/messaging.service.ts         # Unified MessagingCore (outbound, inbound, media, status)
        │   ├── policy/policy.service.ts               # Rate limit, quota, duplicate lock, opt-out & circuit breaker
        │   ├── providers/
        │   │   ├── types.ts                           # Normalized provider adapter contract
        │   │   ├── baileysAuthState.ts                # AES-256-GCM encrypted PostgreSQL Signal AuthState
        │   │   ├── baileys.adapter.ts                 # Real WhatsApp Web Multi-Device socket adapter
        │   │   ├── metaCloud.adapter.ts               # Official Meta Graph API v21.0 adapter
        │   │   └── registry.ts                        # Provider capability discovery
        │   ├── simulator/simulator.service.ts         # Meta WhatsApp Cloud API compatibility mapper
        │   └── webhooks/webhook.service.ts            # Webhook CRUD, SSRF checks, HMAC delivery & retries
        └── modules/                        # Fastify HTTP Controllers & Route Definitions
            ├── signup/, verify-email/, login/, forgot-password/, reset-password/, logout/, revoke-all-sessions/, me/
            ├── projects/                   # Project CRUD + automatic Connection/Policy provisioning & cleanup
            ├── connections/                # Connection management, SSE events & Meta webhook callbacks
            ├── credentials/                # Credential dashboard endpoints
            ├── messaging/                  # Sandbox send, message history, media upload/download & contacts
            ├── webhooks/                   # Webhook management, test pings, deliveries & replay
            ├── logs/                       # Paginated API & DomainEvent logs
            ├── policy/                     # Project messaging policy read/update
            └── v1/                         # Developer API compatibility surface (/v1/:phoneNumberId/*)
```
