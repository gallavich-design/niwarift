import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUserId } from "@/lib/currentUser";
import { getFx, getSettings } from "@/lib/prices/data";
import { loadDeckCards, loadDeckPricing } from "@/lib/decks/data";

// Card facts + prices for cards being added in the deck editor: ?ids=a,b
export async function GET(req: Request) {
  const ids = (new URL(req.url).searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, 50);
  if (!ids.length) return NextResponse.json({ cards: [], pricing: [] });
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Log in first." }, { status: 401 });
  const settings = await getSettings(db, userId);
  const fx = await getFx(db, settings.fxOverrides);
  const [cards, pricing] = await Promise.all([
    loadDeckCards(db, ids),
    loadDeckPricing(db, userId, ids, settings.defaultValuationSource, fx.table, settings.displayCurrency),
  ]);
  return NextResponse.json({ cards: [...cards.values()], pricing: [...pricing.values()] });
}
