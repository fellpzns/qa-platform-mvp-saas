-- Column-specific ON DELETE SET NULL keeps tenant_id NOT NULL when an
-- environment or sprint is removed. A partial unique index allows one default
-- environment per project. Composite keys, fail-closed RLS, and role grants
-- from earlier migrations stay in place.

ALTER TABLE "test_runs" DROP CONSTRAINT "test_runs_tenant_environment_fkey";
ALTER TABLE "test_runs"
  ADD CONSTRAINT "test_runs_tenant_environment_fkey"
  FOREIGN KEY ("tenant_id", "environment_id")
  REFERENCES "environments" ("tenant_id", "id")
  ON DELETE SET NULL ("environment_id")
  ON UPDATE CASCADE;

ALTER TABLE "test_runs" DROP CONSTRAINT "test_runs_tenant_sprint_fkey";
ALTER TABLE "test_runs"
  ADD CONSTRAINT "test_runs_tenant_sprint_fkey"
  FOREIGN KEY ("tenant_id", "sprint_id")
  REFERENCES "sprints" ("tenant_id", "id")
  ON DELETE SET NULL ("sprint_id")
  ON UPDATE CASCADE;

CREATE UNIQUE INDEX "environments_one_default_per_project_idx"
  ON "environments" ("tenant_id", "project_id")
  WHERE "is_default" = true;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "test_runs", "environments" TO db_app;
