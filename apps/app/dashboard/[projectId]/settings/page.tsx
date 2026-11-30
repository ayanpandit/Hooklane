"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiRequest } from "@/lib/auth";

interface PolicyState {
  rateLimitPerMinute: number;
  dailyMessageQuota: number;
  duplicateWindowSeconds: number;
  enforceOptOut: boolean;
  circuitBreakerThreshold: number;
  circuitBreakerOpenUntil: string | null;
  consecutiveFailures: number;
  paused: boolean;
  allowedRecipients: string[];
  blockedRecipients: string[];
}

interface UsageStats {
  todayOutboundCount: number;
  totalMessagesCount: number;
  dailyQuotaRemaining: number;
}

interface ContactRow {
  id: string;
  waId: string;
  profileName: string | null;
  optedOut: boolean;
  lastInboundAt: string | null;
  lastOutboundAt: string | null;
}

export default function SettingsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const router = useRouter();

  const [projectName, setProjectName] = useState("");
  const [policy, setPolicy] = useState<PolicyState | null>(null);
  const [usage, setUsage] = useState<UsageStats | null>(null);
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [allowedText, setAllowedText] = useState("");
  const [blockedText, setBlockedText] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    const [projRes, polRes, contactsRes] = await Promise.all([
      apiRequest<{ project: { id: string; name: string } }>(`/api/projects/${projectId}`),
      apiRequest<{ policy: PolicyState; usage: UsageStats }>(`/api/projects/${projectId}/policy`),
      apiRequest<{ contacts: ContactRow[] }>(`/api/projects/${projectId}/contacts`),
    ]);

    if (projRes.success && projRes.data?.project) {
      setProjectName(projRes.data.project.name);
    }
    if (polRes.success && polRes.data) {
      setPolicy(polRes.data.policy);
      setUsage(polRes.data.usage);
      setAllowedText(polRes.data.policy.allowedRecipients.join(", "));
      setBlockedText(polRes.data.policy.blockedRecipients.join(", "));
    }
    if (contactsRes.success && contactsRes.data?.contacts) {
      setContacts(contactsRes.data.contacts);
    }
    setLoading(false);
  }, [projectId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<{ project: { id: string; name: string } }>(`/api/projects/${projectId}`),
      apiRequest<{ policy: PolicyState; usage: UsageStats }>(`/api/projects/${projectId}/policy`),
      apiRequest<{ contacts: ContactRow[] }>(`/api/projects/${projectId}/contacts`),
    ]).then(([projRes, polRes, contactsRes]) => {
      if (!active) return;
      if (projRes.success && projRes.data?.project) {
        setProjectName(projRes.data.project.name);
      }
      if (polRes.success && polRes.data) {
        setPolicy(polRes.data.policy);
        setUsage(polRes.data.usage);
        setAllowedText(polRes.data.policy.allowedRecipients.join(", "));
        setBlockedText(polRes.data.policy.blockedRecipients.join(", "));
      }
      if (contactsRes.success && contactsRes.data?.contacts) {
        setContacts(contactsRes.data.contacts);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [projectId]);

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice("");
    setError("");
    const res = await apiRequest(`/api/projects/${projectId}`, {
      method: "PATCH",
      body: JSON.stringify({ name: projectName }),
    });
    setSaving(false);
    if (res.success) setNotice("Project name updated.");
    else setError(res.error || "Failed updating project name.");
  };

  const handleSavePolicy = async (e: React.FormEvent, extra?: Record<string, unknown>) => {
    e.preventDefault();
    if (!policy) return;
    setSaving(true);
    setNotice("");
    setError("");

    const splitNums = (val: string) =>
      val
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);

    const res = await apiRequest<{ policy: PolicyState }>(`/api/projects/${projectId}/policy`, {
      method: "PUT",
      body: JSON.stringify({
        rateLimitPerMinute: Number(policy.rateLimitPerMinute),
        dailyMessageQuota: Number(policy.dailyMessageQuota),
        duplicateWindowSeconds: Number(policy.duplicateWindowSeconds),
        circuitBreakerThreshold: Number(policy.circuitBreakerThreshold),
        enforceOptOut: policy.enforceOptOut,
        paused: policy.paused,
        allowedRecipients: splitNums(allowedText),
        blockedRecipients: splitNums(blockedText),
        ...extra,
      }),
    });

    setSaving(false);
    if (res.success && res.data?.policy) {
      setPolicy(res.data.policy);
      setNotice("Messaging policy & safeguards saved.");
      await loadAll();
    } else {
      setError(res.error || "Failed updating policy.");
    }
  };

  const toggleContactOptOut = async (contact: ContactRow) => {
    const res = await apiRequest(`/api/projects/${projectId}/contacts/${contact.id}`, {
      method: "PATCH",
      body: JSON.stringify({ optedOut: !contact.optedOut }),
    });
    if (res.success) await loadAll();
  };

  const handleDeleteProject = async () => {
    setDeleting(true);
    const res = await apiRequest(`/api/projects/${projectId}`, { method: "DELETE" });
    if (res.success) {
      router.replace("/projects");
    } else {
      setDeleting(false);
      setError(res.error || "Failed deleting project.");
    }
  };

  if (loading) {
    return (
      <div className="px-5 sm:px-8 md:px-12 py-10 max-w-6xl mx-auto text-sm text-neutral-500">
        Loading project settings & policy configuration…
      </div>
    );
  }

  const circuitOpen =
    policy?.circuitBreakerOpenUntil && new Date(policy.circuitBreakerOpenUntil) > new Date();

  return (
    <div className="px-5 sm:px-8 md:px-12 py-8 max-w-6xl mx-auto space-y-6">
      <div className="pb-6 border-b border-black/10">
        <div className="font-mono text-xs uppercase tracking-widest text-neutral-400 font-semibold mb-2">
          HOOKLANE / PROJECT SETTINGS & POLICY ENGINE
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-black">
          Settings
        </h1>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {/* Usage & Circuit Breaker Overview */}
      {usage && policy && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-black/10 bg-white p-5">
            <span className="font-mono text-[10px] uppercase text-neutral-400 block">TODAY OUTBOUND</span>
            <span className="text-2xl font-extrabold text-black mt-1 block">
              {usage.todayOutboundCount} / {policy.dailyMessageQuota}
            </span>
          </div>
          <div className="rounded-2xl border border-black/10 bg-white p-5">
            <span className="font-mono text-[10px] uppercase text-neutral-400 block">TOTAL MESSAGES</span>
            <span className="text-2xl font-extrabold text-black mt-1 block">
              {usage.totalMessagesCount}
            </span>
          </div>
          <div className="rounded-2xl border border-black/10 bg-white p-5 flex items-center justify-between">
            <div>
              <span className="font-mono text-[10px] uppercase text-neutral-400 block">CIRCUIT BREAKER</span>
              <span
                className={`text-sm font-bold mt-1 block ${
                  circuitOpen ? "text-red-600" : "text-[#007A55]"
                }`}
              >
                {circuitOpen ? "OPEN (Throttled)" : `CLOSED (${policy.consecutiveFailures} failures)`}
              </span>
            </div>
            {(circuitOpen || policy.consecutiveFailures > 0) && (
              <button
                onClick={(e) => handleSavePolicy(e, { resetCircuitBreaker: true })}
                className="rounded-full bg-black px-3 py-1.5 text-xs font-semibold text-white"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      )}

      {/* Rename Project */}
      <form
        onSubmit={handleSaveProject}
        className="rounded-3xl border border-black/10 bg-white p-6 sm:p-7 shadow-xs flex flex-col sm:flex-row sm:items-end gap-4"
      >
        <div className="flex-1">
          <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
            Project Name
          </label>
          <input
            type="text"
            required
            maxLength={100}
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-sm text-black outline-none focus:border-black"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-full bg-black px-6 py-2.5 text-xs font-semibold text-white hover:bg-neutral-800 transition"
        >
          Save Name
        </button>
      </form>

      {/* Policy Controls */}
      {policy && (
        <form
          onSubmit={(e) => handleSavePolicy(e)}
          className="rounded-3xl border border-black/10 bg-white p-6 sm:p-8 shadow-xs space-y-5"
        >
          <div className="border-b border-black/10 pb-3">
            <h2 className="text-lg font-bold text-black">Messaging Policy & Reliability Controls</h2>
            <p className="text-xs text-neutral-500">
              Enforced centrally across both `/v1` API Compatibility endpoints and Dashboard Sandbox.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Rate Limit (msgs / min)
              </label>
              <input
                type="number"
                min={1}
                max={600}
                value={policy.rateLimitPerMinute}
                onChange={(e) =>
                  setPolicy({ ...policy, rateLimitPerMinute: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-black/15 px-3 py-2 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Daily Message Quota
              </label>
              <input
                type="number"
                min={1}
                max={100000}
                value={policy.dailyMessageQuota}
                onChange={(e) =>
                  setPolicy({ ...policy, dailyMessageQuota: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-black/15 px-3 py-2 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Duplicate Window (sec)
              </label>
              <input
                type="number"
                min={0}
                max={300}
                value={policy.duplicateWindowSeconds}
                onChange={(e) =>
                  setPolicy({ ...policy, duplicateWindowSeconds: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-black/15 px-3 py-2 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Circuit Breaker Threshold
              </label>
              <input
                type="number"
                min={2}
                max={50}
                value={policy.circuitBreakerThreshold}
                onChange={(e) =>
                  setPolicy({ ...policy, circuitBreakerThreshold: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-black/15 px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Allowed Recipients Allowlist (comma-separated, blank = all allowed)
              </label>
              <input
                type="text"
                value={allowedText}
                onChange={(e) => setAllowedText(e.target.value)}
                placeholder="919876543210, 14155550100"
                className="w-full rounded-xl border border-black/15 px-3.5 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Blocked Recipients (comma-separated)
              </label>
              <input
                type="text"
                value={blockedText}
                onChange={(e) => setBlockedText(e.target.value)}
                placeholder="919000000000"
                className="w-full rounded-xl border border-black/15 px-3.5 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-800 cursor-pointer">
              <input
                type="checkbox"
                checked={policy.enforceOptOut}
                onChange={(e) => setPolicy({ ...policy, enforceOptOut: e.target.checked })}
                className="h-4 w-4 rounded accent-black"
              />
              Enforce Contact Opt-Out (auto STOP/UNSUBSCRIBE blocking)
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-red-700 cursor-pointer">
              <input
                type="checkbox"
                checked={policy.paused}
                onChange={(e) => setPolicy({ ...policy, paused: e.target.checked })}
                className="h-4 w-4 rounded accent-red-600"
              />
              Emergency Pause Outbound Messaging
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-black px-6 py-2.5 text-xs font-semibold text-white hover:bg-neutral-800 transition"
          >
            {saving ? "Saving Policy…" : "Save Policy Settings"}
          </button>
        </form>
      )}

      {/* Contacts & Opt-Out Consent Table */}
      <div className="rounded-3xl border border-black/10 bg-white p-6 sm:p-8 shadow-xs space-y-4">
        <h3 className="text-base font-bold text-black">Contacts & Consent ({contacts.length})</h3>
        {contacts.length === 0 ? (
          <p className="text-xs text-neutral-500">
            Contacts appear automatically when messages are sent or received.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-black/10 text-[10px] font-mono uppercase text-neutral-400">
                  <th className="py-2 pr-4">WhatsApp ID</th>
                  <th className="py-2 pr-4">Profile Name</th>
                  <th className="py-2 pr-4">Consent Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {contacts.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-4 font-mono">+{c.waId}</td>
                    <td className="py-2.5 pr-4 text-neutral-700">{c.profileName || "—"}</td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                          c.optedOut
                            ? "bg-red-100 text-red-700"
                            : "bg-emerald-100 text-[#007A55]"
                        }`}
                      >
                        {c.optedOut ? "OPTED OUT" : "SUBSCRIBED"}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <button
                        onClick={() => toggleContactOptOut(c)}
                        className="rounded-full border border-black/15 px-3 py-1 text-[11px] font-semibold hover:bg-black/5"
                      >
                        {c.optedOut ? "Restore Opt-In" : "Mark Opted Out"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Danger Zone */}
      <div className="rounded-3xl border border-red-200 bg-white p-6 sm:p-8 space-y-3">
        <h3 className="text-base font-bold text-red-700">Danger Zone</h3>
        <p className="text-xs text-neutral-600">
          Permanently deletes this project, active WhatsApp session keys, API credentials, messages, webhooks, media files, and logs.
        </p>
        {!confirmDelete ? (
          <button
            onClick={() => setConfirmDelete(true)}
            className="rounded-full border border-red-300 px-5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 transition"
          >
            Delete Project
          </button>
        ) : (
          <div className="flex items-center gap-3">
            <button
              onClick={handleDeleteProject}
              disabled={deleting}
              className="rounded-full bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700"
            >
              {deleting ? "Deleting…" : "Confirm Permanent Delete"}
            </button>
            <button
              onClick={() => setConfirmDelete(false)}
              className="rounded-full border border-black/15 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
