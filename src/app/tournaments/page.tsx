import Link from "next/link";
import { ChevronRight, MapPin, Users } from "lucide-react";
import { db } from "@/lib/db";
import { deckCount, placeOf, recentTournaments, topdeckKey, TopdeckError, WINDOW_DAYS, type Tournament } from "@/lib/tournaments/topdeck";
import { legendLookup } from "@/lib/tournaments/legends";
import { PageHeader } from "@/components/ui/PageHeader";
import { CardArt } from "@/components/cards/bits";
import { hrefWith, Toggle } from "@/components/market/bits";
import { fmtDate, NoKeyNotice, recordOf, TopdeckCredit, TournamentNotice } from "@/components/tournaments/bits";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tournaments" };

const PATH = "/tournaments";
const SIZES = ["8", "16", "32", "64"];
type SP = Record<string, string | undefined>;

export default async function TournamentsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const view = sp.view === "decks" ? "decks" : "events";

  let list: Tournament[] = [];
  let error: string | null = null;
  if (topdeckKey()) {
    try {
      list = await recentTournaments();
    } catch (e) {
      error = e instanceof TopdeckError ? e.message : "Couldn't reach TopDeck.gg.";
    }
  }

  const min = SIZES.includes(sp.min ?? "") ? Number(sp.min) : 0;
  const q = (sp.q ?? "").trim().toLowerCase();
  const events = list.filter((t) => t.standings.length >= min && (!q || t.name.toLowerCase().includes(q) || (placeOf(t) ?? "").toLowerCase().includes(q)));
  const legendOf = await legendLookup(db);

  return (
    <div className="mx-auto max-w-[1080px] px-4 py-6 md:px-8 md:py-8">
      <PageHeader title="Tournaments" description={<>Riftbound Constructed events from the last {WINDOW_DAYS} days, with their decklists.</>} />

      {!topdeckKey() ? (
        <NoKeyNotice />
      ) : error ? (
        <TournamentNotice title="Tournament data isn't available right now">{error}</TournamentNotice>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div role="group" aria-label="Show" className="inline-flex rounded-[var(--radius-control)] border border-rule bg-inset p-0.5 text-[13px]">
              <Toggle href={hrefWith(PATH, sp, { view: undefined, legend: undefined })} active={view === "events"}>
                Events
              </Toggle>
              <Toggle href={hrefWith(PATH, sp, { view: "decks" })} active={view === "decks"}>
                Top decks
              </Toggle>
            </div>
            <Filters sp={sp} view={view} legends={view === "decks" ? legendsIn(events) : []} />
          </div>
          {view === "events" ? <EventList events={events} legendOf={legendOf} /> : <TopDecks events={events} legend={sp.legend ?? ""} legendOf={legendOf} />}
          <TopdeckCredit />
        </>
      )}
    </div>
  );
}

function legendsIn(events: Tournament[]): string[] {
  return [...new Set(events.flatMap((t) => topFinishes(t).map((s) => s.legend).filter((l): l is string => !!l)))].sort((a, b) => a.localeCompare(b));
}

/** The decks worth showing from an event: its top cut, or the top 8 when it had none. */
function topFinishes(t: Tournament) {
  const cut = Math.max(t.topCut, Math.min(8, t.standings.length));
  return t.standings.filter((s) => s.deck && s.rank <= cut);
}

function Filters({ sp, view, legends }: { sp: SP; view: string; legends: string[] }) {
  const select = "h-9 rounded-[var(--radius-control)] border border-rule-strong bg-sheet px-2 text-sm";
  return (
    <form method="get" action={PATH} className="flex flex-wrap items-center gap-2 sm:ml-auto">
      {view === "decks" && <input type="hidden" name="view" value="decks" />}
      <input name="q" defaultValue={sp.q ?? ""} placeholder="Event or place" aria-label="Search events" className="h-9 w-40 rounded-[var(--radius-control)] border border-rule-strong bg-sheet px-3 text-sm" />
      <select name="min" defaultValue={sp.min ?? ""} aria-label="Event size" className={select}>
        <option value="">Any size</option>
        {SIZES.map((s) => (
          <option key={s} value={s}>
            {s}+ players
          </option>
        ))}
      </select>
      {view === "decks" && (
        <select name="legend" defaultValue={sp.legend ?? ""} aria-label="Legend" className={select}>
          <option value="">All Legends</option>
          {legends.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
      )}
      <button type="submit" className="h-9 rounded-[var(--radius-control)] border border-rule-strong bg-sheet px-3 text-sm hover:bg-hover">
        Apply
      </button>
    </form>
  );
}

type LegendOf = Awaited<ReturnType<typeof legendLookup>>;

function EventList({ events, legendOf }: { events: Tournament[]; legendOf: LegendOf }) {
  if (!events.length) return <TournamentNotice title="No events match these filters" />;
  return (
    <ul className="grid grid-cols-1 gap-3" data-testid="event-list">
      {events.map((t) => {
        const winner = t.standings[0];
        const art = legendOf(winner?.legend ?? null);
        const decks = deckCount(t);
        return (
          <li key={t.tid} className="min-w-0">
            <Link href={`/tournaments/${t.tid}`} className="flex items-center gap-4 rounded-[var(--radius-panel)] border border-rule bg-sheet p-4 hover:border-rule-strong" data-testid="event-row">
              <span className="w-12 shrink-0">
                <CardArt src={art?.imageUrl ?? null} alt="" className="rounded-[5px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{t.name}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
                  <span className="num">{fmtDate(t.startDate)}</span>
                  {placeOf(t) && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={12} aria-hidden />
                      {placeOf(t)}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Users size={12} aria-hidden />
                    <span className="num">{t.standings.length}</span> players
                  </span>
                  <span>
                    <span className="num">{decks}</span> {decks === 1 ? "decklist" : "decklists"}
                  </span>
                </span>
                {winner && (
                  <span className="mt-1 block truncate text-xs text-ink-2">
                    Won by {winner.name}
                    {winner.legend ? ` · ${winner.legend}` : ""}
                  </span>
                )}
              </span>
              <ChevronRight size={16} className="shrink-0 text-ink-4" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function TopDecks({ events, legend, legendOf }: { events: Tournament[]; legend: string; legendOf: LegendOf }) {
  const rows = events.flatMap((t) => topFinishes(t).map((s) => ({ t, s }))).filter(({ s }) => !legend || s.legend === legend);
  if (!rows.length) return <TournamentNotice title="No top decks match these filters" />;
  return (
    <div className="overflow-x-auto rounded-[var(--radius-panel)] border border-rule bg-sheet">
      <table className="w-full text-sm" data-testid="top-decks">
        <thead>
          <tr className="eyebrow border-b border-rule text-left">
            <th className="px-3 py-2 font-medium">Legend</th>
            <th className="px-3 py-2 text-right font-medium">Place</th>
            <th className="hidden px-3 py-2 font-medium sm:table-cell">Player</th>
            <th className="hidden px-3 py-2 font-medium md:table-cell">Event</th>
            <th className="px-3 py-2 font-medium" />
          </tr>
        </thead>
        <tbody>
          {rows.map(({ t, s }) => {
            const art = legendOf(s.legend);
            const href = `/tournaments/${t.tid}/${encodeURIComponent(s.id)}`;
            return (
              <tr key={`${t.tid}-${s.id}`} className="border-b border-rule-soft last:border-b-0 hover:bg-hover">
                <td className="px-3 py-2">
                  <Link href={href} className="flex min-w-0 items-center gap-3">
                    <span className="w-8 shrink-0">
                      <CardArt src={art?.imageUrl ?? null} alt="" className="rounded-[3px]" />
                    </span>
                    <span className="min-w-0">
                      <span className="block max-w-[12rem] truncate font-medium hover:text-quill sm:max-w-[16rem]">{s.legend ?? "Unknown Legend"}</span>
                      <span className="block truncate text-xs text-ink-3 sm:hidden">{s.name}</span>
                      <span className="block max-w-[12rem] truncate text-xs text-ink-3 md:hidden">
                        {t.name} · {fmtDate(t.startDate)}
                      </span>
                    </span>
                  </Link>
                </td>
                <td className="num px-3 py-2 text-right">
                  #{s.rank}
                  <span className="block text-xs text-ink-3">{recordOf(s)}</span>
                </td>
                <td className="hidden px-3 py-2 text-ink-2 sm:table-cell">{s.name}</td>
                <td className="hidden px-3 py-2 md:table-cell">
                  <span className="block max-w-[18rem] truncate text-ink-2">{t.name}</span>
                  <span className="num text-xs text-ink-3">
                    {fmtDate(t.startDate)} · {t.standings.length} players
                  </span>
                </td>
                <td className="px-3 py-2 text-right">
                  <Link href={href} className="text-quill hover:underline">
                    View
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
