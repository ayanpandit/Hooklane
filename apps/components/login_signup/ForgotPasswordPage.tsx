import React from "react";
import Link from "next/link";
import AuthLayout from "./AuthLayout";

export default function ForgotPasswordPage() {
  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your email and we'll send you a recovery link"
    >
      <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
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
            placeholder="you@company.com"
            className="w-full rounded-xl border border-black/15 bg-white px-4 py-2.5 text-sm text-black placeholder-neutral-400 focus:border-black focus:outline-none focus:ring-1 focus:ring-black transition"
          />
        </div>

        {/* Submit */}
        <button
          type="submit"
          className="w-full rounded-full bg-black py-3 text-sm font-medium text-white shadow-sm transition hover:bg-neutral-800 active:scale-[0.99] mt-2"
        >
          Send reset instructions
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
    </AuthLayout>
  );
}
