import Link from "next/link";
import { TrendingDown, TrendingUp } from "lucide-react";
import { db } from "@/lib/db";
import { getCurrentUserId } from "@/lib/currentUser";
import { getFx, getSettings, missingRates } from "@/lib/prices/data";
import { compareDay, marketMoves, PERIODS, topMovers, type DayPrice, type MarketMove, type Period } from "@/lib/prices/movers";
import { ART_LABEL, type VariantArt } from "@/lib/domain/enums";
import { formatMoney } from "@/lib/money/money";
import { CardArt, Ticker } from "@/components/cards/bits";
import { Delta } from "@/components/money/Money";
import { PageHeader } from "@/components/ui/PageHeader";
import { cn } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Market" };

const SOURCE = "TCGPLAYER";
const PERIOD_LABEL: Record<Period, string> = { "1d": "1 day", "7d": "7 days", "30d": "30 days" };

async function pricesOn(day: string) {
  const rows = await db.priceSnapshot.findMany({ where: { source: SOURCE, day }, select: { variantId: true, market: true, mid: true, low: true, currency: true } });
  const m = new Map<string, DayPrice>();
  for (const r of rows) {
    const amount = r.market ?? r.mid ?? r.low;
    if (amount != null) m.set(r.variantId, { amount, currency: r.currency });
  }
  return m;
}

export default async function MarketPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const sp = await searchParams;
  const period: Period = sp.period && sp.period in PERIODS ? (sp.period as Period) : "7d";
  const userId = await getCurrentUserId();
  const settings = await getSettings(db, userId);
  const fx = await getFx(db, settings.fxOverrides);
  const display = settings.displayCurrency;

  const days = (await db.priceSnapshot.findMany({ where: { source: SOURCE }, distinct: ["day"], select: { day: true }, orderBy: { day: "desc" }, take: 400 })).map((d) => d.day);
  const latest = days[0] ?? null;
  const from = latest ? compareDay(days, latest, PERIODS[period]) : null;
  const missingFx = missingRates(fx.table, [display]).length > 0;

  let result: ReturnType<typeof topMovers> | null = null;
  let info = new Map<string, Awaited<ReturnType<typeof loadInfo>>[number]>();
  if (latest && from && !missingFx) {
    const [a, b] = await Promise.all([pricesOn(from), pricesOn(latest)]);
    result = topMovers(marketMoves(a, b, fx.table, display), 10);
    const ids = [...result.gainers, ...result.losers].map((m) => m.variantId);
    info = new Map((await loadInfo(ids)).map((v) => [v.id, v]));
  }

  return (
    <div className="mx-auto max-w-[1080px] px-4 py-6 md:px-8 md:py-8">
      <PageHeader
        title="Market"
        description={
          latest && from ? (
            <>
              TCGplayer market prices, <span className="num">{from}</span> → <span className="num">{latest}</span>. Ranked by how much each printing&rsquo;s value changed.
            </>
          ) : (
            "TCGplayer market prices, ranked by how much each printing's value changed."
          )
        }
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Period" className="inline-flex rounded-[var(--radius-control)] border border-rule bg-inset p-0.5 text-[13px]">
          {(Object.keys(PERIODS) as Period[]).map((p) => (
            <Link
              key={p}
              href={p === "7d" ? "/dashboard" : `/dashboard?period=${p}`}
              aria-current={p === period ? "true" : undefined}
              scroll={false}
              className={cn("inline-flex h-8 items-center rounded-[3px] px-3", p === period ? "bg-sheet font-medium text-ink shadow-[0_0_0_1px_var(--rule)]" : "text-ink-3 hover:text-ink")}
            >
              {PERIOD_LABEL[p]}
            </Link>
          ))}
        </div>
        {result && (
          <p className="text-sm text-ink-3" data-testid="market-breadth">
            <span className="num text-gain">{result.up.toLocaleString("en-US")}</span> up · <span className="num text-loss">{result.down.toLocaleString("en-US")}</span> down ·{" "}
            <span className="num">{result.flat.toLocaleString("en-US")}</span> unchanged
          </p>
        )}
      </div>

      {!latest ? (
        <Notice>No prices yet. Run the price job in Settings → Update prices now.</Notice>
      ) : missingFx ? (
        <Notice>
          No exchange rate for {display} yet. Update prices or set a rate in{" "}
          <Link href="/settings#money" className="text-quill hover:underline">
            Settings
          </Link>
          .
        </Notice>
      ) : !from ? (
        <Notice>
          Not enough price history for {PERIOD_LABEL[period]} yet — the oldest prices are from <span className="num">{days.at(-1)}</span>. Each daily price job adds a day.
        </Notice>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <MoverList title="Top 10 gainers" icon={<TrendingUp size={15} aria-hidden className="text-gain" />} items={result!.gainers} info={info} currency={display} empty="Nothing went up." testid="top-gainers" />
          <MoverList title="Top 10 losers" icon={<TrendingDown size={15} aria-hidden className="text-loss" />} items={result!.losers} info={info} currency={display} empty="Nothing went down." testid="top-losers" />
        </div>
      )}
    </div>
  );
}

async function loadInfo(ids: string[]) {
  const vs = await db.cardVariant.findMany({
    where: { id: { in: ids } },
    select: { id: true, collectorNumber: true, art: true, finish: true, imageUrl: true, set: { select: { code: true } }, card: { select: { id: true, name: true, imageUrl: true, orientation: true } } },
  });
  return vs.map((v) => ({
    id: v.id,
    cardId: v.card.id,
    name: v.card.name,
    setCode: v.set.code,
    number: v.collectorNumber,
    printing: `${ART_LABEL[v.art as VariantArt] ?? v.art} · ${v.finish === "FOIL" ? "Foil" : "Normal"}`,
    imageUrl: v.imageUrl ?? v.card.imageUrl,
    landscape: v.card.orientation === "landscape",
  }));
}

function Notice({ children }: { children: React.ReactNode }) {
  return <p className="rounded-[var(--radius-panel)] border border-dashed border-rule-strong px-4 py-8 text-center text-sm text-ink-3">{children}</p>;
}

function MoverList({
  title,
  icon,
  items,
  info,
  currency,
  empty,
  testid,
}: {
  title: string;
  icon: React.ReactNode;
  items: MarketMove[];
  info: Map<string, Awaited<ReturnType<typeof loadInfo>>[number]>;
  currency: string;
  empty: string;
  testid: string;
}) {
  return (
    <section className="rounded-[var(--radius-panel)] border border-rule bg-sheet" data-testid={testid} aria-label={title}>
      <h2 className="eyebrow flex items-center gap-2 border-b border-rule px-4 py-2.5">
        {icon}
        {title}
      </h2>
      {items.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-ink-3">{empty}</p>
      ) : (
        <ol>
          {items.map((m, i) => {
            const v = info.get(m.variantId);
            if (!v) return null;
            return (
              <li key={m.variantId} className="border-b border-rule-soft last:border-b-0">
                <Link href={`/cards/${v.cardId}?v=${v.id}`} className="grid grid-cols-[1.25rem_2rem_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2.5 hover:bg-hover">
                  <span className="num text-right text-xs text-ink-3">{i + 1}</span>
                  <span className={cn(v.landscape && "w-10")}>
                    <CardArt src={v.imageUrl} alt="" landscape={v.landscape} className="rounded-[3px]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{v.name}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-ink-3">
                      <Ticker setCode={v.setCode} number={v.number} />
                      <span className="truncate">{v.printing}</span>
                    </span>
                    <span className="num mt-0.5 block text-xs text-ink-3">
                      {formatMoney(m.from, currency)} → {formatMoney(m.to, currency)}
                    </span>
                  </span>
                  <span className="text-right text-sm">
                    <Delta amount={m.changeAmount} currency={currency} showAmount pct={null} className="font-medium" />
                    <span className="block">
                      <Delta amount={null} pct={m.changePct} className="text-xs opacity-90" />
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
