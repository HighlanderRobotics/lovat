CREATE TABLE "DashboardResource" (
 "teamNumber" INTEGER NOT NULL, "kind" TEXT NOT NULL, "id" TEXT NOT NULL,
 "ownerId" TEXT NOT NULL, "private" BOOLEAN NOT NULL DEFAULT false,
 "revision" TEXT NOT NULL, "payload" JSONB NOT NULL, "deleted" BOOLEAN NOT NULL DEFAULT false,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "DashboardResource_pkey" PRIMARY KEY ("teamNumber", "kind", "id"),
 CONSTRAINT "DashboardResource_teamNumber_fkey" FOREIGN KEY ("teamNumber") REFERENCES "RegisteredTeam"("number") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "DashboardResource_kind_check" CHECK ("kind" IN ('forms','templates','strategies'))
);
CREATE INDEX "DashboardResource_teamNumber_kind_updatedAt_idx" ON "DashboardResource"("teamNumber", "kind", "updatedAt");
CREATE TABLE "DashboardResourceRevision" (
 "teamNumber" INTEGER NOT NULL, "commandId" TEXT NOT NULL, "kind" TEXT NOT NULL,
 "resourceId" TEXT NOT NULL, "actorId" TEXT NOT NULL, "requestHash" TEXT NOT NULL,
 "revision" TEXT NOT NULL, "payload" JSONB NOT NULL, "deleted" BOOLEAN NOT NULL DEFAULT false,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "DashboardResourceRevision_pkey" PRIMARY KEY ("teamNumber", "commandId")
);
CREATE INDEX "DashboardResourceRevision_teamNumber_kind_resourceId_createdAt_idx" ON "DashboardResourceRevision"("teamNumber", "kind", "resourceId", "createdAt");
