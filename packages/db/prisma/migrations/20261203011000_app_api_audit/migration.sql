-- CreateTable
CREATE TABLE "AppAudit" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "workspaceId" TEXT,
    "operationId" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AppAudit_workspaceId_createdAt_idx" ON "AppAudit"("workspaceId", "createdAt");

-- CreateIndex
CREATE INDEX "AppAudit_actorId_createdAt_idx" ON "AppAudit"("actorId", "createdAt");
