"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import AuthSplitLayout from "../_components/AuthSplitLayout";
import { apiRequest } from "@/lib/auth";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [loading, setLoading] = useState(true);
  const [success, setSuccess] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setLoading(false);
      setMessage("Verification token is missing.");
      return;
    }

    async function verify() {
      const res = await apiRequest("/api/auth/verify-email", {
        method: "POST",
        body: JSON.stringify({ token }),
      });

      setLoading(false);
      if (res.success) {
        setSuccess(true);
        setMessage(res.message || "Your email has been verified successfully!");
      } else {
        setMessage(res.error || "Verification failed or token expired.");
      }
    }

    verify();
  }, [token]);

  return (
    <div className="py-4 space-y-6">
      {loading ? (
        <div className="flex items-center gap-3 text-neutral-600 text-sm">
          <div className="h-4 w-4 rounded-full border-2 border-black border-t-transparent animate-spin" />
          <span>Verifying your email address...</span>
        </div>
      ) : success ? (
        <>
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#007A55]/10 text-[#007A55]">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <div>
            <h3 className="text-xl font-bold text-black">Email verified!</h3>
            <p className="mt-2 text-sm text-neutral-600 leading-relaxed">{message}</p>
          </div>
          <Link
            href="/login"
            className="inline-block rounded-full bg-black px-7 py-3 text-sm font-semibold text-white transition hover:bg-neutral-800"
          >
            Sign in to Hooklane
          </Link>
        </>
      ) : (
        <>
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
          <div>
            <h3 className="text-xl font-bold text-black">Verification failed</h3>
            <p className="mt-2 text-sm text-neutral-600 leading-relaxed">{message}</p>
          </div>
          <Link
            href="/login"
            className="inline-block rounded-full border border-black/20 px-6 py-2.5 text-xs font-semibold text-black transition hover:bg-black/5"
          >
            Return to sign in
          </Link>
        </>
      )}
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <AuthSplitLayout
      titlePart1="Email"
      titlePart2="verification."
      subtitle="Confirming your developer credentials."
    >
      <Suspense fallback={<div className="text-sm text-neutral-500">Checking verification link...</div>}>
        <VerifyEmailContent />
      </Suspense>
    </AuthSplitLayout>
  );
}
