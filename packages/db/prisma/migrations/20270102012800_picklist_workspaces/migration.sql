-- Reuse the authenticated workspace and immutable revision tables.
ALTER TABLE "DashboardResource" DROP CONSTRAINT "DashboardResource_kind_check";
ALTER TABLE "DashboardResource" ADD CONSTRAINT "DashboardResource_kind_check"
CHECK ("kind" IN ('forms','templates','strategies','alliance-notes','post-match','post-match-response','form-photo','private-forecast-v1','report-review','live-drafts','partner-picklist-merges','watch-groups','match-briefs','picklist-workspaces') OR "kind" LIKE 'form-response:%');
