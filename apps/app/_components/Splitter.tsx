"use client";

import React from "react";

interface SplitterProps {
  orientation?: "horizontal" | "vertical";
  className?: string;
  label?: string;
  dashed?: boolean;
}

/**
 * Splitter - A modular divider / line splitter matching Hooklane's editorial design language.
 */
export default function Splitter({
  orientation = "horizontal",
  className = "",
  label,
  dashed = false,
}: SplitterProps) {
  const borderStyle = dashed ? "border-dashed" : "border-solid";

  if (orientation === "vertical") {
    return (
      <div
        className={`inline-block h-full min-h-[1.5rem] w-px border-l border-black/15 ${borderStyle} ${className}`}
        role="separator"
        aria-orientation="vertical"
      />
    );
  }

  if (label) {
    return (
      <div
        className={`relative my-6 flex items-center justify-center ${className}`}
        role="separator"
        aria-orientation="horizontal"
      >
        <div className={`w-full border-t border-black/15 ${borderStyle}`} />
        <span className="absolute bg-[#F5F2EB] px-3 font-mono text-[11px] uppercase tracking-wider text-neutral-400">
          {label}
        </span>
      </div>
    );
  }

  return (
    <hr
      className={`border-t border-black/15 my-6 ${borderStyle} ${className}`}
      role="separator"
      aria-orientation="horizontal"
    />
  );
}

export { default as ConsoleSplitter } from "./ConsoleSplitter";
