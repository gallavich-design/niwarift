import Link from "next/link";
import { CalendarPlus, ExternalLink, MapPin, Plus } from "lucide-react";
import { db } from "@/lib/db";
import { getCurrentUserId } from "@/lib/currentUser";
import { dayKey } from "@/config/app";
import { formatMoney } from "@/lib/money/money";
import { dayOfMonth, groupEvents, HOME_CITY, monthShort, OFFICIAL_EVENTS_URL, ordinal, relativeDay, resultLine, timeOfDay, weekday, type EventStatus } from "@/lib/events/events";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/ui";
import { StatusSelect } from "./StatusSelect";

export const dynamic = "force-dynamic";
export const metadata = { title: "Events" };

type SP = { city?: string; saved?: string; past?: string };

export default async function EventsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const userId = await getCurrentUserId();
  const [events, venues] = await Promise.all([
    db.event.findMany({ where: { userId }, include: { venue: true, deck: { select: { id: true, name: true } } } }),
    db.venue.findMany({ where: { userId }, orderBy: { name: "asc" }, include: { _count: { select: { events: true } } } }),
  ]);
  const otherCities = [...new Set(venues.map((v) => v.city).filter((c) => c !== HOME_CITY))];
  const allCities = sp.city === "all";
  // Bangkok first: events at a Bangkok venue, or with no venue yet.
  const shown = allCities ? events : events.filter((e) => !e.venue || e.venue.city === HOME_CITY);
  const g = groupEvents(shown);
  const pastLimit = sp.past === "all" ? Infinity : 10;

  const year = dayKey().slice(0, 4);
  const wentThisYear = events.filter((e) => e.status === "ATTENDED" && dayKey(e.startsAt).startsWith(year));
  const fees = wentThisYear.reduce((a, e) => a + (e.currency === "THB" ? (e.entryFee ?? 0) : 0), 0);
  const best = wentThisYear.filter((e) => e.placing).sort((a, b) => a.placing! - b.placing!)[0];
  const href = (patch: Partial<SP>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ city: sp.city, past: sp.past, ...patch })) if (v) p.set(k, v);
    const q = p.toString();
    return q ? `/events?${q}` : "/events";
  };

  return (
    <div className="mx-auto max-w-[1080px] px-4 py-6 md:px-8 md:py-8">
      <PageHeader
        title="Events"
        description="Riftbound events you're keeping an eye on — Bangkok first."
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button asChild variant="secondary">
              <a href={OFFICIAL_EVENTS_URL} target="_blank" rel="noreferrer">
                Find events <ExternalLink size={14} aria-hidden />
              </a>
            </Button>
            <Button asChild>
              <Link href="/events/new" data-testid="add-event">
                <Plus size={15} aria-hidden /> Add event
              </Link>
            </Button>
          </div>
        }
      />

      {otherCities.length > 0 && (
        <div role="group" aria-label="City" className="mb-5 inline-flex rounded-[var(--radius-control)] border border-rule bg-inset p-0.5 text-[13px]">
          {[
            { key: "", label: HOME_CITY },
            { key: "all", label: "All cities" },
          ].map((o) => (
            <Link key={o.label} href={href({ city: o.key || undefined })} aria-current={(sp.city ?? "") === o.key ? "true" : undefined} className={cn("inline-flex h-7 items-center rounded-[3px] px-2.5", (sp.city ?? "") === o.key ? "bg-sheet font-medium text-ink shadow-[0_0_0_1px_var(--rule)]" : "text-ink-3 hover:text-ink")}>
              {o.label}
            </Link>
          ))}
        </div>
      )}

      {events.length === 0 ? (
        <div className="rounded-[var(--radius-panel)] border border-dashed border-rule-strong px-6 py-12 text-center" data-testid="events-empty">
          <p className="font-medium">No events yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-ink-3">
            Find a Nexus Night or tournament on the official event finder or your store&rsquo;s page, then add it here with its link — you&rsquo;ll see what&rsquo;s on this week, what you&rsquo;ve signed up for, and how you did.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button asChild variant="secondary">
              <a href={OFFICIAL_EVENTS_URL} target="_blank" rel="noreferrer">
                Find events <ExternalLink size={14} aria-hidden />
              </a>
            </Button>
            <Button asChild>
              <Link href="/events/new">Add event</Link>
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-8">
            <Section title="This week" testid="events-week" empty="Nothing on in the next 7 days." events={g.thisWeek} savedId={sp.saved} />
            <Section title="Later" testid="events-later" empty={g.thisWeek.length ? null : "Nothing coming up — add the next one you find."} events={g.later} savedId={sp.saved} />
            {g.past.length > 0 && (
              <div>
                <Section title="Past" testid="events-past" events={g.past.slice(0, pastLimit)} savedId={sp.saved} past />
                {g.past.length > pastLimit && (
                  <Link href={href({ past: "all" })} className="mt-3 inline-block text-sm text-quill hover:underline">
                    Show all {g.past.length} past events
                  </Link>
                )}
              </div>
            )}
          </div>

          <aside className="space-y-4" aria-label="Summary and venues">
            <section className="rounded-[var(--radius-panel)] border border-rule bg-sheet p-4" data-testid="events-summary">
              <h2 className="eyebrow mb-3">{year} so far</h2>
              <dl className="grid grid-cols-3 gap-3 text-center">
                <div>
                  <dd className="num text-[22px] leading-tight font-semibold">{wentThisYear.length}</dd>
                  <dt className="text-[11px] text-ink-3">events went</dt>
                </div>
                <div>
                  <dd className="num text-[22px] leading-tight font-semibold">{formatMoney(fees, "THB", { compact: true })}</dd>
                  <dt className="text-[11px] text-ink-3">entry fees</dt>
                </div>
                <div>
                  <dd className="num text-[22px] leading-tight font-semibold">{best ? ordinal(best.placing!) : "—"}</dd>
                  <dt className="text-[11px] text-ink-3">best finish</dt>
                </div>
              </dl>
            </section>
            <section className="rounded-[var(--radius-panel)] border border-rule bg-sheet p-4" data-testid="venues">
              <h2 className="eyebrow mb-3">Venues</h2>
              {venues.length === 0 ? (
                <p className="text-sm text-ink-3">Venues you add with an event show up here.</p>
              ) : (
                <ul className="space-y-2.5">
                  {venues.map((v) => (
                    <li key={v.id} className="flex items-start justify-between gap-2 text-sm">
                      <span className="min-w-0">
                        <Link href={`/events/venues/${v.id}`} className="font-medium hover:text-quill">
                          {v.name}
                        </Link>
                        <span className="block truncate text-xs text-ink-3">
                          {[v.area, v.city !== HOME_CITY ? v.city : null].filter(Boolean).join(" · ") || v.city} · <span className="num">{v._count.events}</span> {v._count.events === 1 ? "event" : "events"}
                        </span>
                      </span>
                      {v.mapUrl && (
                        <a href={v.mapUrl} target="_blank" rel="noreferrer" className="shrink-0 text-ink-3 hover:text-quill" aria-label={`Map for ${v.name}`}>
                          <MapPin size={15} />
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <p className="text-xs text-ink-3">
              The app can&rsquo;t read the official event listings for you (Riot&rsquo;s terms don&rsquo;t allow it), so events are the ones you add. Each keeps its official link.
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}

type Row = Awaited<ReturnType<typeof db.event.findMany<{ include: { venue: true; deck: { select: { id: true; name: true } } } }>>>[number];

function Section({ title, events, empty, testid, savedId, past }: { title: string; events: Row[]; empty?: string | null; testid: string; savedId?: string; past?: boolean }) {
  if (!events.length && !empty) return null;
  return (
    <section aria-labelledby={`${testid}-h`} data-testid={testid}>
      <h2 id={`${testid}-h`} className="mb-3 flex items-baseline gap-2 text-[13px] font-semibold tracking-wide uppercase">
        {title} {events.length > 0 && <span className="num text-ink-3">{events.length}</span>}
      </h2>
      {events.length === 0 ? (
        <p className="rounded-[var(--radius-panel)] border border-dashed border-rule-strong px-4 py-5 text-center text-sm text-ink-3">{empty}</p>
      ) : (
        <ul className="overflow-hidden rounded-[var(--radius-panel)] border border-rule bg-sheet">
          {events.map((e) => (
            <EventRow key={e.id} e={e} past={past} highlight={e.id === savedId} />
          ))}
        </ul>
      )}
    </section>
  );
}

function EventRow({ e, past, highlight }: { e: Row; past?: boolean; highlight?: boolean }) {
  const rel = past ? null : relativeDay(e.startsAt);
  const result = resultLine(e);
  const fee = e.entryFee != null ? (e.entryFee === 0 ? "Free" : formatMoney(e.entryFee, e.currency)) : null;
  return (
    <li className={cn("flex gap-4 border-b border-rule-soft px-4 py-3.5 last:border-b-0", highlight && "bg-quill-tint/40", past && e.status === "SKIPPED" && "opacity-60")} data-testid="event-row">
      <div className={cn("flex w-12 shrink-0 flex-col items-center rounded-[var(--radius-control)] border py-1.5 text-center", past ? "border-rule bg-inset" : "border-quill/30 bg-quill-tint")} aria-hidden>
        <span className={cn("text-[10px] font-semibold uppercase", past ? "text-ink-3" : "text-quill")}>{weekday(e.startsAt)}</span>
        <span className="num text-lg leading-tight font-semibold">{dayOfMonth(e.startsAt)}</span>
        <span className="text-[10px] text-ink-3 uppercase">{monthShort(e.startsAt)}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-ink-3">
          {rel && <span className="mr-1.5 font-semibold text-quill">{rel}</span>}
          <span className="num">
            {timeOfDay(e.startsAt)}
            {e.endsAt ? `–${timeOfDay(e.endsAt)}` : ""}
          </span>
          {e.kind && <> · {e.kind}</>}
          {e.gameFormat && <> · {e.gameFormat}</>}
        </p>
        <Link href={`/events/${e.id}/edit`} className="mt-0.5 block truncate font-medium hover:text-quill">
          {e.title}
        </Link>
        <p className="mt-0.5 truncate text-sm text-ink-2">
          {e.venue ? (
            <>
              {e.venue.mapUrl ? (
                <a href={e.venue.mapUrl} target="_blank" rel="noreferrer" className="hover:text-quill hover:underline">
                  {e.venue.name}
                </a>
              ) : (
                e.venue.name
              )}
              {e.venue.area && <span className="text-ink-3"> · {e.venue.area}</span>}
              {e.venue.city !== HOME_CITY && <span className="text-ink-3"> · {e.venue.city}</span>}
            </>
          ) : (
            <span className="text-ink-3">No venue</span>
          )}
          {fee && <span className="num text-ink-3"> · {fee}</span>}
        </p>
        {past && (result || e.deck) && (
          <p className="mt-1 text-sm" data-testid="event-result">
            {result && <span className="num font-medium">{result}</span>}
            {e.deck && (
              <>
                {result && <span className="text-ink-3"> · </span>}
                <Link href={`/decks/${e.deck.id}`} className="text-quill hover:underline">
                  {e.deck.name}
                </Link>
              </>
            )}
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <StatusSelect id={e.id} status={e.status as EventStatus} title={e.title} />
          {e.url && (
            <a href={e.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-quill hover:underline">
              Event page <ExternalLink size={12} aria-hidden />
            </a>
          )}
          {!past && (
            <a href={`/events/${e.id}/ics`} className="inline-flex items-center gap-1 text-xs text-ink-3 hover:text-quill" data-testid="event-ics">
              <CalendarPlus size={13} aria-hidden /> Add to calendar
            </a>
          )}
          {past && e.status !== "SKIPPED" && !result && (
            <Link href={`/events/${e.id}/edit`} className="text-xs text-ink-3 hover:text-quill">
              Add your result
            </Link>
          )}
        </div>
      </div>
    </li>
  );
}
