ALTER TABLE "AppIdentity"
  ADD COLUMN "displayNameConfirmed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "teamChoice" TEXT NOT NULL DEFAULT 'undecided',
  ADD CONSTRAINT "AppIdentity_teamChoice_check"
    CHECK ("teamChoice" IN ('undecided', 'skipped', 'joined'));

ALTER TABLE "AppMembership"
  ADD COLUMN "sourceIntroCompleted" BOOLEAN NOT NULL DEFAULT false;

UPDATE "AppIdentity" AS identity
SET "displayNameConfirmed" = true
FROM "User" AS legacy
WHERE identity."legacyUserId" = legacy."id"
  AND nullif(btrim(legacy."username"), '') IS NOT NULL;

UPDATE "AppIdentity" AS identity
SET "teamChoice" = 'joined'
WHERE EXISTS (
  SELECT 1 FROM "AppMembership" AS membership
  WHERE membership."identityId" = identity."id" AND membership."state" = 'active'
);

UPDATE "AppMembership" AS membership
SET "sourceIntroCompleted" = true
FROM "AppIdentity" AS identity
WHERE membership."identityId" = identity."id" AND identity."legacyUserId" IS NOT NULL;
