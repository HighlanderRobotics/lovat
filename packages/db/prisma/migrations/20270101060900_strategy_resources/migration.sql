-- Dedicated authenticated strategy routes use the existing workspace resource
-- and immutable revision storage. Generic CRUD still rejects these kinds.
ALTER TABLE "DashboardResource" DROP CONSTRAINT "DashboardResource_kind_check";
ALTER TABLE "DashboardResource" ADD CONSTRAINT "DashboardResource_kind_check"
CHECK ("kind" IN ('forms','templates','strategies','alliance-notes','post-match','post-match-response','form-photo','private-forecast-v1','report-review','live-drafts','partner-picklist-merges','watch-groups','match-briefs') OR "kind" LIKE 'form-response:%');
