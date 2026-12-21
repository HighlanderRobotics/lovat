-- CreateEnum
CREATE TYPE "ScoutingAlliancePendingKind" AS ENUM ('invite', 'request');

-- CreateTable
CREATE TABLE "ScoutingAlliance" (
    "id" TEXT NOT NULL,
    "tournamentKey" TEXT NOT NULL,

    CONSTRAINT "ScoutingAlliance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScoutingAllianceMember" (
    "tournamentKey" TEXT NOT NULL,
    "allianceId" TEXT NOT NULL,
    "teamNumber" INTEGER NOT NULL,

    CONSTRAINT "ScoutingAllianceMember_pkey" PRIMARY KEY ("tournamentKey","teamNumber")
);

-- CreateTable
CREATE TABLE "ScoutingAllianceAvailability" (
    "tournamentKey" TEXT NOT NULL,
    "teamNumber" INTEGER NOT NULL,
    "looking" BOOLEAN NOT NULL DEFAULT false,
    "note" VARCHAR(240),
    "contact" VARCHAR(240),

    CONSTRAINT "ScoutingAllianceAvailability_pkey" PRIMARY KEY ("tournamentKey","teamNumber")
);

-- CreateTable
CREATE TABLE "ScoutingAlliancePending" (
    "id" TEXT NOT NULL,
    "tournamentKey" TEXT NOT NULL,
    "allianceId" TEXT NOT NULL,
    "teamNumber" INTEGER NOT NULL,
    "kind" "ScoutingAlliancePendingKind" NOT NULL,

    CONSTRAINT "ScoutingAlliancePending_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ScoutingAlliance_tournamentKey_idx" ON "ScoutingAlliance"("tournamentKey");

-- CreateIndex
CREATE UNIQUE INDEX "ScoutingAlliance_id_tournamentKey_key" ON "ScoutingAlliance"("id", "tournamentKey");

-- CreateIndex
CREATE INDEX "ScoutingAllianceMember_allianceId_tournamentKey_idx" ON "ScoutingAllianceMember"("allianceId", "tournamentKey");

-- CreateIndex
CREATE INDEX "ScoutingAllianceMember_teamNumber_idx" ON "ScoutingAllianceMember"("teamNumber");

-- CreateIndex
CREATE INDEX "ScoutingAllianceAvailability_teamNumber_idx" ON "ScoutingAllianceAvailability"("teamNumber");

-- CreateIndex
CREATE INDEX "ScoutingAlliancePending_tournamentKey_teamNumber_idx" ON "ScoutingAlliancePending"("tournamentKey", "teamNumber");

-- CreateIndex
CREATE INDEX "ScoutingAlliancePending_allianceId_tournamentKey_idx" ON "ScoutingAlliancePending"("allianceId", "tournamentKey");

-- CreateIndex
CREATE UNIQUE INDEX "ScoutingAlliancePending_allianceId_teamNumber_kind_key" ON "ScoutingAlliancePending"("allianceId", "teamNumber", "kind");

-- CreateIndex
CREATE INDEX "ScouterScheduleShift_tournamentKey_sourceTeamNumber_idx" ON "ScouterScheduleShift"("tournamentKey", "sourceTeamNumber");

-- AddForeignKey
ALTER TABLE "ScoutingAlliance" ADD CONSTRAINT "ScoutingAlliance_tournamentKey_fkey" FOREIGN KEY ("tournamentKey") REFERENCES "Tournament"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoutingAllianceMember" ADD CONSTRAINT "ScoutingAllianceMember_allianceId_tournamentKey_fkey" FOREIGN KEY ("allianceId", "tournamentKey") REFERENCES "ScoutingAlliance"("id", "tournamentKey") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoutingAllianceMember" ADD CONSTRAINT "ScoutingAllianceMember_teamNumber_fkey" FOREIGN KEY ("teamNumber") REFERENCES "RegisteredTeam"("number") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoutingAllianceAvailability" ADD CONSTRAINT "ScoutingAllianceAvailability_tournamentKey_fkey" FOREIGN KEY ("tournamentKey") REFERENCES "Tournament"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoutingAllianceAvailability" ADD CONSTRAINT "ScoutingAllianceAvailability_teamNumber_fkey" FOREIGN KEY ("teamNumber") REFERENCES "RegisteredTeam"("number") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoutingAlliancePending" ADD CONSTRAINT "ScoutingAlliancePending_allianceId_tournamentKey_fkey" FOREIGN KEY ("allianceId", "tournamentKey") REFERENCES "ScoutingAlliance"("id", "tournamentKey") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoutingAlliancePending" ADD CONSTRAINT "ScoutingAlliancePending_teamNumber_fkey" FOREIGN KEY ("teamNumber") REFERENCES "RegisteredTeam"("number") ON DELETE CASCADE ON UPDATE CASCADE;
