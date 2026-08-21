-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Team" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Team_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'ANALYST',
    "title" TEXT,
    "avatarColor" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TeamMembership" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "teamId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'MEMBER',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TeamMembership_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TeamMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AssetType" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Timeframe" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "typicalDays" INTEGER,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "SetupTag" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "MarketRegime" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Instrument" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "ticker" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "assetTypeId" TEXT NOT NULL,
    "exchange" TEXT,
    "market" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "sector" TEXT,
    "country" TEXT,
    "aliases" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Instrument_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Instrument_assetTypeId_fkey" FOREIGN KEY ("assetTypeId") REFERENCES "AssetType" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Discussion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "instrumentId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "notes" TEXT,
    "discussionDate" DATETIME NOT NULL,
    "createdById" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Discussion_instrumentId_fkey" FOREIGN KEY ("instrumentId") REFERENCES "Instrument" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Discussion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "View" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "discussionId" TEXT NOT NULL,
    "instrumentId" TEXT NOT NULL,
    "analystId" TEXT NOT NULL,
    "currentVersionId" TEXT,
    "currentStatus" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "View_discussionId_fkey" FOREIGN KEY ("discussionId") REFERENCES "Discussion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "View_instrumentId_fkey" FOREIGN KEY ("instrumentId") REFERENCES "Instrument" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "View_analystId_fkey" FOREIGN KEY ("analystId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "View_currentVersionId_fkey" FOREIGN KEY ("currentVersionId") REFERENCES "ViewVersion" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ViewVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "viewId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "direction" TEXT NOT NULL,
    "timeframeId" TEXT NOT NULL,
    "conviction" INTEGER,
    "entry" REAL,
    "stopLoss" REAL,
    "target" REAL,
    "thesis" TEXT NOT NULL,
    "notes" TEXT,
    "marketRegimeId" TEXT,
    "previousVersionId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ViewVersion_viewId_fkey" FOREIGN KEY ("viewId") REFERENCES "View" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ViewVersion_timeframeId_fkey" FOREIGN KEY ("timeframeId") REFERENCES "Timeframe" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ViewVersion_marketRegimeId_fkey" FOREIGN KEY ("marketRegimeId") REFERENCES "MarketRegime" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ViewVersion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ViewVersion_previousVersionId_fkey" FOREIGN KEY ("previousVersionId") REFERENCES "ViewVersion" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ViewVersionSetupTag" (
    "viewVersionId" TEXT NOT NULL,
    "setupTagId" TEXT NOT NULL,

    PRIMARY KEY ("viewVersionId", "setupTagId"),
    CONSTRAINT "ViewVersionSetupTag_viewVersionId_fkey" FOREIGN KEY ("viewVersionId") REFERENCES "ViewVersion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ViewVersionSetupTag_setupTagId_fkey" FOREIGN KEY ("setupTagId") REFERENCES "SetupTag" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ViewOutcome" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "viewId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "resultR" REAL,
    "outcomeDate" DATETIME NOT NULL,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ViewOutcome_viewId_fkey" FOREIGN KEY ("viewId") REFERENCES "View" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ChartAttachment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "viewVersionId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "caption" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChartAttachment_viewVersionId_fkey" FOREIGN KEY ("viewVersionId") REFERENCES "ViewVersion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Comment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "discussionId" TEXT,
    "viewId" TEXT,
    "text" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Comment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Comment_discussionId_fkey" FOREIGN KEY ("discussionId") REFERENCES "Discussion" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Comment_viewId_fkey" FOREIGN KEY ("viewId") REFERENCES "View" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "instrumentId" TEXT,
    "description" TEXT NOT NULL,
    "metadata" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ActivityLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Trade" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "viewId" TEXT,
    "externalId" TEXT,
    "side" TEXT,
    "quantity" REAL,
    "avgPrice" REAL,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "openedAt" DATETIME,
    "closedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Trade_viewId_fkey" FOREIGN KEY ("viewId") REFERENCES "View" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Team_organizationId_idx" ON "Team"("organizationId");

-- CreateIndex
CREATE INDEX "Team_status_idx" ON "Team"("status");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_organizationId_idx" ON "User"("organizationId");

-- CreateIndex
CREATE INDEX "User_status_idx" ON "User"("status");

-- CreateIndex
CREATE INDEX "TeamMembership_userId_idx" ON "TeamMembership"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "TeamMembership_teamId_userId_key" ON "TeamMembership"("teamId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "AssetType_name_key" ON "AssetType"("name");

-- CreateIndex
CREATE UNIQUE INDEX "AssetType_code_key" ON "AssetType"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Timeframe_name_key" ON "Timeframe"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Timeframe_code_key" ON "Timeframe"("code");

-- CreateIndex
CREATE INDEX "SetupTag_status_idx" ON "SetupTag"("status");

-- CreateIndex
CREATE UNIQUE INDEX "SetupTag_name_category_key" ON "SetupTag"("name", "category");

-- CreateIndex
CREATE UNIQUE INDEX "MarketRegime_name_key" ON "MarketRegime"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Instrument_ticker_key" ON "Instrument"("ticker");

-- CreateIndex
CREATE INDEX "Instrument_ticker_idx" ON "Instrument"("ticker");

-- CreateIndex
CREATE INDEX "Instrument_assetTypeId_idx" ON "Instrument"("assetTypeId");

-- CreateIndex
CREATE INDEX "Instrument_status_idx" ON "Instrument"("status");

-- CreateIndex
CREATE INDEX "Instrument_name_idx" ON "Instrument"("name");

-- CreateIndex
CREATE INDEX "Discussion_instrumentId_idx" ON "Discussion"("instrumentId");

-- CreateIndex
CREATE INDEX "Discussion_discussionDate_idx" ON "Discussion"("discussionDate");

-- CreateIndex
CREATE INDEX "Discussion_createdById_idx" ON "Discussion"("createdById");

-- CreateIndex
CREATE UNIQUE INDEX "View_currentVersionId_key" ON "View"("currentVersionId");

-- CreateIndex
CREATE INDEX "View_discussionId_idx" ON "View"("discussionId");

-- CreateIndex
CREATE INDEX "View_instrumentId_idx" ON "View"("instrumentId");

-- CreateIndex
CREATE INDEX "View_analystId_idx" ON "View"("analystId");

-- CreateIndex
CREATE INDEX "View_currentStatus_idx" ON "View"("currentStatus");

-- CreateIndex
CREATE UNIQUE INDEX "ViewVersion_previousVersionId_key" ON "ViewVersion"("previousVersionId");

-- CreateIndex
CREATE INDEX "ViewVersion_viewId_idx" ON "ViewVersion"("viewId");

-- CreateIndex
CREATE INDEX "ViewVersion_direction_idx" ON "ViewVersion"("direction");

-- CreateIndex
CREATE INDEX "ViewVersion_createdAt_idx" ON "ViewVersion"("createdAt");

-- CreateIndex
CREATE INDEX "ViewVersion_timeframeId_idx" ON "ViewVersion"("timeframeId");

-- CreateIndex
CREATE UNIQUE INDEX "ViewVersion_viewId_versionNumber_key" ON "ViewVersion"("viewId", "versionNumber");

-- CreateIndex
CREATE INDEX "ViewVersionSetupTag_setupTagId_idx" ON "ViewVersionSetupTag"("setupTagId");

-- CreateIndex
CREATE INDEX "ViewOutcome_viewId_idx" ON "ViewOutcome"("viewId");

-- CreateIndex
CREATE INDEX "ViewOutcome_status_idx" ON "ViewOutcome"("status");

-- CreateIndex
CREATE INDEX "ChartAttachment_viewVersionId_idx" ON "ChartAttachment"("viewVersionId");

-- CreateIndex
CREATE INDEX "Comment_discussionId_idx" ON "Comment"("discussionId");

-- CreateIndex
CREATE INDEX "Comment_viewId_idx" ON "Comment"("viewId");

-- CreateIndex
CREATE INDEX "ActivityLog_createdAt_idx" ON "ActivityLog"("createdAt");

-- CreateIndex
CREATE INDEX "ActivityLog_entityType_entityId_idx" ON "ActivityLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "ActivityLog_instrumentId_idx" ON "ActivityLog"("instrumentId");

-- CreateIndex
CREATE INDEX "Trade_viewId_idx" ON "Trade"("viewId");
