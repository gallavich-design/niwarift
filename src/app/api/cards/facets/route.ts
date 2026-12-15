import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { facetCounts, loadCardIndex, matches, parseCardFilters } from "@/lib/catalog/cardFilters";
import { searchCards } from "@/lib/catalog/search";

// Live numbers for the Cards filter panel while choices are being made: ?domain=Fury&q=…
export async function GET(req: Request) {
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const f = parseCardFilters(sp);
  let index = await loadCardIndex(db);
  const q = sp.q?.trim();
  if (q) {
    const ids = new Set((await searchCards(db, q, 200)).map((r) => r.id));
    index = index.filter((c) => ids.has(c.id));
  }
  return NextResponse.json({ count: index.filter((c) => matches(c, f)).length, facets: facetCounts(index, f) });
}
