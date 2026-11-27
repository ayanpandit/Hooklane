"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AuthSplitLayout from "../_components/AuthSplitLayout";
import { apiRequest, setStoredUser, setSessionToken, User } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await apiRequest<{ token: string; user: User }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      });

      if (!res.success) {
        setError(res.error || "Invalid email or password.");
        setLoading(false);
        return;
      }

      if (res.data?.token) {
        setSessionToken(res.data.token);
      }
      if (res.data?.user) {
        setStoredUser(res.data.user);
      }

      router.push("/projects");
    } catch {
      setError("An unexpected error occurred. Please try again.");
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout
      titlePart1="Welcome"
      titlePart2="back."
      subtitle="Sign in to access your projects and messaging infrastructure."
    >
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
            Email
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

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="password"
              className="block text-xs font-semibold text-neutral-900"
            >
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs text-neutral-500 hover:text-black transition underline underline-offset-2"
            >
              Forgot password?
            </Link>
          </div>
          <input
            id="password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            className="w-full rounded-2xl border border-black/15 bg-white/90 px-4 py-3 text-sm text-black placeholder-neutral-400 focus:border-black focus:outline-none focus:ring-1 focus:ring-black transition shadow-sm"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-full bg-[#111111] hover:bg-black py-3.5 text-sm font-semibold text-white shadow-sm transition active:scale-[0.99] disabled:opacity-60 mt-2"
        >
          {loading ? "Signing in..." : "Sign in"}
        </button>

        <p className="pt-2 text-xs text-neutral-600">
          Don&apos;t have an account?{" "}
          <Link
            href="/signup"
            className="font-semibold text-black underline underline-offset-2 hover:text-[#007A55] transition"
          >
            Create account
          </Link>
        </p>
      </form>
    </AuthSplitLayout>
  );
}
