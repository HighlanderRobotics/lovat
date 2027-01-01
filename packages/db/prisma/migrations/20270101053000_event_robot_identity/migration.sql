-- Keep numeric provider aliases compatible with existing Collection reports.
-- An independent event-scoped identity prevents cross-event reuse of aliases.
CREATE TABLE "EventRobotBuild" (
    "id" TEXT NOT NULL,
    "tournamentKey" TEXT NOT NULL,
    "teamNumber" INTEGER NOT NULL,
    "providerParticipantKey" TEXT NOT NULL,
    "parentTeamNumber" INTEGER NOT NULL,
    "variant" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    CONSTRAINT "EventRobotBuild_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "EventRobotBuild_variant_check" CHECK ("variant" ~ '^[A-Z]{1,3}$' AND "parentTeamNumber" > 0 AND "teamNumber" > 0)
);
CREATE UNIQUE INDEX "EventRobotBuild_tournamentKey_teamNumber_key" ON "EventRobotBuild"("tournamentKey", "teamNumber");
CREATE UNIQUE INDEX "EventRobotBuild_tournamentKey_providerParticipantKey_key" ON "EventRobotBuild"("tournamentKey", "providerParticipantKey");
CREATE UNIQUE INDEX "EventRobotBuild_id_tournamentKey_teamNumber_key" ON "EventRobotBuild"("id", "tournamentKey", "teamNumber");
CREATE INDEX "EventRobotBuild_parentTeamNumber_tournamentKey_idx" ON "EventRobotBuild"("parentTeamNumber", "tournamentKey");
ALTER TABLE "EventRobotBuild" ADD CONSTRAINT "EventRobotBuild_tournamentKey_fkey" FOREIGN KEY ("tournamentKey") REFERENCES "Tournament"("key") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TeamMatchData" ADD COLUMN "robotBuildId" TEXT;
CREATE INDEX "TeamMatchData_robotBuildId_idx" ON "TeamMatchData"("robotBuildId");

-- Backfill only positive explicit provider evidence, never infer from a 99xx number.
-- Ambiguous provider data is deliberately not auto-assigned.
WITH candidates AS (
    SELECT "tournamentKey", "teamNumber", MIN("externalParticipantKey") AS provider_key
    FROM "TeamMatchData"
    WHERE "externalParticipantKey" ~ '^frc[1-9][0-9]{0,8}[A-Za-z]{1,3}$'
    GROUP BY "tournamentKey", "teamNumber"
    HAVING COUNT(DISTINCT "externalParticipantKey") = 1
), unambiguous AS (
    SELECT *, COUNT(*) OVER (PARTITION BY "tournamentKey", provider_key) AS alias_count
    FROM candidates
)
INSERT INTO "EventRobotBuild" ("id", "tournamentKey", "teamNumber", "providerParticipantKey", "parentTeamNumber", "variant", "displayName")
SELECT 'legacy:' || gen_random_uuid()::text, "tournamentKey", "teamNumber", provider_key,
       substring(provider_key FROM '^frc([0-9]+)')::int,
       upper(substring(provider_key FROM '([A-Za-z]+)$')),
       substring(provider_key FROM '^frc([0-9]+)') || upper(substring(provider_key FROM '([A-Za-z]+)$'))
FROM unambiguous
WHERE alias_count = 1;
UPDATE "TeamMatchData" AS slot SET "robotBuildId" = build.id
FROM "EventRobotBuild" AS build
WHERE slot."tournamentKey" = build."tournamentKey" AND slot."teamNumber" = build."teamNumber"
  AND (slot."externalParticipantKey" IS NULL OR slot."externalParticipantKey" = build."providerParticipantKey" OR slot."externalParticipantKey" = 'frc' || slot."teamNumber"::text);
ALTER TABLE "TeamMatchData" ADD CONSTRAINT "TeamMatchData_robotBuildId_tournamentKey_teamNumber_fkey"
FOREIGN KEY ("robotBuildId", "tournamentKey", "teamNumber") REFERENCES "EventRobotBuild"("id", "tournamentKey", "teamNumber") ON DELETE NO ACTION ON UPDATE CASCADE;
-- Force the worker to re-read provider remap metadata instead of trusting old ETags.
DELETE FROM "FetchState" AS state USING "Tournament" AS tournament
WHERE state.provider = 'tba'
  AND (tournament."eventType" IN (99,100) OR EXISTS (
    SELECT 1 FROM "EventRobotBuild" WHERE "tournamentKey" = tournament.key
  ))
  AND state."resourceKey" IN ('event/' || tournament.key || '/teams/simple?dependency=event',
                               'event/' || tournament.key || '/matches?dependency=event');
