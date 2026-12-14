import Link from "next/link";
import { PERIODS, type Period } from "@/lib/prices/movers";
import { cn } from "@/lib/ui";

export const PERIOD_LABEL: Record<Period, string> = { "1d": "1 day", "7d": "7 days", "30d": "30 days" };

/** `path?…` with `patch` applied to the current params (empty values removed, page reset unless patched). */
export function hrefWith(path: string, sp: Record<string, string | undefined>, patch: Record<string, string | undefined>) {
  const next = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...sp, ...patch })) if (v) next.set(k, v);
  if (!("page" in patch)) next.delete("page");
  const s = next.toString();
  return s ? `${path}?${s}` : path;
}

export function Toggle({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      scroll={false}
      className={cn("inline-flex h-8 items-center rounded-[3px] px-3", active ? "bg-sheet font-medium text-ink shadow-[0_0_0_1px_var(--rule)]" : "text-ink-3 hover:text-ink")}
    >
      {children}
    </Link>
  );
}

export function PeriodSwitch({ path, sp, period }: { path: string; sp: Record<string, string | undefined>; period: Period }) {
  return (
    <div role="group" aria-label="Period" className="inline-flex rounded-[var(--radius-control)] border border-rule bg-inset p-0.5 text-[13px]">
      {(Object.keys(PERIODS) as Period[]).map((p) => (
        <Toggle key={p} href={hrefWith(path, sp, { period: p === "7d" ? undefined : p })} active={p === period}>
          {PERIOD_LABEL[p]}
        </Toggle>
      ))}
    </div>
  );
}

export function Notice({ children }: { children: React.ReactNode }) {
  return <p className="rounded-[var(--radius-panel)] border border-dashed border-rule-strong px-4 py-8 text-center text-sm text-ink-3">{children}</p>;
}

export function printingLabel(art: string, finish: string, artLabel: Record<string, string>) {
  return `${artLabel[art] ?? art} · ${finish === "FOIL" ? "Foil" : "Normal"}`;
}

/** What to show when there's nothing to rank yet. */
export function StateNotice({ status, display, period, oldest }: { status: "no-prices" | "no-fx" | "no-history"; display: string; period: Period; oldest?: string }) {
  if (status === "no-prices") return <Notice>No prices yet. Run the price job in Settings → Update prices now.</Notice>;
  if (status === "no-fx")
    return (
      <Notice>
        No exchange rate for {display} yet. Update prices or set a rate in{" "}
        <Link href="/settings#money" className="text-quill hover:underline">
          Settings
        </Link>
        .
      </Notice>
    );
  return (
    <Notice>
      Not enough price history for {PERIOD_LABEL[period]} yet — the oldest prices are from <span className="num">{oldest}</span>. Each daily price job adds a day.
    </Notice>
  );
}
