"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { tokenStore } from "@/lib/api/token";

/** Renders children only when a token exists; otherwise shows a skeleton and redirects to /login. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (tokenStore.get()) setReady(true);
    else router.replace("/login");
  }, [router]);

  if (!ready) {
    return (
      <div className="flex h-dvh flex-col">
        <div className="h-12 shrink-0 border-b border-rule" />
        <div className="p-6">
          <Skeleton lines={4} />
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
