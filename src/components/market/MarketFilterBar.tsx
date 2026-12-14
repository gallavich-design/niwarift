"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Search, X } from "lucide-react";
import { ART_LABEL, type VariantArt } from "@/lib/domain/enums";
import { cn } from "@/lib/ui";

export interface FilterBarOptions {
  sets: { code: string; name: string }[];
  types: string[];
  domains: string[];
  arts: string[];
  rarities: string[];
}

const FILTERS = ["set", "type", "domain", "art", "finish", "rarity", "q"] as const;

/** Filters for market movers. Every choice is kept in the URL, so views can be bookmarked and shared. */
export function MarketFilterBar({ path, options, search = false }: { path: string; options: FilterBarOptions; search?: boolean }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(sp.get("q") ?? "");
  useEffect(() => setQ(sp.get("q") ?? ""), [sp]);

  const go = (patch: Record<string, string>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    const s = next.toString();
    start(() => router.replace(s ? `${path}?${s}` : path, { scroll: false }));
  };
  const active = FILTERS.filter((k) => sp.get(k)).length;

  const selects: { key: string; label: string; all: string; options: { value: string; label: string }[] }[] = [
    { key: "type", label: "Type", all: "All types", options: options.types.map((t) => ({ value: t, label: t })) },
    { key: "domain", label: "Domain", all: "All domains", options: options.domains.map((d) => ({ value: d, label: d })) },
    { key: "art", label: "Printing", all: "All printings", options: options.arts.map((a) => ({ value: a, label: ART_LABEL[a as VariantArt] ?? a })) },
    { key: "finish", label: "Finish", all: "Normal & foil", options: [{ value: "NORMAL", label: "Normal" }, { value: "FOIL", label: "Foil" }] },
    { key: "rarity", label: "Rarity", all: "All rarities", options: options.rarities.map((r) => ({ value: r, label: r })) },
    { key: "set", label: "Set", all: "All sets", options: options.sets.map((s) => ({ value: s.code, label: `${s.code} · ${s.name}` })) },
  ];

  return (
    <div className={cn("rounded-[var(--radius-panel)] border border-rule bg-sheet p-3", pending && "opacity-70")} aria-busy={pending} data-testid="market-filters">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {selects.map((f) => (
          <label key={f.key} className="min-w-0">
            <span className="eyebrow mb-1 block">{f.label}</span>
            <select
              value={sp.get(f.key) ?? ""}
              onChange={(e) => go({ [f.key]: e.target.value })}
              className={cn(
                "h-9 w-full rounded-[var(--radius-control)] border bg-inset px-2 text-sm hover:border-rule-strong focus:border-quill focus:outline-none",
                sp.get(f.key) ? "border-quill font-medium text-ink" : "border-rule text-ink-2",
              )}
            >
              <option value="">{f.all}</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {(search || active > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {search && (
            <form
              role="search"
              className="relative min-w-0 flex-1"
              onSubmit={(e) => {
                e.preventDefault();
                go({ q: q.trim() });
              }}
            >
              <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-3" aria-hidden />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onBlur={() => q.trim() !== (sp.get("q") ?? "") && go({ q: q.trim() })}
                placeholder="Card name…"
                aria-label="Filter by card name"
                className="h-9 w-full rounded-[var(--radius-control)] border border-rule bg-inset pr-3 pl-8 text-sm placeholder:text-ink-4 hover:border-rule-strong focus:border-quill focus:outline-none"
              />
            </form>
          )}
          {active > 0 && (
            <button
              type="button"
              onClick={() => go(Object.fromEntries(FILTERS.map((k) => [k, ""])))}
              className="ml-auto inline-flex h-9 items-center gap-1 rounded-[var(--radius-control)] px-2.5 text-sm text-ink-3 hover:bg-hover hover:text-ink"
            >
              <X size={14} aria-hidden /> Clear {active === 1 ? "filter" : `${active} filters`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
