CREATE TABLE "AppReportFlag" (
    "reportId" TEXT NOT NULL,
    "identityId" TEXT NOT NULL,
    "isFlagged" BOOLEAN NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AppReportFlag_pkey" PRIMARY KEY ("reportId", "identityId"),
    CONSTRAINT "AppReportFlag_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "AppResourceMapping"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AppReportFlag_identityId_fkey" FOREIGN KEY ("identityId") REFERENCES "AppIdentity"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "AppReportFlag_identityId_idx" ON "AppReportFlag"("identityId");

CREATE TABLE "AppReportNoteCorrection" (
    "reportId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "baseRevision" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorDisplayName" TEXT NOT NULL,
    "originalText" TEXT NOT NULL,
    "originalSubmittedAt" TIMESTAMP(3) NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AppReportNoteCorrection_pkey" PRIMARY KEY ("reportId", "revision"),
    CONSTRAINT "AppReportNoteCorrection_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "AppResourceMapping"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE "Event" ADD COLUMN "captureSequence" INTEGER;
ALTER TABLE "ScoutReport" ADD COLUMN "submittedAt" TIMESTAMP(3);
