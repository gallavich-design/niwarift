import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/shell/AppShell";
import { ServiceWorker } from "@/components/shell/ServiceWorker";
import { getCurrentUser } from "@/lib/currentUser";
import { cookies } from "next/headers";
import { THEME_COLOR, THEME_COOKIE, themeFrom } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Niwarift", template: "%s · Niwarift" },
  description: "Riftbound card prices, decks and trades",
  applicationName: "Niwarift",
  appleWebApp: { capable: true, title: "Niwarift", statusBarStyle: "default" },
  icons: { icon: [{ url: "/favicon.ico", sizes: "16x16 32x32 48x48" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
};

export async function generateViewport(): Promise<Viewport> {
  const theme = themeFrom((await cookies()).get(THEME_COOKIE)?.value);
  if (theme === "system")
    return {
      themeColor: [
        { media: "(prefers-color-scheme: light)", color: THEME_COLOR.light },
        { media: "(prefers-color-scheme: dark)", color: THEME_COLOR.dark },
      ],
      colorScheme: "light dark",
    };
  return { themeColor: THEME_COLOR[theme], colorScheme: theme };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [user, theme] = await Promise.all([getCurrentUser(), cookies().then((c) => themeFrom(c.get(THEME_COOKIE)?.value))]);
  return (
    <html lang="en" data-theme={theme}>
      <body>
        <AppShell user={user ? { name: user.name, email: user.email, isAdmin: user.isAdmin } : null} theme={theme}>{children}</AppShell>
        <ServiceWorker />
      </body>
    </html>
  );
}
