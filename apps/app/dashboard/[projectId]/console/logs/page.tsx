"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import { apiRequest } from "@/lib/auth";

interface ApiLogItem {
  id: string;
  requestId: string;
  method: string;
  endpoint: string;
  statusCode: number;
  latencyMs: number;
  errorCode: string | null;
  safeMetadata: Record<string, unknown> | null;
  credential?: { name: string; keyPrefix: string } | null;
  createdAt: string;
}

interface EventItem {
  id: string;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

interface MessageHistoryItem {
  id: string;
  direction: string;
  source: string;
  provider: string;
  providerMessageId: string | null;
  recipientOrSender: string;
  type: string;
  status: string;
  errorCode: string | null;
  content: Record<string, unknown>;
  createdAt: string;
}

export default function LogsAndHistoryPage() {
  const { projectId } = useParams<{ projectId: string }>();

  const [tab, setTab] = useState<"api" | "events" | "messages">("api");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [apiLogs, setApiLogs] = useState<ApiLogItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [messages, setMessages] = useState<MessageHistoryItem[]>([]);

  const loadTab = useCallback(async () => {
    setLoading(true);
    if (tab === "api") {
      const res = await apiRequest<{
        items: ApiLogItem[];
        pagination: { totalPages: number };
      }>(`/api/projects/${projectId}/logs/api?page=${page}&limit=25`);
      if (res.success && res.data) {
        setApiLogs(res.data.items);
        setTotalPages(res.data.pagination.totalPages);
      }
    } else if (tab === "events") {
      const res = await apiRequest<{
        items: EventItem[];
        pagination: { totalPages: number };
      }>(`/api/projects/${projectId}/logs/events?page=${page}&limit=25`);
      if (res.success && res.data) {
        setEvents(res.data.items);
        setTotalPages(res.data.pagination.totalPages);
      }
    } else {
      const res = await apiRequest<{
        items: MessageHistoryItem[];
        pagination: { totalPages: number };
      }>(`/api/projects/${projectId}/messages?page=${page}&limit=25`);
      if (res.success && res.data) {
        setMessages(res.data.items);
        setTotalPages(res.data.pagination.totalPages);
      }
    }
    setLoading(false);
  }, [projectId, tab, page]);

  useEffect(() => {
    let active = true;
    if (tab === "api") {
      apiRequest<{
        items: ApiLogItem[];
        pagination: { totalPages: number };
      }>(`/api/projects/${projectId}/logs/api?page=${page}&limit=25`).then((res) => {
        if (!active) return;
        if (res.success && res.data) {
          setApiLogs(res.data.items);
          setTotalPages(res.data.pagination.totalPages);
        }
        setLoading(false);
      });
    } else if (tab === "events") {
      apiRequest<{
        items: EventItem[];
        pagination: { totalPages: number };
      }>(`/api/projects/${projectId}/logs/events?page=${page}&limit=25`).then((res) => {
        if (!active) return;
        if (res.success && res.data) {
          setEvents(res.data.items);
          setTotalPages(res.data.pagination.totalPages);
        }
        setLoading(false);
      });
    } else {
      apiRequest<{
        items: MessageHistoryItem[];
        pagination: { totalPages: number };
      }>(`/api/projects/${projectId}/messages?page=${page}&limit=25`).then((res) => {
        if (!active) return;
        if (res.success && res.data) {
          setMessages(res.data.items);
          setTotalPages(res.data.pagination.totalPages);
        }
        setLoading(false);
      });
    }
    return () => {
      active = false;
    };
  }, [projectId, tab, page]);

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-black/10 bg-white p-6 sm:p-8 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/10 pb-4">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#00c896] text-black">
              06
            </span>
            <h2 className="text-lg font-bold text-black">Operational Logs & Message History</h2>
          </div>

          <div className="flex items-center gap-2">
            {(
              [
                ["api", "API Logs"],
                ["events", "Domain Events"],
                ["messages", "Message History"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => {
                  setTab(key);
                  setPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                  tab === key
                    ? "bg-black text-white"
                    : "bg-[#FAF8F3] text-neutral-600 border border-black/10"
                }`}
              >
                {label}
              </button>
            ))}
            <button
              onClick={loadTab}
              className="rounded-full border border-black/15 px-3 py-1.5 text-xs font-semibold hover:bg-black/5"
            >
              Refresh
            </button>
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-neutral-500 py-8 text-center">Loading records…</p>
        ) : tab === "api" ? (
          apiLogs.length === 0 ? (
            <p className="text-xs text-neutral-500 py-8 text-center">No API logs recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-black/10 text-[10px] font-mono uppercase text-neutral-400">
                    <th className="py-2 pr-3">Trace ID</th>
                    <th className="py-2 pr-3">Method & Endpoint</th>
                    <th className="py-2 pr-3">Credential</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Latency</th>
                    <th className="py-2 pr-3">Metadata</th>
                    <th className="py-2">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 font-mono text-[11px]">
                  {apiLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2.5 pr-3 text-neutral-500">{l.requestId.slice(0, 14)}</td>
                      <td className="py-2.5 pr-3 font-semibold text-black">
                        {l.method} {l.endpoint}
                      </td>
                      <td className="py-2.5 pr-3 text-neutral-600">
                        {l.credential ? l.credential.keyPrefix : "Dashboard Session"}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={
                            l.statusCode < 400
                              ? "text-[#007A55] font-bold"
                              : "text-red-600 font-bold"
                          }
                        >
                          {l.statusCode} {l.errorCode ? `(${l.errorCode})` : ""}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-neutral-500">{l.latencyMs}ms</td>
                      <td className="py-2.5 pr-3 text-neutral-500 max-w-[260px] truncate">
                        {l.safeMetadata ? JSON.stringify(l.safeMetadata) : "—"}
                      </td>
                      <td className="py-2.5 text-neutral-400 whitespace-nowrap">
                        {new Date(l.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === "events" ? (
          events.length === 0 ? (
            <p className="text-xs text-neutral-500 py-8 text-center">No domain events recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-black/10 text-[10px] font-mono uppercase text-neutral-400">
                    <th className="py-2 pr-3">Event Type</th>
                    <th className="py-2 pr-3">Aggregate</th>
                    <th className="py-2 pr-3">Payload</th>
                    <th className="py-2">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 font-mono text-[11px]">
                  {events.map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2.5 pr-3 font-bold text-black">{ev.eventType}</td>
                      <td className="py-2.5 pr-3 text-neutral-600">
                        {ev.aggregateType}:{ev.aggregateId.slice(0, 8)}
                      </td>
                      <td className="py-2.5 pr-3 text-neutral-600 max-w-lg truncate">
                        {JSON.stringify(ev.payload)}
                      </td>
                      <td className="py-2.5 text-neutral-400 whitespace-nowrap">
                        {new Date(ev.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : messages.length === 0 ? (
          <p className="text-xs text-neutral-500 py-8 text-center">No message records found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-black/10 text-[10px] font-mono uppercase text-neutral-400">
                  <th className="py-2 pr-3">Direction</th>
                  <th className="py-2 pr-3">Source</th>
                  <th className="py-2 pr-3">Phone</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Provider Msg ID</th>
                  <th className="py-2">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 font-mono text-[11px]">
                {messages.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-3 font-bold">{m.direction}</td>
                    <td className="py-2.5 pr-3 text-neutral-600">{m.source}</td>
                    <td className="py-2.5 pr-3 text-black">+{m.recipientOrSender}</td>
                    <td className="py-2.5 pr-3 text-neutral-600">{m.type}</td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          m.status === "FAILED"
                            ? "bg-red-100 text-red-700"
                            : "bg-emerald-100 text-[#007A55]"
                        }`}
                      >
                        {m.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-neutral-500 max-w-[160px] truncate">
                      {m.providerMessageId || "—"}
                    </td>
                    <td className="py-2.5 text-neutral-400 whitespace-nowrap">
                      {new Date(m.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="flex items-center justify-between pt-3 border-t border-black/10 text-xs">
          <span className="font-mono text-neutral-500">
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-full border border-black/15 px-3.5 py-1 disabled:opacity-40"
            >
              Prev
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-full border border-black/15 px-3.5 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
