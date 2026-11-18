"use client";

import React, { useState } from "react";
import Link from "next/link";
import AuthLayout from "./AuthLayout";
import { apiRequest } from "@/lib/auth";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await apiRequest("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      });

      if (!res.success) {
        setError(res.error || "Failed to process request");
        setLoading(false);
        return;
      }

      setSuccessMessage(
        res.message || "If that email exists in our system, a password reset link has been sent."
      );
    } catch {
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your email and we'll send you a recovery link"
    >
      {successMessage ? (
        <div className="space-y-6 text-center py-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-[#007A55]">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <div>
            <h3 className="text-lg font-bold text-black">Email sent</h3>
            <p className="mt-2 text-xs sm:text-sm text-neutral-600 leading-relaxed">
              {successMessage}
            </p>
          </div>
          <Link
            href="/login"
            className="inline-block rounded-full bg-black px-6 py-2.5 text-xs sm:text-sm font-medium text-white transition hover:bg-neutral-800"
          >
            ← Back to sign in
          </Link>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={handleSubmit}>
          {error && (
            <div className="rounded-xl bg-red-50 p-3 text-xs text-red-600 border border-red-200">
              {error}
            </div>
          )}

          {/* Email */}
          <div>
            <label
              htmlFor="email"
              className="block text-xs font-semibold uppercase tracking-wider text-neutral-600 mb-1.5"
            >
              Email address
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="w-full rounded-xl border border-black/15 bg-white px-4 py-2.5 text-sm text-black placeholder-neutral-400 focus:border-black focus:outline-none focus:ring-1 focus:ring-black transition"
            />
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-black py-3 text-sm font-medium text-white shadow-sm transition hover:bg-neutral-800 active:scale-[0.99] disabled:opacity-60 mt-2"
          >
            {loading ? "Sending link..." : "Send reset instructions"}
          </button>

          {/* Back to sign in */}
          <div className="pt-4 text-center">
            <Link
              href="/login"
              className="text-xs font-semibold text-neutral-600 hover:text-black underline underline-offset-2 transition"
            >
              ← Back to sign in
            </Link>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
