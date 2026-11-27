"use client";

import React, { useState } from "react";
import Link from "next/link";
import AuthSplitLayout from "../_components/AuthSplitLayout";
import { apiRequest } from "@/lib/auth";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await apiRequest("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: email.trim() }),
      });

      if (!res.success) {
        setError(res.error || "Unable to process request.");
        setLoading(false);
        return;
      }

      setSubmitted(true);
    } catch {
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout
      titlePart1="Reset"
      titlePart2="password."
      subtitle="Enter your email address and we'll send you a link to reset your password."
    >
      {submitted ? (
        <div className="space-y-6 py-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#007A55]/10 text-[#007A55]">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <div>
            <h3 className="text-xl font-bold text-black">Reset link sent</h3>
            <p className="mt-2 text-sm text-neutral-600 leading-relaxed">
              If an account exists for <span className="font-semibold text-black">{email}</span>, you will receive password reset instructions shortly.
            </p>
          </div>
          <Link
            href="/login"
            className="inline-block rounded-full bg-black px-6 py-3 text-sm font-semibold text-white transition hover:bg-neutral-800"
          >
            Return to sign in
          </Link>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={handleSubmit}>
          {error && (
            <div className="rounded-xl bg-red-50 p-3 text-xs text-red-600 border border-red-200">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="email"
              className="block text-xs font-semibold text-neutral-900 mb-1.5"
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
              className="w-full rounded-2xl border border-black/15 bg-white/90 px-4 py-3 text-sm text-black placeholder-neutral-400 focus:border-black focus:outline-none focus:ring-1 focus:ring-black transition shadow-sm"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-[#111111] hover:bg-black py-3.5 text-sm font-semibold text-white shadow-sm transition active:scale-[0.99] disabled:opacity-60 mt-2"
          >
            {loading ? "Sending link..." : "Send reset link"}
          </button>

          <p className="pt-2 text-xs text-neutral-600">
            Remember your password?{" "}
            <Link
              href="/login"
              className="font-semibold text-black underline underline-offset-2 hover:text-[#007A55] transition"
            >
              Sign in
            </Link>
          </p>
        </form>
      )}
    </AuthSplitLayout>
  );
}
