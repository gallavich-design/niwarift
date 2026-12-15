"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogIn, MoreHorizontal, Search, UserRound } from "lucide-react";
import { ThemeSwitcher } from "@/components/shell/ThemeSwitcher";
import type { Theme } from "@/lib/theme";
import { Suspense, useState } from "react";
import { cn } from "@/lib/ui";
import { NAV } from "./nav";
import { CommandPalette } from "./CommandPalette";
import { NavProgress } from "./NavProgress";

export interface ShellUser {
  name: string | null;
  email: string | null;
  isAdmin?: boolean;
}

export function AppShell({ children, user, theme }: { children: React.ReactNode; user: ShellUser | null; theme: Theme }) {
  const pathname = usePathname();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");
  const PRIMARY = ["/dashboard", "/cards", "/decks", "/trade"];
  const nav = NAV.filter((n) => !n.adminOnly || user?.isAdmin);
  const primary = PRIMARY.map((h) => nav.find((n) => n.href === h)).filter((n): n is (typeof nav)[number] => !!n);
  const secondary = nav.filter((n) => !PRIMARY.includes(n.href));
  const [moreOpen, setMoreOpen] = useState(false);

  // Log-in, sign-up and public share pages stand alone, without the app's navigation.
  if (["/login", "/register", "/forgot-password", "/reset-password"].includes(pathname) || pathname.startsWith("/share/")) return <main className="min-h-dvh">{children}</main>;

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[232px_minmax(0,1fr)]">
      <Suspense fallback={null}>
        <NavProgress />
      </Suspense>
      {/* Desktop rail — same canvas as content, separated by a rule */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-rule md:flex">
        <div className="flex h-14 items-center gap-2 px-5">
          <BrandMark />
          <span className="text-[15px] font-semibold tracking-[-0.01em]">Niwarift</span>
        </div>
        <div className="px-3 pb-3">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="flex h-9 w-full items-center gap-2 rounded-[var(--radius-control)] border border-rule bg-inset px-3 text-left text-sm text-ink-3 hover:border-rule-strong"
          >
            <Search size={15} aria-hidden />
            <span className="flex-1">Search</span>
            <kbd className="num text-[11px] text-ink-3">⌘K</kbd>
          </button>
        </div>
        <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-6">
          <ul className="space-y-0.5">
            {nav.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-9 items-center gap-3 rounded-[var(--radius-control)] px-3 text-sm",
                      active ? "bg-sheet font-medium text-ink ring-1 ring-rule" : "text-ink-2 hover:bg-hover hover:text-ink",
                    )}
                  >
                    <Icon size={16} aria-hidden className={active ? "text-quill" : undefined} />
                    <span className="flex-1">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="border-t border-rule p-3" data-testid="account-rail">
          <ThemeSwitcher initial={theme} className="mb-3" />
          {user ? (
            <Link href="/settings#account" className="flex items-center gap-2.5 rounded-[var(--radius-control)] px-2 py-1.5 hover:bg-hover">
              <Avatar user={user} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{user.name ?? user.email}</span>
                {user.name && <span className="block truncate text-xs text-ink-3">{user.email}</span>}
              </span>
            </Link>
          ) : (
            <div className="grid gap-2">
              <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="flex h-9 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-quill text-sm font-medium text-quill-ink hover:bg-quill/90">
                <LogIn size={15} aria-hidden /> Log in
              </Link>
              <Link href={`/register?next=${encodeURIComponent(pathname)}`} className="flex h-9 items-center justify-center rounded-[var(--radius-control)] border border-rule-strong bg-sheet text-sm font-medium hover:bg-hover">
                Create account
              </Link>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-20 flex h-12 items-center gap-2 border-b border-rule bg-paper/95 px-4 backdrop-blur md:hidden">
        <BrandMark />
        <span className="flex-1 text-[15px] font-semibold">Niwarift</span>
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="grid size-9 place-items-center rounded-[var(--radius-control)] text-ink-2 hover:bg-hover"
          aria-label="Search"
        >
          <Search size={18} />
        </button>
        {user ? (
          <Link href="/settings#account" aria-label="Your account" className="grid size-9 place-items-center rounded-full hover:bg-hover">
            <Avatar user={user} />
          </Link>
        ) : (
          <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="inline-flex h-8 items-center rounded-[var(--radius-control)] bg-quill px-3 text-sm font-medium text-quill-ink" data-testid="mobile-login">
            Log in
          </Link>
        )}
      </header>

      <main className="min-w-0 pb-24 md:pb-10">
        {children}
      </main>

      {/* Mobile bottom tab bar: four primary screens + More (spec §6) */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-sheet pb-[env(safe-area-inset-bottom)] md:hidden">
        {moreOpen && (
          <div className="border-b border-rule bg-sheet px-2 py-2" id="more-menu">
            <ul className="grid grid-cols-2 gap-1">
              {secondary.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setMoreOpen(false)}
                      aria-current={isActive(item.href) ? "page" : undefined}
                      className={cn("flex h-11 items-center gap-3 rounded-[var(--radius-control)] px-3 text-sm", isActive(item.href) ? "bg-quill-tint text-quill" : "text-ink-2 hover:bg-hover")}
                    >
                      <Icon size={17} aria-hidden />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="mt-2 flex items-center gap-3 border-t border-rule px-3 pt-2">
              <span className="text-sm text-ink-2">Theme</span>
              <ThemeSwitcher initial={theme} showLabels className="flex-1" />
            </div>
          </div>
        )}
        <ul className="grid grid-cols-5">
          {primary.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={cn("relative flex h-14 flex-col items-center justify-center gap-1 text-[11px]", active ? "text-quill" : "text-ink-3")}
                >
                  <Icon size={19} aria-hidden />
                  {item.label === "Errata & bans" ? "Errata" : item.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              aria-expanded={moreOpen}
              aria-controls="more-menu"
              onClick={() => setMoreOpen((o) => !o)}
              className={cn("flex h-14 w-full flex-col items-center justify-center gap-1 text-[11px]", moreOpen || secondary.some((i) => isActive(i.href)) ? "text-quill" : "text-ink-3")}
            >
              <MoreHorizontal size={19} aria-hidden />
              More
            </button>
          </li>
        </ul>
      </nav>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}

function Avatar({ user }: { user: ShellUser }) {
  const letter = (user.name ?? user.email ?? "?").trim().charAt(0).toUpperCase();
  return (
    <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-quill-tint text-[13px] font-semibold text-quill">
      {letter || <UserRound size={14} />}
    </span>
  );
}

export function BrandMark({ size = 28 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element -- a tiny static logo; next/image adds nothing here
  return <img src="/logo.png" width={size} height={size} alt="" aria-hidden className="shrink-0" />;
}
