-- Remove the tables of features taken out of the site (collection, sealed, meta, events, watchlist,
-- alerts) and the leftover demo account. This permanently deletes the data in them.
-- Foreign-key checks wait until the end, so the tables can go in any order.
PRAGMA defer_foreign_keys=ON;

-- DropIndex
DROP INDEX "Alert_userId_dedupeKey_key";

-- DropIndex
DROP INDEX "Alert_userId_read_idx";

-- DropIndex
DROP INDEX "Event_userId_startsAt_idx";

-- DropIndex
DROP INDEX "Lot_userId_variantId_idx";

-- DropIndex
DROP INDEX "SealedPriceSnapshot_tcgplayerId_source_day_key";

-- DropIndex
DROP INDEX "StorageLocation_userId_name_key";

-- DropIndex
DROP INDEX "Venue_userId_name_key";

-- DropIndex
DROP INDEX "WatchItem_userId_variantId_key";

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Alert";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Event";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Lot";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "MetaDeck";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "MetaDeckCard";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Order";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "PackOpening";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Sale";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "SaleAllocation";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "SealedPriceSnapshot";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "SealedProduct";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "StorageLocation";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Venue";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "WatchItem";
PRAGMA foreign_keys=on;

-- The demo account (and everything it owned, via ON DELETE CASCADE)
DELETE FROM "User" WHERE "isDemo" = 1;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT,
    "name" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_User" ("createdAt", "email", "id", "name") SELECT "createdAt", "email", "id", "name" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

