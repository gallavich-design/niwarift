// Usage: npm run sync:cards   (safe to run daily from cron — idempotent)
import { PrismaClient } from "@prisma/client";
import { syncCatalog } from "../src/lib/catalog/sync";
import { catalogProvider } from "../src/lib/providers/catalog";
import { syncRiotErrata } from "../src/lib/rulings/riotErrata";

const db = new PrismaClient();

syncCatalog(db, catalogProvider())
  .then(async (r) => {
    console.log(`Synced ${r.sets} sets, ${r.cards} cards, ${r.variants} printings (${r.removedVariants} removed) in ${r.ms} ms`);
    try {
      const e = await syncRiotErrata(db);
      console.log(`Riot errata: ${e.posts} posts, ${e.found} entries, ${e.recorded} new${e.unmatched.length ? `; no card found for ${e.unmatched.join(", ")}` : ""}`);
    } catch (err) {
      console.error("Riot errata skipped:", (err as Error).message);
    }
  })
  .catch((e) => {
    console.error("Card sync failed:", e.message);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
