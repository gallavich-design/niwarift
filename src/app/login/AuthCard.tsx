import Link from "next/link";
import { BrandMark } from "@/components/shell/AppShell";

export function AuthCard({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-[380px]">
        <Link href="/dashboard" className="mb-6 flex items-center gap-2">
          <BrandMark size={32} />
          <span className="text-[17px] font-semibold tracking-[-0.01em]">Niwarift</span>
        </Link>
        <div className="rounded-[var(--radius-panel)] border border-rule bg-sheet p-5">
          <h1 className="text-lg font-semibold">{title}</h1>
          <p className="mt-1 mb-4 text-sm text-ink-3">{description}</p>
          {children}
        </div>
        <p className="mt-4 text-center text-xs text-ink-3">
          <Link href="/dashboard" className="hover:text-ink">
            Browse prices and cards without an account
          </Link>
        </p>
      </div>
    </div>
  );
}
