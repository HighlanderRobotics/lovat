CREATE TABLE "AppTeamFavorite" (
    "identityId" TEXT NOT NULL,
    "teamNumber" INTEGER NOT NULL,
    "isFavorite" BOOLEAN NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AppTeamFavorite_pkey" PRIMARY KEY ("identityId", "teamNumber"),
    CONSTRAINT "AppTeamFavorite_identityId_fkey" FOREIGN KEY ("identityId") REFERENCES "AppIdentity"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AppTeamFavorite_teamNumber_fkey" FOREIGN KEY ("teamNumber") REFERENCES "Team"("number") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "AppTeamFavorite_teamNumber_idx" ON "AppTeamFavorite"("teamNumber");
