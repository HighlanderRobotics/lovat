-- Keep original definitions, revisions and idempotency receipts. Store each response
-- independently so a form can grow without repeatedly rewriting existing answers.
ALTER TABLE "DashboardResource" DROP CONSTRAINT "DashboardResource_kind_check";
ALTER TABLE "DashboardResource" ADD CONSTRAINT "DashboardResource_kind_check"
CHECK ("kind" IN ('forms','templates','strategies','alliance-notes','post-match','post-match-response','form-photo') OR "kind" LIKE 'form-response:%');
INSERT INTO "DashboardResource" ("teamNumber","kind","id","ownerId","private","revision","payload","deleted","updatedAt")
SELECT f."teamNumber", 'form-response:' || f."id", r.value->>'id', r.value->>'scouter', true, f."revision", r.value, false, f."updatedAt"
FROM "DashboardResource" f CROSS JOIN LATERAL jsonb_array_elements(f."payload"->'responses') r
WHERE f."kind"='forms'
ON CONFLICT ("teamNumber","kind","id") DO NOTHING;
UPDATE "DashboardResource" SET "payload"=jsonb_set("payload",'{responses}','[]'::jsonb)
WHERE "kind"='forms' AND "payload" ? 'responses';
UPDATE "DashboardResourceRevision" SET "payload"=jsonb_set("payload",'{responses}','[]'::jsonb)
WHERE "kind"='forms' AND "payload" ? 'responses';
