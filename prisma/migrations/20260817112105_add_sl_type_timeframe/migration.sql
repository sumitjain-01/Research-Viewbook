-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ViewVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "viewId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "direction" TEXT NOT NULL,
    "timeframeId" TEXT NOT NULL,
    "conviction" INTEGER,
    "entry" REAL,
    "stopLoss" REAL,
    "stopLossType" TEXT DEFAULT 'TOUCH',
    "stopLossTimeframeId" TEXT,
    "target" REAL,
    "thesis" TEXT NOT NULL,
    "notes" TEXT,
    "marketRegimeId" TEXT,
    "previousVersionId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ViewVersion_viewId_fkey" FOREIGN KEY ("viewId") REFERENCES "View" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ViewVersion_timeframeId_fkey" FOREIGN KEY ("timeframeId") REFERENCES "Timeframe" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ViewVersion_stopLossTimeframeId_fkey" FOREIGN KEY ("stopLossTimeframeId") REFERENCES "Timeframe" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ViewVersion_marketRegimeId_fkey" FOREIGN KEY ("marketRegimeId") REFERENCES "MarketRegime" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ViewVersion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ViewVersion_previousVersionId_fkey" FOREIGN KEY ("previousVersionId") REFERENCES "ViewVersion" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_ViewVersion" ("conviction", "createdAt", "createdById", "direction", "entry", "id", "marketRegimeId", "notes", "previousVersionId", "stopLoss", "target", "thesis", "timeframeId", "versionNumber", "viewId") SELECT "conviction", "createdAt", "createdById", "direction", "entry", "id", "marketRegimeId", "notes", "previousVersionId", "stopLoss", "target", "thesis", "timeframeId", "versionNumber", "viewId" FROM "ViewVersion";
DROP TABLE "ViewVersion";
ALTER TABLE "new_ViewVersion" RENAME TO "ViewVersion";
CREATE UNIQUE INDEX "ViewVersion_previousVersionId_key" ON "ViewVersion"("previousVersionId");
CREATE INDEX "ViewVersion_viewId_idx" ON "ViewVersion"("viewId");
CREATE INDEX "ViewVersion_direction_idx" ON "ViewVersion"("direction");
CREATE INDEX "ViewVersion_createdAt_idx" ON "ViewVersion"("createdAt");
CREATE INDEX "ViewVersion_timeframeId_idx" ON "ViewVersion"("timeframeId");
CREATE UNIQUE INDEX "ViewVersion_viewId_versionNumber_key" ON "ViewVersion"("viewId", "versionNumber");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
