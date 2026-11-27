"use client";

import React from "react";
import Link from "next/link";

interface AuthSplitLayoutProps {
  children: React.ReactNode;
  titlePart1: string;
  titlePart2: string;
  subtitle: string;
}

export default function AuthSplitLayout({
  children,
  titlePart1,
  titlePart2,
  subtitle,
}: AuthSplitLayoutProps) {
  return (
    <div className="min-h-screen w-full bg-[#F5F2EB] text-[#111111] flex items-center justify-center p-4 sm:p-6 md:p-10 lg:p-12 selection:bg-[#007A55] selection:text-white">
      <div className="w-full max-w-7xl mx-auto flex flex-col lg:flex-row items-stretch justify-between gap-8 lg:gap-14">
        {/* Left column: Branded Form Container */}
        <div className="w-full lg:w-1/2 flex flex-col justify-between py-2 sm:py-4 px-2 sm:px-6">
          {/* Top Brand Logo */}
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5 transition hover:opacity-85">
              <img
                src="/logo.png"
                alt="Hooklane Logo"
                className="h-7 w-7 sm:h-8 sm:w-8 rounded-full object-contain"
              />
              <span className="text-lg font-bold tracking-tight text-black">
                Hooklane
              </span>
            </Link>

            {/* Heading matching the hero typography */}
            <div className="mt-8 sm:mt-12">
              <h1 className="text-5xl sm:text-6xl md:text-7xl font-extrabold tracking-[-0.04em] leading-[1.05] text-black">
                <span>{titlePart1}</span>
                <span className="block font-serif-italic font-normal text-[#007A55] tracking-normal py-0.5">
                  {titlePart2}
                </span>
              </h1>
              <p className="mt-3 text-sm sm:text-base text-neutral-600 leading-relaxed max-w-md">
                {subtitle}
              </p>
            </div>
          </div>

          {/* Form Content */}
          <div className="my-6 sm:my-8 max-w-md w-full">
            {children}
          </div>

          {/* Footer Notice */}
          <div className="text-[11px] text-neutral-400 max-w-md leading-relaxed">
            By continuing you agree to the{" "}
            <span className="underline cursor-pointer hover:text-black">Terms of Service</span> and{" "}
            <span className="underline cursor-pointer hover:text-black">Privacy Policy</span>.
          </div>
        </div>

        {/* Right column: Dark Branded Terminal Card (from screenshot) */}
        <div className="hidden lg:flex w-full lg:w-1/2 rounded-[32px] bg-[#0E0E0E] text-white p-10 sm:p-12 flex-col justify-between min-h-[580px] shadow-2xl relative overflow-hidden border border-white/5">
          {/* Top meta tags */}
          <div className="flex items-center justify-between font-mono text-[11px] tracking-widest text-white/40 uppercase">
            <span>WHATSAPP_API_URL</span>
            <span>ONE LINE. TWO WORLDS.</span>
          </div>

          {/* Center Endpoints Showcase */}
          <div className="my-auto py-8 space-y-5 sm:space-y-6">
            <div>
              <div className="font-mono text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-white">
                api.hooklane.com
              </div>
              <span className="inline-block mt-2 rounded-full bg-white px-3 py-0.5 text-xs font-semibold text-black">
                Sandbox
              </span>
            </div>

            <div className="flex items-center gap-2 pl-1">
              <span className="text-xl text-[#00c896]">↓</span>
              <span className="font-serif-italic text-lg sm:text-xl text-[#00c896]">
                when you are ready
              </span>
            </div>

            <div>
              <div className="font-mono text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-[#00c896]">
                graph.facebook.com
              </div>
              <span className="inline-block mt-2 rounded-full bg-[#00c896] px-3.5 py-0.5 text-xs font-semibold text-black">
                Meta
              </span>
            </div>
          </div>

          {/* Bottom Card Footer */}
          <div className="flex items-center justify-between border-t border-white/10 pt-5 text-xs text-white/60">
            <span>Build once. Test anywhere. Deploy on Meta.</span>
            <span className="font-mono text-white/40">Your webhook never moves.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
