-- Additive and safe for existing clients. No users receive access automatically.
ALTER TABLE "User" ADD COLUMN "teamSwitchRevision" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ApiKey" ADD COLUMN "sourceTeamNumber" INTEGER;
ALTER TABLE "MutablePicklist" ADD COLUMN "sourceTeamNumber" INTEGER;
ALTER TABLE "SharedPicklist" ADD COLUMN "sourceTeamNumber" INTEGER;
CREATE TABLE "TeamSwitchGrant" (
  "userId" TEXT NOT NULL,
  "teamNumber" INTEGER NOT NULL,
  "role" "UserRole" NOT NULL,
  "teamSourceRule" JSONB NOT NULL DEFAULT '{"mode":"EXCLUDE","items":[]}',
  "tournamentSourceRule" JSONB NOT NULL DEFAULT '{"mode":"EXCLUDE","items":[]}',
  CONSTRAINT "TeamSwitchGrant_pkey" PRIMARY KEY ("userId", "teamNumber"),
  CONSTRAINT "TeamSwitchGrant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TeamSwitchGrant_teamNumber_fkey" FOREIGN KEY ("teamNumber") REFERENCES "RegisteredTeam"("number") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TeamSwitchGrant_pilot_teams" CHECK ("teamNumber" IN (8033,8433))
);
CREATE INDEX "TeamSwitchGrant_teamNumber_idx" ON "TeamSwitchGrant"("teamNumber");
