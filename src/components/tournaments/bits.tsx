import { BOUNDRIFT_URL, CATEGORY_LABEL, SOURCE_LABEL } from "@/lib/tournaments/boundrift";

/** Tournament data comes from BoundRift's public API; credit it on every page that shows it. */
export function SourceCredit() {
  return (
    <p className="mt-10 text-xs text-ink-3" data-testid="boundrift-credit">
      Tournament data from{" "}
      <a href={BOUNDRIFT_URL} target="_blank" rel="noreferrer" className="text-quill hover:underline">
        BoundRift
      </a>
      , which collects events from PlayRiftbound, UVS Games, TopDeck.gg and China&apos;s official events.
    </p>
  );
}

export function TournamentNotice({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-[var(--radius-panel)] border border-dashed border-rule-strong px-6 py-10 text-center" data-testid="tournament-notice">
      <p className="font-medium">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-sm text-ink-3">{children}</div>}
    </div>
  );
}

export function fmtDate(iso: string): string {
  const d = new Date(iso);
  const m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()];
  return `${d.getUTCDate()} ${m} ${d.getUTCFullYear()}`;
}

/** W-L(-D); "—" when the event published no match results (China's official events). */
export function recordOf(s: { wins: number; losses: number; draws: number }): string {
  if (!s.wins && !s.losses && !s.draws) return "—";
  return `${s.wins}-${s.losses}${s.draws ? `-${s.draws}` : ""}`;
}

export function EventTags({ category, source, live }: { category: string; source: string; live?: boolean }) {
  return (
    <>
      {live && <span className="rounded-full bg-gain-tint px-1.5 py-0.5 text-[11px] font-medium text-gain">Live</span>}
      <span className="rounded-full bg-inset px-1.5 py-0.5 text-[11px] text-ink-2">{CATEGORY_LABEL[category] ?? category}</span>
      {SOURCE_LABEL[source] && <span className="text-[11px] text-ink-3">{SOURCE_LABEL[source]}</span>}
    </>
  );
}
