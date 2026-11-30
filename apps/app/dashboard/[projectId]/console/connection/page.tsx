"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import { apiRequest } from "@/lib/auth";

interface Capabilities {
  provider: "BAILEYS" | "META_CLOUD";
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

interface DomainEvent {
  id: string;
  eventType: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

interface ConnectionData {
  id: string;
  projectId: string;
  phoneNumberId: string;
  externalPhoneNumberId: string | null;
  provider: "BAILEYS" | "META_CLOUD";
  status: string;
  runtimeConnected: boolean;
  phoneNumber: string | null;
  jid: string | null;
  displayName: string | null;
  qrCodeData: string | null;
  qrExpiresAt: string | null;
  reconnectAttempts: number;
  lastConnectedAt: string | null;
  lastDisconnectedAt: string | null;
  lastError: string | null;
  capabilities: Capabilities;
  recentEvents: DomainEvent[];
}

export default function WhatsAppConnectionPage() {
  const { projectId } = useParams<{ projectId: string }>();

  const [connection, setConnection] = useState<ConnectionData | null>(null);
  const [providers, setProviders] = useState<Capabilities[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pairingCode, setPairingCode] = useState<string | null>(null);

  const [selectedTab, setSelectedTab] = useState<"BAILEYS" | "META_CLOUD">("BAILEYS");
  const [pairingPhone, setPairingPhone] = useState("");

  // Meta Cloud API credentials form
  const [metaPhoneId, setMetaPhoneId] = useState("");
  const [metaAccessToken, setMetaAccessToken] = useState("");
  const [metaWabaId, setMetaWabaId] = useState("");
  const [metaVerifyToken, setMetaVerifyToken] = useState("");
  const [metaAppSecret, setMetaAppSecret] = useState("");

  const fetchConnection = useCallback(async () => {
    const res = await apiRequest<{
      connection: ConnectionData;
      supportedProviders: Capabilities[];
    }>(`/api/projects/${projectId}/connection`);
    if (res.success && res.data?.connection) {
      setConnection(res.data.connection);
      setProviders(res.data.supportedProviders || []);
      setSelectedTab(res.data.connection.provider);
    } else if (res.error) {
      setError(res.error);
    }
    setLoading(false);
  }, [projectId]);

  useEffect(() => {
    let active = true;
    apiRequest<{
      connection: ConnectionData;
      supportedProviders: Capabilities[];
    }>(`/api/projects/${projectId}/connection`).then((res) => {
      if (!active) return;
      if (res.success && res.data?.connection) {
        setConnection(res.data.connection);
        setProviders(res.data.supportedProviders || []);
        setSelectedTab(res.data.connection.provider);
      } else if (res.error) {
        setError(res.error);
      }
      setLoading(false);
    });

    const evtSource = new EventSource(`/api/projects/${projectId}/connection/events`, {
      withCredentials: true,
    });

    evtSource.addEventListener("snapshot", (e: MessageEvent) => {
      try {
        const snap = JSON.parse(e.data) as ConnectionData;
        if (snap?.status) setConnection(snap);
      } catch {
        // ignore
      }
    });

    evtSource.addEventListener("connection.qr_ready", (e: MessageEvent) => {
      try {
        const evt = JSON.parse(e.data) as { data?: { qrCodeData?: string; qrExpiresAt?: string } };
        setConnection((prev) =>
          prev
            ? {
                ...prev,
                status: "QR_READY",
                qrCodeData: evt.data?.qrCodeData || prev.qrCodeData,
                qrExpiresAt: evt.data?.qrExpiresAt || prev.qrExpiresAt,
              }
            : prev
        );
      } catch {
        // ignore
      }
    });

    evtSource.addEventListener("connection.pairing_code", (e: MessageEvent) => {
      try {
        const evt = JSON.parse(e.data) as { data?: { pairingCode?: string } };
        if (evt.data?.pairingCode) setPairingCode(evt.data.pairingCode);
      } catch {
        // ignore
      }
    });

    evtSource.addEventListener("connection.connected", () => {
      setPairingCode(null);
      setNotice("WhatsApp session connected and verified.");
      void fetchConnection();
    });

    evtSource.addEventListener("connection.disconnected", () => {
      void fetchConnection();
    });

    return () => {
      active = false;
      evtSource.close();
    };
  }, [projectId, fetchConnection]);

  const handleConnectBaileys = async (resetAuth = false) => {
    setActionLoading(true);
    setError("");
    setNotice("");
    setPairingCode(null);

    const res = await apiRequest<{ connection: ConnectionData }>(
      `/api/projects/${projectId}/connection/connect`,
      {
        method: "POST",
        body: JSON.stringify({
          provider: "BAILEYS",
          resetAuth,
          ...(pairingPhone.trim() ? { pairingPhoneNumber: pairingPhone.trim() } : {}),
        }),
      }
    );

    setActionLoading(false);
    if (res.success && res.data?.connection) {
      setConnection(res.data.connection);
      setNotice("Connecting to WhatsApp Web servers. QR code will appear when received from WhatsApp.");
    } else {
      setError(res.error || "Failed to initiate WhatsApp connection.");
    }
  };

  const handleConnectMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading(true);
    setError("");
    setNotice("");

    const res = await apiRequest<{ connection: ConnectionData }>(
      `/api/projects/${projectId}/connection/connect`,
      {
        method: "POST",
        body: JSON.stringify({
          provider: "META_CLOUD",
          meta: {
            phoneNumberId: metaPhoneId,
            accessToken: metaAccessToken,
            wabaId: metaWabaId || undefined,
            verifyToken: metaVerifyToken || undefined,
            appSecret: metaAppSecret || undefined,
          },
        }),
      }
    );

    setActionLoading(false);
    if (res.success && res.data?.connection) {
      setConnection(res.data.connection);
      setMetaAccessToken("");
      setNotice("Meta Cloud API credentials verified against Graph API and activated.");
    } else {
      setError(res.error || "Failed to verify Meta Cloud API credentials.");
    }
  };

  const handleDisconnect = async (logout: boolean) => {
    setActionLoading(true);
    setError("");
    setNotice("");
    setPairingCode(null);

    const res = await apiRequest<{ connection: ConnectionData }>(
      `/api/projects/${projectId}/connection/disconnect`,
      {
        method: "POST",
        body: JSON.stringify({ logout }),
      }
    );

    setActionLoading(false);
    if (res.success && res.data?.connection) {
      setConnection(res.data.connection);
      setNotice(logout ? "Logged out and wiped encrypted session keys." : "Disconnected.");
    } else {
      setError(res.error || "Failed to disconnect.");
    }
  };

  if (loading) {
    return (
      <div className="rounded-3xl border border-black/10 bg-white p-10 text-sm text-neutral-500 animate-pulse">
        Loading connection state and capabilities…
      </div>
    );
  }

  const activeCaps =
    connection?.capabilities || providers.find((p) => p.provider === selectedTab);

  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const metaWebhookCallbackUrl = `${origin}/api/providers/meta/webhook/${projectId}`;

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm font-medium text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-medium text-emerald-800">
          {notice}
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Provider Configuration & QR Session */}
        <div className="lg:col-span-7 rounded-3xl border border-black/10 bg-white p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/10 pb-5">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#00c896] text-black">
                  01
                </span>
                <span className="text-xs uppercase font-mono tracking-wider text-neutral-400 font-semibold">
                  WhatsApp Connection
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-black">
                Link WhatsApp Account
              </h2>
            </div>

            {/* Provider Selector Pills */}
            <div className="inline-flex rounded-full bg-[#F5F2EB] p-1 border border-black/10">
              <button
                type="button"
                onClick={() => setSelectedTab("BAILEYS")}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                  selectedTab === "BAILEYS"
                    ? "bg-black text-white shadow-xs"
                    : "text-neutral-600 hover:text-black"
                }`}
              >
                WhatsApp Web (QR)
              </button>
              <button
                type="button"
                onClick={() => setSelectedTab("META_CLOUD")}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                  selectedTab === "META_CLOUD"
                    ? "bg-black text-white shadow-xs"
                    : "text-neutral-600 hover:text-black"
                }`}
              >
                Meta Cloud API
              </button>
            </div>
          </div>

          {selectedTab === "BAILEYS" ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-center">
                {/* Real QR Code Box */}
                <div className="flex flex-col items-center justify-center rounded-2xl border border-black/10 bg-[#FAF8F3] p-5 min-h-[240px]">
                  {connection?.status === "QR_READY" && connection.qrCodeData ? (
                    <div className="text-center space-y-2">
                      <img
                        src={connection.qrCodeData}
                        alt="WhatsApp Link QR Code"
                        className="w-44 h-44 rounded-xl border border-black/10 bg-white p-1.5 mx-auto"
                      />
                      <p className="text-[11px] font-mono text-neutral-600">
                        Scan via WhatsApp → Linked Devices
                      </p>
                    </div>
                  ) : connection?.status === "CONNECTED" && connection.provider === "BAILEYS" ? (
                    <div className="text-center space-y-2 py-4">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-[#007A55]">
                        <svg width="24" height="24" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      </div>
                      <p className="text-sm font-bold text-black">Linked & Online</p>
                      <p className="text-xs font-mono text-neutral-600">
                        {connection.phoneNumber ? `+${connection.phoneNumber}` : connection.jid}
                      </p>
                      {connection.displayName && (
                        <p className="text-xs text-neutral-500">{connection.displayName}</p>
                      )}
                    </div>
                  ) : connection?.status === "CONNECTING" || connection?.status === "RECONNECTING" ? (
                    <div className="text-center space-y-2 py-4">
                      <div className="mx-auto h-8 w-8 rounded-full border-2 border-black border-t-transparent animate-spin" />
                      <p className="text-xs font-semibold text-neutral-700">
                        {connection.status === "RECONNECTING"
                          ? `Reconnecting (attempt ${connection.reconnectAttempts})…`
                          : "Handshaking with WhatsApp…"}
                      </p>
                    </div>
                  ) : (
                    <div className="text-center space-y-2 py-6">
                      <svg className="mx-auto text-neutral-300" width="44" height="44" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
                      </svg>
                      <p className="text-xs text-neutral-500 max-w-[190px]">
                        Click Connect with QR to establish an encrypted Multi-Device socket.
                      </p>
                    </div>
                  )}
                </div>

                {/* Controls & Pairing Code */}
                <div className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-500 mb-1.5">
                      Optional: Link by Phone Number Code
                    </label>
                    <input
                      type="text"
                      value={pairingPhone}
                      onChange={(e) => setPairingPhone(e.target.value)}
                      placeholder="e.g. 919876543210 (digits only)"
                      className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-xs font-mono text-black placeholder-neutral-400 outline-none focus:border-black"
                    />
                  </div>

                  {pairingCode && (
                    <div className="rounded-xl bg-[#111215] text-white p-3.5 text-center">
                      <span className="text-[10px] font-mono uppercase text-neutral-400 block">
                        ENTER THIS CODE ON YOUR PHONE
                      </span>
                      <span className="text-xl font-mono font-extrabold tracking-[0.25em] text-[#00c896]">
                        {pairingCode}
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleConnectBaileys(false)}
                      disabled={actionLoading}
                      className="rounded-full bg-black px-5 py-2.5 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 transition active:scale-95"
                    >
                      {actionLoading
                        ? "Working…"
                        : connection?.status === "CONNECTED"
                          ? "Reconnect Session"
                          : "Connect with QR"}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleConnectBaileys(true)}
                      disabled={actionLoading}
                      className="rounded-full border border-black/20 px-4 py-2.5 text-xs font-semibold text-neutral-800 hover:bg-black/5 disabled:opacity-50 transition"
                    >
                      Fresh QR (Reset Session)
                    </button>

                    {connection && connection.status !== "DISCONNECTED" && connection.status !== "LOGGED_OUT" && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDisconnect(false)}
                          disabled={actionLoading}
                          className="rounded-full border border-black/15 px-4 py-2.5 text-xs font-semibold text-neutral-600 hover:text-black transition"
                        >
                          Disconnect
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDisconnect(true)}
                          disabled={actionLoading}
                          className="rounded-full border border-red-200 px-4 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 transition"
                        >
                          Logout & Wipe Keys
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleConnectMeta} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Meta Phone Number ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={metaPhoneId}
                    onChange={(e) => setMetaPhoneId(e.target.value)}
                    placeholder="e.g. 104928172635412"
                    className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-xs font-mono outline-none focus:border-black"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    WABA ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={metaWabaId}
                    onChange={(e) => setMetaWabaId(e.target.value)}
                    placeholder="WhatsApp Business Account ID"
                    className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-xs font-mono outline-none focus:border-black"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  System User Permanent Access Token *
                </label>
                <input
                  type="password"
                  required
                  value={metaAccessToken}
                  onChange={(e) => setMetaAccessToken(e.target.value)}
                  placeholder="EAA..."
                  className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-xs font-mono outline-none focus:border-black"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Webhook Verify Token (Optional)
                  </label>
                  <input
                    type="text"
                    value={metaVerifyToken}
                    onChange={(e) => setMetaVerifyToken(e.target.value)}
                    placeholder="For Meta callback verification"
                    className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-xs font-mono outline-none focus:border-black"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Meta App Secret (Optional)
                  </label>
                  <input
                    type="password"
                    value={metaAppSecret}
                    onChange={(e) => setMetaAppSecret(e.target.value)}
                    placeholder="Verifies X-Hub-Signature-256"
                    className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-xs font-mono outline-none focus:border-black"
                  />
                </div>
              </div>

              <div className="rounded-2xl bg-[#FAF8F3] border border-black/10 p-3.5 text-xs space-y-1">
                <span className="font-mono text-[10px] uppercase text-neutral-500">
                  Inbound Meta Callback URL
                </span>
                <p className="font-mono text-black break-all">{metaWebhookCallbackUrl}</p>
              </div>

              <div className="flex gap-3 pt-1">
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="rounded-full bg-black px-6 py-2.5 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 transition"
                >
                  {actionLoading ? "Verifying with Meta…" : "Verify & Connect Meta Cloud"}
                </button>
                {connection?.provider === "META_CLOUD" && connection.status === "CONNECTED" && (
                  <button
                    type="button"
                    onClick={() => handleDisconnect(true)}
                    className="rounded-full border border-red-200 px-4 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 transition"
                  >
                    Disconnect Meta
                  </button>
                )}
              </div>
            </form>
          )}
        </div>

        {/* Right: Connection Metadata & Capability Matrix */}
        <div className="lg:col-span-5 rounded-3xl border border-black/10 bg-[#111215] text-white p-6 sm:p-8 shadow-xl space-y-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <span className="font-mono text-xs uppercase tracking-widest text-neutral-400">
              INSTANCE TELEMETRY
            </span>
            <span className="rounded-full bg-[#00c896]/15 text-[#00c896] px-2.5 py-0.5 text-[11px] font-mono font-bold">
              {connection?.status || "UNKNOWN"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-2xl bg-white/5 p-3 border border-white/5">
              <span className="text-[10px] font-mono text-neutral-400 block">HOOKLANE ID</span>
              <span className="font-mono text-white font-semibold break-all">
                {connection?.phoneNumberId}
              </span>
            </div>
            <div className="rounded-2xl bg-white/5 p-3 border border-white/5">
              <span className="text-[10px] font-mono text-neutral-400 block">PROVIDER</span>
              <span className="font-mono text-[#00c896] font-semibold">
                {connection?.provider}
              </span>
            </div>
            <div className="rounded-2xl bg-white/5 p-3 border border-white/5">
              <span className="text-[10px] font-mono text-neutral-400 block">LINKED NUMBER</span>
              <span className="font-mono text-white">
                {connection?.phoneNumber ? `+${connection.phoneNumber}` : "—"}
              </span>
            </div>
            <div className="rounded-2xl bg-white/5 p-3 border border-white/5">
              <span className="text-[10px] font-mono text-neutral-400 block">LAST CONNECTED</span>
              <span className="font-mono text-neutral-300">
                {connection?.lastConnectedAt
                  ? new Date(connection.lastConnectedAt).toLocaleString()
                  : "Never"}
              </span>
            </div>
          </div>

          {connection?.lastError && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-300 font-mono">
              Last error: {connection.lastError}
            </div>
          )}

          {activeCaps && (
            <div className="space-y-2.5 pt-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-400 block">
                PROVIDER CAPABILITY CONTRACT ({activeCaps.provider})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  ["Text", activeCaps.supportsText],
                  ["Images", activeCaps.supportsImage],
                  ["Documents", activeCaps.supportsDocument],
                  ["Audio", activeCaps.supportsAudio],
                  ["Video", activeCaps.supportsVideo],
                  ["Interactive", activeCaps.supportsInteractive],
                  ["Templates", activeCaps.supportsTemplate],
                  ["Delivery Receipts", activeCaps.supportsDeliveryReceipts],
                ].map(([label, supported]) => (
                  <span
                    key={String(label)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-mono ${
                      supported
                        ? "bg-[#00c896]/15 text-[#00c896] border border-[#00c896]/30"
                        : "bg-white/5 text-neutral-500 border border-white/10 line-through"
                    }`}
                  >
                    {label}
                  </span>
                ))}
              </div>
              <ul className="space-y-1 text-[11px] text-neutral-400 pt-1 list-disc list-inside">
                {activeCaps.limitations.map((lim, idx) => (
                  <li key={idx}>{lim}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Recent Connection Lifecycle Events */}
      <div className="rounded-3xl border border-black/10 bg-white p-6 sm:p-8 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-black">Connection Lifecycle Events</h3>
          <button
            type="button"
            onClick={fetchConnection}
            className="text-xs font-semibold text-neutral-600 hover:text-black"
          >
            Refresh
          </button>
        </div>

        {!connection?.recentEvents?.length ? (
          <p className="text-xs text-neutral-500">No connection events recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-black/10 text-[10px] font-mono uppercase text-neutral-400">
                  <th className="py-2 pr-4">Event</th>
                  <th className="py-2 pr-4">Details</th>
                  <th className="py-2">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {connection.recentEvents.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2.5 pr-4 font-mono font-semibold text-black">{ev.eventType}</td>
                    <td className="py-2.5 pr-4 font-mono text-neutral-600 truncate max-w-md">
                      {JSON.stringify(ev.payload)}
                    </td>
                    <td className="py-2.5 text-neutral-500 whitespace-nowrap">
                      {new Date(ev.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
