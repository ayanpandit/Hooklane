# Hooklane System Architecture

Hooklane is structured as a modular monolith in TypeScript (`packages/`) paired with a Next.js 16 App Router dashboard (`apps/`), backed by Neon PostgreSQL, Redis/BullMQ queues, and partitioned object storage.

---

## 1. End-to-End Platform Architecture

```mermaid
flowchart TD
    DevApp[Developer Chatbot] -->|Bearer hl_live_...| V1Router[/v1/:phoneNumberId/* API Simulator/]
    Browser[Next.js Dashboard UI :3000] -->|Next.js Proxy /api/* & /v1/*| DashboardAPI[/api/projects/:id/* Management Routes/]

    V1Router --> CredAuth[API Credentials Auth & Scope Guard]
    CredAuth --> SimService[API Compatibility Layer]
    DashboardAPI --> SessionAuth[JWT / HttpOnly Cookie Auth + Ownership Guard]
    SessionAuth --> SandboxCtrl[Sandbox & Console Controllers]

    SimService --> MsgCore[Shared Messaging Core]
    SandboxCtrl --> MsgCore

    MsgCore --> PolicyEngine[Policy & Security Engine]
    MsgCore --> ConnService[WhatsApp Connection & Maintenance Service]
    MsgCore --> MediaStore[Media Object Storage]

    ConnService --> Baileys[Baileys Adapter - WA Web Multi-Device]
    ConnService --> MetaCloud[Meta Cloud API Adapter - Graph v21.0]

    Baileys <-->|Encrypted AuthState & Real Socket| WhatsApp((WhatsApp Network))
    MetaCloud <-->|Verified HTTPS + Signed Webhooks| WhatsApp

    ConnService -->|Inbound Msg & Status Acks| MsgCore
    MsgCore -->|Emit DomainEvent| EventBus[Domain Event Bus]
    ConnService -->|Lifecycle Events| EventBus

    EventBus -->|Live SSE| Browser
    EventBus -->|Fan-out Delivery Jobs| BullMQ[BullMQ / Redis Queue]
    BullMQ --> WebhookEngine[Webhook Signing & SSRF-Safe HTTP Worker]
    WebhookEngine -->|POST + HMAC-SHA256| DevWebhook[Developer Webhook Endpoint]
```

---

## 2. Core Architectural Guarantees

1. **Single Messaging Engine:** Both external API traffic (`/v1/.../messages`) and Dashboard Sandbox sends invoke the identical `messagingService.sendMessage` pipeline, guaranteeing identical policy gates, database tracking, provider dispatch, and webhook emission.
2. **Genuine Provider Truthfulness:** Hooklane never simulates connection status or fabricates successful message sends. Disconnected or capability-restricted requests return structured error responses and record `FAILED` state accurately.
3. **Tenant Isolation:** Dashboard calls enforce `requireProjectOwnership`, `/v1/*` calls verify `credential.projectId` owns the target `:phoneNumberId`, and Baileys Signal keys & media files are strictly partitioned per project.
4. **Defense in Depth:** AES-256-GCM encryption for session keys/tokens/webhook secrets, SHA-256 hashing for auth & API keys, DNS-resolving SSRF filters, circuit breakers, duplicate-send locks, and log secret redaction.

---

## 3. Detailed Backend Service Docs

- [`whatsapp-connection.md`](file:///Users/ayan/Projects/Hooklane/docs/services/whatsapp-connection.md)
- [`connection-maintenance.md`](file:///Users/ayan/Projects/Hooklane/docs/services/connection-maintenance.md)
- [`provider-adapter.md`](file:///Users/ayan/Projects/Hooklane/docs/services/provider-adapter.md)
- [`messaging-core.md`](file:///Users/ayan/Projects/Hooklane/docs/services/messaging-core.md)
- [`api-simulator.md`](file:///Users/ayan/Projects/Hooklane/docs/services/api-simulator.md)
- [`api-credentials.md`](file:///Users/ayan/Projects/Hooklane/docs/services/api-credentials.md)
- [`webhooks-and-events.md`](file:///Users/ayan/Projects/Hooklane/docs/services/webhooks-and-events.md)
- [`policy-and-security.md`](file:///Users/ayan/Projects/Hooklane/docs/services/policy-and-security.md)
- [`media-infrastructure.md`](file:///Users/ayan/Projects/Hooklane/docs/services/media-infrastructure.md)
- [`logging-and-observability.md`](file:///Users/ayan/Projects/Hooklane/docs/services/logging-and-observability.md)
