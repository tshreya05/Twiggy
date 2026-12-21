"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { setUnauthorizedHandler } from "@/lib/api/token";

/** Registers the 401 handler: the token is already cleared, so go to sign-in. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  useEffect(() => {
    setUnauthorizedHandler(() => router.replace("/login?expired=1"));
  }, [router]);
  return <>{children}</>;
}
