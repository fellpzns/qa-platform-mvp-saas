-- Project-scoped composite foreign keys, column-specific ON DELETE SET NULL,
-- and token-based tenant invitations.
-- Nullable composite FKs that include tenant_id NOT NULL use PostgreSQL 16
-- ON DELETE SET NULL (<nullable column>) so deleting a parent does not try to
-- null tenant_id (SQLSTATE 23502).

-- Replace tenant-only optional FKs with keys that also include project_id.
ALTER TABLE "suites" DROP CONSTRAINT "suites_tenant_parent_fkey";
ALTER TABLE "test_cases" DROP CONSTRAINT "test_cases_tenant_suite_fkey";
ALTER TABLE "test_runs" DROP CONSTRAINT "test_runs_tenant_sprint_fkey";
ALTER TABLE "test_runs" DROP CONSTRAINT "test_runs_tenant_environment_fkey";

ALTER TABLE "suites"
  ADD CONSTRAINT "suites_tenant_id_project_id_id_key" UNIQUE ("tenant_id", "project_id", "id");
ALTER TABLE "sprints"
  ADD CONSTRAINT "sprints_tenant_id_project_id_id_key" UNIQUE ("tenant_id", "project_id", "id");
ALTER TABLE "environments"
  ADD CONSTRAINT "environments_tenant_id_project_id_id_key" UNIQUE ("tenant_id", "project_id", "id");

ALTER TABLE "suites"
  ADD CONSTRAINT "suites_tenant_project_parent_fkey"
  FOREIGN KEY ("tenant_id", "project_id", "parent_id")
  REFERENCES "suites" ("tenant_id", "project_id", "id")
  ON DELETE SET NULL ("parent_id")
  ON UPDATE CASCADE;

ALTER TABLE "test_cases"
  ADD CONSTRAINT "test_cases_tenant_project_suite_fkey"
  FOREIGN KEY ("tenant_id", "project_id", "suite_id")
  REFERENCES "suites" ("tenant_id", "project_id", "id")
  ON DELETE SET NULL ("suite_id")
  ON UPDATE CASCADE;

ALTER TABLE "test_runs"
  ADD CONSTRAINT "test_runs_tenant_project_sprint_fkey"
  FOREIGN KEY ("tenant_id", "project_id", "sprint_id")
  REFERENCES "sprints" ("tenant_id", "project_id", "id")
  ON DELETE SET NULL ("sprint_id")
  ON UPDATE CASCADE;

ALTER TABLE "test_runs"
  ADD CONSTRAINT "test_runs_tenant_project_environment_fkey"
  FOREIGN KEY ("tenant_id", "project_id", "environment_id")
  REFERENCES "environments" ("tenant_id", "project_id", "id")
  ON DELETE SET NULL ("environment_id")
  ON UPDATE CASCADE;

-- Remaining nullable composite FKs that include a NOT NULL tenant_id.
ALTER TABLE "ci_ingestions" DROP CONSTRAINT "ci_ingestions_tenant_test_run_fkey";
ALTER TABLE "ci_ingestions"
  ADD CONSTRAINT "ci_ingestions_tenant_test_run_fkey"
  FOREIGN KEY ("tenant_id", "test_run_id")
  REFERENCES "test_runs" ("tenant_id", "id")
  ON DELETE SET NULL ("test_run_id")
  ON UPDATE CASCADE;

ALTER TABLE "quarantine_items" DROP CONSTRAINT "quarantine_items_tenant_resolved_case_fkey";
ALTER TABLE "quarantine_items"
  ADD CONSTRAINT "quarantine_items_tenant_resolved_case_fkey"
  FOREIGN KEY ("tenant_id", "resolved_test_case_id")
  REFERENCES "test_cases" ("tenant_id", "id")
  ON DELETE SET NULL ("resolved_test_case_id")
  ON UPDATE CASCADE;

ALTER TABLE "audit_logs" DROP CONSTRAINT "audit_logs_tenant_actor_token_fkey";
ALTER TABLE "audit_logs"
  ADD CONSTRAINT "audit_logs_tenant_actor_token_fkey"
  FOREIGN KEY ("tenant_id", "actor_token_id")
  REFERENCES "api_tokens" ("tenant_id", "id")
  ON DELETE SET NULL ("actor_token_id")
  ON UPDATE CASCADE;

-- Invitations. The raw token is never stored; token_hash is SHA-256.
CREATE TABLE "tenant_invitations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "role" "TenantRole" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "project_assignments" JSONB,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "accepted_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "invited_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_invitations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tenant_invitations_token_hash_key" ON "tenant_invitations"("token_hash");
CREATE INDEX "tenant_invitations_tenant_id_email_idx" ON "tenant_invitations"("tenant_id", "email");

ALTER TABLE "tenant_invitations"
  ADD CONSTRAINT "tenant_invitations_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "tenant_invitations"
  ADD CONSTRAINT "tenant_invitations_invited_by_id_fkey"
  FOREIGN KEY ("invited_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "tenant_invitations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tenant_invitations" FORCE ROW LEVEL SECURITY;

CREATE POLICY "tenant_isolation" ON "tenant_invitations"
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- Accept-invitation lookup happens before a tenant is chosen. The policy
-- matches only the hashed token presented in this transaction.
CREATE POLICY "invitation_token_lookup" ON "tenant_invitations"
  FOR SELECT
  USING (token_hash = NULLIF(current_setting('app.invitation_token_hash', true), ''));

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "tenant_invitations" TO db_app;
