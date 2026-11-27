"use client";

import React, { useState, use, useEffect, useRef, Suspense } from "react";
import { apiRequest } from "@/lib/auth";

interface ConsolePageProps {
  params: Promise<{ projectId: string }>;
}

function ConsolePageContent({ params }: ConsolePageProps) {
  const { projectId } = use(params);

  // Derive an instance ID matching the screenshot format: e.g. hooklane_9ddabae779f0
  const instanceId = `hooklane_${projectId.replace(/-/g, "").slice(0, 12)}`;

  // ─── 01 WhatsApp Connection State ──────────────────────────────────────────
  const [connectionStatus, setConnectionStatus] = useState<"waiting" | "scanning" | "connected">("waiting");
  const [providerModalOpen, setProviderModalOpen] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState("Meta WhatsApp Cloud API");

  const handleConnectQR = () => {
    if (connectionStatus === "connected") {
      setConnectionStatus("waiting");
      return;
    }
    setConnectionStatus("scanning");
    setTimeout(() => {
      setConnectionStatus("connected");
    }, 1200);
  };

  // ─── 02 API Credentials State ─────────────────────────────────────────────
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [showToken, setShowToken] = useState(false);
  const [tokenValue, setTokenValue] = useState("hl_9ddabae779f04c1a8e2b5c7d8e9f0123");
  const [keyStatusMessage, setKeyStatusMessage] = useState<string | null>(null);

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleCreateKey = () => {
    const randomHex = Math.random().toString(36).substring(2, 12) + Math.random().toString(36).substring(2, 12);
    setTokenValue(`hl_${randomHex}`);
    setKeyStatusMessage("New key created successfully!");
    setTimeout(() => setKeyStatusMessage(null), 2500);
  };

  const handleRotateKey = () => {
    const randomHex = Math.random().toString(36).substring(2, 12) + Math.random().toString(36).substring(2, 12);
    setTokenValue(`hl_${randomHex}`);
    setKeyStatusMessage("Key rotated! Previous key invalidated.");
    setTimeout(() => setKeyStatusMessage(null), 2500);
  };

  const handleRevokeKey = () => {
    setTokenValue("hl_revoked");
    setKeyStatusMessage("Key revoked. Generate a new key to resume.");
    setTimeout(() => setKeyStatusMessage(null), 2500);
  };

  // ─── 03 Messaging Sandbox State ────────────────────────────────────────────
  const [messages, setMessages] = useState<Array<{ id: number; from: "customer" | "bot"; text: string }>>([
    { id: 1, from: "customer", text: "Hi, where is my order?" },
    { id: 2, from: "bot", text: "Checking that for you now." },
  ]);
  const [inputMessage, setInputMessage] = useState("");
  const [botTyping, setBotTyping] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, botTyping]);

  const handleSendMessage = () => {
    if (!inputMessage.trim()) return;
    const userText = inputMessage.trim();
    const newMsg = { id: Date.now(), from: "customer" as const, text: userText };
    setMessages((prev) => [...prev, newMsg]);
    setInputMessage("");
    setBotTyping(true);

    setTimeout(() => {
      setBotTyping(false);
      let reply = "Your request was processed by Hooklane sandbox in 38ms.";
      if (userText.toLowerCase().includes("order")) {
        reply = "Order #HL-99214 has shipped via FedEx. Tracking active.";
      } else if (userText.toLowerCase().includes("hi") || userText.toLowerCase().includes("hello")) {
        reply = "Hello! WhatsApp webhook simulation is running.";
      } else if (userText.toLowerCase().includes("meta")) {
        reply = "Meta WhatsApp Cloud API payload verified.";
      }
      setMessages((prev) => [
        ...prev,
        { id: Date.now() + 1, from: "bot" as const, text: reply },
      ]);
    }, 600);
  };

  // ─── 04 API Playground State ──────────────────────────────────────────────
  const [runningRequest, setRunningRequest] = useState(false);
  const [responseStats, setResponseStats] = useState("200 OK · 42ms");
  const [playgroundOutput, setPlaygroundOutput] = useState(
`{\n  "messages": [\n    { "id": "wamid.demo_001" }\n  ]\n}`
  );

  const handleRunRequest = () => {
    setRunningRequest(true);
    const start = Date.now();
    setTimeout(() => {
      const latency = Date.now() - start + 18;
      const randomWamid = `wamid.demo_${Math.floor(Math.random() * 900 + 100)}`;
      setResponseStats(`200 OK · ${latency}ms`);
      setPlaygroundOutput(
`{\n  "messages": [\n    { "id": "${randomWamid}" }\n  ]\n}`
      );
      setRunningRequest(false);
    }, 380);
  };

  const curlSnippet = `curl -X POST https://api.hooklane.dev/v1/${instanceId}/messages \\
  -H "Authorization: Bearer ${tokenValue}" \\
  -H "Content-Type: application/json" \\
  -d '{"messages":[{"id":"wamid.demo_001"}]}'`;

  return (
    <div className="min-h-full bg-[#F5F2EB] text-[#111111] px-6 sm:px-10 md:px-14 lg:px-16 py-8 sm:py-10 selection:bg-[#007A55] selection:text-white">
      {/* ── Page Title Matching Screenshot ──────────────────────────────────── */}
      <div className="mb-10 sm:mb-14">
        <h1 className="text-5xl sm:text-6xl md:text-7xl font-extrabold tracking-[-0.03em] text-black">
          <span>WhatsApp </span>
          <span className="font-serif-italic font-normal text-[#007A55] ml-1 sm:ml-2">
            Console
          </span>
        </h1>
      </div>

      {/* ── Top Half: 2 Columns ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 sm:gap-14 lg:gap-20">
        {/* Quadrant 1: WhatsApp Connection */}
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-black">
            WhatsApp Connection
          </h2>
          <p className="mt-1.5 text-sm text-neutral-600 leading-relaxed max-w-sm">
            Connect your account using QR code or configure the supported provider.
          </p>

          <div className="mt-7 flex items-start gap-6 sm:gap-8">
            {/* QR Code Container */}
            <div className="relative flex items-center justify-center w-28 h-28 sm:w-32 sm:h-32 bg-white rounded-lg p-2 shadow-xs shrink-0 border border-black/10">
              {connectionStatus === "scanning" && (
                <div className="absolute inset-0 bg-white/90 rounded-lg flex flex-col items-center justify-center gap-1.5 z-10">
                  <div className="h-5 w-5 rounded-full border-2 border-[#007A55] border-t-transparent animate-spin" />
                  <span className="text-[10px] font-bold text-black">Pairing...</span>
                </div>
              )}
              {connectionStatus === "connected" ? (
                <div className="flex flex-col items-center justify-center text-center p-1 text-black">
                  <div className="h-8 w-8 rounded-full bg-emerald-100 text-[#007A55] flex items-center justify-center mb-1">
                    <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <span className="text-xs font-bold text-black">Paired</span>
                  <span className="text-[10px] text-neutral-500 font-mono">+1 555-0199</span>
                </div>
              ) : (
                <svg viewBox="0 0 100 100" className="w-full h-full text-black" fill="currentColor">
                  {/* Top-left position marker */}
                  <rect x="4" y="4" width="30" height="30" rx="2" />
                  <rect x="9" y="9" width="20" height="20" fill="white" rx="1" />
                  <rect x="13" y="13" width="12" height="12" rx="1" />

                  {/* Top-right position marker */}
                  <rect x="66" y="4" width="30" height="30" rx="2" />
                  <rect x="71" y="9" width="20" height="20" fill="white" rx="1" />
                  <rect x="75" y="13" width="12" height="12" rx="1" />

                  {/* Bottom-left position marker */}
                  <rect x="4" y="66" width="30" height="30" rx="2" />
                  <rect x="9" y="71" width="20" height="20" fill="white" rx="1" />
                  <rect x="13" y="75" width="12" height="12" rx="1" />

                  {/* QR pattern cells */}
                  <rect x="40" y="6" width="7" height="7" />
                  <rect x="52" y="6" width="7" height="7" />
                  <rect x="40" y="18" width="7" height="7" />
                  <rect x="52" y="26" width="7" height="7" />
                  <rect x="40" y="40" width="7" height="7" />
                  <rect x="52" y="40" width="7" height="7" />
                  <rect x="66" y="40" width="7" height="7" />
                  <rect x="78" y="40" width="7" height="7" />
                  <rect x="40" y="52" width="7" height="7" />
                  <rect x="66" y="52" width="7" height="7" />
                  <rect x="78" y="52" width="7" height="7" />
                  <rect x="40" y="66" width="7" height="7" />
                  <rect x="52" y="66" width="7" height="7" />
                  <rect x="66" y="66" width="7" height="7" />
                  <rect x="78" y="78" width="7" height="7" />
                  <rect x="52" y="78" width="7" height="7" />
                  <rect x="40" y="78" width="7" height="7" />
                </svg>
              )}
            </div>

            {/* Actions & Status */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-medium">
                <span className={`inline-block w-2.5 h-2.5 rounded-full ${
                  connectionStatus === "connected" ? "bg-emerald-600" : "bg-amber-500"
                }`} />
                <span className={connectionStatus === "connected" ? "text-emerald-700" : "text-amber-700"}>
                  {connectionStatus === "connected"
                    ? "Connected (+1 555-0199)"
                    : connectionStatus === "scanning"
                    ? "Scanning..."
                    : "Waiting for scan"}
                </span>
              </div>

              <button
                onClick={handleConnectQR}
                className="rounded-full bg-black hover:bg-neutral-800 text-white font-semibold text-xs sm:text-sm px-6 py-2.5 transition active:scale-95 shadow-xs text-center"
              >
                {connectionStatus === "connected" ? "Disconnect" : "Connect with QR"}
              </button>

              <button
                onClick={() => setProviderModalOpen(true)}
                className="text-left text-xs sm:text-sm font-medium text-black hover:text-neutral-700 underline underline-offset-4 transition"
              >
                Configure provider
              </button>
            </div>
          </div>
        </div>

        {/* Quadrant 2: API Credentials */}
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-black">
            API Credentials
          </h2>
          <p className="mt-1.5 text-sm text-neutral-600 leading-relaxed max-w-sm">
            Create, copy, rotate and revoke API keys.
          </p>

          <div className="mt-6 space-y-4">
            {/* Phone Number ID */}
            <div className="border-b border-black/15 pb-2.5">
              <span className="block font-mono text-[11px] uppercase tracking-wider text-neutral-500 font-semibold mb-1">
                PHONE NUMBER ID
              </span>
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-sm text-black">
                  {instanceId}
                </span>
                <button
                  onClick={() => copyToClipboard(instanceId, "phoneId")}
                  className="font-semibold text-xs sm:text-sm text-black hover:text-neutral-600 underline underline-offset-2 transition"
                >
                  {copiedField === "phoneId" ? "Copied!" : "Copy"}
                </button>
              </div>
            </div>

            {/* Access Token */}
            <div className="border-b border-black/15 pb-2.5">
              <span className="block font-mono text-[11px] uppercase tracking-wider text-neutral-500 font-semibold mb-1">
                ACCESS TOKEN
              </span>
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-sm text-black truncate">
                  {showToken ? tokenValue : "hl_••••••••••••••••••••••••"}
                </span>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    onClick={() => setShowToken(!showToken)}
                    className="text-xs sm:text-sm font-medium text-neutral-600 hover:text-black transition"
                  >
                    {showToken ? "Hide" : "Show"}
                  </button>
                  <button
                    onClick={() => copyToClipboard(tokenValue, "token")}
                    className="font-semibold text-xs sm:text-sm text-black hover:text-neutral-600 underline underline-offset-2 transition"
                  >
                    {copiedField === "token" ? "Copied!" : "Copy"}
                  </button>
                </div>
              </div>
            </div>

            {/* Notification message feedback */}
            {keyStatusMessage && (
              <p className="text-xs text-[#007A55] font-semibold py-1">
                {keyStatusMessage}
              </p>
            )}

            {/* Buttons Row */}
            <div className="pt-2 flex items-center gap-4">
              <button
                onClick={handleCreateKey}
                className="rounded-full bg-black hover:bg-neutral-800 text-white font-semibold text-xs sm:text-sm px-6 py-2.5 transition active:scale-95 shadow-xs"
              >
                Create key
              </button>
              <button
                onClick={handleRotateKey}
                className="text-xs sm:text-sm font-semibold text-black hover:text-neutral-700 underline underline-offset-4 transition"
              >
                Rotate
              </button>
              <button
                onClick={handleRevokeKey}
                className="text-xs sm:text-sm font-semibold text-red-600 hover:text-red-700 underline underline-offset-4 transition"
              >
                Revoke
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Solid Horizontal Divider Line Across ────────────────────────────── */}
      <hr className="border-t-2 border-black my-10 sm:my-14" />

      {/* ── Bottom Half: 2 Columns with Vertical Divider Line ───────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-0">
        {/* Quadrant 3: Messaging Sandbox (Left side of vertical divider) */}
        <div className="lg:pr-12 xl:pr-16 flex flex-col justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-black">
              Messaging Sandbox
            </h2>
            <p className="mt-1.5 text-sm text-neutral-600 leading-relaxed max-w-sm mb-8">
              Send test messages and test your integration.
            </p>

            {/* Editorial Chat Area Matching Screenshot */}
            <div className="space-y-6">
              {messages.map((msg) => (
                <div key={msg.id} className={msg.from === "bot" ? "text-right" : "text-left"}>
                  <span className="block font-mono text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1">
                    {msg.from === "customer" ? "CUSTOMER" : "YOUR BOT"}
                  </span>
                  <div
                    className={
                      msg.from === "customer"
                        ? "font-serif-normal text-2xl sm:text-3xl text-black leading-snug"
                        : "font-serif-italic text-2xl sm:text-3xl text-[#007A55] leading-snug"
                    }
                  >
                    {msg.text}
                  </div>
                </div>
              ))}

              {botTyping && (
                <div className="text-right">
                  <span className="block font-mono text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1">
                    YOUR BOT
                  </span>
                  <div className="font-serif-italic text-xl text-[#007A55] animate-pulse">
                    Typing...
                  </div>
                </div>
              )}
              <div ref={chatBottomRef} />
            </div>
          </div>

          {/* Interactive Test Input Bar */}
          <div className="mt-8 pt-4 border-t border-black/10 flex items-center gap-3">
            <input
              type="text"
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSendMessage()}
              placeholder="Type a test message..."
              className="flex-1 bg-white border border-black/15 rounded-full px-4 py-2 text-xs sm:text-sm text-black placeholder-neutral-400 outline-none focus:border-black transition"
            />
            <button
              onClick={handleSendMessage}
              disabled={!inputMessage.trim()}
              className="rounded-full bg-black hover:bg-neutral-800 disabled:opacity-40 text-white font-semibold text-xs px-5 py-2 transition"
            >
              Send
            </button>
          </div>
        </div>

        {/* Quadrant 4: API Playground (Right side with solid border-l-2) */}
        <div className="lg:border-l-2 lg:border-black lg:pl-12 xl:pl-16 flex flex-col justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-black">
              API Playground
            </h2>
            <p className="mt-1.5 text-sm text-neutral-600 leading-relaxed max-w-sm mb-6">
              Execute API requests and inspect responses.
            </p>

            {/* Endpoint Bar Matching Screenshot */}
            <div className="border-b border-black/15 pb-2 mb-4 flex items-center justify-between gap-4">
              <span className="font-mono text-xs sm:text-sm font-semibold text-neutral-900 truncate">
                POST /v1/{instanceId}/messages
              </span>
              <span className="font-mono text-xs sm:text-sm font-semibold text-[#007A55] shrink-0">
                {responseStats}
              </span>
            </div>

            {/* JSON Output Viewer */}
            <div className="font-mono text-xs sm:text-sm text-neutral-800 leading-relaxed whitespace-pre font-medium overflow-x-auto py-2">
              {playgroundOutput}
            </div>
          </div>

          {/* Action Buttons Matching Screenshot */}
          <div className="mt-8 pt-4 flex items-center gap-4">
            <button
              onClick={handleRunRequest}
              disabled={runningRequest}
              className="rounded-full bg-black hover:bg-neutral-800 disabled:opacity-50 text-white font-semibold text-xs sm:text-sm px-6 py-2.5 transition active:scale-95 shadow-xs"
            >
              {runningRequest ? "Running..." : "Run request"}
            </button>
            <button
              onClick={() => copyToClipboard(curlSnippet, "curl")}
              className="text-xs sm:text-sm font-semibold text-black hover:text-neutral-700 underline underline-offset-4 transition"
            >
              {copiedField === "curl" ? "Copied!" : "Copy as cURL"}
            </button>
          </div>
        </div>
      </div>

      {/* Provider Configuration Modal */}
      {providerModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          onClick={() => setProviderModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-[#F5F2EB] text-black p-6 sm:p-7 border border-black/15 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-black/10">
              <h3 className="text-lg font-bold">Configure WhatsApp Provider</h3>
              <button
                onClick={() => setProviderModalOpen(false)}
                className="text-neutral-400 hover:text-black p-1"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-neutral-600 leading-relaxed">
              Select which WhatsApp gateway runtime this project should route through:
            </p>

            <div className="space-y-2">
              {[
                "Meta WhatsApp Cloud API (Official)",
                "Hooklane Unified Sandbox (Simulated)",
                "Self-Hosted Baileys / MD Gateway",
              ].map((provider) => (
                <button
                  key={provider}
                  onClick={() => setSelectedProvider(provider)}
                  className={`w-full text-left p-3.5 rounded-2xl border text-xs font-semibold transition ${
                    selectedProvider === provider
                      ? "border-black bg-black text-white"
                      : "border-black/10 bg-white text-neutral-700 hover:bg-black/5"
                  }`}
                >
                  {provider}
                </button>
              ))}
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                onClick={() => setProviderModalOpen(false)}
                className="rounded-full bg-black px-6 py-2.5 text-xs font-bold text-white hover:bg-neutral-800 transition"
              >
                Save configuration
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ConsolePage(props: ConsolePageProps) {
  return (
    <Suspense fallback={<div className="p-8 text-neutral-500 text-sm">Loading console...</div>}>
      <ConsolePageContent {...props} />
    </Suspense>
  );
}
