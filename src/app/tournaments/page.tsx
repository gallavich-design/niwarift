import Link from "next/link";
import { ChevronRight, MapPin, Users } from "lucide-react";
import { db } from "@/lib/db";
import { BoundriftError, CATEGORY_LABEL, recentEvents, searchEvents, topDecks, WINDOW_DAYS, type EventSummary, type TopDecks } from "@/lib/tournaments/boundrift";
import { legendLookup } from "@/lib/tournaments/legends";
import { PageHeader } from "@/components/ui/PageHeader";
import { CardArt } from "@/components/cards/bits";
import { hrefWith, Toggle } from "@/components/market/bits";
import { EventTags, fmtDate, recordOf, SourceCredit, TournamentNotice } from "@/components/tournaments/bits";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tournaments" };

const PATH = "/tournaments";
const SIZES = ["16", "32", "64", "128", "256"];
const CATEGORIES = ["regional", "showdown", "skirmish", "nexus_nights", "open_play", "other"];
type SP = Record<string, string | undefined>;
type LegendOf = Awaited<ReturnType<typeof legendLookup>>;

export default async function TournamentsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const view = sp.view === "decks" ? "decks" : "events";
  const min = SIZES.includes(sp.min ?? "") ? Number(sp.min) : 0;
  const q = (sp.q ?? "").trim();
  const cat = CATEGORIES.includes(sp.cat ?? "") ? sp.cat! : "";
  const legendOf = await legendLookup(db);

  let error: string | null = null;
  let events: EventSummary[] = [];
  let decks: TopDecks | null = null;
  let legends: string[] = [];
  try {
    if (view === "events") {
      events = (q ? await searchEvents(q) : await recentEvents()).filter((e) => e.players >= min && (!cat || e.category === cat));
    } else {
      const [filtered, all] = await Promise.all([topDecks({ legend: sp.legend, minPlayers: min }), sp.legend ? topDecks({ minPlayers: min }) : null]);
      decks = filtered;
      legends = (all ?? filtered).legends.map((l) => l.name).sort((a, b) => a.localeCompare(b));
      if (sp.legend && !legends.includes(sp.legend)) legends.unshift(sp.legend);
    }
  } catch (e) {
    error = e instanceof BoundriftError ? e.message : "Couldn't load tournaments.";
  }

  return (
    <div className="mx-auto max-w-[1080px] px-4 py-6 md:px-8 md:py-8">
      <PageHeader title="Tournaments" description={<>Riftbound Constructed events and their top decklists from the last {WINDOW_DAYS} days.</>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Show" className="inline-flex rounded-[var(--radius-control)] border border-rule bg-inset p-0.5 text-[13px]">
          <Toggle href={hrefWith(PATH, { min: sp.min }, {})} active={view === "events"}>
            Events
          </Toggle>
          <Toggle href={hrefWith(PATH, { min: sp.min }, { view: "decks" })} active={view === "decks"}>
            Top decks
          </Toggle>
        </div>
        <Filters sp={sp} view={view} legends={legends} />
      </div>
      {error ? (
        <TournamentNotice title="Tournament data isn't available right now">{error}</TournamentNotice>
      ) : view === "events" ? (
        <EventList events={events} searched={!!q} />
      ) : (
        <TopDeckTable decks={decks!} legendOf={legendOf} />
      )}
      <SourceCredit />
    </div>
  );
}

function Filters({ sp, view, legends }: { sp: SP; view: string; legends: string[] }) {
  const select = "h-9 rounded-[var(--radius-control)] border border-rule-strong bg-sheet px-2 text-sm";
  return (
    <form method="get" action={PATH} className="flex flex-wrap items-center gap-2 sm:ml-auto">
      {view === "decks" && <input type="hidden" name="view" value="decks" />}
      {view === "events" && (
        <>
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Find any event" aria-label="Find an event by name or city" className="h-9 w-40 rounded-[var(--radius-control)] border border-rule-strong bg-sheet px-3 text-sm" />
          <select name="cat" defaultValue={sp.cat ?? ""} aria-label="Event type" className={select}>
            <option value="">All types</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </option>
            ))}
          </select>
        </>
      )}
      <select name="min" defaultValue={sp.min ?? ""} aria-label="Event size" className={select}>
        <option value="">Any size</option>
        {SIZES.map((s) => (
          <option key={s} value={s}>
            {s}+ players
          </option>
        ))}
      </select>
      {view === "decks" && (
        <select name="legend" defaultValue={sp.legend ?? ""} aria-label="Legend" className={`${select} max-w-[14rem]`}>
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

function EventList({ events, searched }: { events: EventSummary[]; searched: boolean }) {
  if (!events.length) return <TournamentNotice title={searched ? "No events found" : "No events match these filters"} />;
  return (
    <ul className="grid grid-cols-1 gap-3" data-testid="event-list">
      {events.map((e) => (
        <li key={e.id} className="min-w-0">
          <Link href={`/tournaments/${e.id}`} className="flex items-center gap-4 rounded-[var(--radius-panel)] border border-rule bg-sheet p-4 hover:border-rule-strong" data-testid="event-row">
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 truncate text-[15px] font-semibold">{e.name}</span>
                <EventTags category={e.category} source={e.source} live={e.live} />
              </span>
              <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
                <span className="num">{fmtDate(e.start)}</span>
                <span className="inline-flex items-center gap-1">
                  <Users size={12} aria-hidden />
                  <span className="num">{e.players.toLocaleString("en-US")}</span> players
                </span>
              </span>
              {e.place && (
                <span className="mt-1 flex min-w-0 items-center gap-1 text-xs text-ink-3">
                  <MapPin size={12} className="shrink-0" aria-hidden />
                  <span className="truncate">{e.place}</span>
                </span>
              )}
            </span>
            <ChevronRight size={16} className="shrink-0 text-ink-4" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function TopDeckTable({ decks, legendOf }: { decks: TopDecks; legendOf: LegendOf }) {
  if (!decks.rows.length) return <TournamentNotice title="No top decks match these filters" />;
  return (
    <>
      <p className="mb-3 text-sm text-ink-3">
        Top 8 finishes with a published list ·{" "}
        {decks.total > decks.rows.length ? (
          <>
            newest <span className="num">{decks.rows.length}</span> of <span className="num">{decks.total}</span>, pick a Legend to narrow it down
          </>
        ) : (
          <>
            <span className="num">{decks.total}</span> {decks.total === 1 ? "list" : "lists"}
          </>
        )}
      </p>
      <div className="overflow-x-auto rounded-[var(--radius-panel)] border border-rule bg-sheet">
        <table className="w-full text-sm" data-testid="top-decks">
          <thead>
            <tr className="eyebrow border-b border-rule text-left">
              <th className="px-3 py-2 font-medium">Legend</th>
              <th className="px-3 py-2 text-right font-medium">Place</th>
              <th className="hidden px-3 py-2 font-medium sm:table-cell">Player</th>
              <th className="hidden px-3 py-2 font-medium md:table-cell">Event</th>
              <th className="hidden px-3 py-2 font-medium sm:table-cell" />
            </tr>
          </thead>
          <tbody>
            {decks.rows.map((r) => {
              const art = legendOf(r.legend);
              const href = `/tournaments/${r.eventId}/${r.playerId}`;
              return (
                <tr key={`${r.eventId}-${r.playerId}`} className="border-b border-rule-soft last:border-b-0 hover:bg-hover">
                  <td className="px-3 py-2">
                    <Link href={href} className="flex min-w-0 items-center gap-3">
                      <span className="w-8 shrink-0">
                        <CardArt src={art?.imageUrl ?? null} alt="" className="rounded-[3px]" />
                      </span>
                      <span className="min-w-0">
                        <span className="block max-w-[12rem] truncate font-medium hover:text-quill sm:max-w-[16rem]">{r.legend ?? "Unknown Legend"}</span>
                        <span className="block max-w-[12rem] truncate text-xs text-ink-3 sm:hidden">{r.player}</span>
                        <span className="block max-w-[12rem] truncate text-xs text-ink-3 md:hidden">{r.eventName}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="num px-3 py-2 text-right">
                    <Link href={href} className="block">
                      #{r.rank}
                    </Link>
                    <span className="block text-xs text-ink-3">{recordOf(r)}</span>
                  </td>
                  <td className="hidden px-3 py-2 text-ink-2 sm:table-cell">
                    <span className="block max-w-[10rem] truncate">{r.player}</span>
                  </td>
                  <td className="hidden px-3 py-2 md:table-cell">
                    <span className="block max-w-[18rem] truncate text-ink-2">{r.eventName}</span>
                  </td>
                  <td className="hidden px-3 py-2 text-right sm:table-cell">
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
    </>
  );
}
