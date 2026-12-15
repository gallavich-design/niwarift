import Link from "next/link";
import { X } from "lucide-react";
import { db } from "@/lib/db";
import { searchCards } from "@/lib/catalog/search";
import { CardArt, Ticker } from "@/components/cards/bits";
import { DomainStripe } from "@/components/cards/DomainStripe";
import { SearchField } from "@/components/cards/SearchField";
import { DOMAIN_ORDER, domainColor } from "@/config/domains";
import { CardFilterPanel, RarityGlyph } from "@/components/cards/CardFilterPanel";
import { activeFilterCount, facetCounts, filterIds, filtersToParams, loadCardIndex, parseCardFilters, STATS, type CardFilters } from "@/lib/catalog/cardFilters";
import { cn } from "@/lib/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { NewSetBanner } from "@/components/shell/NewSetBanner";

export const metadata = { title: "Cards" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 48;

type SP = Record<string, string | undefined>;

/** /cards with the given filters (keeps the search). */
function hrefFor(sp: SP, f: CardFilters) {
  return hrefWith(sp, filtersToParams(f));
}

function hrefWith(sp: SP, patch: SP) {
  const next = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...sp, ...patch })) if (v) next.set(k, v);
  if (!("page" in patch)) next.delete("page");
  const s = next.toString();
  return s ? `/cards?${s}` : "/cards";
}

export default async function CardsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const page = Math.max(1, Number(sp.page) || 1);

  const filters = parseCardFilters(sp);
  const [sets, index] = await Promise.all([db.set.findMany({ orderBy: [{ releaseDate: "desc" }, { name: "asc" }], select: { code: true, name: true } }), loadCardIndex(db)]);
  const select = {
    id: true,
    name: true,
    type: true,
    domains: true,
    imageUrl: true,
    orientation: true,
    collectorNumber: true,
    set: { select: { code: true } },
    _count: { select: { variants: true } },
  } as const;

  // Filters run on the in-memory index; a search ranks first and is then filtered (order kept).
  let pool = index;
  let ids: string[];
  if (q) {
    const ranked = await searchCards(db, q, 200);
    const byId = new Map(index.map((c) => [c.id, c]));
    pool = ranked.map((r) => byId.get(r.id)).filter((c): c is NonNullable<typeof c> => !!c);
    ids = filterIds(pool, filters);
  } else {
    ids = filterIds(index, filters);
  }
  const facets = facetCounts(pool, filters);
  const total = ids.length;
  const pageIds = ids.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const rows = await db.card.findMany({ where: { id: { in: pageIds } }, select });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const cards = pageIds.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => !!r);
  const setName = new Map(sets.map((s) => [s.code, s.name]));
  const chips = activeChips(filters, setName);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const catalogEmpty = sets.length === 0;

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 md:px-8 md:py-8">
      <PageHeader
        title="Cards"
        description={
          catalogEmpty ? undefined : (
            <>
              <span className="num text-ink-2">{total.toLocaleString("en-US")}</span> {total === 1 ? "card" : "cards"}
              {q && <> matching “{q}”</>}
            </>
          )
        }
      />

      {catalogEmpty ? (
        <EmptyState
          title="The card catalogue is empty"
          body="Sync from Riftcodex to download every released set. It takes about a minute."
          action={{ href: "/settings#catalog", label: "Go to sync" }}
        />
      ) : (
        <>
          <NewSetBanner />
          <div className="space-y-3">
            <div className="flex gap-2">
              <div className="min-w-0 flex-1">
                <SearchField defaultValue={q} />
              </div>
              <CardFilterPanel key={JSON.stringify(filters)} filters={filters} facets={facets} sets={sets} total={total} />
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-1.5" data-testid="filter-bar">
              {DOMAIN_ORDER.filter((d) => d !== "Colorless").map((d) => {
                const on = filters.domain.includes(d);
                const c = domainColor(d);
                const next = { ...filters, domain: on ? filters.domain.filter((x) => x !== d) : [...filters.domain, d] };
                return (
                  <Link
                    key={d}
                    href={hrefFor(sp, next)}
                    scroll={false}
                    aria-pressed={on}
                    title={on ? `Remove ${d}` : `Show ${d} cards`}
                    className={cn("inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-[13px]", on ? "font-medium" : "border-rule bg-sheet text-ink-2 hover:border-rule-strong")}
                    style={on ? { borderColor: c.solid, background: c.bg, color: c.fg } : undefined}
                  >
                    <span className="size-2.5 rounded-full" style={{ background: c.solid }} aria-hidden />
                    {d}
                  </Link>
                );
              })}
              {chips.length > 0 && <span className="mx-1 h-5 w-px bg-rule-strong" aria-hidden />}
              {chips.map((chip) => (
                <Link
                  key={chip.key}
                  href={hrefFor(sp, chip.without)}
                  scroll={false}
                  aria-label={`Remove filter ${chip.label}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-quill/40 bg-quill-tint pr-2 pl-3 text-[13px] font-medium text-quill hover:border-quill"
                >
                  {chip.rarity && <RarityGlyph rarity={chip.rarity} size={12} />}
                  {chip.label}
                  <X size={13} aria-hidden />
                </Link>
              ))}
              {activeFilterCount(filters) > 0 && (
                <Link href={hrefWith(sp, Object.fromEntries(Object.keys(filtersToParams(filters)).map((k) => [k, undefined])))} scroll={false} className="ml-1 px-1 text-[13px] font-medium text-ink-3 hover:text-ink hover:underline">
                  Clear all
                </Link>
              )}
            </div>
          </div>

          {cards.length === 0 ? (
            <EmptyState
              title="No cards match"
              body="Try a different spelling or clear a filter."
              action={{ href: "/cards", label: "Clear all" }}
            />
          ) : (
            <ul className="mt-6 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {cards.map((c, i) => (
                <li key={c.id} className="min-w-0">
                  <Link href={`/cards/${c.id}`} className="group block rounded-[var(--radius-art)]">
                    <span className="relative block">
                      <CardArt src={c.imageUrl} alt={c.name} landscape={c.orientation === "landscape"} priority={i < 6} width={200} className="group-hover:ring-rule-strong" />
                      <DomainStripe domains={c.domains} className="absolute inset-x-3 top-0 h-[3px] overflow-hidden rounded-b-[2px]" />
                    </span>
                    <span className="mt-2 block truncate text-sm font-medium group-hover:text-quill">{c.name}</span>
                    <span className="mt-1 flex items-center gap-1.5 text-xs text-ink-3">
                      <Ticker setCode={c.set.code} number={c.collectorNumber} />
                      <span className="truncate">{c.type}</span>
                      {c._count.variants > 1 && (
                        <span className="ml-auto shrink-0" title={`${c._count.variants} printings`}>
                          <span className="num">{c._count.variants}</span> prints
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {pages > 1 && (
            <nav aria-label="Pagination" className="mt-8 flex items-center justify-between border-t border-rule pt-4 text-sm">
              <PageLink href={hrefWith(sp, { page: String(page - 1) })} disabled={page <= 1}>
                ← Previous
              </PageLink>
              <span className="num text-ink-3">
                {page} / {pages}
              </span>
              <PageLink href={hrefWith(sp, { page: String(page + 1) })} disabled={page >= pages}>
                Next →
              </PageLink>
            </nav>
          )}
        </>
      )}
    </div>
  );
}

interface ActiveChip {
  key: string;
  label: string;
  rarity?: string;
  without: CardFilters;
}

/** One removable chip per active choice (domains have their own toggles on the bar). */
function activeChips(f: CardFilters, setName: Map<string, string>): ActiveChip[] {
  const out: ActiveChip[] = [];
  const drop = (k: "type" | "set" | "rarity" | "keyword", v: string) => ({ ...f, [k]: f[k].filter((x) => x !== v) });
  f.type.forEach((v) => out.push({ key: `type:${v}`, label: v, without: drop("type", v) }));
  f.set.forEach((v) => out.push({ key: `set:${v}`, label: setName.get(v) ?? v, without: drop("set", v) }));
  f.rarity.forEach((v) => out.push({ key: `rarity:${v}`, label: v, rarity: v, without: drop("rarity", v) }));
  f.keyword.forEach((v) => out.push({ key: `kw:${v}`, label: v, without: drop("keyword", v) }));
  for (const s of STATS) {
    const r = f[s];
    if (r.min == null && r.max == null) continue;
    const name = s[0].toUpperCase() + s.slice(1);
    const label = r.min != null && r.max != null ? (r.min === r.max ? `${name} ${r.min}` : `${name} ${r.min}–${r.max}`) : r.min != null ? `${name} ${r.min}+` : `${name} ≤ ${r.max}`;
    out.push({ key: s, label, without: { ...f, [s]: { min: null, max: null } } });
  }
  if (f.legal) out.push({ key: "legal", label: f.legal === "standard" ? "Legal in Standard" : "Banned", without: { ...f, legal: null } });
  return out;
}

function PageLink({ href, disabled, children }: { href: string; disabled: boolean; children: React.ReactNode }) {
  if (disabled) return <span className="text-ink-4">{children}</span>;
  return (
    <Link href={href} className="text-quill hover:underline">
      {children}
    </Link>
  );
}
