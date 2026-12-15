-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT,
    "name" TEXT,
    "passwordHash" TEXT,
    "isAdmin" BOOLEAN NOT NULL DEFAULT false,
    "sessionVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_User" ("createdAt", "email", "id", "name") SELECT "createdAt", "email", "id", "name" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;


-- Manual-price history becomes private to its owner: file the existing history under the original
-- single-owner account (the only account that could have set manual prices).
UPDATE "PriceSnapshot" SET "source" = 'MANUAL:' || (SELECT "id" FROM "User" WHERE "email" = 'owner@local')
WHERE "source" = 'MANUAL' AND EXISTS (SELECT 1 FROM "User" WHERE "email" = 'owner@local');
DELETE FROM "PriceSnapshot" WHERE "source" = 'MANUAL';
