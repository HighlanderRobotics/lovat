ALTER TABLE "Tournament"
ADD COLUMN "officialRankings" JSONB,
ADD COLUMN "rankingsUpdatedAt" TIMESTAMP(3);
