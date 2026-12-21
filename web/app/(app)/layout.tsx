import type { ReactNode } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { TopBar } from "@/components/TopBar";
import { GenieProvider } from "@/lib/state/GenieProvider";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <GenieProvider>
        <div className="flex h-dvh flex-col">
          <TopBar />
          <div className="min-h-0 flex-1">{children}</div>
        </div>
      </GenieProvider>
    </RequireAuth>
  );
}
