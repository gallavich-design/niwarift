import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { db } from "@/lib/db";
import { BOUNDRIFT_URL, BoundriftError, getEvent, SOURCE_LABEL, type EventDetail } from "@/lib/tournaments/boundrift";
import { legendLookup } from "@/lib/tournaments/legends";
import { PageHeader } from "@/components/ui/PageHeader";
import { CardArt } from "@/components/cards/bits";
import { EventTags, fmtDate, recordOf, SourceCredit, TournamentNotice } from "@/components/tournaments/bits";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ tid: string }> };

async function load(id: string): Promise<{ ev: EventDetail | null; error: string | null }> {
  try {
    return { ev: await getEvent(id), error: null };
  } catch (e) {
    return { ev: null, error: e instanceof BoundriftError ? e.message : "Couldn't load this event." };
  }
}

export async function generateMetadata({ params }: Params) {
  const { ev } = await load((await params).tid);
  return { title: ev?.name ?? "Tournament" };
}

export default async function TournamentPage({ params }: Params) {
  const { tid } = await params;
  const { ev, error } = await load(tid);
  const back = (
    <Link href="/tournaments" className="mb-5 inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink">
      <ArrowLeft size={15} aria-hidden /> Tournaments
    </Link>
  );
  if (error)
    return (
      <div className="mx-auto max-w-[1080px] px-4 py-6 md:px-8 md:py-8">
        {back}
        <TournamentNotice title="Tournament data isn't available right now">{error}</TournamentNotice>
      </div>
    );
  if (!ev) notFound();
  const legendOf = await legendLookup(db);
  const lists = ev.standings.filter((s) => s.hasDeck).length;

  return (
    <div className="mx-auto max-w-[1080px] px-4 py-6 md:px-8 md:py-8">
      {back}
      <PageHeader
        title={ev.name}
        description={
          <>
            <span className="num">{fmtDate(ev.start)}</span> · <span className="num">{ev.players.toLocaleString("en-US")}</span> players · <span className="num">{lists}</span> {lists === 1 ? "decklist" : "decklists"}
            {ev.place && <span className="mt-1 block">{ev.place}</span>}
          </>
        }
        actions={
          <span className="flex flex-col items-start gap-1 text-sm sm:items-end">
            <a href={`${BOUNDRIFT_URL}/events/${ev.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-quill hover:underline">
              On BoundRift <ExternalLink size={13} aria-hidden />
            </a>
            {ev.sourceUrl && (
              <a href={ev.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-quill hover:underline">
                On {SOURCE_LABEL[ev.source] ?? "the organiser's site"} <ExternalLink size={13} aria-hidden />
              </a>
            )}
          </span>
        }
      />
      <div className="-mt-3 mb-5 flex flex-wrap items-center gap-2">
        <EventTags category={ev.category} source={ev.source} live={ev.live} />
      </div>
      {ev.live && ev.provisional && <p className="mb-4 text-sm text-ink-3">The event is still running: standings are provisional until the round ends.</p>}
      {lists === 0 && ev.standings.length > 0 && (
        <p className="mb-4 text-sm text-ink-3">{ev.source === "playriftbound" ? "Riot's PlayRiftbound platform doesn't publish decklists, so this event has standings only." : "No decklists were published for this event."}</p>
      )}
      {ev.standings.length === 0 ? (
        <TournamentNotice title="No standings yet" />
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-panel)] border border-rule bg-sheet">
          <table className="w-full text-sm" data-testid="standings">
            <thead>
              <tr className="eyebrow border-b border-rule text-left">
                <th className="w-10 py-2 pr-1 pl-3 text-right font-medium">#</th>
                <th className="px-3 py-2 font-medium">Player</th>
                <th className="hidden px-3 py-2 font-medium sm:table-cell">Legend</th>
                <th className="px-3 py-2 text-right font-medium">Record</th>
                <th className="px-3 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {ev.standings.map((s) => {
                const art = legendOf(s.legend);
                return (
                  <tr key={s.playerId} className="border-b border-rule-soft last:border-b-0 hover:bg-hover" data-testid="standing-row">
                    <td className="num py-2 pr-1 pl-3 text-right text-ink-3">{s.rank}</td>
                    <td className="px-3 py-2">
                      <span className="block max-w-[11rem] truncate font-medium sm:max-w-[18rem]">{s.name}</span>
                      {s.legend && <span className="block max-w-[11rem] truncate text-xs text-ink-3 sm:hidden">{s.legend}</span>}
                    </td>
                    <td className="hidden px-3 py-2 sm:table-cell">
                      {s.legend ? (
                        <span className="flex items-center gap-2">
                          <span className="w-6 shrink-0">
                            <CardArt src={art?.imageUrl ?? null} alt="" className="rounded-[2px]" />
                          </span>
                          <span className="truncate text-ink-2">{s.legend}</span>
                        </span>
                      ) : (
                        <span className="text-ink-4">—</span>
                      )}
                    </td>
                    <td className="num px-3 py-2 text-right text-ink-2">{recordOf(s)}</td>
                    <td className="px-3 py-2 text-right">
                      {s.hasDeck ? (
                        <Link href={`/tournaments/${ev.id}/${s.playerId}`} className="whitespace-nowrap text-quill hover:underline">
                          <span className="hidden sm:inline">View deck</span>
                          <span className="sm:hidden">Deck</span>
                        </Link>
                      ) : (
                        <span className="whitespace-nowrap text-xs text-ink-4">No list</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <SourceCredit />
    </div>
  );
}
