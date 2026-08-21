-- CreateTable
CREATE TABLE "Strategy" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "analystId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Strategy_analystId_fkey" FOREIGN KEY ("analystId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_View" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "discussionId" TEXT NOT NULL,
    "instrumentId" TEXT NOT NULL,
    "analystId" TEXT NOT NULL,
    "strategyId" TEXT,
    "currentVersionId" TEXT,
    "currentStatus" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "View_discussionId_fkey" FOREIGN KEY ("discussionId") REFERENCES "Discussion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "View_instrumentId_fkey" FOREIGN KEY ("instrumentId") REFERENCES "Instrument" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "View_analystId_fkey" FOREIGN KEY ("analystId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "View_strategyId_fkey" FOREIGN KEY ("strategyId") REFERENCES "Strategy" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "View_currentVersionId_fkey" FOREIGN KEY ("currentVersionId") REFERENCES "ViewVersion" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_View" ("analystId", "createdAt", "currentStatus", "currentVersionId", "discussionId", "id", "instrumentId", "updatedAt") SELECT "analystId", "createdAt", "currentStatus", "currentVersionId", "discussionId", "id", "instrumentId", "updatedAt" FROM "View";
DROP TABLE "View";
ALTER TABLE "new_View" RENAME TO "View";
CREATE UNIQUE INDEX "View_currentVersionId_key" ON "View"("currentVersionId");
CREATE INDEX "View_discussionId_idx" ON "View"("discussionId");
CREATE INDEX "View_instrumentId_idx" ON "View"("instrumentId");
CREATE INDEX "View_analystId_idx" ON "View"("analystId");
CREATE INDEX "View_currentStatus_idx" ON "View"("currentStatus");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "Strategy_analystId_idx" ON "Strategy"("analystId");

-- CreateIndex
CREATE INDEX "Strategy_status_idx" ON "Strategy"("status");
