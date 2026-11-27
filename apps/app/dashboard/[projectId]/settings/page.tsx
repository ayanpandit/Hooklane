"use client";

import React from "react";

export default function SettingsPage() {
  return (
    <div className="px-5 sm:px-8 md:px-12 py-8 max-w-7xl mx-auto space-y-6">
      <div className="pb-6 border-b border-black/10">
        <div className="font-mono text-xs uppercase tracking-widest text-neutral-400 font-semibold mb-2">
          HOOKLANE / SETTINGS
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-black">
          Settings
        </h1>
      </div>

      <div className="rounded-3xl border border-black/10 bg-white p-8 sm:p-12 shadow-sm text-center">
        <p className="text-base text-neutral-600 font-medium">
          this is setting page
        </p>
      </div>
    </div>
  );
}
