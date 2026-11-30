"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import { apiRequest } from "@/lib/auth";

interface ApiLogRow {
  id: string;
  requestId: string;
  method: string;
  endpoint: string;
  statusCode: number;
  latencyMs: number;
  errorCode: string | null;
  createdAt: string;
}

const PRESETS = [
  {
    id: "send-text",
    label: "Send Text Message",
    method: "POST",
    pathSuffix: "/messages",
    body: {
      messaging_product: "whatsapp",
      to: "919876543210",
      type: "text",
      text: { body: "Hello from Hooklane API Playground!" },
    },
  },
  {
    id: "send-image",
    label: "Send Image by Link",
    method: "POST",
    pathSuffix: "/messages",
    body: {
      messaging_product: "whatsapp",
      to: "919876543210",
      type: "image",
      image: {
        link: "https://upload.wikimedia.org/wikipedia/commons/6/6b/WhatsApp.svg",
        caption: "Sent via Hooklane",
      },
    },
  },
  {
    id: "send-doc",
    label: "Send Document by Link",
    method: "POST",
    pathSuffix: "/messages",
    body: {
      messaging_product: "whatsapp",
      to: "919876543210",
      type: "document",
      document: {
        link: "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf",
        filename: "invoice.pdf",
        caption: "Attached PDF",
      },
    },
  },
  {
    id: "get-profile",
    label: "Get Instance Profile & Capabilities",
    method: "GET",
    pathSuffix: "",
    body: null,
  },
];

export default function ApiPlaygroundPage() {
  const { projectId } = useParams<{ projectId: string }>();

  const [phoneNumberId, setPhoneNumberId] = useState(`hl_${projectId.replace(/-/g, "").slice(0, 12)}`);
  const [presetId, setPresetId] = useState("send-text");
  const [method, setMethod] = useState("POST");
  const [pathSuffix, setPathSuffix] = useState("/messages");
  const [apiKey, setApiKey] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [payloadText, setPayloadText] = useState(JSON.stringify(PRESETS[0].body, null, 2));

  const [running, setRunning] = useState(false);
  const [respStatus, setRespStatus] = useState<number | null>(null);
  const [respLatency, setRespLatency] = useState<number | null>(null);
  const [respBody, setRespBody] = useState<string>("");
  const [respHeaders, setRespHeaders] = useState<Record<string, string>>({});
  const [recentLogs, setRecentLogs] = useState<ApiLogRow[]>([]);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const loadMetadata = useCallback(async () => {
    const [connRes, logsRes] = await Promise.all([
      apiRequest<{ connection: { phoneNumberId: string } }>(`/api/projects/${projectId}/connection`),
      apiRequest<{ items: ApiLogRow[] }>(`/api/projects/${projectId}/logs/api?limit=8`),
    ]);
    if (connRes.success && connRes.data?.connection) {
      setPhoneNumberId(connRes.data.connection.phoneNumberId);
    }
    if (logsRes.success && logsRes.data?.items) {
      setRecentLogs(logsRes.data.items);
    }
  }, [projectId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<{ connection: { phoneNumberId: string } }>(`/api/projects/${projectId}/connection`),
      apiRequest<{ items: ApiLogRow[] }>(`/api/projects/${projectId}/logs/api?limit=8`),
    ]).then(([connRes, logsRes]) => {
      if (!active) return;
      if (connRes.success && connRes.data?.connection) {
        setPhoneNumberId(connRes.data.connection.phoneNumberId);
      }
      if (logsRes.success && logsRes.data?.items) {
        setRecentLogs(logsRes.data.items);
      }
    });
    return () => {
      active = false;
    };
  }, [projectId]);

  const applyPreset = (id: string) => {
    setPresetId(id);
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    setMethod(p.method);
    setPathSuffix(p.pathSuffix);
    setPayloadText(p.body ? JSON.stringify(p.body, null, 2) : "");
  };

  const fullEndpointPath = `/v1/${phoneNumberId}${pathSuffix}`;
  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  const curlSnippet = [
    `curl -X ${method} "${origin}${fullEndpointPath}"`,
    `  -H "Authorization: Bearer ${apiKey || "<YOUR_HOOKLANE_API_KEY>"}"`,
    ...(idempotencyKey ? [`  -H "Idempotency-Key: ${idempotencyKey}"`] : []),
    ...(method !== "GET"
      ? [`  -H "Content-Type: application/json"`, `  -d '${payloadText.replace(/\s+/g, " ").trim()}'`]
      : []),
  ].join(" \\\n");

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    setRespStatus(null);
    setRespLatency(null);
    setRespBody("");
    setRespHeaders({});

    const start = performance.now();
    try {
      const headers: Record<string, string> = {
        "X-Hooklane-Source": "playground",
      };
      if (apiKey.trim()) headers["Authorization"] = `Bearer ${apiKey.trim()}`;
      if (idempotencyKey.trim()) headers["Idempotency-Key"] = idempotencyKey.trim();
      if (method !== "GET") headers["Content-Type"] = "application/json";

      const res = await fetch(fullEndpointPath, {
        method,
        headers,
        body: method !== "GET" ? payloadText : undefined,
      });

      const latency = Math.round(performance.now() - start);
      setRespStatus(res.status);
      setRespLatency(latency);

      const collectedHeaders: Record<string, string> = {};
      res.headers.forEach((v, k) => {
        if (["content-type", "x-hooklane-trace-id", "x-ratelimit-remaining"].includes(k)) {
          collectedHeaders[k] = v;
        }
      });
      setRespHeaders(collectedHeaders);

      const text = await res.text();
      try {
        setRespBody(JSON.stringify(JSON.parse(text), null, 2));
      } catch {
        setRespBody(text);
      }

      await loadMetadata();
    } catch (err) {
      setRespStatus(0);
      setRespBody(err instanceof Error ? err.message : "Network request error");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Request Builder */}
        <form
          onSubmit={handleRun}
          className="lg:col-span-6 rounded-3xl border border-black/10 bg-white p-6 sm:p-7 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/10 pb-3">
            <div>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#00c896] text-black mr-2">
                04
              </span>
              <span className="text-sm font-bold text-black">API Request Builder</span>
            </div>
            <select
              value={presetId}
              onChange={(e) => applyPreset(e.target.value)}
              className="rounded-full border border-black/15 bg-[#FAF8F3] px-3 py-1.5 text-xs font-semibold outline-none"
            >
              {PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  Preset: {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2">
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="rounded-xl border border-black/15 bg-[#FAF8F3] px-3 py-2.5 text-xs font-mono font-bold outline-none"
            >
              <option value="POST">POST</option>
              <option value="GET">GET</option>
            </select>
            <input
              type="text"
              value={pathSuffix}
              onChange={(e) => setPathSuffix(e.target.value)}
              placeholder="/messages"
              className="flex-1 rounded-xl border border-black/15 px-3.5 py-2.5 text-xs font-mono outline-none focus:border-black"
            />
          </div>

          <div className="rounded-xl bg-[#FAF8F3] border border-black/10 px-3.5 py-2 text-[11px] font-mono text-neutral-600 truncate">
            Target: {fullEndpointPath}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-mono uppercase text-neutral-500 mb-1">
                API Key (Authorization Bearer)
              </label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="hl_live_..."
                className="w-full rounded-xl border border-black/15 px-3 py-2 text-xs font-mono outline-none focus:border-black"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono uppercase text-neutral-500 mb-1">
                Idempotency-Key (Optional)
              </label>
              <input
                type="text"
                value={idempotencyKey}
                onChange={(e) => setIdempotencyKey(e.target.value)}
                placeholder="req_unique_001"
                className="w-full rounded-xl border border-black/15 px-3 py-2 text-xs font-mono outline-none focus:border-black"
              />
            </div>
          </div>

          {method !== "GET" && (
            <div>
              <label className="block text-[11px] font-mono uppercase text-neutral-500 mb-1">
                JSON Request Body
              </label>
              <textarea
                rows={10}
                value={payloadText}
                onChange={(e) => setPayloadText(e.target.value)}
                className="w-full rounded-2xl border border-black/15 bg-[#FAF8F3] p-3.5 text-xs font-mono text-black outline-none focus:border-black"
              />
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="submit"
              disabled={running}
              className="rounded-full bg-black px-6 py-2.5 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 transition"
            >
              {running ? "Executing…" : "Run request"}
            </button>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(curlSnippet);
                setCopiedCurl(true);
                setTimeout(() => setCopiedCurl(false), 1800);
              }}
              className="rounded-full border border-black/20 px-4 py-2.5 text-xs font-semibold text-neutral-800 hover:bg-black/5 transition"
            >
              {copiedCurl ? "Copied cURL!" : "Copy as cURL"}
            </button>
          </div>
        </form>

        {/* Right: Response & cURL */}
        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-3xl bg-[#111215] text-white p-6 sm:p-7 shadow-xl space-y-4 min-h-[340px]">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <span className="font-mono text-xs uppercase tracking-wider text-neutral-400">
                HTTP RESPONSE
              </span>
              <div className="flex items-center gap-2 font-mono text-xs">
                {respStatus !== null && (
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-bold ${
                      respStatus >= 200 && respStatus < 300
                        ? "bg-[#00c896] text-black"
                        : "bg-red-500/20 text-red-300"
                    }`}
                  >
                    {respStatus}
                  </span>
                )}
                {respLatency !== null && (
                  <span className="text-neutral-400">{respLatency} ms</span>
                )}
              </div>
            </div>

            {Object.keys(respHeaders).length > 0 && (
              <div className="text-[11px] font-mono text-neutral-400 space-y-0.5 border-b border-white/10 pb-3">
                {Object.entries(respHeaders).map(([k, v]) => (
                  <div key={k}>
                    <span className="text-neutral-500">{k}:</span> {v}
                  </div>
                ))}
              </div>
            )}

            <pre className="font-mono text-xs text-neutral-100 overflow-x-auto leading-relaxed max-h-[340px]">
              {respBody || "// Paste your hl_live_... API key and click 'Run request' to execute against /v1."}
            </pre>
          </div>

          <div className="rounded-3xl border border-black/10 bg-white p-5 space-y-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
              cURL SNIPPET
            </span>
            <pre className="rounded-2xl bg-[#FAF8F3] border border-black/10 p-3.5 text-[11px] font-mono text-neutral-800 overflow-x-auto">
              {curlSnippet}
            </pre>
          </div>
        </div>
      </div>

      {/* Recent API Requests */}
      <div className="rounded-3xl border border-black/10 bg-white p-6 shadow-xs space-y-3">
        <h3 className="text-sm font-bold text-black">Recent API Requests</h3>
        {recentLogs.length === 0 ? (
          <p className="text-xs text-neutral-500">No requests logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-black/10 text-[10px] font-mono uppercase text-neutral-400">
                  <th className="py-2 pr-4">Method</th>
                  <th className="py-2 pr-4">Endpoint</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Latency</th>
                  <th className="py-2">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 font-mono text-[11px]">
                {recentLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 pr-4 font-bold">{l.method}</td>
                    <td className="py-2 pr-4 text-neutral-700">{l.endpoint}</td>
                    <td className="py-2 pr-4">
                      <span
                        className={
                          l.statusCode >= 200 && l.statusCode < 300
                            ? "text-[#007A55] font-bold"
                            : "text-red-600 font-bold"
                        }
                      >
                        {l.statusCode}
                      </span>
                    </td>
                    <td className="py-2 pr-4 text-neutral-500">{l.latencyMs} ms</td>
                    <td className="py-2 text-neutral-400">
                      {new Date(l.createdAt).toLocaleTimeString()}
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
