-- Strategy notes have their own alliance-scoped routes. Generic workspace routes
-- continue to accept only forms, templates and strategies.
ALTER TABLE "DashboardResource" DROP CONSTRAINT "DashboardResource_kind_check";
ALTER TABLE "DashboardResource" ADD CONSTRAINT "DashboardResource_kind_check"
  CHECK ("kind" IN ('forms', 'templates', 'strategies', 'alliance-notes'));
