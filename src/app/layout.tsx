import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/shell/AppShell";
import { ServiceWorker } from "@/components/shell/ServiceWorker";
import { getCurrentUser } from "@/lib/currentUser";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Niwarift", template: "%s · Niwarift" },
  description: "Riftbound card prices, decks and trades",
  applicationName: "Niwarift",
  appleWebApp: { capable: true, title: "Niwarift", statusBarStyle: "default" },
  icons: { icon: [{ url: "/favicon.ico", sizes: "16x16 32x32 48x48" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#fbfaf7",
  colorScheme: "light",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await getCurrentUser();
  return (
    <html lang="en">
      <body>
        <AppShell user={user ? { name: user.name, email: user.email } : null}>{children}</AppShell>
        <ServiceWorker />
      </body>
    </html>
  );
}
