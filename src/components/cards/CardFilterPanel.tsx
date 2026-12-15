"use client";

import { Castle, Check, ChevronDown, Cog, Crown, Gem, Search, SlidersHorizontal, Sparkles, Swords, Square, X, type LucideIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { activeFilterCount, filtersToParams, STATS, type CardFilters, type Facets, type Range, type Stat } from "@/lib/catalog/cardFilters";
import { DOMAIN_ORDER, domainColor } from "@/config/domains";
import { cn } from "@/lib/ui";

export interface SetOption {
  code: string;
  name: string;
}

export const TYPE_ORDER = ["Legend", "Unit", "Spell", "Gear", "Battlefield", "Rune"];
const TYPE_ICON: Record<string, LucideIcon> = { Legend: Crown, Unit: Swords, Spell: Sparkles, Gear: Cog, Battlefield: Castle, Rune: Gem };
export const RARITY_ORDER = ["Common", "Uncommon", "Rare", "Epic", "Showcase", "Overnumbered", "Promo"];
const STAT_LABEL: Record<Stat, string> = { energy: "Energy", power: "Power", might: "Might" };

const order = (list: string[], keys: string[]) => [...keys].sort((a, b) => (list.indexOf(a) + 1 || 99) - (list.indexOf(b) + 1 || 99) || a.localeCompare(b));

export function RarityGlyph({ rarity, size = 14 }: { rarity: string; size?: number }) {
  const s = { width: size, height: size };
  switch (rarity) {
    case "Common":
      return <svg {...s} viewBox="0 0 16 16" aria-hidden><circle cx="8" cy="8" r="6" fill="#b9bcc2" stroke="#8d9097" /></svg>;
    case "Uncommon":
      return <svg {...s} viewBox="0 0 16 16" aria-hidden><path d="M8 2 14.5 13.5h-13Z" fill="#2aa6a0" /></svg>;
    case "Rare":
      return <svg {...s} viewBox="0 0 16 16" aria-hidden><path d="M8 1.5 14.5 8 8 14.5 1.5 8Z" fill="#d1408f" /></svg>;
    case "Epic":
      return <svg {...s} viewBox="0 0 16 16" aria-hidden><path d="M8 1.5 13.6 4.75v6.5L8 14.5l-5.6-3.25v-6.5Z" fill="#e07b1f" /></svg>;
    default:
      return <svg {...s} viewBox="0 0 16 16" aria-hidden><path d="m8 1.5 1.9 4.3 4.6.4-3.5 3 1.1 4.6L8 11.4l-4.1 2.4L5 9.2l-3.5-3 4.6-.4Z" fill="#7b48c4" /></svg>;
  }
}

/** Filters button + the panel (a dialog on desktop, a full-screen sheet on phones). */
export function CardFilterPanel({ filters, facets, sets, total }: { filters: CardFilters; facets: Facets; sets: SetOption[]; total: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<CardFilters>(filters);
  const [live, setLive] = useState<{ count: number; facets: Facets }>({ count: total, facets });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // Live count and facet numbers for the choices being made.
  const draftKey = JSON.stringify(draft);
  useEffect(() => {
    if (!open) return;
    if (draftKey === JSON.stringify(filters)) {
      setLive({ count: total, facets });
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(filtersToParams(draft))) if (v) qs.set(k, v);
      const q = params.get("q");
      if (q) qs.set("q", q);
      try {
        const r = await fetch(`/api/cards/facets?${qs}`, { signal: ctrl.signal });
        if (r.ok) setLive(await r.json());
      } catch {
        /* superseded */
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 150);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey, open]);

  const show = () => {
    setDraft(filters);
    setLive({ count: total, facets });
    setOpen(true);
  };
  const apply = () => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(filtersToParams(draft))) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    setOpen(false);
    const s = next.toString();
    router.push(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };

  const toggle = (key: "domain" | "type" | "set" | "rarity" | "keyword", value: string) =>
    setDraft((d) => ({ ...d, [key]: d[key].includes(value) ? d[key].filter((v) => v !== value) : [...d[key], value] }));

  const n = activeFilterCount(filters);
  const draftN = activeFilterCount(draft);
  const f = live.facets;
  const types = order(TYPE_ORDER, [...new Set([...Object.keys(facets.type), ...draft.type])]);
  const rarities = order(RARITY_ORDER, [...new Set([...Object.keys(facets.rarity), ...draft.rarity])]);

  return (
    <>
      <button
        type="button"
        onClick={show}
        className={cn(
          "inline-flex h-11 shrink-0 items-center gap-2 rounded-[var(--radius-panel)] border px-3.5 text-sm font-medium",
          n ? "border-quill bg-quill-tint text-quill" : "border-rule bg-sheet text-ink hover:border-rule-strong",
        )}
        data-testid="open-filters"
      >
        <SlidersHorizontal size={16} aria-hidden />
        <span>Filters</span>
        {n > 0 && <span className="num grid h-5 min-w-5 place-items-center rounded-full bg-quill px-1.5 text-[11px] text-quill-ink">{n}</span>}
      </button>

      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === ref.current) setOpen(false);
        }}
        aria-labelledby="filters-title"
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-sheet p-0 text-ink backdrop:bg-ink/40 md:m-auto md:h-auto md:max-h-[min(860px,calc(100dvh-48px))] md:w-[min(1080px,calc(100vw-48px))] md:rounded-[var(--radius-panel)] md:border md:border-rule md:shadow-[0_24px_60px_-20px_rgba(22,24,29,0.45)]"
        data-testid="filter-panel"
      >
        {open && (
          <div className="flex h-full max-h-[inherit] flex-col">
            <header className="flex items-start justify-between gap-4 border-b border-rule px-5 py-4 md:px-6">
              <div className="min-w-0">
                <h2 id="filters-title" className="text-lg font-semibold tracking-[-0.01em]">
                  Filters
                </h2>
                <p className="mt-0.5 text-sm text-ink-3">{draftN ? `${draftN} selected` : "No filters selected"}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="grid size-9 shrink-0 place-items-center rounded-[var(--radius-control)] text-ink-2 hover:bg-hover" aria-label="Close">
                <X size={18} />
              </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 md:px-6">
              <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 md:grid-cols-3">
                <div className="min-w-0 space-y-8">
                  <Group title="Domain">
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-7 md:grid-cols-4">
                      {DOMAIN_ORDER.map((d) => {
                        const on = draft.domain.includes(d);
                        const c = domainColor(d);
                        return (
                          <button
                            key={d}
                            type="button"
                            aria-pressed={on}
                            onClick={() => toggle("domain", d)}
                            className={cn(
                              "flex flex-col items-center gap-1.5 rounded-[var(--radius-control)] border px-1 py-2 text-xs",
                              on ? "font-medium" : "border-rule text-ink-2 hover:border-rule-strong hover:bg-hover",
                            )}
                            style={on ? { borderColor: c.solid, background: c.bg, color: c.fg } : undefined}
                          >
                            <span className="grid size-7 place-items-center rounded-full text-[13px] font-semibold text-white" style={{ background: c.solid }} aria-hidden>
                              {d === "Colorless" ? "◇" : d[0]}
                            </span>
                            <span className="truncate">{d}</span>
                            <span className="num text-[11px] text-ink-3">{f.domain[d] ?? 0}</span>
                          </button>
                        );
                      })}
                    </div>
                  </Group>

                  <Group title="Type">
                    <ul className="space-y-0.5">
                      {types.map((t) => {
                        const Icon = TYPE_ICON[t] ?? Square;
                        return (
                          <CheckRow key={t} checked={draft.type.includes(t)} onChange={() => toggle("type", t)} count={f.type[t] ?? 0}>
                            <Icon size={16} className="text-ink-2" aria-hidden />
                            {t}
                          </CheckRow>
                        );
                      })}
                    </ul>
                  </Group>

                  <Group title="Stats">
                    <div className="space-y-5">
                      {STATS.map((s) => (
                        <StatRange key={s} label={STAT_LABEL[s]} max={Math.max(1, facets.statMax[s])} value={draft[s]} onChange={(r) => setDraft((d) => ({ ...d, [s]: r }))} />
                      ))}
                    </div>
                  </Group>
                </div>

                <div className="min-w-0 space-y-8">
                  <Group title="Set">
                    <ul className="space-y-0.5">
                      {sets.map((s) => (
                        <CheckRow key={s.code} checked={draft.set.includes(s.code)} onChange={() => toggle("set", s.code)} count={f.set[s.code] ?? 0}>
                          <span className="truncate">{s.name}</span>
                          <span className="num text-xs text-ink-3">{s.code}</span>
                        </CheckRow>
                      ))}
                    </ul>
                  </Group>

                  <Group title="Rarity">
                    <ul className="space-y-0.5">
                      {rarities.map((r) => (
                        <CheckRow key={r} checked={draft.rarity.includes(r)} onChange={() => toggle("rarity", r)} count={f.rarity[r] ?? 0}>
                          <RarityGlyph rarity={r} />
                          {r}
                        </CheckRow>
                      ))}
                    </ul>
                  </Group>
                </div>

                <div className="min-w-0 space-y-8">
                  <KeywordGroup all={facets.keyword} live={f.keyword} selected={draft.keyword} onToggle={(k) => toggle("keyword", k)} />

                  <Group title="Legality">
                    <div role="radiogroup" aria-label="Legality" className="space-y-0.5">
                      {(
                        [
                          [null, "Any"],
                          ["standard", "Legal in Standard"],
                          ["banned", "Banned"],
                        ] as const
                      ).map(([v, label]) => (
                        <label key={label} className="flex h-9 cursor-pointer items-center gap-3 rounded-[var(--radius-control)] px-2 text-sm hover:bg-hover">
                          <input type="radio" name="legal" checked={draft.legal === v} onChange={() => setDraft((d) => ({ ...d, legal: v }))} className="size-4 accent-[var(--quill)]" />
                          {label}
                        </label>
                      ))}
                    </div>
                  </Group>
                </div>
              </div>
            </div>

            <footer className="flex items-center justify-end gap-2 border-t border-rule px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))] md:px-6">
              <button
                type="button"
                onClick={() => setDraft({ ...draft, domain: [], type: [], set: [], rarity: [], keyword: [], energy: { min: null, max: null }, power: { min: null, max: null }, might: { min: null, max: null }, legal: null })}
                disabled={!draftN}
                className="h-10 rounded-[var(--radius-control)] border border-rule bg-sheet px-4 text-sm font-medium text-ink hover:bg-hover disabled:opacity-50"
              >
                Clear all
              </button>
              <button
                type="button"
                onClick={apply}
                disabled={live.count === 0}
                className="num h-10 min-w-[150px] rounded-[var(--radius-control)] bg-quill px-4 text-sm font-medium text-quill-ink hover:brightness-110 disabled:opacity-60"
                data-testid="apply-filters"
              >
                {live.count === 0 ? "No cards match" : `Show ${live.count.toLocaleString("en-US")} ${live.count === 1 ? "card" : "cards"}`}
                {loading && <span className="sr-only"> (updating)</span>}
              </button>
            </footer>
          </div>
        )}
      </dialog>
    </>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function CheckRow({ checked, onChange, count, children }: { checked: boolean; onChange: () => void; count: number; children: React.ReactNode }) {
  return (
    <li>
      <label className={cn("flex h-9 cursor-pointer items-center gap-3 rounded-[var(--radius-control)] px-2 text-sm hover:bg-hover", !count && !checked && "text-ink-4")}>
        <input type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
        <span
          className={cn(
            "grid size-[18px] shrink-0 place-items-center rounded-[4px] border peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-quill",
            checked ? "border-quill bg-quill text-quill-ink" : "border-rule-strong bg-sheet",
          )}
          aria-hidden
        >
          {checked && <Check size={13} strokeWidth={3} />}
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-2">{children}</span>
        <span className="num text-xs text-ink-3">{count.toLocaleString("en-US")}</span>
      </label>
    </li>
  );
}

function StatRange({ label, max, value, onChange }: { label: string; max: number; value: Range; onChange: (r: Range) => void }) {
  const lo = value.min ?? 0;
  const hi = value.max ?? max;
  const set = (a: number, b: number) => onChange({ min: a <= 0 ? null : a, max: b >= max ? null : b });
  const text = value.min == null && value.max == null ? "Any" : lo === hi ? String(lo) : `${lo}–${hi}`;
  const pct = (v: number) => `${(v / max) * 100}%`;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="text-ink-2">{label}</span>
        <span className="num text-ink-3">{text}</span>
      </div>
      <div className="dual-range relative h-6">
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-inset" />
        <div className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-quill" style={{ left: pct(lo), right: `calc(100% - ${pct(hi)})` }} />
        <input type="range" min={0} max={max} step={1} value={lo} aria-label={`${label} minimum`} onChange={(e) => set(Math.min(Number(e.target.value), hi), hi)} />
        <input type="range" min={0} max={max} step={1} value={hi} aria-label={`${label} maximum`} onChange={(e) => set(lo, Math.max(Number(e.target.value), lo))} />
      </div>
      <div className="num mt-1 flex justify-between text-[11px] text-ink-3">
        <span>0</span>
        <span>{max}</span>
      </div>
    </div>
  );
}

const KEYWORDS_SHOWN = 10;

function KeywordGroup({ all, live, selected, onToggle }: { all: Record<string, number>; live: Record<string, number>; selected: string[]; onToggle: (k: string) => void }) {
  const [q, setQ] = useState("");
  const [more, setMore] = useState(false);
  const names = useMemo(() => [...new Set([...Object.keys(all), ...selected])].sort((a, b) => (all[b] ?? 0) - (all[a] ?? 0) || a.localeCompare(b)), [all, selected]);
  const shown = q ? names.filter((k) => k.toLowerCase().includes(q.toLowerCase())) : more ? names : names.slice(0, KEYWORDS_SHOWN);
  if (!names.length) return null;
  return (
    <Group title="Keyword">
      <div className="relative mb-2">
        <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Search ${names.length} keywords`}
          aria-label="Search keywords"
          className="h-9 w-full rounded-[var(--radius-control)] border border-rule bg-inset pr-3 pl-9 text-sm placeholder:text-ink-4 focus:border-quill focus:bg-sheet focus:outline-none"
        />
      </div>
      <ul className="space-y-0.5">
        {shown.map((k) => (
          <CheckRow key={k} checked={selected.includes(k)} onChange={() => onToggle(k)} count={live[k] ?? 0}>
            <span className="rounded-[3px] bg-ink px-1.5 py-0.5 text-[11px] font-semibold tracking-[0.04em] text-sheet uppercase">{k}</span>
          </CheckRow>
        ))}
        {q && !shown.length && <li className="px-2 py-2 text-sm text-ink-3">No keyword matches “{q}”.</li>}
      </ul>
      {!q && names.length > KEYWORDS_SHOWN && (
        <button type="button" onClick={() => setMore(!more)} className="mt-1 inline-flex items-center gap-1.5 px-2 py-1.5 text-sm font-medium text-quill hover:underline">
          <ChevronDown size={15} className={cn(more && "rotate-180")} aria-hidden />
          {more ? "Show fewer" : `Show all ${names.length}`}
        </button>
      )}
    </Group>
  );
}
