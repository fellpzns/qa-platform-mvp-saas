-- One default environment per project. Composite foreign keys, including
-- test_runs_tenant_project_environment_fkey and test_runs_tenant_project_sprint_fkey
-- with column-specific ON DELETE SET NULL, fail-closed RLS, and role grants
-- stay as applied by earlier migrations.

CREATE UNIQUE INDEX "environments_one_default_per_project_idx"
  ON "environments" ("tenant_id", "project_id")
  WHERE "is_default" = true;
