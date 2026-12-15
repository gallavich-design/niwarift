import Link from "next/link";
import { LogIn } from "lucide-react";

/** Shown in place of an account-only control to visitors who aren't logged in. */
export function LoginPrompt({ next, children }: { next: string; children: React.ReactNode }) {
  return (
    <Link
      href={`/login?next=${encodeURIComponent(next)}`}
      className="inline-flex h-9 items-center gap-2 rounded-[var(--radius-control)] border border-rule-strong bg-sheet px-3 text-sm font-medium text-ink hover:bg-hover"
      data-testid="login-prompt"
    >
      <LogIn size={15} aria-hidden />
      {children}
    </Link>
  );
}
