"use client";

import React from "react";

export default function WhatsAppConnectionPage() {
  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-black/10 bg-white p-8 sm:p-12 shadow-xs">
        <div className="flex items-center gap-2 mb-3">
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#00c896] text-black">
            01
          </span>
          <span className="text-xs uppercase font-mono tracking-wider text-neutral-400 font-semibold">
            Module
          </span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-black mb-3">
          WhatsApp Connection
        </h2>
        <p className="text-base text-neutral-700 font-medium">
          this page is for WhatsApp Connection
        </p>
        <p className="mt-2 text-sm text-neutral-500 max-w-xl leading-relaxed">
          Connect your account using QR code or configure supported gateway providers (Meta Cloud API, Baileys, and custom webhooks).
        </p>
      </div>
    </div>
  );
}
