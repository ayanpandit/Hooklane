"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import { apiRequest } from "@/lib/auth";

interface CredentialItem {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  status: "ACTIVE" | "REVOKED";
  expiresAt: string | null;
  lastUsedAt: string | null;
  usageCount: number;
  createdAt: string;
  revokedAt: string | null;
}

export default function ApiCredentialsPage() {
  const { projectId } = useParams<{ projectId: string }>();

  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [externalPhoneId, setExternalPhoneId] = useState<string | null>(null);
  const [credentials, setCredentials] = useState<CredentialItem[]>([]);
  const [availableScopes, setAvailableScopes] = useState<string[]>([
    "messages:send",
    "messages:read",
    "media:read",
    "media:write",
    "webhooks:manage",
  ]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [name, setName] = useState("Default Chatbot Key");
  const [selectedScopes, setSelectedScopes] = useState<string[]>([
    "messages:send",
    "messages:read",
    "media:read",
    "media:write",
  ]);
  const [expiresInDays, setExpiresInDays] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadCredentials = useCallback(async () => {
    const res = await apiRequest<{
      phoneNumberId: string;
      externalPhoneNumberId: string | null;
      availableScopes: string[];
      credentials: CredentialItem[];
    }>(`/api/projects/${projectId}/credentials`);

    if (res.success && res.data) {
      setPhoneNumberId(res.data.phoneNumberId);
      setExternalPhoneId(res.data.externalPhoneNumberId);
      if (res.data.availableScopes?.length) setAvailableScopes(res.data.availableScopes);
      setCredentials(res.data.credentials);
    } else if (res.error) {
      setError(res.error);
    }
    setLoading(false);
  }, [projectId]);

  useEffect(() => {
    let active = true;
    apiRequest<{
      phoneNumberId: string;
      externalPhoneNumberId: string | null;
      availableScopes: string[];
      credentials: CredentialItem[];
    }>(`/api/projects/${projectId}/credentials`).then((res) => {
      if (!active) return;
      if (res.success && res.data) {
        setPhoneNumberId(res.data.phoneNumberId);
        setExternalPhoneId(res.data.externalPhoneNumberId);
        if (res.data.availableScopes?.length) setAvailableScopes(res.data.availableScopes);
        setCredentials(res.data.credentials);
      } else if (res.error) {
        setError(res.error);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [projectId]);

  const copyText = (id: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const toggleScope = (scope: string) => {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setRevealedKey(null);

    const res = await apiRequest<{ credential: CredentialItem; apiKey: string }>(
      `/api/projects/${projectId}/credentials`,
      {
        method: "POST",
        body: JSON.stringify({
          name,
          scopes: selectedScopes,
          ...(expiresInDays ? { expiresInDays: Number(expiresInDays) } : {}),
        }),
      }
    );

    setSubmitting(false);
    if (res.success && res.data) {
      setRevealedKey(res.data.apiKey);
      setCredentials((prev) => [res.data!.credential, ...prev]);
      setName("");
      setExpiresInDays("");
    } else {
      setError(res.error || "Failed creating API credential.");
    }
  };

  const handleRotate = async (credentialId: string) => {
    setError("");
    setRevealedKey(null);
    const res = await apiRequest<{ credential: CredentialItem; apiKey: string }>(
      `/api/projects/${projectId}/credentials/${credentialId}/rotate`,
      { method: "POST" }
    );
    if (res.success && res.data) {
      setRevealedKey(res.data.apiKey);
      await loadCredentials();
    } else {
      setError(res.error || "Failed rotating credential.");
    }
  };

  const handleRevoke = async (credentialId: string) => {
    setError("");
    const res = await apiRequest(
      `/api/projects/${projectId}/credentials/${credentialId}/revoke`,
      { method: "POST" }
    );
    if (res.success) {
      await loadCredentials();
    } else {
      setError(res.error || "Failed revoking credential.");
    }
  };

  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-700">
          {error}
        </div>
      )}

      {/* One-time revealed key alert */}
      {revealedKey && (
        <div className="rounded-3xl bg-[#111215] text-white p-6 shadow-xl border border-[#00c896]/40 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-[#00c896] font-bold">
              New API Key Created — Copy Now
            </span>
            <button
              onClick={() => setRevealedKey(null)}
              className="text-xs text-neutral-400 hover:text-white"
            >
              Dismiss
            </button>
          </div>
          <p className="text-xs text-neutral-300">
            For security, Hooklane stores only a SHA-256 hash of your API key. You will not be able to view this secret again.
          </p>
          <div className="flex items-center gap-3 rounded-2xl bg-black/60 border border-white/15 px-4 py-3">
            <code className="text-xs sm:text-sm font-mono text-[#00c896] break-all flex-1">
              {revealedKey}
            </code>
            <button
              onClick={() => copyText("revealed", revealedKey)}
              className="rounded-full bg-[#00c896] px-4 py-1.5 text-xs font-bold text-black shrink-0"
            >
              {copiedId === "revealed" ? "Copied!" : "Copy Key"}
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Chatbot Drop-In Config & Create Key */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-3xl border border-black/10 bg-[#111215] text-white p-6 sm:p-7 space-y-4">
            <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">
              CHATBOT DROP-IN CONFIGURATION
            </span>

            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
                <div className="min-w-0">
                  <span className="text-[10px] font-mono text-neutral-400 block">PHONE_NUMBER_ID</span>
                  <span className="text-xs font-mono text-white font-semibold">{phoneNumberId || "…"}</span>
                </div>
                <button
                  onClick={() => copyText("pid", phoneNumberId)}
                  className="rounded-full border border-white/15 px-3 py-1 text-[11px] font-semibold hover:bg-white/10"
                >
                  {copiedId === "pid" ? "Copied" : "Copy"}
                </button>
              </div>

              {externalPhoneId && (
                <div className="flex items-center justify-between rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono text-neutral-400 block">META PHONE ID ALIAS</span>
                    <span className="text-xs font-mono text-[#00c896] font-semibold">{externalPhoneId}</span>
                  </div>
                  <button
                    onClick={() => copyText("epid", externalPhoneId)}
                    className="rounded-full border border-white/15 px-3 py-1 text-[11px] font-semibold hover:bg-white/10"
                  >
                    {copiedId === "epid" ? "Copied" : "Copy"}
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
                <div className="min-w-0">
                  <span className="text-[10px] font-mono text-neutral-400 block">MESSAGES ENDPOINT</span>
                  <span className="text-xs font-mono text-neutral-200 truncate block">
                    {`POST ${origin}/v1/${phoneNumberId}/messages`}
                  </span>
                </div>
                <button
                  onClick={() => copyText("ep", `${origin}/v1/${phoneNumberId}/messages`)}
                  className="rounded-full border border-white/15 px-3 py-1 text-[11px] font-semibold hover:bg-white/10 shrink-0 ml-2"
                >
                  {copiedId === "ep" ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleCreate}
            className="rounded-3xl border border-black/10 bg-white p-6 sm:p-7 shadow-xs space-y-4"
          >
            <h3 className="text-base font-bold text-black">Create Project API Key</h3>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Key Label
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Support Bot Production"
                className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-xs text-black outline-none focus:border-black"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Permission Scopes
              </label>
              <div className="flex flex-wrap gap-2">
                {availableScopes.map((scope) => {
                  const active = selectedScopes.includes(scope);
                  return (
                    <button
                      type="button"
                      key={scope}
                      onClick={() => toggleScope(scope)}
                      className={`px-3 py-1 rounded-full text-[11px] font-mono font-semibold border transition ${
                        active
                          ? "bg-black text-white border-black"
                          : "bg-[#FAF8F3] text-neutral-600 border-black/10 hover:border-black/30"
                      }`}
                    >
                      {scope}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Expiration (Days, optional)
              </label>
              <input
                type="number"
                min={1}
                max={3650}
                value={expiresInDays}
                onChange={(e) => setExpiresInDays(e.target.value)}
                placeholder="Leave blank for non-expiring"
                className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-xs outline-none focus:border-black"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !name.trim() || selectedScopes.length === 0}
              className="w-full rounded-full bg-black py-3 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 transition"
            >
              {submitting ? "Generating Key…" : "Create Key"}
            </button>
          </form>
        </div>

        {/* Right: Existing Keys List */}
        <div className="lg:col-span-7 rounded-3xl border border-black/10 bg-white p-6 sm:p-7 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-black/10 pb-4">
            <div>
              <h3 className="text-lg font-bold text-black">Project Credentials</h3>
              <p className="text-xs text-neutral-500">
                Strictly isolated to this project and validated via SHA-256 hash.
              </p>
            </div>
            <span className="text-xs font-mono text-neutral-500">
              {credentials.filter((c) => c.status === "ACTIVE").length} active
            </span>
          </div>

          {loading ? (
            <p className="text-xs text-neutral-500 py-8 text-center">Loading credentials…</p>
          ) : credentials.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-semibold text-neutral-800">No API keys created yet</p>
              <p className="text-xs text-neutral-500">
                Create a credential on the left to start sending messages via `/v1/{phoneNumberId}/messages`.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {credentials.map((cred) => (
                <div
                  key={cred.id}
                  className="rounded-2xl border border-black/10 bg-[#FAF8F3] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-black">{cred.name}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                            cred.status === "ACTIVE"
                              ? "bg-emerald-100 text-[#007A55]"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {cred.status}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-neutral-600 mt-0.5">
                        {cred.keyPrefix}••••••••••••••••••••••••
                      </p>
                    </div>

                    {cred.status === "ACTIVE" && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleRotate(cred.id)}
                          className="rounded-full border border-black/15 bg-white px-3.5 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 transition"
                        >
                          Rotate
                        </button>
                        <button
                          onClick={() => handleRevoke(cred.id)}
                          className="rounded-full border border-red-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 transition"
                        >
                          Revoke
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500 border-t border-black/5 pt-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {cred.scopes.map((s) => (
                        <span key={s} className="px-2 py-0.5 rounded bg-black/5 font-mono text-[10px]">
                          {s}
                        </span>
                      ))}
                    </div>
                    <div className="font-mono text-[10px] text-neutral-500">
                      Uses: {cred.usageCount} ·{" "}
                      {cred.lastUsedAt
                        ? `Last used ${new Date(cred.lastUsedAt).toLocaleString()}`
                        : "Never used"}
                      {cred.expiresAt ? ` · Exp ${new Date(cred.expiresAt).toLocaleDateString()}` : ""}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
