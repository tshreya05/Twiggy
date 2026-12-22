import type { Metadata } from "next";
import { AuthProvider } from "@/lib/state/AuthProvider";
import "./fonts.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "twiggy.",
  description: "Genie, Twiggy's food-ordering assistant",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}


