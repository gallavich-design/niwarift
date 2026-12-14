import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { getCurrentUserId } from "@/lib/currentUser";
import { loadMarket } from "@/lib/prices/market";
import { parseFilters, PERIODS, rankMoves, type Direction, type Period, type SortBy } from "@/lib/prices/movers";
import { ART_LABEL } from "@/lib/domain/enums";
import { formatMoney } from "@/lib/money/money";
import { CardArt, Ticker } from "@/components/cards/bits";
import { Delta } from "@/components/money/Money";
import { PageHeader } from "@/components/ui/PageHeader";
import { MarketFilterBar } from "@/components/market/MarketFilterBar";
import { hrefWith, Notice, PeriodSwitch, printingLabel, StateNotice, Toggle } from "@/components/market/bits";
import { domainColor } from "@/config/domains";
import { cn } from "@/lib/ui";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;
const PATH = "/dashboard/movers";
type SP = Record<string, string | undefined>;

export async function generateMetadata({ searchParams }: { searchParams: Promise<SP> }) {
  return { title: (await searchParams).dir === "down" ? "Price losers" : "Price gainers" };
}

export default async function MoversPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const dir: Direction = sp.dir === "down" ? "down" : "up";
  const sort: SortBy = sp.sort === "pct" ? "pct" : "amount";
  const period: Period = sp.period && sp.period in PERIODS ? (sp.period as Period) : "7d";
  const filters = parseFilters(sp);
  const { state, options } = await loadMarket(db, await getCurrentUserId(), period, filters);

  const ranked = state.status === "ok" ? rankMoves(state.moves, dir, sort) : [];
  const pages = Math.max(1, Math.ceil(ranked.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const rows = ranked.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const back = hrefWith("/dashboard", { ...filters, q: undefined, period: sp.period }, {});

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 md:px-8 md:py-8">
      <Link href={back} className="mb-5 inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink">
        <ArrowLeft size={15} aria-hidden /> Market
      </Link>
      <PageHeader
        title={dir === "up" ? "Price gainers" : "Price losers"}
        description={
          state.status === "ok" ? (
            <>
              <span className="num text-ink-2">{ranked.length.toLocaleString("en-US")}</span> {ranked.length === 1 ? "printing" : "printings"} {dir === "up" ? "went up" : "went down"} ·{" "}
              TCGplayer market, <span className="num">{state.from}</span> → <span className="num">{state.latest}</span>
            </>
          ) : undefined
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Direction" className="inline-flex rounded-[var(--radius-control)] border border-rule bg-inset p-0.5 text-[13px]">
          <Toggle href={hrefWith(PATH, sp, { dir: "up" })} active={dir === "up"}>
            Gainers
          </Toggle>
          <Toggle href={hrefWith(PATH, sp, { dir: "down" })} active={dir === "down"}>
            Losers
          </Toggle>
        </div>
        <PeriodSwitch path={PATH} sp={sp} period={period} />
        <div role="group" aria-label="Rank by" className="inline-flex rounded-[var(--radius-control)] border border-rule bg-inset p-0.5 text-[13px] sm:ml-auto">
          <Toggle href={hrefWith(PATH, sp, { sort: undefined })} active={sort === "amount"}>
            By value
          </Toggle>
          <Toggle href={hrefWith(PATH, sp, { sort: "pct" })} active={sort === "pct"}>
            By %
          </Toggle>
        </div>
      </div>
      <div className="mb-5">
        <MarketFilterBar path={PATH} options={options} search />
      </div>

      {state.status !== "ok" ? (
        <StateNotice {...state} oldest={state.status === "no-history" ? state.oldest : undefined} />
      ) : rows.length === 0 ? (
        <Notice>No printings {dir === "up" ? "went up" : "went down"} with these filters.</Notice>
      ) : (
        <>
          <div className="overflow-x-auto rounded-[var(--radius-panel)] border border-rule bg-sheet">
            <table className="w-full text-sm" data-testid="movers-table">
              <thead>
                <tr className="eyebrow border-b border-rule text-left">
                  <th className="w-8 py-2 pr-1 pl-3 text-right font-medium">#</th>
                  <th className="px-3 py-2 font-medium">Card</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Type</th>
                  <th className="hidden px-3 py-2 font-medium lg:table-cell">Domain</th>
                  <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Was</th>
                  <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Now</th>
                  <th className="px-3 py-2 text-right font-medium" aria-sort={sort === "amount" ? (dir === "up" ? "descending" : "ascending") : undefined}>
                    Change
                  </th>
                  <th className="hidden px-3 py-2 text-right font-medium sm:table-cell" aria-sort={sort === "pct" ? (dir === "up" ? "descending" : "ascending") : undefined}>
                    %
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m, i) => {
                  const v = state.info.get(m.variantId)!;
                  const href = `/cards/${v.cardId}?v=${v.id}`;
                  return (
                    <tr key={m.variantId} className="border-b border-rule-soft last:border-b-0 hover:bg-hover">
                      <td className="num py-2 pr-1 pl-3 text-right text-xs text-ink-3">{(page - 1) * PAGE_SIZE + i + 1}</td>
                      <td className="px-3 py-2">
                        <Link href={href} className="flex min-w-0 items-center gap-3">
                          <span className={cn("w-8 shrink-0", v.landscape && "w-10")}>
                            <CardArt src={v.imageUrl} alt="" landscape={v.landscape} className="rounded-[3px]" />
                          </span>
                          <span className="min-w-0">
                            <span className="block max-w-[11rem] truncate font-medium hover:text-quill sm:max-w-[16rem]">{v.name}</span>
                            <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-ink-3">
                              <Ticker setCode={v.setCode} number={v.number} />
                              <span className="whitespace-nowrap">{printingLabel(v.art, v.finish, ART_LABEL)}</span>
                            </span>
                            <span className="num mt-0.5 block text-xs text-ink-3 sm:hidden">
                              {formatMoney(m.from, state.display)} → {formatMoney(m.to, state.display)}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="hidden px-3 py-2 text-ink-2 md:table-cell">{v.type}</td>
                      <td className="hidden px-3 py-2 lg:table-cell">
                        <span className="flex flex-wrap gap-1.5 text-xs text-ink-2">
                          {v.domains.map((d) => (
                            <span key={d} className="inline-flex items-center gap-1">
                              <span className="size-2 rounded-full" style={{ background: domainColor(d).solid }} aria-hidden />
                              {d}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td className="num hidden px-3 py-2 text-right text-ink-3 sm:table-cell">{formatMoney(m.from, state.display)}</td>
                      <td className="num hidden px-3 py-2 text-right sm:table-cell">{formatMoney(m.to, state.display)}</td>
                      <td className="px-3 py-2 text-right">
                        <Delta amount={m.changeAmount} currency={state.display} pct={null} className="font-medium" />
                        <span className="block sm:hidden">
                          <Delta amount={null} pct={m.changePct} className="text-xs" />
                        </span>
                      </td>
                      <td className="hidden px-3 py-2 text-right sm:table-cell">
                        <Delta amount={null} pct={m.changePct} className="text-xs" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <nav aria-label="Pagination" className="mt-6 flex items-center justify-between text-sm">
              <PageLink href={hrefWith(PATH, sp, { page: String(page - 1) })} disabled={page <= 1}>
                ← Previous
              </PageLink>
              <span className="num text-ink-3">
                {page} / {pages}
              </span>
              <PageLink href={hrefWith(PATH, sp, { page: String(page + 1) })} disabled={page >= pages}>
                Next →
              </PageLink>
            </nav>
          )}
        </>
      )}
    </div>
  );
}

function PageLink({ href, disabled, children }: { href: string; disabled: boolean; children: React.ReactNode }) {
  if (disabled) return <span className="text-ink-4">{children}</span>;
  return (
    <Link href={href} className="text-quill hover:underline">
      {children}
    </Link>
  );
}
