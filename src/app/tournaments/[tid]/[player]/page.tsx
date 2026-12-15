import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, Check, X } from "lucide-react";
import { db } from "@/lib/db";
import { getCurrentUserId } from "@/lib/currentUser";
import { dayKey } from "@/config/app";
import { getFx, getSettings } from "@/lib/prices/data";
import { loadBannedNames, loadDeckCards, loadDeckPricing } from "@/lib/decks/data";
import { costDeck } from "@/lib/decks/cost";
import { validateDeck } from "@/lib/decks/validate";
import { SECTION_LABEL, type Section } from "@/lib/decks/types";
import { formatMoney } from "@/lib/money/money";
import { BoundriftError, getDeck, getEvent } from "@/lib/tournaments/boundrift";
import { resolveTournamentDeck } from "@/lib/tournaments/resolve";
import { CardArt } from "@/components/cards/bits";
import { PageHeader } from "@/components/ui/PageHeader";
import { fmtDate, recordOf, SourceCredit, TournamentNotice } from "@/components/tournaments/bits";
import { cn } from "@/lib/ui";
import { ImportButton } from "./ImportButton";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ tid: string; player: string }> };
const ORDER: Section[] = ["LEGEND", "CHAMPION", "MAIN", "BATTLEFIELDS", "RUNES", "SIDEBOARD"];

async function load(eventId: string, playerId: string) {
  try {
    const [ev, deck] = await Promise.all([getEvent(eventId), getDeck(eventId, playerId)]);
    return { ev, deck, error: null };
  } catch (e) {
    return { ev: null, deck: null, error: e instanceof BoundriftError ? e.message : "Couldn't load this deck." };
  }
}

export async function generateMetadata({ params }: Params) {
  const { tid, player } = await params;
  const { ev, deck } = await load(tid, player);
  const s = ev?.standings.find((x) => x.playerId === player);
  return { title: deck ? `${deck.legend ?? s?.legend ?? "Deck"}${s ? ` · ${s.name}` : ""}` : "Tournament deck" };
}

export default async function TournamentDeckPage({ params }: Params) {
  const { tid, player } = await params;
  const wrap = (body: React.ReactNode) => <div className="mx-auto max-w-[1080px] px-4 py-6 md:px-8 md:py-8">{body}</div>;
  const { ev, deck, error } = await load(tid, player);
  if (error)
    return wrap(
      <>
        <BackLink href={`/tournaments/${tid}`} label="Event" />
        <TournamentNotice title="Tournament data isn't available right now">{error}</TournamentNotice>
      </>,
    );
  if (!ev) notFound();
  const s = ev.standings.find((x) => x.playerId === player);
  if (!deck)
    return wrap(
      <>
        <BackLink href={`/tournaments/${ev.id}`} label={ev.name} />
        <TournamentNotice title={`${s?.name ?? "This player"} has no published decklist`} />
      </>,
    );

  const userId = await getCurrentUserId();
  const { lines, unrecognized } = await resolveTournamentDeck(db, deck.zones);
  const cardIds = [...new Set(lines.map((l) => l.cardId))];
  const settings = await getSettings(db, userId);
  const fx = await getFx(db, settings.fxOverrides);
  const display = settings.displayCurrency;
  const canPrice = !!fx.table[display];
  const [cards, pricing, banned] = await Promise.all([
    loadDeckCards(db, cardIds),
    loadDeckPricing(db, userId, cardIds, settings.defaultValuationSource, fx.table, display), // also the printings' pictures
    loadBannedNames(db),
  ]);
  const cost = costDeck(lines, new Map(), pricing);
  const unitOf = new Map(cost.lines.map((l) => [l.cardId, l.normal?.unit ?? null]));
  // Pictures live on printings; many cards have none of their own (same rule as the deck editor).
  const imageOf = (cardId: string) => {
    const p = pricing.get(cardId);
    const def = p?.variants.find((v) => v.variantId === p.defaultVariantId && v.imageUrl) ?? p?.variants.find((v) => v.imageUrl);
    return def?.imageUrl ?? cards.get(cardId)?.imageUrl ?? null;
  };
  const v = validateDeck(lines, cards, { today: dayKey(), bannedNames: banned });
  const legendLine = lines.find((l) => l.section === "LEGEND");
  const legendName = (legendLine && cards.get(legendLine.cardId)?.name) ?? deck.legend ?? s?.legend ?? "Tournament deck";
  const copies = lines.filter((l) => l.section !== "SIDEBOARD").reduce((n, l) => n + l.quantity, 0);

  return wrap(
    <>
      <BackLink href={`/tournaments/${ev.id}`} label={ev.name} />
      <PageHeader
        title={legendName}
        description={
          <>
            {s ? (
              <>
                {s.name} · <span className="num">#{s.rank}</span> of <span className="num">{ev.standings.length}</span> · <span className="num">{recordOf(s)}</span> ·{" "}
              </>
            ) : null}
            {ev.name}, <span className="num">{fmtDate(ev.start)}</span>
          </>
        }
        actions={<ImportButton eventId={ev.id} playerId={player} />}
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Stat label="Deck value">{canPrice ? <span className="num">{formatMoney(cost.value, display)}</span> : <span className="text-ink-3">—</span>}</Stat>
        <Stat label="Cheapest to build">{canPrice ? <span className="num">{formatMoney(cost.budgetValue, display)}</span> : <span className="text-ink-3">—</span>}</Stat>
        <Stat label="Legal today">
          <span className={cn("inline-flex items-center gap-1", v.legal ? "text-gain" : "text-loss")} data-testid="tournament-deck-legal">
            {v.legal ? <Check size={16} aria-hidden /> : <X size={16} aria-hidden />}
            {v.legal ? "Legal" : `${v.issues.length} ${v.issues.length === 1 ? "issue" : "issues"}`}
          </span>
        </Stat>
      </div>
      {!v.legal && (
        <ul className="mb-6 space-y-1 text-sm text-loss">
          {v.issues.map((i, n) => (
            <li key={n}>{i.message}</li>
          ))}
        </ul>
      )}
      {unrecognized.length > 0 && (
        <div className="mb-6 flex gap-2 rounded-[var(--radius-panel)] border border-rule bg-inset p-3 text-sm" data-testid="tournament-unmatched">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-ink-3" aria-hidden />
          <p>
            {unrecognized.length} {unrecognized.length === 1 ? "card isn't" : "cards aren't"} in the catalogue yet: {unrecognized.map((u) => `${u.quantity} ${u.name}`).join(", ")}. If you import the deck, you can match {unrecognized.length === 1 ? "it" : "them"} by hand on the deck page.
          </p>
        </div>
      )}

      <div className="grid gap-x-8 gap-y-6 md:grid-cols-2" data-testid="tournament-deck">
        {ORDER.map((section) => {
          const rows = lines.filter((l) => l.section === section);
          if (!rows.length) return null;
          const n = rows.reduce((a, l) => a + l.quantity, 0);
          return (
            <section key={section} className={cn(section === "MAIN" && "md:row-span-3")}>
              <h2 className="eyebrow mb-2 flex justify-between border-b border-rule pb-1.5">
                <span>{SECTION_LABEL[section]}</span>
                <span className="num">{n}</span>
              </h2>
              <ul>
                {rows.map((l) => {
                  const c = cards.get(l.cardId);
                  const unit = unitOf.get(l.cardId);
                  const landscape = c?.orientation === "landscape";
                  return (
                    <li key={`${section}-${l.cardId}`} className="flex items-center gap-3 border-b border-rule-soft py-1.5 last:border-b-0">
                      <span className="num w-5 shrink-0 text-right text-ink-2">{l.quantity}</span>
                      <span className={cn("w-7 shrink-0", landscape && "w-9")}>
                        <CardArt src={imageOf(l.cardId)} alt="" landscape={landscape} className="rounded-[2px]" />
                      </span>
                      <Link href={`/cards/${l.cardId}`} className="min-w-0 flex-1 truncate hover:text-quill">
                        {c?.name ?? "Unknown card"}
                      </Link>
                      {canPrice && <span className="num shrink-0 text-xs text-ink-3">{unit != null ? formatMoney(unit, display) : "—"}</span>}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
      <p className="mt-6 text-xs text-ink-3">
        <span className="num">{copies}</span> cards, not counting the sideboard. Prices are for each card&apos;s standard printing.
      </p>
      <SourceCredit />
    </>,
  );
}

function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="mb-5 inline-flex max-w-full items-center gap-1.5 text-sm text-ink-3 hover:text-ink">
      <ArrowLeft size={15} className="shrink-0" aria-hidden /> <span className="truncate">{label}</span>
    </Link>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[var(--radius-panel)] border border-rule bg-sheet p-4">
      <p className="eyebrow">{label}</p>
      <p className="mt-1 text-xl font-semibold">{children}</p>
    </div>
  );
}
