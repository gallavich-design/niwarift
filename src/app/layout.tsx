import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/shell/AppShell";
import { ServiceWorker } from "@/components/shell/ServiceWorker";
import { isDemoMode } from "@/lib/currentUser";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Rift Ledger", template: "%s · Rift Ledger" },
  description: "Riftbound card prices, decks and trades",
  applicationName: "Rift Ledger",
  appleWebApp: { capable: true, title: "Rift Ledger", statusBarStyle: "default" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icons/icon-192.png", sizes: "192x192" }], apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#fbfaf7",
  colorScheme: "light",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <AppShell demo={await isDemoMode()}>{children}</AppShell>
        <ServiceWorker />
      </body>
    </html>
  );
}
