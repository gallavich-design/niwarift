import Link from "next/link";
import { ArrowRight, TrendingDown, TrendingUp } from "lucide-react";
import { db } from "@/lib/db";
import { getCurrentUserId } from "@/lib/currentUser";
import { loadMarket } from "@/lib/prices/market";
import { parseFilters, PERIODS, rankMoves, type MarketMove, type MoverInfo, type Period } from "@/lib/prices/movers";
import { ART_LABEL } from "@/lib/domain/enums";
import { formatMoney } from "@/lib/money/money";
import { CardArt, Ticker } from "@/components/cards/bits";
import { Delta } from "@/components/money/Money";
import { PageHeader } from "@/components/ui/PageHeader";
import { MarketFilterBar } from "@/components/market/MarketFilterBar";
import { hrefWith, PeriodSwitch, printingLabel, StateNotice } from "@/components/market/bits";
import { cn } from "@/lib/ui";
import { LineChart } from "@/components/charts/LineChart";
import { SOURCE_SERIES_COLOR } from "@/config/chartColors";
import { dayKey } from "@/config/app";
import type { MarketIndex } from "@/lib/prices/market";
import { PERIOD_LABEL } from "@/components/market/bits";

export const dynamic = "force-dynamic";
export const metadata = { title: "Market" };

type SP = Record<string, string | undefined>;

export default async function MarketPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const period: Period = sp.period && sp.period in PERIODS ? (sp.period as Period) : "7d";
  const filters = parseFilters(sp);
  const { state, options } = await loadMarket(db, await getCurrentUserId(), period, filters);
  // The filters and period carry over to "View all".
  const keep: SP = { ...filters, period: sp.period };
  delete keep.q;

  return (
    <div className="mx-auto max-w-[1080px] px-4 py-6 md:px-8 md:py-8">
      <PageHeader
        title="Market"
        description={
          state.status === "ok" ? (
            <>
              TCGplayer market prices, <span className="num">{state.from}</span> → <span className="num">{state.latest}</span>. Ranked by how much each printing&rsquo;s value changed.
            </>
          ) : (
            "TCGplayer market prices, ranked by how much each printing's value changed."
          )
        }
      />

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <PeriodSwitch path="/dashboard" sp={sp} period={period} />
      </div>
      <div className="mb-5">
        <MarketFilterBar path="/dashboard" options={options} />
      </div>

      {state.status !== "ok" ? (
        <StateNotice {...state} oldest={state.status === "no-history" ? state.oldest : undefined} />
      ) : (
        <>
        <Bento
          index={state.index}
          moves={state.moves}
          info={state.info}
          up={state.up}
          down={state.down}
          flat={state.flat}
          currency={state.display}
          period={period}
          from={state.from}
          filtered={Object.keys(filters).length > 0}
        />
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <MoverList
            title="Top 10 gainers"
            icon={<TrendingUp size={15} aria-hidden className="text-gain" />}
            items={rankMoves(state.moves, "up").slice(0, 10)}
            total={state.up}
            info={state.info}
            currency={state.display}
            empty="Nothing went up."
            testid="top-gainers"
            moreHref={hrefWith("/dashboard/movers", keep, { dir: "up" })}
          />
          <MoverList
            title="Top 10 losers"
            icon={<TrendingDown size={15} aria-hidden className="text-loss" />}
            items={rankMoves(state.moves, "down").slice(0, 10)}
            total={state.down}
            info={state.info}
            currency={state.display}
            empty="Nothing went down."
            testid="top-losers"
            moreHref={hrefWith("/dashboard/movers", keep, { dir: "down" })}
          />
        </div>
        </>
      )}
    </div>
  );
}

function MoverList({
  title,
  icon,
  items,
  total,
  info,
  currency,
  empty,
  testid,
  moreHref,
}: {
  title: string;
  icon: React.ReactNode;
  items: MarketMove[];
  total: number;
  info: Map<string, MoverInfo>;
  currency: string;
  empty: string;
  testid: string;
  moreHref: string;
}) {
  return (
    <section className="flex flex-col rounded-[var(--radius-panel)] border border-rule bg-sheet" data-testid={testid} aria-label={title}>
      <h2 className="eyebrow flex items-center gap-2 border-b border-rule px-4 py-2.5">
        {icon}
        {title}
      </h2>
      {items.length === 0 ? (
        <p className="flex-1 px-4 py-6 text-center text-sm text-ink-3">{empty}</p>
      ) : (
        <ol className="flex-1">
          {items.map((m, i) => {
            const v = info.get(m.variantId)!;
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
                      <span className="truncate">{printingLabel(v.art, v.finish, ART_LABEL)}</span>
                    </span>
                    <span className="num mt-0.5 block text-xs text-ink-3">
                      {formatMoney(m.from, currency)} → {formatMoney(m.to, currency)}
                    </span>
                  </span>
                  <span className="text-right text-sm">
                    <Delta amount={m.changeAmount} currency={currency} pct={null} className="font-medium" />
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
      <Link href={moreHref} className="flex items-center justify-center gap-1.5 border-t border-rule px-4 py-2.5 text-sm font-medium text-quill hover:bg-hover" data-testid={`${testid}-more`}>
        View all{total > 0 && <span className="num font-normal text-ink-3">({total.toLocaleString("en-US")})</span>}
        <ArrowRight size={14} aria-hidden />
      </Link>
    </section>
  );
}

const CHART_RANGE: Record<Period, "1W" | "1M" | "3M"> = { "1d": "1W", "7d": "1M", "30d": "3M" };

/** Bento: total market value + chart (large), then the period's change, breadth and the single biggest moves. */
function Bento({
  index,
  moves,
  info,
  up,
  down,
  flat,
  currency,
  period,
  from,
  filtered,
}: {
  index: MarketIndex;
  moves: MarketMove[];
  info: Map<string, MoverInfo>;
  up: number;
  down: number;
  flat: number;
  currency: string;
  period: Period;
  from: string;
  filtered: boolean;
}) {
  // Like-for-like change: only printings priced on both days, so new sets joining don't count as gains.
  const before = moves.reduce((a, m) => a + m.from, 0);
  const change = moves.reduce((a, m) => a + m.changeAmount, 0);
  const pct = before ? (change / before) * 100 : null;
  const total = up + down + flat;
  const best = rankMoves(moves, "up")[0];
  const worst = rankMoves(moves, "down")[0];

  return (
    <section aria-labelledby="value-h" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:grid-rows-[auto_auto]" data-testid="market-value">
      <div className="rounded-[var(--radius-panel)] border border-rule bg-sheet p-4 sm:col-span-2 lg:row-span-2">
        <h2 id="value-h" className="eyebrow">
          {filtered ? "Market value · filtered" : "Market value · all cards"}
        </h2>
        <p className="num mt-2 text-[32px] leading-none font-medium tracking-[-0.02em]" data-testid="market-total">
          {formatMoney(index.total, currency)}
        </p>
        <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2 text-sm">
          <Delta amount={change} currency={currency} pct={pct} />
          <span className="text-ink-3">over {PERIOD_LABEL[period]}</span>
        </p>
        <p className="mt-1 text-xs text-ink-3">
          One copy of each of <span className="num">{index.printings.toLocaleString("en-US")}</span> printings at TCGplayer market price.
        </p>
        <div className="mt-3">
          <LineChart
            ariaLabel="Total market value over time"
            series={[{ id: "total", name: "Market value", color: SOURCE_SERIES_COLOR.TCGPLAYER, points: index.points }]}
            currency={currency}
            today={dayKey()}
            defaultRange={CHART_RANGE[period]}
            height={200}
          />
        </div>
      </div>

      <Tile label={`Change · ${PERIOD_LABEL[period]}`} testid="tile-change">
        <p className="num text-xl font-medium">
          <Delta amount={change} currency={currency} pct={null} />
        </p>
        <p className="mt-1 text-sm">
          <Delta amount={null} pct={pct} />
        </p>
        <p className="mt-2 text-xs text-ink-3">
          Printings priced on both <span className="num">{from}</span> and today.
        </p>
      </Tile>

      <Tile label="Up / down" testid="market-breadth">
        <p className="num text-xl font-medium">
          <span className="text-gain">{up.toLocaleString("en-US")}</span>
          <span className="px-1.5 text-ink-4">/</span>
          <span className="text-loss">{down.toLocaleString("en-US")}</span>
        </p>
        {total > 0 && (
          <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-inset" aria-hidden>
            <span className="bg-gain" style={{ width: `${(up / total) * 100}%` }} />
            <span className="bg-ink-4" style={{ width: `${(flat / total) * 100}%` }} />
            <span className="bg-loss" style={{ width: `${(down / total) * 100}%` }} />
          </div>
        )}
        <p className="mt-2 text-xs text-ink-3">
          <span className="num">{up.toLocaleString("en-US")}</span> up · <span className="num">{down.toLocaleString("en-US")}</span> down ·{" "}
          <span className="num">{flat.toLocaleString("en-US")}</span> unchanged
        </p>
      </Tile>

      <Highlight label="Biggest gain" move={best} info={info} currency={currency} testid="tile-best" />
      <Highlight label="Biggest loss" move={worst} info={info} currency={currency} testid="tile-worst" />
    </section>
  );
}

function Tile({ label, children, testid }: { label: string; children: React.ReactNode; testid?: string }) {
  return (
    <div className="rounded-[var(--radius-panel)] border border-rule bg-sheet p-4" data-testid={testid}>
      <h3 className="eyebrow mb-2">{label}</h3>
      {children}
    </div>
  );
}

function Highlight({ label, move, info, currency, testid }: { label: string; move?: MarketMove; info: Map<string, MoverInfo>; currency: string; testid: string }) {
  const v = move ? info.get(move.variantId) : undefined;
  return (
    <Tile label={label} testid={testid}>
      {!move || !v ? (
        <p className="text-sm text-ink-3">—</p>
      ) : (
        <Link href={`/cards/${v.cardId}?v=${v.id}`} className="group grid grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-3">
          <span className={cn(v.landscape && "w-12")}>
            <CardArt src={v.imageUrl} alt="" landscape={v.landscape} className="rounded-[3px]" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium group-hover:text-quill">{v.name}</span>
            <span className="mt-0.5 block truncate text-xs text-ink-3">
              {v.setCode} · {printingLabel(v.art, v.finish, ART_LABEL)}
            </span>
            <span className="mt-1 block text-sm">
              <Delta amount={move.changeAmount} currency={currency} pct={move.changePct} className="font-medium" />
            </span>
          </span>
        </Link>
      )}
    </Tile>
  );
}
