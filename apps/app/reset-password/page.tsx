"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import AuthSplitLayout from "../_components/AuthSplitLayout";
import { apiRequest } from "@/lib/auth";

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!token) {
      setError("Reset token is missing or invalid.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const res = await apiRequest("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      });

      if (!res.success) {
        setError(res.error || "Failed to reset password.");
        setLoading(false);
        return;
      }

      setSuccess(true);
    } catch {
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="space-y-6 py-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#007A55]/10 text-[#007A55]">
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <div>
          <h3 className="text-xl font-bold text-black">Password updated</h3>
          <p className="mt-2 text-sm text-neutral-600 leading-relaxed">
            Your password has been reset successfully. You can now sign in with your new password.
          </p>
        </div>
        <Link
          href="/login"
          className="inline-block rounded-full bg-black px-6 py-3 text-sm font-semibold text-white transition hover:bg-neutral-800"
        >
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      {error && (
        <div className="rounded-xl bg-red-50 p-3 text-xs text-red-600 border border-red-200">
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor="newPassword"
          className="block text-xs font-semibold text-neutral-900 mb-1.5"
        >
          New password
        </label>
        <input
          id="newPassword"
          type="password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="At least 8 characters"
          className="w-full rounded-2xl border border-black/15 bg-white/90 px-4 py-3 text-sm text-black placeholder-neutral-400 focus:border-black focus:outline-none focus:ring-1 focus:ring-black transition shadow-sm"
        />
      </div>

      <div>
        <label
          htmlFor="confirmPassword"
          className="block text-xs font-semibold text-neutral-900 mb-1.5"
        >
          Confirm new password
        </label>
        <input
          id="confirmPassword"
          type="password"
          required
          minLength={8}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Re-enter your new password"
          className="w-full rounded-2xl border border-black/15 bg-white/90 px-4 py-3 text-sm text-black placeholder-neutral-400 focus:border-black focus:outline-none focus:ring-1 focus:ring-black transition shadow-sm"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-full bg-[#111111] hover:bg-black py-3.5 text-sm font-semibold text-white shadow-sm transition active:scale-[0.99] disabled:opacity-60 mt-2"
      >
        {loading ? "Updating password..." : "Set new password"}
      </button>

      <p className="pt-2 text-xs text-neutral-600">
        <Link
          href="/login"
          className="font-semibold text-black underline underline-offset-2 hover:text-[#007A55] transition"
        >
          ← Return to sign in
        </Link>
      </p>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthSplitLayout
      titlePart1="Set new"
      titlePart2="password."
      subtitle="Choose a strong, secure password for your Hooklane account."
    >
      <Suspense fallback={<div className="text-sm text-neutral-500">Loading form...</div>}>
        <ResetPasswordContent />
      </Suspense>
    </AuthSplitLayout>
  );
}
