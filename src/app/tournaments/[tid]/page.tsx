import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { db } from "@/lib/db";
import { deckCount, getTournament, placeOf, topdeckKey, TopdeckError, TOPDECK_URL, type Tournament } from "@/lib/tournaments/topdeck";
import { legendLookup } from "@/lib/tournaments/legends";
import { PageHeader } from "@/components/ui/PageHeader";
import { CardArt } from "@/components/cards/bits";
import { fmtDate, NoKeyNotice, recordOf, TopdeckCredit, TournamentNotice } from "@/components/tournaments/bits";
import { cn } from "@/lib/ui";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ tid: string }> };

async function load(tid: string): Promise<{ t: Tournament | null; error: string | null }> {
  try {
    return { t: await getTournament(tid), error: null };
  } catch (e) {
    return { t: null, error: e instanceof TopdeckError ? e.message : "Couldn't reach TopDeck.gg." };
  }
}

export async function generateMetadata({ params }: Params) {
  if (!topdeckKey()) return { title: "Tournament" };
  const { t } = await load((await params).tid);
  return { title: t?.name ?? "Tournament" };
}

export default async function TournamentPage({ params }: Params) {
  const { tid } = await params;
  const back = (
    <Link href="/tournaments" className="mb-5 inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink">
      <ArrowLeft size={15} aria-hidden /> Tournaments
    </Link>
  );
  if (!topdeckKey())
    return (
      <div className="mx-auto max-w-[1080px] px-4 py-6 md:px-8 md:py-8">
        {back}
        <NoKeyNotice />
      </div>
    );
  const { t, error } = await load(tid);
  if (error)
    return (
      <div className="mx-auto max-w-[1080px] px-4 py-6 md:px-8 md:py-8">
        {back}
        <TournamentNotice title="Tournament data isn't available right now">{error}</TournamentNotice>
      </div>
    );
  if (!t) notFound();
  const legendOf = await legendLookup(db);
  const cut = t.topCut;

  return (
    <div className="mx-auto max-w-[1080px] px-4 py-6 md:px-8 md:py-8">
      {back}
      <PageHeader
        title={t.name}
        description={
          <>
            <span className="num">{fmtDate(t.startDate)}</span>
            {placeOf(t) ? ` · ${placeOf(t)}` : ""} · <span className="num">{t.standings.length}</span> players · <span className="num">{deckCount(t)}</span> decklists
            {t.swissRounds ? (
              <>
                {" "}
                · <span className="num">{t.swissRounds}</span> Swiss rounds
              </>
            ) : null}
            {cut ? <> · Top <span className="num">{cut}</span> cut</> : null}
          </>
        }
        actions={
          <a href={`${TOPDECK_URL}/event/${t.tid}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-quill hover:underline">
            On TopDeck.gg <ExternalLink size={13} aria-hidden />
          </a>
        }
      />
      {deckCount(t) === 0 && <p className="mb-4 text-sm text-ink-3">The organiser hasn&apos;t published decklists for this event.</p>}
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
            {t.standings.map((s) => {
              const art = legendOf(s.legend);
              const href = `/tournaments/${t.tid}/${encodeURIComponent(s.id)}`;
              return (
                <tr key={s.id} className={cn("border-b border-rule-soft last:border-b-0", s.deck && "hover:bg-hover", cut > 0 && s.rank === cut && "border-b-rule-strong")} data-testid="standing-row">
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
                    {s.deck ? (
                      <Link href={href} className="whitespace-nowrap text-quill hover:underline">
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
      <TopdeckCredit />
    </div>
  );
}
