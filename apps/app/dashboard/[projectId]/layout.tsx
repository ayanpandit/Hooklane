"use client";

import React, { useEffect, useState, use, Suspense } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { apiRequest, getStoredUser, setStoredUser, logout, User } from "@/lib/auth";

interface DashboardLayoutProps {
  params: Promise<{ projectId: string }>;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  {
    label: "Console",
    pathSuffix: "console",
    icon: (
      <svg width="17" height="17" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
        <rect x="2" y="4" width="20" height="14" rx="2" />
        <path d="M7 15h10M12 18v2M8 20h8" />
        <path d="M7 9l3 3-3 3" />
      </svg>
    ),
  },
  {
    label: "Settings",
    pathSuffix: "settings",
    icon: (
      <svg width="17" height="17" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
        <path d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
        <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
];

function DashboardLayoutContent({
  params,
  children,
}: DashboardLayoutProps) {
  const { projectId } = use(params);
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [projectName, setProjectName] = useState<string>("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const cached = getStoredUser();
    if (cached) setUser(cached);

    // Validate active session
    apiRequest<{ user: User }>("/api/auth/me").then((res) => {
      if (res.success && res.data?.user) {
        setUser(res.data.user);
        setStoredUser(res.data.user);
      } else {
        setStoredUser(null);
        router.replace("/login");
      }
    });

    // Fetch project details
    apiRequest<{ projects: { id: string; name: string }[] }>("/api/projects").then((res) => {
      if (res.success && res.data?.projects) {
        const found = res.data.projects.find((p) => p.id === projectId);
        if (found) {
          setProjectName(found.name);
        } else {
          router.replace("/projects");
        }
      }
    });
  }, [projectId, router]);

  const handleLogout = async () => {
    setLoggingOut(true);
    await logout();
    router.replace("/login");
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full justify-between p-5 bg-[#FAF8F3]">
      <div>
        {/* Top Logo & Back to Projects */}
        <div className="pb-5 border-b border-black/10">
          <Link href="/projects" className="flex items-center gap-2.5 group">
            <img src="/logo.png" alt="Hooklane Logo" className="h-7 w-7 rounded-full object-contain shadow-sm" />
            <span className="text-base font-bold text-black tracking-tight group-hover:opacity-85 transition">
              Hooklane
            </span>
          </Link>

          {/* Project Breadcrumb Pill */}
          <div className="mt-4 p-3 rounded-2xl bg-white border border-black/10 shadow-xs">
            <p className="text-[10px] uppercase font-mono tracking-wider text-neutral-400 font-semibold">
              Active Project
            </p>
            <p className="text-sm font-bold text-black truncate mt-0.5">
              {projectName || "Loading…"}
            </p>
          </div>
        </div>

        {/* Navigation items */}
        <nav className="mt-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const href = `/dashboard/${projectId}/${item.pathSuffix}`;
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={item.label}
                href={href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold transition-all ${
                  active
                    ? "bg-black text-white shadow-sm"
                    : "text-neutral-600 hover:text-black hover:bg-black/5"
                }`}
              >
                <span className={active ? "text-white" : "text-neutral-400"}>
                  {item.icon}
                </span>
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom User Profile & Sign Out */}
      <div className="pt-4 border-t border-black/10">
        <Link
          href="/projects"
          className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-neutral-600 hover:text-black hover:bg-black/5 rounded-xl transition mb-2"
        >
          <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          Switch project
        </Link>

        {user && (
          <div className="flex items-center justify-between p-2 rounded-2xl bg-white border border-black/10 shadow-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black text-white text-[11px] font-bold">
                {user.name.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-black truncate">{user.name}</p>
                <p className="text-[10px] text-neutral-400 truncate">{user.email}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              disabled={loggingOut}
              title="Sign out"
              className="p-1.5 rounded-xl text-neutral-400 hover:text-black hover:bg-neutral-100 transition"
            >
              <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-[#F5F2EB] text-[#111111] overflow-hidden selection:bg-[#007A55] selection:text-white">
      {/* Desktop Sidebar (Hero style) */}
      <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-black/10">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-50 flex w-72 h-full flex-col shadow-2xl">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        {/* Mobile Top Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-black/10 bg-[#FAF8F3] md:hidden">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="p-1.5 rounded-xl text-neutral-700 hover:text-black hover:bg-black/5 transition"
              aria-label="Open navigation menu"
            >
              <svg width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <span className="text-sm font-bold text-black">{projectName || "Hooklane"}</span>
          </div>

          <Link href="/projects" className="text-xs font-semibold text-neutral-600 hover:text-black">
            Projects →
          </Link>
        </div>

        {/* Page Viewport */}
        <div className="flex-1 overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
}

export default function DashboardLayout(props: DashboardLayoutProps) {
  return (
    <Suspense fallback={<div className="h-screen w-screen bg-[#F5F2EB] flex items-center justify-center text-sm font-semibold text-neutral-500">Loading dashboard...</div>}>
      <DashboardLayoutContent {...props} />
    </Suspense>
  );
}

