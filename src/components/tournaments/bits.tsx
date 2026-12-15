import { TOPDECK_URL } from "@/lib/tournaments/topdeck";

/** TopDeck.gg's API terms require a visible credit and link back on every page that shows its data. */
export function TopdeckCredit() {
  return (
    <p className="mt-10 text-xs text-ink-3" data-testid="topdeck-credit">
      Data provided by{" "}
      <a href={TOPDECK_URL} target="_blank" rel="noreferrer" className="text-quill hover:underline">
        TopDeck.gg
      </a>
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

export function NoKeyNotice() {
  return (
    <TournamentNotice title="Connect TopDeck.gg to see tournament decks">
      <p>
        Tournament results come from TopDeck.gg. Get a free API key at{" "}
        <a href="https://topdeck.gg/developers" target="_blank" rel="noreferrer" className="text-quill hover:underline">
          topdeck.gg/developers
        </a>
        , then add it in GitHub as the repository secret <code className="rounded bg-inset px-1">TOPDECK_API_KEY</code> and deploy again.
      </p>
    </TournamentNotice>
  );
}

export function fmtDate(unixSeconds: number): string {
  const d = new Date(unixSeconds * 1000);
  const m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()];
  return `${d.getUTCDate()} ${m} ${d.getUTCFullYear()}`;
}

export function recordOf(s: { wins: number; losses: number; draws: number }): string {
  return `${s.wins}-${s.losses}${s.draws ? `-${s.draws}` : ""}`;
}
