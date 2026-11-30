"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export interface ConsoleTab {
  id: string;
  label: string;
  path: string;
  badge?: string;
}

export const CONSOLE_TABS: Omit<ConsoleTab, "path">[] = [
  { id: "connection", label: "WhatsApp Connection", badge: "01" },
  { id: "credentials", label: "API Credentials", badge: "02" },
  { id: "sandbox", label: "Messaging Sandbox", badge: "03" },
  { id: "playground", label: "API Playground", badge: "04" },
  { id: "webhooks", label: "Webhooks", badge: "05" },
  { id: "logs", label: "Logs & History", badge: "06" },
];

interface ConsoleSplitterProps {
  projectId: string;
  className?: string;
}

export default function ConsoleSplitter({
  projectId,
  className = "",
}: ConsoleSplitterProps) {
  const pathname = usePathname();

  return (
    <div className={`space-y-4 ${className}`}>
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {CONSOLE_TABS.map((tab) => {
          const tabPath = `/dashboard/${projectId}/console/${tab.id}`;
          const isTabActive =
            pathname === tabPath ||
            pathname.startsWith(`${tabPath}/`) ||
            (tab.id === "connection" && pathname.includes("/whatsapp-connection")) ||
            (tab.id === "credentials" && pathname.includes("/api-credentials")) ||
            (tab.id === "sandbox" && pathname.includes("/messaging-sandbox")) ||
            (tab.id === "playground" && pathname.includes("/api-playground"));

          return (
            <Link
              key={tab.id}
              href={tabPath}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all shrink-0 active:scale-95 ${
                isTabActive
                  ? "bg-black text-white shadow-xs"
                  : "bg-white/70 text-neutral-600 hover:text-black hover:bg-white border border-black/10"
              }`}
            >
              {tab.badge && (
                <span
                  className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full ${
                    isTabActive
                      ? "bg-[#00c896] text-black"
                      : "bg-black/5 text-neutral-500"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>

      <hr className="border-t-2 border-black/15 w-full" />
    </div>
  );
}
