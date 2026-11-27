"use client";

import React from "react";

export default function ApiCredentialsPage() {
  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-black/10 bg-white p-8 sm:p-12 shadow-xs">
        <div className="flex items-center gap-2 mb-3">
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#00c896] text-black">
            02
          </span>
          <span className="text-xs uppercase font-mono tracking-wider text-neutral-400 font-semibold">
            Module
          </span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-black mb-3">
          API Credentials
        </h2>
        <p className="text-base text-neutral-700 font-medium">
          this page is for API Credentials
        </p>
        <p className="mt-2 text-sm text-neutral-500 max-w-xl leading-relaxed">
          Create, copy, rotate, and revoke API keys and manage access tokens for integrating Hooklane into your production stack.
        </p>
      </div>
    </div>
  );
}
