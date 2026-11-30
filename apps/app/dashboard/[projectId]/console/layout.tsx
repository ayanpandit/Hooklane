"use client";

import React, { useState, useEffect, use, Suspense } from "react";
import { apiRequest } from "@/lib/auth";
import ConsoleSplitter from "@/app/_components/ConsoleSplitter";

interface ConsoleLayoutProps {
  params: Promise<{ projectId: string }>;
  children: React.ReactNode;
}

interface ConnectionSummary {
  phoneNumberId: string;
  provider: "BAILEYS" | "META_CLOUD";
  status: string;
  phoneNumber: string | null;
  displayName: string | null;
}

function getStatusBadgeMeta(conn: ConnectionSummary | null) {
  if (!conn) {
    return { dotClass: "bg-neutral-400", ping: false, label: "Checking status…" };
  }
  const providerShort = conn.provider === "META_CLOUD" ? "Meta Cloud" : "WhatsApp Web";
  switch (conn.status) {
    case "CONNECTED":
      return {
        dotClass: "bg-[#00c896]",
        ping: true,
        label: conn.phoneNumber ? `${providerShort} · +${conn.phoneNumber}` : `${providerShort} · Connected`,
      };
    case "QR_READY":
      return { dotClass: "bg-amber-500", ping: true, label: "Waiting for QR scan" };
    case "CONNECTING":
    case "RECONNECTING":
      return { dotClass: "bg-amber-500", ping: true, label: conn.status === "RECONNECTING" ? "Reconnecting…" : "Connecting…" };
    case "LOGGED_OUT":
      return { dotClass: "bg-red-500", ping: false, label: "Logged out" };
    case "ERROR":
      return { dotClass: "bg-red-500", ping: false, label: "Connection error" };
    default:
      return { dotClass: "bg-neutral-400", ping: false, label: `${providerShort} · Disconnected` };
  }
}

function ConsoleLayoutContent({ params, children }: ConsoleLayoutProps) {
  const { projectId } = use(params);
  const [projectName, setProjectName] = useState("");
  const [connection, setConnection] = useState<ConnectionSummary | null>(null);

  const fallbackInstanceId = `hl_${projectId.replace(/-/g, "").slice(0, 12)}`;
  const instanceId = connection?.phoneNumberId || fallbackInstanceId;
  const badge = getStatusBadgeMeta(connection);

  useEffect(() => {
    let active = true;

    apiRequest<{ project: { id: string; name: string } }>(`/api/projects/${projectId}`).then(
      (res) => {
        if (active && res.success && res.data?.project) {
          setProjectName(res.data.project.name);
        }
      }
    );

    const fetchConnection = () => {
      apiRequest<{ connection: ConnectionSummary }>(`/api/projects/${projectId}/connection`).then(
        (res) => {
          if (active && res.success && res.data?.connection) {
            setConnection(res.data.connection);
          }
        }
      );
    };

    fetchConnection();

    // Real-time SSE updates so header indicator reflects live provider state immediately
    const evtSource = new EventSource(`/api/projects/${projectId}/connection/events`, {
      withCredentials: true,
    });

    const handleSnapshot = (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data) as ConnectionSummary;
        if (active && data?.status) setConnection(data);
      } catch {
        // ignore parse issues
      }
    };

    evtSource.addEventListener("snapshot", handleSnapshot);
    evtSource.addEventListener("connection.qr_ready", fetchConnection);
    evtSource.addEventListener("connection.connected", fetchConnection);
    evtSource.addEventListener("connection.disconnected", fetchConnection);
    evtSource.addEventListener("connection.connecting", fetchConnection);

    return () => {
      active = false;
      evtSource.close();
    };
  }, [projectId]);

  return (
    <div className="min-h-full bg-[#F5F2EB] text-[#111111] px-6 sm:px-10 md:px-14 lg:px-16 py-8 sm:py-10 selection:bg-[#007A55] selection:text-white space-y-6 sm:space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2">
        <div>
          <div className="font-mono text-xs uppercase tracking-widest text-neutral-400 font-semibold mb-2">
            HOOKLANE / {projectName || "PROJECT"}
          </div>
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-[-0.03em] text-black">
            <span>WhatsApp </span>
            <span className="font-serif-italic font-normal text-[#007A55] ml-1 sm:ml-2">
              Console
            </span>
          </h1>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="inline-flex items-center gap-2 rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-xs font-semibold text-neutral-800 shadow-xs">
            <span className="flex h-2 w-2 relative">
              {badge.ping && (
                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${badge.dotClass} opacity-75`} />
              )}
              <span className={`relative inline-flex rounded-full h-2 w-2 ${badge.dotClass}`} />
            </span>
            <span>{badge.label}</span>
          </div>

          <div className="text-right hidden sm:block">
            <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 block">
              PHONE_NUMBER_ID
            </span>
            <span className="text-xs font-mono font-bold text-neutral-800">
              {instanceId}
            </span>
          </div>
        </div>
      </div>

      <ConsoleSplitter projectId={projectId} />

      <div className="pt-2">
        {children}
      </div>
    </div>
  );
}

export default function ConsoleLayout(props: ConsoleLayoutProps) {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-neutral-500 text-sm">
          Loading console layout...
        </div>
      }
    >
      <ConsoleLayoutContent {...props} />
    </Suspense>
  );
}
