"use client";

import React, { useState, useEffect, use, Suspense } from "react";
import { apiRequest } from "@/lib/auth";
import ConsoleSplitter from "@/app/_components/ConsoleSplitter";

interface ConsoleLayoutProps {
  params: Promise<{ projectId: string }>;
  children: React.ReactNode;
}

function ConsoleLayoutContent({
  params,
  children,
}: ConsoleLayoutProps) {
  const { projectId } = use(params);
  const [projectName, setProjectName] = useState("");

  const instanceId = `hooklane_${projectId.replace(/-/g, "").slice(0, 12)}`;

  useEffect(() => {
    apiRequest<{ projects: { id: string; name: string }[] }>("/api/projects").then((res) => {
      if (res.success && res.data?.projects) {
        const found = res.data.projects.find((item) => item.id === projectId);
        if (found) setProjectName(found.name);
      }
    });
  }, [projectId]);

  return (
    <div className="min-h-full bg-[#F5F2EB] text-[#111111] px-6 sm:px-10 md:px-14 lg:px-16 py-8 sm:py-10 selection:bg-[#007A55] selection:text-white space-y-6 sm:space-y-8">
      {/* ── Console Header ──────────────────────────────────────────────── */}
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

        <div className="flex items-center gap-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-xs font-semibold text-neutral-800 shadow-xs">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00c896] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00c896]"></span>
            </span>
            <span>Sandbox · Connected</span>
          </div>

          <div className="text-right hidden sm:block">
            <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 block">
              INSTANCE
            </span>
            <span className="text-xs font-mono font-bold text-neutral-800">
              {instanceId}
            </span>
          </div>
        </div>
      </div>

      {/* ── Subnav Tabs & Section Splitter ──────────────────────────────── */}
      <ConsoleSplitter projectId={projectId} />

      {/* ── Dedicated Page Content ──────────────────────────────────────── */}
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
