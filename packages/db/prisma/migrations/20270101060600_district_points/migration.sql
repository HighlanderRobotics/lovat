ALTER TABLE "DistrictSeason"
ADD COLUMN "pointsRankings" JSONB,
ADD COLUMN "pointsRankingsUpdatedAt" TIMESTAMP(3),
ADD COLUMN "advancement" JSONB,
ADD COLUMN "advancementUpdatedAt" TIMESTAMP(3);

ALTER TABLE "Tournament"
ADD COLUMN "districtPoints" JSONB,
ADD COLUMN "districtPointsUpdatedAt" TIMESTAMP(3);
