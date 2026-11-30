"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { apiRequest } from "@/lib/auth";

interface MessageItem {
  id: string;
  direction: "INBOUND" | "OUTBOUND";
  source: string;
  provider: string;
  providerMessageId: string | null;
  recipientOrSender: string;
  type: string;
  content: Record<string, unknown>;
  status: string;
  errorCode: string | null;
  errorMessage: string | null;
  mediaId: string | null;
  mediaAsset?: { id: string; mimeType: string; fileName: string | null; sizeBytes: number } | null;
  contact?: { waId: string; profileName: string | null; optedOut: boolean } | null;
  createdAt: string;
}

interface ConnectionSummary {
  status: string;
  provider: "BAILEYS" | "META_CLOUD";
  phoneNumber: string | null;
}

const SNIPPETS = [
  { label: "Order Check", text: "Hi! Checking on your order status now. Expect an update shortly." },
  { label: "OTP Test", text: "Your Hooklane verification code is 492817. Valid for 5 minutes." },
  { label: "Webhook Ping", text: "Hello from Hooklane Messaging Sandbox!" },
];

export default function MessagingSandboxPage() {
  const { projectId } = useParams<{ projectId: string }>();

  const [conn, setConn] = useState<ConnectionSummary | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [to, setTo] = useState("");
  const [msgType, setMsgType] = useState<"text" | "image" | "document" | "audio" | "video">("text");
  const [textBody, setTextBody] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [uploadedMediaId, setUploadedMediaId] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [uploading, setUploading] = useState(false);

  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [lastResult, setLastResult] = useState<Record<string, unknown> | null>(null);

  const loadData = useCallback(async () => {
    const [connRes, msgRes] = await Promise.all([
      apiRequest<{ connection: ConnectionSummary }>(`/api/projects/${projectId}/connection`),
      apiRequest<{ items: MessageItem[] }>(`/api/projects/${projectId}/messages?limit=30`),
    ]);
    if (connRes.success && connRes.data?.connection) setConn(connRes.data.connection);
    if (msgRes.success && msgRes.data?.items) setMessages(msgRes.data.items);
    setLoading(false);
  }, [projectId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<{ connection: ConnectionSummary }>(`/api/projects/${projectId}/connection`),
      apiRequest<{ items: MessageItem[] }>(`/api/projects/${projectId}/messages?limit=30`),
    ]).then(([connRes, msgRes]) => {
      if (!active) return;
      if (connRes.success && connRes.data?.connection) setConn(connRes.data.connection);
      if (msgRes.success && msgRes.data?.items) setMessages(msgRes.data.items);
      setLoading(false);
    });

    const evtSource = new EventSource(`/api/projects/${projectId}/connection/events`, {
      withCredentials: true,
    });

    const refresh = () => void loadData();
    evtSource.addEventListener("message.received", refresh);
    evtSource.addEventListener("message.sent", refresh);
    evtSource.addEventListener("message.delivered", refresh);
    evtSource.addEventListener("message.read", refresh);
    evtSource.addEventListener("message.failed", refresh);
    evtSource.addEventListener("connection.connected", refresh);
    evtSource.addEventListener("connection.disconnected", refresh);

    return () => {
      active = false;
      evtSource.close();
    };
  }, [projectId, loadData]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    const form = new FormData();
    form.append("file", file);

    const res = await apiRequest<{ media: { id: string; fileName: string; mimeType: string } }>(
      `/api/projects/${projectId}/media`,
      {
        method: "POST",
        body: form,
        timeoutMs: 30_000,
      }
    );

    setUploading(false);
    if (res.success && res.data?.media) {
      setUploadedMediaId(res.data.media.id);
      setUploadedFileName(res.data.media.fileName || file.name);
      setMediaUrl("");
    } else {
      setError(res.error || "Failed to upload media.");
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError("");
    setLastResult(null);

    const payload: Record<string, unknown> = {
      to: to.trim(),
      type: msgType,
    };

    if (msgType === "text") {
      payload.text = { body: textBody };
    } else {
      payload[msgType] = {
        ...(uploadedMediaId ? { id: uploadedMediaId } : { link: mediaUrl.trim() }),
        ...(caption.trim() && msgType !== "audio" ? { caption: caption.trim() } : {}),
        ...(uploadedFileName && msgType === "document" ? { filename: uploadedFileName } : {}),
      };
    }

    const res = await apiRequest<{ message: MessageItem; latencyMs: number; compatResponse: unknown }>(
      `/api/projects/${projectId}/sandbox/send`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );

    setSending(false);
    if (res.success && res.data) {
      setLastResult({
        request: payload,
        response: res.data.compatResponse,
        latencyMs: res.data.latencyMs,
      });
      if (msgType === "text") setTextBody("");
      await loadData();
    } else {
      setError(res.error || "Failed sending message.");
      setLastResult({ request: payload, error: res.error, code: res.code });
      await loadData();
    }
  };

  const isConnected = conn?.status === "CONNECTED";

  return (
    <div className="space-y-6">
      {!loading && !isConnected && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-xs sm:text-sm text-amber-900">
          <span>
            WhatsApp connection is currently <strong>{conn?.status || "DISCONNECTED"}</strong>. Connect a WhatsApp account before dispatching real messages.
          </span>
          <Link
            href={`/dashboard/${projectId}/console/connection`}
            className="rounded-full bg-black px-4 py-1.5 text-xs font-semibold text-white shrink-0 self-start sm:self-auto"
          >
            Connect WhatsApp →
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Send Composer + Preview */}
        <div className="lg:col-span-5 space-y-5">
          <form
            onSubmit={handleSend}
            className="rounded-3xl border border-black/10 bg-white p-6 sm:p-7 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between border-b border-black/10 pb-3">
              <div>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#00c896] text-black mr-2">
                  03
                </span>
                <span className="text-sm font-bold text-black">Send Real Test Message</span>
              </div>
              <span className="text-[11px] font-mono text-neutral-400">
                {conn?.provider || "BAILEYS"}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Recipient Phone Number (E.164 digits)
              </label>
              <input
                type="text"
                required
                value={to}
                onChange={(e) => setTo(e.target.value)}
                placeholder="e.g. 919876543210"
                className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-xs font-mono outline-none focus:border-black"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Message Type
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(["text", "image", "document", "audio", "video"] as const).map((t) => (
                  <button
                    type="button"
                    key={t}
                    onClick={() => setMsgType(t)}
                    className={`px-3 py-1 rounded-full text-xs font-mono font-semibold capitalize transition ${
                      msgType === t
                        ? "bg-black text-white"
                        : "bg-[#FAF8F3] text-neutral-600 border border-black/10"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {msgType === "text" ? (
              <div className="space-y-2">
                <textarea
                  rows={4}
                  required
                  value={textBody}
                  onChange={(e) => setTextBody(e.target.value)}
                  placeholder="Write your WhatsApp message..."
                  className="w-full rounded-2xl border border-black/15 p-3.5 text-xs sm:text-sm outline-none focus:border-black"
                />
                <div className="flex flex-wrap gap-1.5">
                  {SNIPPETS.map((s) => (
                    <button
                      type="button"
                      key={s.label}
                      onClick={() => setTextBody(s.text)}
                      className="text-[11px] px-2.5 py-1 rounded-full bg-[#F5F2EB] text-neutral-700 hover:bg-black/10 transition"
                    >
                      + {s.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Upload Media File (up to 16 MB)
                  </label>
                  <input
                    type="file"
                    onChange={handleFileUpload}
                    className="block w-full text-xs text-neutral-600 file:mr-3 file:rounded-full file:border-0 file:bg-black file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                  />
                  {uploading && <p className="text-[11px] text-neutral-500 mt-1">Uploading…</p>}
                  {uploadedMediaId && (
                    <p className="text-[11px] font-mono text-[#007A55] mt-1">
                      Uploaded: {uploadedFileName} ({uploadedMediaId.slice(0, 8)}…)
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Or External HTTPS Media URL
                  </label>
                  <input
                    type="url"
                    value={mediaUrl}
                    onChange={(e) => {
                      setMediaUrl(e.target.value);
                      if (e.target.value) setUploadedMediaId(null);
                    }}
                    placeholder="https://example.com/image.png"
                    className="w-full rounded-xl border border-black/15 px-3.5 py-2 text-xs font-mono outline-none focus:border-black"
                  />
                </div>

                {msgType !== "audio" && (
                  <input
                    type="text"
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Optional caption..."
                    className="w-full rounded-xl border border-black/15 px-3.5 py-2 text-xs outline-none focus:border-black"
                  />
                )}
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={sending || !to.trim() || (msgType === "text" && !textBody.trim())}
              className="w-full rounded-full bg-black py-3 text-xs sm:text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 transition"
            >
              {sending ? "Sending via Provider…" : "Send Message"}
            </button>
          </form>

          {lastResult && (
            <div className="rounded-3xl bg-[#111215] text-white p-5 space-y-2 text-xs">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#00c896]">
                LAST EXECUTION INSPECTOR
              </span>
              <pre className="overflow-x-auto font-mono text-[11px] text-neutral-200 leading-relaxed">
                {JSON.stringify(lastResult, null, 2)}
              </pre>
            </div>
          )}
        </div>

        {/* Right: Live Conversation / Activity Thread */}
        <div className="lg:col-span-7 rounded-3xl border border-black/10 bg-white p-6 sm:p-7 shadow-xs flex flex-col min-h-[540px]">
          <div className="flex items-center justify-between border-b border-black/10 pb-4 mb-4">
            <div>
              <h3 className="text-lg font-bold text-black">Live Message Feed</h3>
              <p className="text-xs text-neutral-500">
                Real inbound messages & outbound sandbox/API traffic ordered chronologically.
              </p>
            </div>
            <button
              onClick={loadData}
              className="rounded-full border border-black/10 px-3 py-1 text-xs font-semibold hover:bg-black/5"
            >
              Refresh
            </button>
          </div>

          {loading ? (
            <p className="text-xs text-neutral-500 m-auto">Loading messages…</p>
          ) : messages.length === 0 ? (
            <div className="m-auto text-center space-y-2 py-12">
              <p className="text-sm font-semibold text-neutral-700">No messages yet</p>
              <p className="text-xs text-neutral-500 max-w-xs">
                Messages sent from Sandbox or `/v1/.../messages` and incoming WhatsApp replies appear here live.
              </p>
            </div>
          ) : (
            <div className="space-y-3 overflow-y-auto max-h-[600px] pr-1">
              {messages.map((m) => {
                const isOutbound = m.direction === "OUTBOUND";
                const textContent = (m.content as { text?: { body?: string } })?.text?.body;
                return (
                  <div
                    key={m.id}
                    className={`rounded-2xl p-4 border text-xs space-y-2 ${
                      isOutbound
                        ? "bg-[#111215] text-white border-black ml-6 sm:ml-12"
                        : "bg-[#FAF8F3] text-black border-black/10 mr-6 sm:mr-12"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span className={isOutbound ? "text-[#00c896]" : "text-[#007A55]"}>
                        {isOutbound ? `OUTBOUND → +${m.recipientOrSender}` : `INBOUND ← +${m.recipientOrSender}`}
                        {m.contact?.profileName ? ` (${m.contact.profileName})` : ""}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold ${
                          m.status === "FAILED"
                            ? "bg-red-500/20 text-red-300"
                            : isOutbound
                              ? "bg-white/10 text-neutral-200"
                              : "bg-emerald-100 text-[#007A55]"
                        }`}
                      >
                        {m.status}
                      </span>
                    </div>

                    {textContent ? (
                      <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">{textContent}</p>
                    ) : (
                      <pre className="text-[11px] font-mono opacity-85 overflow-x-auto">
                        {JSON.stringify(m.content, null, 2)}
                      </pre>
                    )}

                    {m.mediaAsset && (
                      <a
                        href={`/api/projects/${projectId}/media/${m.mediaAsset.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block underline font-mono text-[11px] text-[#00c896]"
                      >
                        Attachment: {m.mediaAsset.fileName || m.mediaAsset.mimeType} ({Math.round(m.mediaAsset.sizeBytes / 1024)} KB)
                      </a>
                    )}

                    {m.errorMessage && (
                      <p className="text-[11px] text-red-400 font-mono">
                        Error ({m.errorCode}): {m.errorMessage}
                      </p>
                    )}

                    <div className="flex items-center justify-between text-[10px] font-mono opacity-60 pt-1">
                      <span>{m.source} · {m.providerMessageId || m.id.slice(0, 8)}</span>
                      <span>{new Date(m.createdAt).toLocaleTimeString()}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
