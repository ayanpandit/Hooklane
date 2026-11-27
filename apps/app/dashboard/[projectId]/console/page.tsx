"use client";

import { use, useEffect } from "react";
import { useRouter } from "next/navigation";

interface ConsoleIndexProps {
  params: Promise<{ projectId: string }>;
}

export default function ConsoleIndexPage({ params }: ConsoleIndexProps) {
  const { projectId } = use(params);
  const router = useRouter();

  useEffect(() => {
    router.replace(`/dashboard/${projectId}/console/connection`);
  }, [projectId, router]);

  return (
    <div className="p-8 text-neutral-500 text-sm">
      Loading WhatsApp Connection...
    </div>
  );
}
