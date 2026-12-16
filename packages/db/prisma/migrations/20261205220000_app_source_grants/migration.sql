CREATE TABLE "AppSourceGrant" (
  "viewerWorkspaceId" TEXT NOT NULL,
  "sourceWorkspaceId" TEXT NOT NULL,
  "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  PRIMARY KEY ("viewerWorkspaceId", "sourceWorkspaceId"),
  CONSTRAINT "AppSourceGrant_viewerWorkspaceId_fkey" FOREIGN KEY ("viewerWorkspaceId")
    REFERENCES "AppWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AppSourceGrant_sourceWorkspaceId_fkey" FOREIGN KEY ("sourceWorkspaceId")
    REFERENCES "AppWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AppSourceGrant_distinct_workspaces" CHECK ("viewerWorkspaceId" <> "sourceWorkspaceId")
);

CREATE INDEX "AppSourceGrant_sourceWorkspaceId_idx" ON "AppSourceGrant"("sourceWorkspaceId");
