"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import { apiRequest } from "@/lib/auth";

interface WebhookItem {
  id: string;
  url: string;
  description: string | null;
  secretPrefix: string;
  events: string[];
  isActive: boolean;
  failureCount: number;
  lastDeliveredAt: string | null;
  createdAt: string;
}

interface DeliveryItem {
  id: string;
  attemptNumber: number;
  maxAttempts: number;
  status: string;
  httpStatus: number | null;
  latencyMs: number | null;
  responseBody: string | null;
  errorMessage: string | null;
  nextRetryAt: string | null;
  createdAt: string;
  webhook: { id: string; url: string };
  event: { id: string; eventType: string };
}

export default function WebhooksPage() {
  const { projectId } = useParams<{ projectId: string }>();

  const [webhooks, setWebhooks] = useState<WebhookItem[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryItem[]>([]);
  const [supportedEvents, setSupportedEvents] = useState<string[]>([
    "message.received",
    "message.sent",
    "message.delivered",
    "message.read",
    "message.failed",
    "connection.connected",
    "connection.disconnected",
  ]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);

  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    "message.received",
    "message.sent",
    "message.failed",
    "connection.connected",
    "connection.disconnected",
  ]);
  const [creating, setCreating] = useState(false);

  const loadData = useCallback(async () => {
    const [whRes, delRes] = await Promise.all([
      apiRequest<{ webhooks: WebhookItem[]; supportedEvents: string[] }>(
        `/api/projects/${projectId}/webhooks`
      ),
      apiRequest<{ items: DeliveryItem[] }>(
        `/api/projects/${projectId}/webhooks/deliveries?limit=25`
      ),
    ]);
    if (whRes.success && whRes.data) {
      setWebhooks(whRes.data.webhooks);
      if (whRes.data.supportedEvents?.length) setSupportedEvents(whRes.data.supportedEvents);
    }
    if (delRes.success && delRes.data?.items) {
      setDeliveries(delRes.data.items);
    }
    setLoading(false);
  }, [projectId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<{ webhooks: WebhookItem[]; supportedEvents: string[] }>(
        `/api/projects/${projectId}/webhooks`
      ),
      apiRequest<{ items: DeliveryItem[] }>(
        `/api/projects/${projectId}/webhooks/deliveries?limit=25`
      ),
    ]).then(([whRes, delRes]) => {
      if (!active) return;
      if (whRes.success && whRes.data) {
        setWebhooks(whRes.data.webhooks);
        if (whRes.data.supportedEvents?.length) setSupportedEvents(whRes.data.supportedEvents);
      }
      if (delRes.success && delRes.data?.items) {
        setDeliveries(delRes.data.items);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [projectId]);

  const toggleEvent = (ev: string) => {
    setSelectedEvents((prev) =>
      prev.includes(ev) ? prev.filter((x) => x !== ev) : [...prev, ev]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError("");
    setRevealedSecret(null);

    const res = await apiRequest<{ webhook: WebhookItem; signingSecret: string }>(
      `/api/projects/${projectId}/webhooks`,
      {
        method: "POST",
        body: JSON.stringify({
          url: url.trim(),
          description: description.trim() || undefined,
          events: selectedEvents,
        }),
      }
    );

    setCreating(false);
    if (res.success && res.data) {
      setRevealedSecret(res.data.signingSecret);
      setUrl("");
      setDescription("");
      await loadData();
    } else {
      setError(res.error || "Failed creating webhook endpoint.");
    }
  };

  const handleToggle = async (wh: WebhookItem) => {
    setError("");
    const res = await apiRequest(`/api/projects/${projectId}/webhooks/${wh.id}`, {
      method: "PATCH",
      body: JSON.stringify({ isActive: !wh.isActive }),
    });
    if (res.success) await loadData();
    else if (res.error) setError(res.error);
  };

  const handleTestPing = async (whId: string) => {
    setError("");
    await apiRequest(`/api/projects/${projectId}/webhooks/${whId}/test`, { method: "POST" });
    await loadData();
  };

  const handleRotateSecret = async (whId: string) => {
    setError("");
    const res = await apiRequest<{ signingSecret: string }>(
      `/api/projects/${projectId}/webhooks/${whId}/rotate-secret`,
      { method: "POST" }
    );
    if (res.success && res.data?.signingSecret) {
      setRevealedSecret(res.data.signingSecret);
      await loadData();
    }
  };

  const handleDelete = async (whId: string) => {
    await apiRequest(`/api/projects/${projectId}/webhooks/${whId}`, { method: "DELETE" });
    await loadData();
  };

  const handleReplay = async (deliveryId: string) => {
    await apiRequest(`/api/projects/${projectId}/webhooks/deliveries/${deliveryId}/replay`, {
      method: "POST",
    });
    await loadData();
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-700">
          {error}
        </div>
      )}

      {revealedSecret && (
        <div className="rounded-3xl bg-[#111215] text-white p-6 space-y-2 border border-[#00c896]/40">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase text-[#00c896] font-bold">
              HMAC Webhook Signing Secret — Copy Now
            </span>
            <button onClick={() => setRevealedSecret(null)} className="text-xs text-neutral-400">
              Dismiss
            </button>
          </div>
          <p className="text-xs text-neutral-300">
            Verify `X-Hooklane-Signature-256: t=&lt;ts&gt;,v1=&lt;hmac&gt;` (HMAC-SHA256 over `&lt;ts&gt;.&lt;rawBody&gt;`).
          </p>
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-black/60 px-4 py-3 border border-white/10">
            <code className="text-xs font-mono text-[#00c896] break-all">{revealedSecret}</code>
            <button
              onClick={() => navigator.clipboard.writeText(revealedSecret)}
              className="rounded-full bg-[#00c896] px-4 py-1.5 text-xs font-bold text-black shrink-0"
            >
              Copy
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Add Webhook */}
        <form
          onSubmit={handleCreate}
          className="lg:col-span-5 rounded-3xl border border-black/10 bg-white p-6 sm:p-7 shadow-xs space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-black/10 pb-3">
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#00c896] text-black">
              05
            </span>
            <h2 className="text-base font-bold text-black">Register Webhook Endpoint</h2>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Endpoint URL (SSRF-validated)
            </label>
            <input
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://your-bot.example.com/webhooks/hooklane"
              className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-xs font-mono outline-none focus:border-black"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Description (Optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Production chatbot receiver"
              className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-xs outline-none focus:border-black"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Subscribed Events
            </label>
            <div className="flex flex-wrap gap-1.5">
              {supportedEvents.map((ev) => {
                const active = selectedEvents.includes(ev);
                return (
                  <button
                    type="button"
                    key={ev}
                    onClick={() => toggleEvent(ev)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-mono border transition ${
                      active
                        ? "bg-black text-white border-black"
                        : "bg-[#FAF8F3] text-neutral-600 border-black/10"
                    }`}
                  >
                    {ev}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={creating || !url.trim() || selectedEvents.length === 0}
            className="w-full rounded-full bg-black py-3 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 transition"
          >
            {creating ? "Validating URL & Saving…" : "Add Webhook Endpoint"}
          </button>
        </form>

        {/* Right: Configured Webhooks */}
        <div className="lg:col-span-7 rounded-3xl border border-black/10 bg-white p-6 sm:p-7 shadow-xs space-y-4">
          <h3 className="text-base font-bold text-black border-b border-black/10 pb-3">
            Configured Endpoints ({webhooks.length})
          </h3>

          {loading ? (
            <p className="text-xs text-neutral-500">Loading webhooks…</p>
          ) : webhooks.length === 0 ? (
            <p className="text-xs text-neutral-500 py-8 text-center">
              No webhook endpoints configured yet. Add your HTTPS receiver to receive real-time WhatsApp events.
            </p>
          ) : (
            <div className="space-y-3">
              {webhooks.map((wh) => (
                <div
                  key={wh.id}
                  className="rounded-2xl border border-black/10 bg-[#FAF8F3] p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                            wh.isActive
                              ? "bg-emerald-100 text-[#007A55]"
                              : "bg-neutral-200 text-neutral-600"
                          }`}
                        >
                          {wh.isActive ? "ACTIVE" : "PAUSED"}
                        </span>
                        <span className="font-mono text-xs font-semibold text-black break-all">
                          {wh.url}
                        </span>
                      </div>
                      {wh.description && (
                        <p className="text-xs text-neutral-500 mt-1">{wh.description}</p>
                      )}
                      <p className="text-[11px] font-mono text-neutral-400 mt-1">
                        Secret: {wh.secretPrefix}•••• · Failures: {wh.failureCount}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        onClick={() => handleTestPing(wh.id)}
                        className="rounded-full bg-black px-3 py-1 text-[11px] font-semibold text-white"
                      >
                        Test Ping
                      </button>
                      <button
                        onClick={() => handleToggle(wh)}
                        className="rounded-full border border-black/15 bg-white px-3 py-1 text-[11px] font-semibold text-neutral-700"
                      >
                        {wh.isActive ? "Pause" : "Enable"}
                      </button>
                      <button
                        onClick={() => handleRotateSecret(wh.id)}
                        className="rounded-full border border-black/15 bg-white px-3 py-1 text-[11px] font-semibold text-neutral-700"
                      >
                        Rotate Secret
                      </button>
                      <button
                        onClick={() => handleDelete(wh.id)}
                        className="rounded-full border border-red-200 bg-white px-3 py-1 text-[11px] font-semibold text-red-600"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1 pt-1">
                    {wh.events.map((ev) => (
                      <span
                        key={ev}
                        className="px-2 py-0.5 rounded bg-black/5 font-mono text-[10px] text-neutral-600"
                      >
                        {ev}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Delivery Logs + Replay */}
      <div className="rounded-3xl border border-black/10 bg-white p-6 sm:p-7 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-black">Webhook Delivery Logs</h3>
          <button
            onClick={loadData}
            className="rounded-full border border-black/15 px-3 py-1 text-xs font-semibold hover:bg-black/5"
          >
            Refresh
          </button>
        </div>

        {deliveries.length === 0 ? (
          <p className="text-xs text-neutral-500">No webhook deliveries attempted yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-black/10 text-[10px] font-mono uppercase text-neutral-400">
                  <th className="py-2 pr-3">Event</th>
                  <th className="py-2 pr-3">Endpoint</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">HTTP / Latency</th>
                  <th className="py-2 pr-3">Attempts</th>
                  <th className="py-2 pr-3">Details</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 font-mono text-[11px]">
                {deliveries.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2.5 pr-3 font-semibold text-black">{d.event.eventType}</td>
                    <td className="py-2.5 pr-3 text-neutral-600 max-w-[200px] truncate">
                      {d.webhook.url}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          d.status === "DELIVERED"
                            ? "bg-emerald-100 text-[#007A55]"
                            : d.status === "FAILED"
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {d.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-neutral-600">
                      {d.httpStatus ?? "—"} · {d.latencyMs !== null ? `${d.latencyMs}ms` : "—"}
                    </td>
                    <td className="py-2.5 pr-3 text-neutral-500">
                      {d.attemptNumber}/{d.maxAttempts}
                    </td>
                    <td className="py-2.5 pr-3 text-neutral-500 max-w-[220px] truncate">
                      {d.errorMessage || d.responseBody || "OK"}
                    </td>
                    <td className="py-2.5">
                      <button
                        onClick={() => handleReplay(d.id)}
                        className="rounded-full border border-black/15 px-3 py-1 text-[10px] font-sans font-semibold hover:bg-black hover:text-white transition"
                      >
                        Replay
                      </button>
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
