# Hooklane

> **Connect once. Build without rewriting. Test with real messaging.**

Hooklane is a developer-first WhatsApp API compatibility platform designed to simplify chatbot development, integration, testing and messaging infrastructure.

Connect a WhatsApp account, generate Hooklane API credentials, integrate your chatbot and test real messaging directly from a unified developer console.

Hooklane acts as a messaging intermediary between developer applications and connected WhatsApp accounts, providing API compatibility, messaging operations, webhook infrastructure and integrated testing tools.

---

## Table of Contents

- [Overview](#overview)
- [Problem](#problem)
- [Solution](#solution)
- [Core Features](#core-features)
- [How Hooklane Works](#how-hooklane-works)
- [WhatsApp Console](#whatsapp-console)
- [API Compatibility Layer](#api-compatibility-layer)
- [Messaging Capabilities](#messaging-capabilities)
- [Messaging Sandbox](#messaging-sandbox)
- [Webhook Infrastructure](#webhook-infrastructure)
- [Messaging Policy and Reliability](#messaging-policy-and-reliability)
- [Architecture](#architecture)
- [Technology Stack](#technology-stack)
- [Security](#security)
- [Scalability](#scalability)
- [Development Roadmap](#development-roadmap)
- [Vision](#vision)

---

## Overview

Hooklane is a developer infrastructure platform focused on simplifying WhatsApp chatbot development through a unified messaging API and connected-account infrastructure.

Developers can connect an eligible WhatsApp account through a supported connection provider, generate project-specific API credentials and use Hooklane to send and receive messages through a standardized API interface.

The platform aims to reduce the infrastructure and integration work required to build, test and debug WhatsApp chatbots.

### Core Value Proposition

- Connect a WhatsApp account.
- Generate API credentials.
- Integrate a chatbot with minimal changes.
- Send and receive real messages.
- Test messaging directly from the dashboard.
- Inspect messages, API requests and events.
- Switch API configurations with minimal disruption to chatbot business logic, where compatible.

---

## Problem

Developing WhatsApp chatbots involves managing multiple technical components:

- WhatsApp account connectivity.
- Meta Developer configuration.
- Business account and phone number configuration.
- Access tokens and API credentials.
- Webhook infrastructure.
- Incoming message processing.
- Outgoing message delivery.
- Media handling.
- Message status tracking.
- Testing and debugging.
- Development and production environments.

Developers often spend considerable time configuring infrastructure before they can focus on their actual chatbot logic.

Testing also requires a functional messaging environment, reliable event processing, recipient management and debugging tools.

Hooklane aims to simplify this process by centralizing messaging infrastructure and developer tools.

---

## Solution

Hooklane provides a centralized developer workspace for connecting WhatsApp, generating API credentials, integrating chatbots and testing messaging operations.

### Workflow

1. Create a Hooklane account.
2. Create a project.
3. Open the WhatsApp Console.
4. Connect an eligible WhatsApp account using a supported provider.
5. Hooklane establishes and manages the connection.
6. Generate project-specific API credentials.
7. Integrate Hooklane into the chatbot.
8. Receive incoming messages and events through webhooks.
9. Send messages through Hooklane APIs.
10. Test messaging from the dashboard.
11. Inspect logs, events and message activity.

---

## Core Features

| Feature | Description |
|---|---|
| WhatsApp Connection | Connect an eligible WhatsApp account through a supported provider. |
| API Credentials | Generate, rotate and revoke project-specific API keys. |
| API Compatibility | Provide a developer-facing messaging API compatible with supported WhatsApp API operations. |
| Messaging Engine | Process and deliver outgoing messages through the connected provider. |
| Incoming Messages | Receive and process incoming messages and supported media. |
| Messaging Sandbox | Send and test messages directly from the dashboard. |
| API Playground | Execute and inspect API requests. |
| Webhooks | Deliver messaging events to developer applications. |
| Message History | Inspect messaging activity and supported status information. |
| API Logs | Track API requests, responses, failures and latency. |
| Policy Engine | Enforce messaging controls, limits and operational policies. |
| Connection Monitoring | Monitor connection state and provider lifecycle events. |

---

## How Hooklane Works

```mermaid
flowchart TD
    A[Developer Chatbot] --> B[Hooklane API]
    B --> C[API Authentication]
    C --> D[API Compatibility Layer]
    D --> E[Messaging Policy Engine]
    E --> F[Message Core]
    F --> G[Connection Manager]
    G --> H[Provider Adapter]
    H --> I[Connected WhatsApp Account]

    I --> J[Outgoing Messages]
    I --> K[Incoming Messages and Events]

    K --> L[Event Processing]
    L --> M[Webhook Engine]
    M --> N[Developer Application]
```

Hooklane abstracts the underlying connection provider from the developer-facing API.

The developer application communicates with Hooklane, while Hooklane handles provider-specific messaging operations, request transformation, event normalization and connection management.

---

## WhatsApp Console

The WhatsApp Console is the central workspace for managing the project's WhatsApp connection, API credentials and messaging tests.

### WhatsApp Connection

Developers can connect their WhatsApp account through a supported session provider.

Capabilities include:

- QR-based linking where supported.
- Connection lifecycle management.
- Session persistence.
- Connection status monitoring.
- Reconnection handling.
- Connected account information where available.
- Disconnect and session cleanup.
- Connection logs.

Connection states must be based on actual provider events rather than simulated authentication.

QR-based integrations using unofficial WhatsApp Web protocols may have limitations, reliability risks and account restrictions.

### API Credentials

Hooklane provides project-specific API credentials.

Developers can:

- Generate API keys.
- Copy credentials.
- Rotate credentials.
- Revoke credentials.
- Manage access.
- Monitor API usage.

Credentials must be isolated by project.

### Connection and Message Logs

The dashboard provides visibility into relevant operational activity:

- Connection lifecycle events.
- Message requests.
- Provider responses.
- Message failures.
- Webhook delivery.
- API errors.
- Request IDs.
- Processing latency.
- Delivery status where available.

Sensitive credentials and session secrets must never be exposed through logs.

---

## API Compatibility Layer

The API Compatibility Layer is the central messaging mediation service of Hooklane.

It receives API requests from developer applications, validates them, maps them to the connected provider's operations and returns normalized responses.

### Responsibilities

- API authentication and authorization.
- Project identification.
- Connection resolution.
- Payload validation.
- Request transformation.
- Message type handling.
- Provider operation execution.
- Response normalization.
- Error mapping.
- Message tracking.
- Event processing.
- Webhook integration.

### Example Endpoint

```http
POST /v1/{PHONE_NUMBER_ID}/messages
```

The endpoint is designed to follow familiar WhatsApp Cloud API conventions for supported operations.

### Example Request

```json
{
  "messaging_product": "whatsapp",
  "to": "919XXXXXXXXX",
  "type": "text",
  "text": {
    "body": "Hello from Hooklane"
  }
}
```

### Request Processing

1. Receive the API request.
2. Authenticate the API key.
3. Resolve the project and connected account.
4. Validate the request payload.
5. Apply messaging policies.
6. Transform the request into the provider's supported format.
7. Execute the actual messaging operation.
8. Normalize the provider response.
9. Record message activity.
10. Trigger applicable events and webhook processing.

Hooklane must not return fabricated success responses for real messaging operations.

---

## Messaging Capabilities

Hooklane aims to provide a unified messaging interface for supported messaging operations.

### Outgoing Messaging

- Text messages.
- Supported media messages.
- Supported interactive messages.
- Additional messaging operations as provider capabilities evolve.

### Incoming Messaging

- Incoming text.
- Incoming media where supported.
- Message metadata.
- Sender information where available.
- Supported interaction responses.
- Provider message events.

### Message Status

Where supported by the connected provider:

- Sent.
- Delivered.
- Read.
- Failed.

Hooklane normalizes supported message events while preserving provider-specific limitations.

Not every operation supported by the official Meta Cloud API will necessarily be available through a QR-linked session provider.

Hooklane must expose capability limitations clearly rather than claiming complete API parity.

---

## Messaging Sandbox

The Messaging Sandbox allows developers to send and inspect messages directly from the Hooklane dashboard.

### Capabilities

- Send messages to phone numbers.
- Send text messages.
- Send supported media.
- Use predefined message snippets.
- Test supported templates where available.
- Preview outgoing messages.
- Inspect request and response information.
- View message status where supported.
- Review recent messaging activity.
- Inspect errors and failures.

The Messaging Sandbox uses the project's actual connected provider when real messaging is enabled.

It is a dashboard-based testing interface, not the connection mechanism.

---

## API Playground

The API Playground allows developers to execute API requests directly from Hooklane.

### Capabilities

- Endpoint selection.
- Request configuration.
- Payload editing.
- Authentication testing.
- Response inspection.
- Error inspection.
- Request history.

The Playground provides a controlled environment for testing Hooklane's API without requiring developers to execute requests manually from external tools.

---

## Webhook Infrastructure

Hooklane provides webhook infrastructure for delivering messaging events to developer applications.

Developers can configure webhook endpoints to receive events generated by their connected WhatsApp accounts.

### Event Categories

- Incoming messages.
- Message sent events.
- Message delivery events.
- Message read events where supported.
- Message failures.
- Supported interactive responses.
- Connection events.

### Webhook Infrastructure

- Event identification.
- Signature verification.
- Asynchronous delivery.
- Retry handling.
- Delivery logs.
- Failure tracking.
- Replay capabilities.
- Duplicate handling.
- Endpoint validation.
- Secure delivery.

Webhook processing must remain independent of the underlying provider to maintain a consistent developer-facing event contract.

---

## Messaging Policy and Reliability

Hooklane includes a centralized messaging policy and reliability layer designed to reduce operational failures, prevent misuse and enforce applicable messaging restrictions.

### Responsibilities

- Message rate limiting.
- Queue management.
- Duplicate request protection.
- Recipient validation.
- Consent and opt-out handling where applicable.
- Messaging policy enforcement.
- Retry policies.
- Provider error classification.
- Circuit breaker controls.
- Connection health monitoring.
- Abnormal traffic detection.
- Outbound message controls.
- Audit logging.

The system may automatically throttle, restrict or pause messaging when it detects excessive activity, repeated provider failures or suspicious traffic patterns.

Hooklane cannot guarantee that a connected WhatsApp account will never be restricted or blocked. Account safety depends on the underlying provider, WhatsApp policies and account behavior.

---

## Architecture

Hooklane follows a provider-independent messaging architecture.

```text
                 DEVELOPER CHATBOT
                        |
                        |
                  HOOKLANE API
                        |
                        |
               API AUTHENTICATION
                        |
                        |
          API COMPATIBILITY SERVICE
                        |
          +-------------+-------------+
          |             |             |
          |             |             |
    API MAPPING     POLICY ENGINE   MESSAGE CORE
          |             |             |
          +-------------+-------------+
                        |
                        |
              CONNECTION MANAGER
                        |
                        |
                PROVIDER ADAPTER
                        |
                        |
          CONNECTED WHATSAPP ACCOUNT
                        |
          +-------------+-------------+
          |                           |
          |                           |
   OUTGOING MESSAGES          INCOMING EVENTS
          |                           |
          +-------------+-------------+
                        |
                        |
                 EVENT PROCESSING
                        |
                        |
                 WEBHOOK ENGINE
                        |
                        |
               DEVELOPER WEBHOOK
```

### Architectural Principles

- Provider independence.
- API compatibility.
- Multi-tenant isolation.
- Secure session management.
- Normalized messaging operations.
- Asynchronous event processing.
- Reliable webhook delivery.
- Secure credential management.
- Horizontal scalability.
- Observable processing.
- Capability-aware integration.

---

## Technology Stack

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

The technology stack may evolve based on infrastructure requirements, workload characteristics and operational needs.

---

## Security

Security is a foundational requirement of Hooklane.

### Security Requirements

- Secure API key generation.
- Hashed API credential storage.
- Encryption of provider credentials and session data.
- Project-level isolation.
- Secure authentication.
- Authorization controls.
- Webhook signature verification.
- Rate limiting.
- Audit logging.
- Secure session storage.
- Secure connection cleanup.
- Protection against unauthorized webhook access.
- Webhook SSRF protection.
- Sensitive data redaction.
- Secure secrets management.

No developer or project must be able to access another project's credentials, messages, connection sessions, webhook configuration or operational data.

---

## Scalability

Hooklane will initially follow a modular monolith architecture with independently scalable background workers.

Major workloads should be logically isolated:

- API request processing.
- Message processing.
- Provider connection management.
- Webhook delivery.
- Event processing.
- Session lifecycle.
- Logging and analytics.

Redis-backed queues will support asynchronous processing, retry handling, workload distribution and concurrency management.

Provider connection workloads must be managed carefully because authenticated sessions may require persistent state and controlled lifecycle management.

The architecture should allow additional messaging providers to be integrated without changing the core developer API wherever compatibility is possible.

---

## Development Roadmap

### Phase 1 — Foundation

- [ ] Repository and monorepo setup.
- [ ] Authentication.
- [ ] Project management.
- [ ] PostgreSQL integration.
- [ ] API credential generation.
- [ ] Multi-tenant architecture.
- [ ] Project isolation.

### Phase 2 — WhatsApp Connection

- [ ] Provider evaluation.
- [ ] Connection provider integration.
- [ ] QR-based linking where supported.
- [ ] Connection lifecycle.
- [ ] Session persistence.
- [ ] Secure session storage.
- [ ] Reconnection handling.
- [ ] Disconnect and cleanup.
- [ ] Connection monitoring.

### Phase 3 — API Compatibility Service

- [ ] Compatible messaging endpoint.
- [ ] API key authentication.
- [ ] Request validation.
- [ ] Request transformation.
- [ ] Response normalization.
- [ ] Error mapping.
- [ ] Message tracking.
- [ ] Provider capability mapping.

### Phase 4 — Real Messaging

- [ ] Outgoing text messages.
- [ ] Incoming message processing.
- [ ] Supported media handling.
- [ ] Message status tracking.
- [ ] Provider error handling.
- [ ] Message history.
- [ ] Integration testing.

### Phase 5 — Messaging Sandbox

- [ ] Dashboard-based message sending.
- [ ] Recipient selection.
- [ ] Text message testing.
- [ ] Supported media testing.
- [ ] Supported template or predefined message testing.
- [ ] Message preview.
- [ ] API request inspection.
- [ ] Response inspection.
- [ ] Message history.

### Phase 6 — Webhook Infrastructure

- [ ] Webhook registration.
- [ ] Event processing.
- [ ] Asynchronous delivery.
- [ ] Automatic retries.
- [ ] Signature verification.
- [ ] Delivery logs.
- [ ] Event replay.
- [ ] Duplicate protection.

### Phase 7 — Policy and Reliability

- [ ] Rate limiting.
- [ ] Queue controls.
- [ ] Retry policies.
- [ ] Circuit breakers.
- [ ] Connection health monitoring.
- [ ] Abuse prevention.
- [ ] Consent and opt-out controls.
- [ ] Operational monitoring.

### Phase 8 — Production Readiness

- [ ] Monitoring.
- [ ] Logging.
- [ ] Load testing.
- [ ] Security testing.
- [ ] Session recovery testing.
- [ ] Integration testing.
- [ ] Infrastructure deployment.
- [ ] Operational readiness.

---

## Vision

Hooklane aims to simplify WhatsApp chatbot development by providing a unified API compatibility layer, real messaging access, integrated testing and developer infrastructure.

Developers should be able to connect a messaging account, integrate their chatbot, test real messaging behavior and manage the entire development workflow through a single platform.

The platform aims to reduce integration friction and preserve chatbot business logic when switching between supported messaging environments, subject to API compatibility and provider capabilities.

WhatsApp is the starting point. The architecture should remain extensible to additional messaging providers in the future.

---

## Product Identity

**Product:** Hooklane

**Category:** Developer Infrastructure / Messaging API Compatibility Platform

**Tagline:** Connect once. Build without rewriting. Test with real messaging.

**Core Value Proposition:** Simplifying WhatsApp chatbot development through real account connectivity, API compatibility, integrated messaging tests and provider-independent developer infrastructure.

### Guiding Principle

> Developers should spend their time building conversations, not configuring messaging infrastructure.
