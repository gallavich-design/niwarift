import type { PrismaClient } from "@prisma/client";
import { quoteVariants } from "@/lib/prices/quote";
import { toPicked } from "./picked";

export async function loadTradeLists(db: PrismaClient, userId: string, demo: boolean) {
  const items = await db.tradeListItem.findMany({ where: { userId }, include: { variant: { include: { card: true, set: true } } }, orderBy: { createdAt: "asc" } });
  const q = await quoteVariants(db, userId, demo, items.map((i) => i.variantId));
  const rows = items.map((i) => ({ id: i.id, kind: i.kind as "HAVE" | "WANT", quantity: i.quantity, note: i.note, variant: toPicked(i.variant), quote: q.quotes[i.variantId] ?? null }));
  return { currency: q.currency, source: q.source, haves: rows.filter((r) => r.kind === "HAVE"), wants: rows.filter((r) => r.kind === "WANT") };
}
export type TradeRow = Awaited<ReturnType<typeof loadTradeLists>>["haves"][number];
