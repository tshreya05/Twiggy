import type { ReactNode } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { PersonBar } from "@/components/PersonBar";
import { TopBar } from "@/components/TopBar";
import { GenieProvider } from "@/lib/state/GenieProvider";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <GenieProvider>
        <div className="flex h-dvh flex-col overflow-hidden">
          <TopBar />
          <PersonBar />
          <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
        </div>
      </GenieProvider>
    </RequireAuth>
  );
}
