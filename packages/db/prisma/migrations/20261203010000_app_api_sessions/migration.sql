-- CreateTable
CREATE TABLE "AppIdentity" (
    "id" TEXT NOT NULL,
    "issuer" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "legacyUserId" TEXT,
    "displayName" TEXT NOT NULL,
    "providerName" TEXT,
    "email" TEXT,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppIdentity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppResourceMapping" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "legacyKey" TEXT NOT NULL,

    CONSTRAINT "AppResourceMapping_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppWorkspace" (
    "id" TEXT NOT NULL,
    "legacyTeamNumber" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "authorizationRevision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppWorkspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppMembership" (
    "id" TEXT NOT NULL,
    "identityId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "state" TEXT NOT NULL DEFAULT 'active',
    "workspaceDisplayNameOverride" TEXT,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppPreferences" (
    "identityId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "season" INTEGER NOT NULL,
    "currentEventId" TEXT,
    "teamSourceRule" JSONB NOT NULL DEFAULT '{"mode":"EXCLUDE","items":[]}',
    "tournamentSourceRule" JSONB NOT NULL DEFAULT '{"mode":"EXCLUDE","items":[]}',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppPreferences_pkey" PRIMARY KEY ("identityId","workspaceId")
);

-- CreateTable
CREATE TABLE "AppAuthChallenge" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "installationId" TEXT NOT NULL,
    "nonceDigest" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),

    CONSTRAINT "AppAuthChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppSession" (
    "id" TEXT NOT NULL,
    "identityId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "bindingDigest" TEXT NOT NULL,
    "digestKeyVersion" TEXT NOT NULL,
    "installation" JSONB NOT NULL,
    "activeWorkspaceId" TEXT,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "authenticatedAt" TIMESTAMP(3) NOT NULL,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "idleExpiresAt" TIMESTAMP(3) NOT NULL,
    "absoluteExpiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "AppSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppAuthorizationIntent" (
    "id" TEXT NOT NULL,
    "principalId" TEXT NOT NULL,
    "sessionIds" TEXT[],
    "state" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "AppAuthorizationIntent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppReceipt" (
    "principalId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "operationId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "inputHash" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppReceipt_pkey" PRIMARY KEY ("principalId","workspaceId","operationId","key")
);

-- CreateTable
CREATE TABLE "AppOutbox" (
    "id" TEXT NOT NULL,
    "aggregateId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "eventType" TEXT NOT NULL,
    "payloadVersion" INTEGER NOT NULL DEFAULT 1,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "leaseToken" TEXT,
    "leaseExpiresAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),

    CONSTRAINT "AppOutbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AppIdentity_legacyUserId_key" ON "AppIdentity"("legacyUserId");

-- CreateIndex
CREATE UNIQUE INDEX "AppIdentity_issuer_subject_key" ON "AppIdentity"("issuer", "subject");

-- CreateIndex
CREATE UNIQUE INDEX "AppResourceMapping_kind_legacyKey_key" ON "AppResourceMapping"("kind", "legacyKey");

-- CreateIndex
CREATE UNIQUE INDEX "AppWorkspace_legacyTeamNumber_key" ON "AppWorkspace"("legacyTeamNumber");

-- CreateIndex
CREATE INDEX "AppMembership_workspaceId_state_role_idx" ON "AppMembership"("workspaceId", "state", "role");

-- CreateIndex
CREATE UNIQUE INDEX "AppMembership_identityId_workspaceId_key" ON "AppMembership"("identityId", "workspaceId");

-- CreateIndex
CREATE INDEX "AppAuthChallenge_expiresAt_idx" ON "AppAuthChallenge"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "AppSession_bindingDigest_key" ON "AppSession"("bindingDigest");

-- CreateIndex
CREATE INDEX "AppSession_identityId_lastSeenAt_id_idx" ON "AppSession"("identityId", "lastSeenAt", "id");

-- CreateIndex
CREATE INDEX "AppAuthorizationIntent_state_createdAt_idx" ON "AppAuthorizationIntent"("state", "createdAt");

-- CreateIndex
CREATE INDEX "AppReceipt_expiresAt_idx" ON "AppReceipt"("expiresAt");

-- CreateIndex
CREATE INDEX "AppOutbox_deliveredAt_availableAt_idx" ON "AppOutbox"("deliveredAt", "availableAt");

-- AddForeignKey
ALTER TABLE "AppMembership" ADD CONSTRAINT "AppMembership_identityId_fkey" FOREIGN KEY ("identityId") REFERENCES "AppIdentity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppMembership" ADD CONSTRAINT "AppMembership_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AppWorkspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppPreferences" ADD CONSTRAINT "AppPreferences_identityId_fkey" FOREIGN KEY ("identityId") REFERENCES "AppIdentity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppPreferences" ADD CONSTRAINT "AppPreferences_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AppWorkspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppSession" ADD CONSTRAINT "AppSession_identityId_fkey" FOREIGN KEY ("identityId") REFERENCES "AppIdentity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
