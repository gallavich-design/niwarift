import Link from "next/link";
import { Ban, ExternalLink, FileDiff } from "lucide-react";
import { db } from "@/lib/db";
import { dayKey } from "@/config/app";
import { banKey } from "@/config/banList";
import { loadCurrentBans } from "@/lib/decks/data";
import { RULING_LABEL, type RulingType } from "@/lib/rulings/service";
import { AUTO_ERRATA_SUMMARY } from "@/lib/rulings/autoErrata";
import { PageHeader } from "@/components/ui/PageHeader";
import { CardArt } from "@/components/cards/bits";
import { ErrataDiff } from "@/components/cards/ErrataDiff";
import { cn } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Errata & bans" };

const TABS = [
  { id: "all", label: "All" },
  { id: "bans", label: "Bans" },
  { id: "errata", label: "Errata" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDay = (day: string) => `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;

export default async function RulingsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const sp = await searchParams;
  const tab: Tab = TABS.some((t) => t.id === sp.show) ? (sp.show as Tab) : "all";

  const [bans, errata, other] = await Promise.all([
    loadCurrentBans(db),
    db.rulingEvent.findMany({
      where: { type: "ERRATA" },
      orderBy: [{ effectiveOn: "desc" }, { createdAt: "asc" }],
      include: { cards: { include: { card: { select: { id: true, name: true, type: true, imageUrl: true, orientation: true } } } } },
      take: 500,
    }),
    db.rulingEvent.findMany({ where: { type: { in: ["UNBAN", "ROTATION"] } }, orderBy: [{ effectiveOn: "desc" }, { createdAt: "desc" }], take: 50 }),
  ]);

  // Match each banned name to a card in the catalogue (names compared loosely).
  const bannedKeys = new Set(bans.map((b) => banKey(b.name)));
  const catalogue = await db.card.findMany({ select: { id: true, name: true, type: true, imageUrl: true, orientation: true } });
  const cardByKey = new Map(catalogue.filter((c) => bannedKeys.has(banKey(c.name))).map((c) => [banKey(c.name), c]));
  const waves = new Map<string, typeof bans>();
  for (const b of bans) waves.set(b.since, [...(waves.get(b.since) ?? []), b]);
  const waveList = [...waves.entries()].sort((a, b) => b[0].localeCompare(a[0]));

  // Errata grouped by Riot's post (newest first); ones found by the card sync are grouped by day.
  const groupMap = new Map<string, { key: string; title: string; url: string | null; day: string; items: typeof errata }>();
  for (const r of errata) {
    const day = dayKey(r.effectiveOn);
    const key = r.sourceUrl ?? (r.summary === AUTO_ERRATA_SUMMARY ? `auto-${day}` : `entered-${r.id}`);
    const title = r.sourceUrl ? (r.summary ?? "Riot errata") : r.summary === AUTO_ERRATA_SUMMARY ? "Spotted in the daily card update" : r.title;
    const g = groupMap.get(key) ?? { key, title, url: r.sourceUrl, day, items: [] };
    g.items.push(r);
    groupMap.set(key, g);
  }
  const errataGroups = [...groupMap.values()].sort((a, b) => b.day.localeCompare(a.day));

  return (
    <div className="mx-auto max-w-[960px] px-4 py-6 md:px-8 md:py-8">
      <PageHeader title="Errata & bans" description="Updated automatically. Bans follow Riot's official Standard ban list; errata are read from Riot's errata posts during the daily card update." />

      <nav aria-label="Show" className="mb-6 inline-flex rounded-[var(--radius-control)] border border-rule bg-inset p-0.5 text-sm">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={t.id === "all" ? "/rulings" : `/rulings?show=${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
            className={cn("rounded-[calc(var(--radius-control)-2px)] px-3 py-1", tab === t.id ? "bg-sheet font-medium shadow-sm" : "text-ink-3 hover:text-ink")}
          >
            {t.label}
            <span className="num ml-1.5 text-xs text-ink-3">{t.id === "bans" ? bans.length : t.id === "errata" ? errata.length : bans.length + errata.length}</span>
          </Link>
        ))}
      </nav>

      {tab !== "errata" && (
        <section aria-labelledby="bans-h" className="mb-10" data-testid="ban-list">
          <h2 id="bans-h" className="mb-1 flex items-center gap-2 text-base font-semibold">
            <Ban size={16} className="text-loss" aria-hidden /> Banned in Standard
            <span className="num text-sm font-normal text-ink-3">{bans.length}</span>
          </h2>
          <p className="mb-4 text-sm text-ink-3">Decks with any of these cards show as not legal.</p>
          {waveList.length === 0 ? (
            <p className="rounded-[var(--radius-panel)] border border-dashed border-rule-strong px-4 py-6 text-center text-sm text-ink-3">No cards are banned right now.</p>
          ) : (
            <div className="space-y-6">
              {waveList.map(([day, list]) => (
                <div key={day}>
                  <h3 className="eyebrow mb-2">
                    Since {fmtDay(day)} · {list.length} {list.length === 1 ? "card" : "cards"}
                  </h3>
                  <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
                    {list.map((b) => {
                      const c = cardByKey.get(banKey(b.name));
                      const body = (
                        <>
                          <span className="relative block">
                            <CardArt src={c?.imageUrl ?? null} alt="" landscape={c?.orientation === "landscape"} className="rounded-[6px]" />
                            <span className="absolute top-1 left-1 rounded-full bg-loss px-1.5 py-px text-[9px] font-semibold text-white">Banned</span>
                          </span>
                          <span className="mt-1 block text-xs leading-snug font-medium">{c?.name ?? b.name}</span>
                          {c && <span className="block text-[11px] text-ink-3">{c.type}</span>}
                        </>
                      );
                      return (
                        <li key={b.name} data-testid="banned-card">
                          {c ? (
                            <Link href={`/cards/${c.id}`} className="block rounded-[var(--radius-panel)] p-1 hover:bg-hover">
                              {body}
                            </Link>
                          ) : (
                            <div className="p-1">{body}</div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab !== "bans" && (
        <section aria-labelledby="errata-h" className="mb-10" data-testid="errata-list">
          <h2 id="errata-h" className="mb-1 flex items-center gap-2 text-base font-semibold">
            <FileDiff size={16} className="text-caution" aria-hidden /> Errata
            <span className="num text-sm font-normal text-ink-3">{errata.length}</span>
          </h2>
          <p className="mb-4 text-sm text-ink-3">Wording changes, newest first. Removed words are struck through; added words are underlined.</p>
          {errata.length === 0 ? (
            <p className="rounded-[var(--radius-panel)] border border-dashed border-rule-strong px-4 py-6 text-center text-sm text-ink-3">
              No errata yet. They&apos;re read from Riot&apos;s errata posts during the daily card update (or Settings → Sync now).
            </p>
          ) : (
            <div className="space-y-8">
              {errataGroups.map((g) => (
                <div key={g.key} data-testid="errata-group">
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <h3 className="text-sm font-semibold">
                      {g.title}
                      <span className="num ml-2 font-normal text-ink-3">
                        {fmtDay(g.day)} · {g.items.length} {g.items.length === 1 ? "card" : "cards"}
                      </span>
                    </h3>
                    {g.url && (
                      <a href={g.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-quill hover:underline">
                        Riot&apos;s post <ExternalLink size={12} aria-hidden />
                      </a>
                    )}
                  </div>
                  <ul className="space-y-3">
                    {g.items.map((r) => {
                      const c = r.cards[0]?.card;
                      return (
                        <li key={r.id} className="rounded-[var(--radius-panel)] border border-rule bg-sheet p-4" data-testid="errata-item">
                          <div className="mb-3 flex items-start gap-3">
                            {c && (
                              <Link href={`/cards/${c.id}`} className="w-12 shrink-0">
                                <CardArt src={c.imageUrl} alt="" landscape={c.orientation === "landscape"} className="rounded-[4px]" />
                              </Link>
                            )}
                            <div className="min-w-0 flex-1">
                              {c ? (
                                <Link href={`/cards/${c.id}`} className="font-medium hover:text-quill">
                                  {c.name}
                                </Link>
                              ) : (
                                <p className="font-medium">{r.title}</p>
                              )}
                              {c && <p className="text-xs text-ink-3">{c.type}</p>}
                            </div>
                            <Link href={`/rulings/${r.id}`} className="shrink-0 text-xs text-quill hover:underline">
                              Details
                            </Link>
                          </div>
                          {r.newText ? <ErrataDiff oldText={r.oldText ?? ""} newText={r.newText} /> : r.summary && <p className="text-sm text-ink-2">{r.summary}</p>}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "all" && other.length > 0 && (
        <section aria-labelledby="other-h">
          <h2 id="other-h" className="mb-3 text-base font-semibold">
            Other rulings
          </h2>
          <ul className="overflow-hidden rounded-[var(--radius-panel)] border border-rule bg-sheet">
            {other.map((r) => (
              <li key={r.id} className="border-b border-rule-soft last:border-b-0">
                <Link href={`/rulings/${r.id}`} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-hover">
                  <span className="num w-24 shrink-0 text-xs text-ink-3">{dayKey(r.effectiveOn)}</span>
                  <span className="rounded-[3px] bg-inset px-1.5 py-0.5 text-[11px] font-medium text-ink-2">{RULING_LABEL[r.type as RulingType]}</span>
                  <span className="truncate">{r.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
