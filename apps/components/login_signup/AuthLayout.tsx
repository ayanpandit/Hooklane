import React from "react";
import Link from "next/link";

interface AuthLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle: string;
}

export default function AuthLayout({
  children,
  title,
  subtitle,
}: AuthLayoutProps) {
  return (
    <div className="min-h-screen w-full bg-[#F5F2EB] text-[#111111] flex flex-col justify-between px-4 sm:px-6 py-8 sm:py-12 selection:bg-[#007A55] selection:text-white">
      {/* Top Bar: Brand & Back Link */}
      <header className="mx-auto w-full max-w-5xl flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5 transition hover:opacity-85">
          <img
            src="/logo.png"
            alt="Hooklane Logo"
            className="h-8 w-8 rounded-full object-contain"
          />
          <span className="text-lg font-bold tracking-tight text-black">
            Hooklane
          </span>
        </Link>

        <Link
          href="/"
          className="text-xs sm:text-sm font-medium text-neutral-600 hover:text-black transition"
        >
          ← Back to home
        </Link>
      </header>

      {/* Main Card Container */}
      <main className="mx-auto w-full max-w-md my-auto py-8">
        <div className="bg-white/80 backdrop-blur-sm border border-black/10 rounded-3xl p-8 sm:p-10 shadow-sm">
          {/* Header */}
          <div className="mb-8 text-center">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-black">
              {title}
            </h1>
            <p className="mt-2 text-sm text-neutral-600">
              {subtitle}
            </p>
          </div>

          {/* Form Content */}
          {children}
        </div>
      </main>

      {/* Footer Note */}
      <footer className="text-center text-xs text-neutral-500 py-4">
        Hooklane · Build once. Test anywhere. Deploy on Meta.
      </footer>
    </div>
  );
}
