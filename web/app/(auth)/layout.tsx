import type { ReactNode } from "react";
import { EditorialPanel } from "@/components/auth/EditorialPanel";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-cols-1 lg:grid-cols-[1.15fr_1fr]">
      <EditorialPanel />
      <main className="flex items-start justify-center px-6 py-10 lg:items-center lg:py-14">{children}</main>
    </div>
  );
}
