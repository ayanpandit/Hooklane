# Hooklane

> **Build once. Test anywhere. Deploy on Meta.**

## 1. Overview

Hooklane is a developer-first WhatsApp API compatibility and testing platform designed to simplify WhatsApp chatbot development.

Developers should not have to navigate complex Meta configurations, create test applications, manage test numbers, and configure webhooks just to start building a chatbot.

Hooklane provides a unified messaging gateway, developer credentials, webhook infrastructure, and a sandbox environment to simplify this entire process.

Developers can build and test their chatbot through Hooklane and transition to the official Meta WhatsApp Cloud API with minimal configuration changes.

## 2. The Problem

Building a WhatsApp chatbot using Meta's official Cloud API requires several setup steps:

- Creating a Meta Developer account.
- Creating and configuring a Meta application.
- Adding the WhatsApp product.
- Setting up test phone numbers.
- Generating access tokens.
- Configuring and verifying webhooks.
- Managing permissions and business accounts.

This creates unnecessary friction, particularly during the initial development and testing stages.

Developers should focus on building chatbot logic, not configuring messaging infrastructure.

## 3. The Solution

Hooklane introduces a developer-friendly messaging layer that abstracts WhatsApp provider complexity.

Developers can:

1. Create an account on Hooklane.
2. Create a project.
3. Connect an eligible WhatsApp account through a supported integration or use the sandbox simulator.
4. Generate project-specific API credentials.
5. Configure their chatbot to use Hooklane.
6. Receive incoming messages through webhooks.
7. Send outgoing messages through HTTP APIs.
8. Test and debug their chatbot.
9. Switch to Meta's official Cloud API when ready for production.

## 4. Core Concept

**API Compatibility + Provider Independence**

Hooklane provides a Meta-compatible API interface that allows developers to use a consistent messaging contract across development and production environments.

Example development configuration:

```env
WHATSAPP_API_URL=https://api.hooklane.com
WHATSAPP_PHONE_NUMBER_ID=hooklane_instance_id
WHATSAPP_ACCESS_TOKEN=hooklane_access_token
WHATSAPP_WEBHOOK_URL=https://developer.com/webhook
```

Example production configuration:

```env
WHATSAPP_API_URL=https://graph.facebook.com/vXX.X
WHATSAPP_PHONE_NUMBER_ID=meta_phone_number_id
WHATSAPP_ACCESS_TOKEN=meta_access_token
WHATSAPP_WEBHOOK_URL=https://developer.com/webhook
```

The objective is to preserve the chatbot's business logic and minimize integration changes.

Exact compatibility will depend on the supported API features and provider-specific behavior.

## 5. Core Features

### 5.1 Developer Dashboard

A centralized dashboard to manage:

- Developer accounts.
- Projects.
- WhatsApp instances.
- API credentials.
- Webhook endpoints.
- Message activity.
- Connection status.

### 5.2 Project Management

Each developer can create and manage multiple isolated projects.

Every project has its own:

- Project ID.
- API credentials.
- WhatsApp instance.
- Webhook configuration.
- Message logs.
- Usage statistics.

### 5.3 WhatsApp Connection

Provide a simple connection experience through supported WhatsApp integrations.

The platform will investigate and support eligible QR-based Business App Coexistence integrations where authorized.

A simulated messaging environment will also be available for development without connecting a real WhatsApp account.

### 5.4 API Gateway

Provide a consistent HTTP interface for messaging operations.

Example:

```http
POST /v1/{PHONE_NUMBER_ID}/messages
```

Supported operations will include:

- Sending text messages.
- Sending media messages.
- Sending supported interactive messages.
- Retrieving message-related information where available.
- Processing message status events.

### 5.5 Webhook Infrastructure

Developers can register their own webhook endpoints to receive events.

Supported event categories:

- Incoming messages.
- Message delivery.
- Message read status.
- Message failures.
- Supported interactive responses.
- Connection events.

Webhook delivery must support retries, event identification, signature verification, and delivery logs.

### 5.6 Developer Sandbox

A controlled environment for testing chatbot behavior.

Capabilities:

- Simulated incoming messages.
- Outgoing message inspection.
- Webhook event simulation.
- API request testing.
- Error simulation.
- Message history.
- Event replay.

### 5.7 Production Migration

Developers should be able to move to Meta's official WhatsApp Cloud API without rewriting their chatbot's business logic.

The platform aims to support provider switching through environment configuration.

## 6. System Architecture

Hooklane follows a provider-independent architecture.

```text
             DEVELOPER APPLICATION
                       |
                       |
                HOOKLANE API
                       |
                       |
                 API GATEWAY
                       |
                       |
                MESSAGING CORE
                       |
             +---------+---------+
             |                   |
             |                   |
       SANDBOX PROVIDER     META PROVIDER
             |                   |
             |                   |
       TEST EVENTS          CLOUD API
             |                   |
             +---------+---------+
                       |
                       |
                WEBHOOK ENGINE
                       |
                       |
             DEVELOPER WEBHOOK
```

### Architectural Principles

- Provider independence.
- Multi-tenant isolation.
- API contract consistency.
- Asynchronous event processing.
- Reliable webhook delivery.
- Secure credential management.
- Horizontal scalability.
- Observable message processing.

## 7. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js |
| Language | TypeScript |
| Backend | Node.js + Fastify |
| Database | PostgreSQL |
| ORM | Prisma |
| Queue | BullMQ |
| Cache | Redis |
| UI | Tailwind CSS + shadcn/ui |
| Real-time | WebSockets / SSE |
| Storage | AWS S3 |
| Containers | Docker |
| Infrastructure | AWS |
| CI/CD | GitHub Actions |

## 8. Security

Security is a fundamental requirement.

Hooklane must implement:

- Secure API token generation.
- Hashed API credential storage.
- Encryption of sensitive provider credentials.
- Tenant-level data isolation.
- Webhook signature verification.
- Request authentication.
- Rate limiting.
- Audit logging.
- Secure session storage.
- Protection against webhook SSRF and unauthorized endpoint access.

No developer should be able to access another project's credentials, messages, sessions, or webhook configurations.

## 9. Scalability

Hooklane will initially follow a modular monolith architecture with independently scalable background workers.

Major workloads should be isolated:

- API request processing.
- Message processing.
- Webhook delivery.
- Provider connections.
- Event management.

Redis-backed queues will support asynchronous processing, retry mechanisms, and workload distribution.

The architecture should allow additional messaging providers to be integrated without changing the core chatbot interface.

## 10. Initial Development Roadmap

### Phase 1 — Foundation

- [ ] Repository and monorepo setup.
- [ ] Authentication.
- [ ] Project management.
- [ ] PostgreSQL integration.
- [ ] API credential generation.
- [ ] Multi-tenant architecture.

### Phase 2 — API Compatibility

- [ ] Meta-compatible messaging endpoint.
- [ ] Bearer token authentication.
- [ ] Request validation.
- [ ] Compatible response structures.
- [ ] Message normalization.

### Phase 3 — Sandbox

- [ ] Simulated WhatsApp inbox.
- [ ] Incoming message simulation.
- [ ] Outgoing message inspection.
- [ ] Webhook event simulation.
- [ ] API playground.

### Phase 4 — Webhook Infrastructure

- [ ] Webhook registration.
- [ ] Event processing.
- [ ] Asynchronous delivery.
- [ ] Automatic retries.
- [ ] Event logs and replay.

### Phase 5 — Official Provider Integration

- [ ] Meta Cloud API integration.
- [ ] Webhook verification.
- [ ] Production credential management.
- [ ] Provider switching.
- [ ] Compatibility testing.

### Phase 6 — Production Readiness

- [ ] Monitoring.
- [ ] Logging.
- [ ] Rate limiting.
- [ ] Load testing.
- [ ] Security testing.
- [ ] Infrastructure deployment.

## 11. Product Vision

Hooklane aims to become a developer-first messaging infrastructure platform.

The long-term vision is to eliminate unnecessary complexity from messaging integrations.

Developers should be able to build, test, debug, and deploy messaging applications without repeatedly rebuilding their integrations for different providers.

WhatsApp is the starting point. The architecture should remain extensible to other messaging platforms.

---

## 12. Product Identity

**Product:** Hooklane

**Category:** Developer Infrastructure / Messaging API Platform

**Tagline:** Build once. Test anywhere. Deploy on Meta.

**Core Value Proposition:**

Simplifying WhatsApp chatbot development through API compatibility, sandbox testing, and provider-independent messaging infrastructure.

**Guiding Principle:**

> Developers should spend their time building conversations, not configuring messaging infrastructure.