-- Fail-closed row level security, immutability, and optional composite foreign keys.
-- Applied as the tail of the initial Prisma migration. db_app must already exist.

-- Prisma cannot express a composite FK that mixes a required tenant_id with a nullable fk.
ALTER TABLE "suites"
  ADD CONSTRAINT "suites_tenant_parent_fkey"
  FOREIGN KEY ("tenant_id", "parent_id") REFERENCES "suites" ("tenant_id", "id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "test_cases"
  ADD CONSTRAINT "test_cases_tenant_suite_fkey"
  FOREIGN KEY ("tenant_id", "suite_id") REFERENCES "suites" ("tenant_id", "id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "test_cases"
  ADD CONSTRAINT "test_cases_tenant_current_version_fkey"
  FOREIGN KEY ("tenant_id", "current_version_id") REFERENCES "test_case_versions" ("tenant_id", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "test_runs"
  ADD CONSTRAINT "test_runs_tenant_sprint_fkey"
  FOREIGN KEY ("tenant_id", "sprint_id") REFERENCES "sprints" ("tenant_id", "id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "test_runs"
  ADD CONSTRAINT "test_runs_tenant_environment_fkey"
  FOREIGN KEY ("tenant_id", "environment_id") REFERENCES "environments" ("tenant_id", "id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ci_ingestions"
  ADD CONSTRAINT "ci_ingestions_tenant_test_run_fkey"
  FOREIGN KEY ("tenant_id", "test_run_id") REFERENCES "test_runs" ("tenant_id", "id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "quarantine_items"
  ADD CONSTRAINT "quarantine_items_tenant_resolved_case_fkey"
  FOREIGN KEY ("tenant_id", "resolved_test_case_id") REFERENCES "test_cases" ("tenant_id", "id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "audit_logs"
  ADD CONSTRAINT "audit_logs_tenant_actor_token_fkey"
  FOREIGN KEY ("tenant_id", "actor_token_id") REFERENCES "api_tokens" ("tenant_id", "id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION public.reject_immutable_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION '% rows are immutable', TG_TABLE_NAME
    USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER "audit_logs_immutable"
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_immutable_mutation();

CREATE TRIGGER "test_case_versions_immutable"
  BEFORE UPDATE OR DELETE ON "test_case_versions"
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_immutable_mutation();

ALTER TABLE "tenant_memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tenant_memberships" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "tenant_memberships"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "sso_connections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sso_connections" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "sso_connections"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "api_tokens" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "api_tokens" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "api_tokens"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "projects" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "projects" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "projects"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "project_memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "project_memberships" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "project_memberships"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "environments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "environments" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "environments"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "sprints" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sprints" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "sprints"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "suites" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "suites" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "suites"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "test_cases" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "test_cases" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "test_cases"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "test_case_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "test_case_versions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "test_case_versions"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "test_runs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "test_runs" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "test_runs"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "test_run_cases" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "test_run_cases" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "test_run_cases"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "test_results" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "test_results" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "test_results"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "ci_ingestions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ci_ingestions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "ci_ingestions"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "quarantine_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "quarantine_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "quarantine_items"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "evidence_artifacts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "evidence_artifacts" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "evidence_artifacts"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "external_links" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "external_links" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "external_links"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_logs" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "audit_logs"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO db_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO db_app;

REVOKE UPDATE, DELETE ON TABLE "audit_logs" FROM db_app;
REVOKE UPDATE, DELETE ON TABLE "test_case_versions" FROM db_app;

GRANT EXECUTE ON FUNCTION public.reject_immutable_mutation() TO db_app, db_migrator;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = '_prisma_migrations'
  ) THEN
    EXECUTE 'REVOKE ALL ON TABLE "_prisma_migrations" FROM db_app';
  END IF;
END
$$;
