# Provider Adapter & WhatsApp Capability Service

- **Source Files:**
  - `packages/src/services/providers/types.ts`
  - `packages/src/services/providers/baileys.adapter.ts`
  - `packages/src/services/providers/baileysAuthState.ts`
  - `packages/src/services/providers/metaCloud.adapter.ts`
  - `packages/src/services/providers/registry.ts`

---

## 1. Purpose

Decouples Hooklane's API Compatibility Layer and Messaging Core from any specific WhatsApp integration mechanism. Both `BaileysProviderAdapter` and `MetaCloudProviderAdapter` emit identical normalized inbound messages, status receipts, and error taxonomies.

---

## 2. Internal Contract

- **`getCapabilities()`:** Declares explicit feature support flags (`supportsQrLinking`, `supportsPairingCode`, `supportsText`, `supportsImage`, `supportsDocument`, `supportsAudio`, `supportsVideo`, `supportsInteractive`, `supportsTemplate`, `supportsDeliveryReceipts`, `supportsReadReceipts`, and human-readable `limitations`).
- **`connect(...)`:** Establishes the live channel (Baileys WebSocket session vs Meta Graph `/v21.0/{phoneNumberId}` credential verification).
- **`sendMessage(...)`:** Translates `NormalizedOutboundMessage` to provider wire calls (`sock.sendMessage` vs Graph `POST /messages`) and returns `ProviderSendResult` (`providerMessageId`, `toWaId`).
- **`parseWebhookPayload` / `normalizeInboundMessage`:** Unwraps ephemeral containers, downloads incoming encrypted WhatsApp media via `downloadMediaMessage`, resolves LID/PN identities (`remoteJidAlt || remoteJid`), and emits `NormalizedInboundMessage`.

---

## 3. Honest Capability Matrix

| Feature | Baileys Adapter | Meta Cloud Adapter |
|---|---|---|
| QR / Pairing Code Linking | Supported | Not applicable |
| Text / Image / Document / Audio / Video | Supported | Supported |
| Delivery & Read Receipts | Supported | Supported |
| Official Business Templates (`type: "template"`) | **Rejected** (`UNSUPPORTED_BY_PROVIDER`) | Supported |
| Interactive Buttons / Lists (`type: "interactive"`) | **Rejected** (`UNSUPPORTED_BY_PROVIDER`) | Supported |

Capability gaps fail cleanly with HTTP `400 UNSUPPORTED_BY_PROVIDER` rather than silently succeeding or spoofing behavior.
