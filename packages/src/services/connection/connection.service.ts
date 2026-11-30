import { WASocket } from "@whiskeysockets/baileys";
import { Connection, ConnectionProvider, ConnectionStatus } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { config } from "../../config/env.js";
import { decryptSecret, encryptSecret } from "../../utils/crypto.js";
import { AppError } from "../../utils/errors.js";
import { eventBus } from "../events/eventBus.service.js";
import { baileysAdapter, BAILEYS_CAPABILITIES } from "../providers/baileys.adapter.js";
import { clearPrismaAuthState, hasPrismaAuthCreds } from "../providers/baileysAuthState.js";
import { metaCloudAdapter, MetaCloudCredentials, META_CLOUD_CAPABILITIES } from "../providers/metaCloud.adapter.js";
import { getProviderCapabilities } from "../providers/registry.js";
import {
  NormalizedInboundMessage,
  NormalizedOutboundMessage,
  ProviderCapabilities,
  ProviderSendResult,
  ProviderStatusUpdate,
} from "../providers/types.js";

const MAX_RECONNECT_ATTEMPTS = 5;

export interface ConnectionMessageHandlers {
  onInboundMessage: (connection: Connection, msg: NormalizedInboundMessage) => Promise<void>;
  onStatusUpdate: (connection: Connection, update: ProviderStatusUpdate) => Promise<void>;
}

interface ActiveSocketEntry {
  socket: WASocket;
  connectionId: string;
  projectId: string;
  closingIntentionally: boolean;
}

class ConnectionService {
  private readonly activeSockets = new Map<string, ActiveSocketEntry>(); // keyed by projectId
  private readonly reconnectTimers = new Map<string, NodeJS.Timeout>();
  private healthTimer: NodeJS.Timeout | null = null;
  private messageHandlers: ConnectionMessageHandlers | null = null;
  private shuttingDown = false;

  registerMessageHandlers(handlers: ConnectionMessageHandlers): void {
    this.messageHandlers = handlers;
  }

  defaultPhoneNumberId(projectId: string): string {
    return `hl_${projectId.replace(/-/g, "").slice(0, 12)}`;
  }

  async ensureConnection(projectId: string): Promise<Connection> {
    const existing = await prisma.connection.findUnique({
      where: { projectId },
    });
    if (existing) return existing;

    return prisma.connection.create({
      data: {
        projectId,
        phoneNumberId: this.defaultPhoneNumberId(projectId),
        provider: "BAILEYS",
        status: "DISCONNECTED",
        capabilities: BAILEYS_CAPABILITIES as unknown as object,
      },
    });
  }

  async getConnectionView(projectId: string) {
    const conn = await this.ensureConnection(projectId);
    const liveEntry = this.activeSockets.get(projectId);
    const wsOpen = liveEntry ? !liveEntry.socket.ws.isClosed : false;
    const capabilities = getProviderCapabilities(conn.provider);

    const recentEvents = await prisma.domainEvent.findMany({
      where: {
        projectId,
        aggregateType: "connection",
      },
      orderBy: { createdAt: "desc" },
      take: 15,
    });

    const isQrValid =
      conn.status === "QR_READY" &&
      conn.qrCodeData &&
      (!conn.qrExpiresAt || conn.qrExpiresAt > new Date());

    return {
      id: conn.id,
      projectId: conn.projectId,
      phoneNumberId: conn.phoneNumberId,
      externalPhoneNumberId: conn.externalPhoneNumberId,
      provider: conn.provider,
      status: conn.status,
      runtimeConnected: conn.provider === "META_CLOUD" ? conn.status === "CONNECTED" : wsOpen,
      phoneNumber: conn.phoneNumber,
      jid: conn.jid,
      displayName: conn.displayName,
      qrCodeData: isQrValid ? conn.qrCodeData : null,
      qrExpiresAt: isQrValid ? conn.qrExpiresAt : null,
      reconnectAttempts: conn.reconnectAttempts,
      lastConnectedAt: conn.lastConnectedAt,
      lastDisconnectedAt: conn.lastDisconnectedAt,
      lastError: conn.lastError,
      capabilities,
      recentEvents,
      updatedAt: conn.updatedAt,
    };
  }

  async connectBaileys(
    projectId: string,
    options?: { pairingPhoneNumber?: string; resetAuth?: boolean }
  ) {
    if (!config.baileysEnabled) {
      throw new AppError("Baileys provider is disabled in environment config.", 503, "PROVIDER_DISABLED");
    }

    const conn = await this.ensureConnection(projectId);
    this.clearReconnectTimer(projectId);
    await this.closeActiveSocket(projectId);

    if (options?.resetAuth) {
      await clearPrismaAuthState(conn.id);
    }

    await prisma.connection.update({
      where: { id: conn.id },
      data: {
        provider: "BAILEYS",
        status: "CONNECTING",
        capabilities: BAILEYS_CAPABILITIES as unknown as object,
        qrCodeData: null,
        qrExpiresAt: null,
        lastError: null,
      },
    });

    eventBus.publishLiveSignal(projectId, "connection.connecting", {
      provider: "BAILEYS",
      status: "CONNECTING",
    });

    await this.launchBaileysSocket(conn.id, projectId, options?.pairingPhoneNumber);
    return this.getConnectionView(projectId);
  }

  private async launchBaileysSocket(
    connectionId: string,
    projectId: string,
    pairingPhoneNumber?: string
  ): Promise<void> {
    const entry: ActiveSocketEntry = {
      socket: null as unknown as WASocket,
      connectionId,
      projectId,
      closingIntentionally: false,
    };

    const socket = await baileysAdapter.connect(
      connectionId,
      {
        onQr: async (_qrRaw, qrDataUrl, expiresAt) => {
          if (entry.closingIntentionally) return;
          await prisma.connection.update({
            where: { id: connectionId },
            data: {
              status: "QR_READY",
              qrCodeData: qrDataUrl,
              qrExpiresAt: expiresAt,
              lastError: null,
            },
          });

          eventBus.publishLiveSignal(projectId, "connection.qr_ready", {
            status: "QR_READY",
            qrCodeData: qrDataUrl,
            qrExpiresAt: expiresAt.toISOString(),
          });
        },

        onPairingCode: async (code) => {
          eventBus.publishLiveSignal(projectId, "connection.pairing_code", {
            pairingCode: code,
          });
        },

        onConnected: async (info) => {
          const updated = await prisma.connection.update({
            where: { id: connectionId },
            data: {
              status: "CONNECTED",
              phoneNumber: info.phoneNumber || null,
              jid: info.jid || null,
              displayName: info.displayName || null,
              qrCodeData: null,
              qrExpiresAt: null,
              reconnectAttempts: 0,
              lastConnectedAt: new Date(),
              lastError: null,
            },
          });

          await eventBus.emitDomainEvent({
            projectId,
            eventType: "connection.connected",
            aggregateType: "connection",
            aggregateId: updated.id,
            payload: {
              provider: "BAILEYS",
              phoneNumberId: updated.phoneNumberId,
              phoneNumber: updated.phoneNumber,
              displayName: updated.displayName,
            },
          });
        },

        onDisconnected: async (info) => {
          if (this.activeSockets.get(projectId) === entry) {
            this.activeSockets.delete(projectId);
          }

          if (entry.closingIntentionally || this.shuttingDown) {
            return;
          }

          const current = await prisma.connection.findUnique({ where: { id: connectionId } });
          if (!current) return;

          const attempts = current.reconnectAttempts + 1;
          const canRetry = info.shouldReconnect && attempts <= MAX_RECONNECT_ATTEMPTS;

          const nextStatus: ConnectionStatus = info.isLoggedOut
            ? "LOGGED_OUT"
            : canRetry
              ? "RECONNECTING"
              : "DISCONNECTED";

          await prisma.connection.update({
            where: { id: connectionId },
            data: {
              status: nextStatus,
              qrCodeData: null,
              qrExpiresAt: null,
              reconnectAttempts: canRetry ? attempts : 0,
              lastDisconnectedAt: new Date(),
              lastError: info.reason,
            },
          });

          await eventBus.emitDomainEvent({
            projectId,
            eventType: "connection.disconnected",
            aggregateType: "connection",
            aggregateId: connectionId,
            payload: {
              provider: "BAILEYS",
              status: nextStatus,
              reason: info.reason,
              isLoggedOut: info.isLoggedOut,
              willReconnect: canRetry,
            },
          });

          if (canRetry) {
            // WhatsApp requires fast socket restart (status 515) immediately after QR pairing
            const delayMs =
              info.statusCode === 515
                ? 1_000
                : Math.min(30_000, 2_000 * Math.pow(2, attempts - 1));
            this.scheduleReconnect(connectionId, projectId, delayMs);
          }
        },

        onInboundMessage: async (msg) => {
          const currentConn = await prisma.connection.findUnique({ where: { id: connectionId } });
          if (currentConn && this.messageHandlers) {
            await this.messageHandlers.onInboundMessage(currentConn, msg);
          }
        },

        onStatusUpdate: async (update) => {
          const currentConn = await prisma.connection.findUnique({ where: { id: connectionId } });
          if (currentConn && this.messageHandlers) {
            await this.messageHandlers.onStatusUpdate(currentConn, update);
          }
        },
      },
      { pairingPhoneNumber }
    );

    entry.socket = socket;
    this.activeSockets.set(projectId, entry);
  }

  private scheduleReconnect(connectionId: string, projectId: string, delayMs: number): void {
    this.clearReconnectTimer(projectId);
    const timer = setTimeout(async () => {
      this.reconnectTimers.delete(projectId);
      if (this.shuttingDown) return;
      const conn = await prisma.connection.findUnique({ where: { id: connectionId } });
      if (!conn || conn.provider !== "BAILEYS" || conn.status === "LOGGED_OUT" || conn.status === "DISCONNECTED") {
        return;
      }
      await this.launchBaileysSocket(connectionId, projectId).catch((err) => {
        console.error(`[ConnectionService:${projectId}] Scheduled reconnect error:`, err);
      });
    }, delayMs);
    timer.unref();
    this.reconnectTimers.set(projectId, timer);
  }

  private clearReconnectTimer(projectId: string): void {
    const existing = this.reconnectTimers.get(projectId);
    if (existing) {
      clearTimeout(existing);
      this.reconnectTimers.delete(projectId);
    }
  }

  /**
   * Configures and genuinely verifies Meta WhatsApp Cloud API credentials before activating.
   */
  async connectMetaCloud(
    projectId: string,
    creds: MetaCloudCredentials
  ) {
    const verification = await metaCloudAdapter.verifyCredentials(creds);
    const conn = await this.ensureConnection(projectId);

    this.clearReconnectTimer(projectId);
    await this.closeActiveSocket(projectId);

    const encryptedConfig = encryptSecret(JSON.stringify(creds));

    const updated = await prisma.connection.update({
      where: { id: conn.id },
      data: {
        provider: "META_CLOUD",
        status: "CONNECTED",
        externalPhoneNumberId: verification.phoneNumberId,
        phoneNumber: verification.displayPhoneNumber || null,
        displayName: verification.verifiedName || null,
        jid: creds.wabaId || null,
        qrCodeData: null,
        qrExpiresAt: null,
        encryptedConfig,
        capabilities: META_CLOUD_CAPABILITIES as unknown as object,
        reconnectAttempts: 0,
        lastConnectedAt: new Date(),
        lastError: null,
      },
    });

    await eventBus.emitDomainEvent({
      projectId,
      eventType: "connection.connected",
      aggregateType: "connection",
      aggregateId: updated.id,
      payload: {
        provider: "META_CLOUD",
        phoneNumberId: updated.phoneNumberId,
        externalPhoneNumberId: updated.externalPhoneNumberId,
        phoneNumber: updated.phoneNumber,
        displayName: updated.displayName,
      },
    });

    return this.getConnectionView(projectId);
  }

  async disconnect(projectId: string, logout = false) {
    const conn = await this.ensureConnection(projectId);
    this.clearReconnectTimer(projectId);

    const active = this.activeSockets.get(projectId);
    if (active) {
      active.closingIntentionally = true;
      try {
        if (logout) {
          await active.socket.logout().catch(() => {});
        }
        active.socket.end(undefined);
      } catch {
        // Ignore teardown socket errors
      }
      this.activeSockets.delete(projectId);
    }

    if (logout || conn.provider === "META_CLOUD") {
      await clearPrismaAuthState(conn.id);
    }

    const updated = await prisma.connection.update({
      where: { id: conn.id },
      data: {
        status: logout ? "LOGGED_OUT" : "DISCONNECTED",
        qrCodeData: null,
        qrExpiresAt: null,
        reconnectAttempts: 0,
        lastDisconnectedAt: new Date(),
        ...(conn.provider === "META_CLOUD" && logout ? { encryptedConfig: null } : {}),
      },
    });

    await eventBus.emitDomainEvent({
      projectId,
      eventType: "connection.disconnected",
      aggregateType: "connection",
      aggregateId: updated.id,
      payload: {
        provider: updated.provider,
        status: updated.status,
        reason: logout ? "User logged out and cleared session" : "Manual disconnect",
        isLoggedOut: logout,
      },
    });

    return this.getConnectionView(projectId);
  }

  private async closeActiveSocket(projectId: string): Promise<void> {
    const active = this.activeSockets.get(projectId);
    if (!active) return;
    active.closingIntentionally = true;
    try {
      active.socket.end(undefined);
    } catch {
      // ignore
    }
    this.activeSockets.delete(projectId);
  }

  /**
   * Sends a normalized outbound message using the project's active provider adapter.
   */
  async dispatchViaProvider(
    connection: Connection,
    msg: NormalizedOutboundMessage
  ): Promise<ProviderSendResult> {
    if (connection.status !== "CONNECTED") {
      throw new AppError(
        `Project WhatsApp connection is '${connection.status}'. Connect a WhatsApp account before sending messages.`,
        503,
        "CONNECTION_UNAVAILABLE",
        { status: connection.status, provider: connection.provider }
      );
    }

    if (connection.provider === "BAILEYS") {
      const entry = this.activeSockets.get(connection.projectId);
      if (!entry) {
        throw new AppError(
          "WhatsApp Web runtime socket is not active yet. Reconnect your device.",
          503,
          "CONNECTION_UNAVAILABLE"
        );
      }
      return baileysAdapter.sendMessage(entry.socket, msg);
    }

    if (connection.provider === "META_CLOUD") {
      if (!connection.encryptedConfig) {
        throw new AppError("Meta Cloud credentials are not configured.", 400, "META_NOT_CONFIGURED");
      }
      const creds = JSON.parse(decryptSecret(connection.encryptedConfig)) as MetaCloudCredentials;
      return metaCloudAdapter.sendMessage(creds, msg);
    }

    throw new AppError(`Unsupported provider '${connection.provider}'.`, 400, "UNSUPPORTED_PROVIDER");
  }

  /**
   * Resolves decrypted Meta credentials for verifying/handling Meta incoming webhooks.
   */
  getDecryptedMetaConfig(connection: Connection): MetaCloudCredentials | null {
    if (connection.provider !== "META_CLOUD" || !connection.encryptedConfig) return null;
    try {
      return JSON.parse(decryptSecret(connection.encryptedConfig)) as MetaCloudCredentials;
    } catch {
      return null;
    }
  }

  getCapabilitiesForConnection(connection: Connection): ProviderCapabilities {
    return getProviderCapabilities(connection.provider);
  }

  /**
   * Connection Maintenance Service: restores previously connected Baileys sessions on server boot
   * and starts periodic health monitoring.
   */
  async startMaintenance(): Promise<void> {
    this.shuttingDown = false;

    if (config.baileysEnabled) {
      const connections = await prisma.connection.findMany({
        where: {
          provider: "BAILEYS",
          status: { in: ["CONNECTED", "RECONNECTING"] },
        },
      });

      let idx = 0;
      for (const conn of connections) {
        const hasCreds = await hasPrismaAuthCreds(conn.id);
        if (!hasCreds) {
          await prisma.connection.update({
            where: { id: conn.id },
            data: { status: "DISCONNECTED", lastError: "No saved session credentials found on startup." },
          });
          continue;
        }
        // Stagger reconnects cleanly on startup
        const staggerMs = idx * 400;
        idx++;
        this.scheduleReconnect(conn.id, conn.projectId, staggerMs);
      }
    }

    this.healthTimer = setInterval(() => {
      this.runHealthSweep().catch((err) => {
        console.error("[ConnectionMaintenance] Health sweep failed:", err);
      });
    }, 45_000);
    this.healthTimer.unref();
  }

  async runHealthSweep(): Promise<void> {
    const now = new Date();
    // Expire stale un-scanned QR codes
    await prisma.connection
      .updateMany({
        where: {
          status: "QR_READY",
          qrExpiresAt: { lt: now },
        },
        data: {
          status: "DISCONNECTED",
          qrCodeData: null,
          qrExpiresAt: null,
          lastError: "QR pairing session expired before scan.",
        },
      })
      .catch(() => {});

    // Check active socket liveness
    for (const [projectId, entry] of this.activeSockets.entries()) {
      if (entry.socket.ws.isClosed && !entry.closingIntentionally) {
        console.warn(`[ConnectionMaintenance] Detected closed socket for project=${projectId}`);
      }
    }
  }

  async teardownProject(projectId: string): Promise<void> {
    this.clearReconnectTimer(projectId);
    await this.closeActiveSocket(projectId);
  }

  async shutdownAll(): Promise<void> {
    this.shuttingDown = true;
    if (this.healthTimer) {
      clearInterval(this.healthTimer);
      this.healthTimer = null;
    }
    for (const timer of this.reconnectTimers.values()) {
      clearTimeout(timer);
    }
    this.reconnectTimers.clear();

    for (const [, entry] of this.activeSockets.entries()) {
      entry.closingIntentionally = true;
      try {
        entry.socket.end(undefined);
      } catch {
        // ignore
      }
    }
    this.activeSockets.clear();
  }

  getRuntimeStats() {
    return {
      activeSockets: this.activeSockets.size,
      pendingReconnects: this.reconnectTimers.size,
    };
  }
}

export const connectionService = new ConnectionService();
