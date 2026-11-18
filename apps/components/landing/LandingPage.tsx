"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getStoredUser, getStoredToken, setStoredUser, apiRequest, logout, revokeAllSessions, User } from "@/lib/auth";

export default function LandingPage() {
  const [user, setUser] = useState<User | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    // 1. Check local storage first
    const localUser = getStoredUser();
    const token = getStoredToken();

    if (localUser && token) {
      setUser(localUser);

      // 2. Validate session with backend
      apiRequest<{ user: User }>("/api/auth/me").then((res) => {
        if (res.success && res.data?.user) {
          setUser(res.data.user);
          setStoredUser(res.data.user);
        } else {
          setUser(null);
          setStoredUser(null);
        }
      });
    } else {
      setUser(null);
    }
  }, []);

  const handleLogout = async () => {
    setUser(null);
    setMenuOpen(false);
    await logout();
  };

  const handleRevokeAllSessions = async () => {
    setUser(null);
    setMenuOpen(false);
    await revokeAllSessions();
  };

  return (
    <div className="min-h-screen w-full bg-[#F5F2EB] text-[#111111] px-5 sm:px-8 md:px-12 lg:px-16 xl:px-20 selection:bg-[#007A55] selection:text-white">
      {/* Navigation */}
      <header className="flex w-full items-center justify-between py-6 sm:py-8">
        <Link href="/" className="flex items-center gap-3 transition hover:opacity-85">
          {/* Official Hooklane Logo */}
          <img
            src="/logo.png"
            alt="Hooklane Logo"
            className="h-8 w-8 rounded-full object-contain shadow-sm"
          />
          <span className="text-lg font-bold tracking-tight text-black">
            Hooklane
          </span>
        </Link>

        {/* Top Right: User Account or 'Start building' */}
        {user ? (
          <div className="relative">
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className="flex items-center gap-2.5 rounded-full border border-black/20 bg-white/70 backdrop-blur-sm px-4 py-1.5 text-xs sm:text-sm font-semibold text-black transition hover:border-black hover:bg-white active:scale-95 shadow-sm"
            >
              {/* Account icon */}
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-black text-white text-[11px] font-bold">
                {user.name ? user.name.charAt(0).toUpperCase() : "U"}
              </div>
              <span className="max-w-[120px] sm:max-w-[180px] truncate">{user.name}</span>
              <svg
                className={`h-3.5 w-3.5 text-neutral-500 transition-transform ${menuOpen ? "rotate-180" : ""}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {/* Dropdown Menu */}
            {menuOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-black/10 bg-white p-2 shadow-xl z-50">
                <div className="px-3 py-2 border-b border-black/5">
                  <p className="text-xs font-semibold text-black truncate">{user.name}</p>
                  <p className="text-[11px] text-neutral-500 truncate">{user.email}</p>
                </div>

                <div className="pt-1 space-y-0.5">
                  <button
                    onClick={handleLogout}
                    className="w-full text-left px-3 py-2 text-xs text-neutral-700 hover:text-black hover:bg-neutral-100 rounded-xl transition"
                  >
                    Sign out
                  </button>
                  <button
                    onClick={handleRevokeAllSessions}
                    className="w-full text-left px-3 py-2 text-xs text-red-600 hover:bg-red-50 rounded-xl transition"
                  >
                    Revoke all sessions
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <Link
            href="/login"
            className="rounded-full border border-black/25 px-5 py-2 text-xs font-medium text-black transition hover:border-black hover:bg-black/5 active:scale-95"
          >
            Start building
          </Link>
        )}
      </header>

      {/* Hero Section */}
      <section className="pt-8 pb-12 sm:pt-14 sm:pb-16 md:pt-16 md:pb-20">
        <h1 className="text-5xl sm:text-7xl md:text-8xl lg:text-[6.5rem] font-extrabold tracking-[-0.04em] leading-[1.03] text-black">
          <span className="block">Build once.</span>
          <span className="block font-serif-italic font-normal tracking-normal text-black py-0.5">
            Test anywhere.
          </span>
          <span className="block text-[#007A55]">Deploy on Meta.</span>
        </h1>

        <div className="mt-8 sm:mt-12 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <p className="max-w-md text-base sm:text-lg leading-relaxed text-neutral-700">
            A Meta-compatible WhatsApp API, sandbox and webhooks. Start building
            your chatbot without the Meta setup.
          </p>

          <div className="flex items-center gap-6 self-start md:self-end">
            <Link
              href={user ? "#switch-card" : "/signup"}
              className="rounded-full bg-black px-7 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-neutral-800 active:scale-95"
            >
              {user ? "View Sandbox" : "Create a project"}
            </Link>
            <a
              href="#switch-card"
              className="text-sm font-semibold text-black underline underline-offset-4 decoration-black/60 transition hover:decoration-black"
            >
              API/Docs
            </a>
          </div>
        </div>
      </section>

      {/* Switch Terminal Card */}
      <section id="switch-card" className="my-4 sm:my-6 scroll-mt-10">
        <div className="w-full rounded-[2rem] bg-[#111215] p-6 sm:p-10 md:p-12 lg:p-14 text-white shadow-2xl">
          {/* Header row */}
          <div className="flex items-center justify-between font-mono text-[11px] sm:text-xs tracking-widest text-neutral-400 uppercase">
            <span>WHATSAPP_API_URL</span>
          </div>

          {/* Endpoints */}
          <div className="my-8 sm:my-12 space-y-4 sm:space-y-6">
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <span className="font-mono text-2xl sm:text-4xl md:text-5xl lg:text-6xl font-semibold tracking-tight text-white">
                api.hooklane.com
              </span>
              <span className="rounded-full bg-white px-3 py-1 font-sans text-xs sm:text-sm font-semibold text-black">
                Sandbox
              </span>
            </div>

            <div className="flex items-center gap-2 pl-1 text-[#25D366]">
              <span className="text-xl">↓</span>
              <span className="font-serif-italic text-base sm:text-xl text-[#25D366]">
                when you are ready
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <span className="font-mono text-2xl sm:text-4xl md:text-5xl lg:text-6xl font-semibold tracking-tight text-[#00D084]">
                graph.facebook.com
              </span>
              <span className="rounded-full bg-[#00D084] px-3.5 py-1 font-sans text-xs sm:text-sm font-semibold text-black">
                Meta
              </span>
            </div>
          </div>

          {/* Footer inside card */}
          <div className="flex flex-col gap-2 border-t border-white/10 pt-5 text-xs sm:text-sm text-neutral-400 sm:flex-row sm:items-center sm:justify-between">
            <p>Same chatbot. New environment values.</p>
            <p className="font-mono">Your webhook never moves.</p>
          </div>
        </div>
      </section>

      {/* 3 Columns Features */}
      <section className="pt-12 pb-20 sm:pt-16 sm:pb-24">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10">
          <div className="border-t border-black/20 pt-6">
            <span className="font-mono text-xs font-semibold text-neutral-500">
              01
            </span>
            <h3 className="mt-3 text-xl sm:text-2xl font-bold tracking-tight text-black">
              Sandbox
            </h3>
            <p className="mt-3 text-sm sm:text-base leading-relaxed text-neutral-700">
              Simulate customers, inspect replies and replay events. No Meta
              app, no test numbers.
            </p>
          </div>

          <div className="border-t border-black/20 pt-6">
            <span className="font-mono text-xs font-semibold text-neutral-500">
              02
            </span>
            <h3 className="mt-3 text-xl sm:text-2xl font-bold tracking-tight text-black">
              Webhooks
            </h3>
            <p className="mt-3 text-sm sm:text-base leading-relaxed text-neutral-700">
              Retries, signatures and delivery logs, built in.
            </p>
          </div>

          <div className="border-t border-black/20 pt-6">
            <span className="font-mono text-xs font-semibold text-neutral-500">
              03
            </span>
            <h3 className="mt-3 text-xl sm:text-2xl font-bold tracking-tight text-black">
              Meta-compatible
            </h3>
            <p className="mt-3 text-sm sm:text-base leading-relaxed text-neutral-700">
              One messaging contract, from your first test to production.
            </p>
          </div>
        </div>
      </section>

      {/* Section 2: Call to Action (Page 2 in Design PDF) */}
      <section className="border-t border-black/15 pt-16 pb-20 sm:pt-24 sm:pb-28">
        <div className="max-w-3xl">
          <h2 className="text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-[-0.04em] leading-[1.08] text-black">
            <span>Build conversations, </span>
            <span className="font-serif-italic font-normal text-[#007A55]">
              not infrastructure.
            </span>
          </h2>

          <div className="mt-8 sm:mt-10">
            <Link
              href={user ? "#switch-card" : "/signup"}
              className="inline-block rounded-full bg-black px-8 py-3.5 text-sm font-medium text-white shadow-sm transition hover:bg-neutral-800 active:scale-95"
            >
              {user ? "Go to Dashboard" : "Create a project"}
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="flex flex-col gap-4 border-t border-black/15 py-10 text-xs sm:text-sm text-neutral-600 sm:flex-row sm:items-center sm:justify-between">
        <div>Hooklane · Build once. Test anywhere. Deploy on Meta.</div>
        <div>
          WhatsApp and Meta are trademarks of their respective owners.{" "}
          <span className="text-neutral-400">[YOUR LEGAL COPY]</span>
        </div>
      </footer>
    </div>
  );
}
