import { ConnectionProvider } from "@prisma/client";

export interface ProviderCapabilities {
  provider: ConnectionProvider;
  label: string;
  supportsQrLinking: boolean;
  supportsPairingCode: boolean;
  supportsText: boolean;
  supportsImage: boolean;
  supportsDocument: boolean;
  supportsAudio: boolean;
  supportsVideo: boolean;
  supportsInteractive: boolean;
  supportsTemplate: boolean;
  supportsDeliveryReceipts: boolean;
  supportsReadReceipts: boolean;
  limitations: string[];
}

export interface NormalizedOutboundMessage {
  toWaId: string;
  type: "TEXT" | "IMAGE" | "DOCUMENT" | "AUDIO" | "VIDEO" | "INTERACTIVE" | "TEMPLATE";
  textBody?: string;
  previewUrl?: boolean;
  mediaBuffer?: Buffer;
  mediaUrl?: string;
  providerMediaId?: string;
  mimeType?: string;
  fileName?: string;
  caption?: string;
  interactive?: Record<string, unknown>;
  template?: Record<string, unknown>;
}

export interface ProviderSendResult {
  providerMessageId: string;
  toWaId: string;
  rawResponse?: Record<string, unknown>;
}

export interface NormalizedInboundMessage {
  providerMessageId: string;
  fromWaId: string;
  fromJid?: string;
  senderName?: string;
  type: "TEXT" | "IMAGE" | "DOCUMENT" | "AUDIO" | "VIDEO" | "INTERACTIVE" | "UNKNOWN";
  content: Record<string, unknown>;
  mediaBuffer?: Buffer;
  mediaMimeType?: string;
  mediaFileName?: string;
  timestampMs: number;
  rawPayload: Record<string, unknown>;
}

export interface ProviderStatusUpdate {
  providerMessageId: string;
  status: "SENT" | "DELIVERED" | "READ" | "FAILED";
  timestampMs: number;
  errorMessage?: string;
}

export interface ProviderLifecycleCallbacks {
  onQr: (qrRaw: string, qrDataUrl: string, expiresAt: Date) => Promise<void>;
  onPairingCode?: (code: string) => Promise<void>;
  onConnected: (info: { phoneNumber?: string; jid?: string; displayName?: string }) => Promise<void>;
  onDisconnected: (info: { shouldReconnect: boolean; isLoggedOut: boolean; reason: string; statusCode?: number }) => Promise<void>;
  onInboundMessage: (msg: NormalizedInboundMessage) => Promise<void>;
  onStatusUpdate: (update: ProviderStatusUpdate) => Promise<void>;
}
