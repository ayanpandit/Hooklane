"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import AuthLayout from "@/components/login_signup/AuthLayout";
import { apiRequest } from "@/lib/auth";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [loading, setLoading] = useState(true);
  const [success, setSuccess] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setLoading(false);
      setMessage("No verification token found in URL.");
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
        setMessage(res.message || "Email verified successfully!");
      } else {
        setMessage(res.error || "Verification failed or token expired.");
      }
    }

    verify();
  }, [token]);

  return (
    <div className="text-center py-6 space-y-6">
      {loading ? (
        <div className="text-sm text-neutral-600">Verifying your email address...</div>
      ) : success ? (
        <>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-[#007A55]">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-black">Email Verified!</h2>
          <p className="text-sm text-neutral-600">{message}</p>
          <Link
            href="/login"
            className="inline-block rounded-full bg-black px-7 py-3 text-sm font-medium text-white transition hover:bg-neutral-800"
          >
            Sign in to Hooklane
          </Link>
        </>
      ) : (
        <>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-black">Verification Failed</h2>
          <p className="text-sm text-neutral-600">{message}</p>
          <Link
            href="/login"
            className="inline-block rounded-full border border-black/20 px-6 py-2.5 text-xs font-medium text-black transition hover:bg-black/5"
          >
            Back to login
          </Link>
        </>
      )}
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <AuthLayout title="Email Verification" subtitle="Confirming your Hooklane account">
      <Suspense fallback={<div className="text-center text-sm text-neutral-500">Loading...</div>}>
        <VerifyEmailContent />
      </Suspense>
    </AuthLayout>
  );
}
