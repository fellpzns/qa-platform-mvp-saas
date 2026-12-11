-- CreateEnum
CREATE TYPE "TenantRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER');

-- CreateEnum
CREATE TYPE "ProjectRole" AS ENUM ('QA_LEAD', 'QA', 'VIEWER');

-- CreateEnum
CREATE TYPE "SsoProvider" AS ENUM ('OIDC', 'SAML');

-- CreateEnum
CREATE TYPE "SprintStatus" AS ENUM ('PLANNED', 'ACTIVE', 'CLOSED');

-- CreateEnum
CREATE TYPE "Priority" AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');

-- CreateEnum
CREATE TYPE "Severity" AS ENUM ('BLOCKER', 'CRITICAL', 'MAJOR', 'NORMAL', 'MINOR', 'TRIVIAL');

-- CreateEnum
CREATE TYPE "AutomationStatus" AS ENUM ('MANUAL', 'AUTOMATED', 'TO_BE_AUTOMATED');

-- CreateEnum
CREATE TYPE "TestRunSource" AS ENUM ('MANUAL', 'CI', 'HYBRID');

-- CreateEnum
CREATE TYPE "TestRunStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'COMPLETED', 'ABORTED');

-- CreateEnum
CREATE TYPE "TestResultStatus" AS ENUM ('PASSED', 'FAILED', 'BLOCKED', 'SKIPPED', 'FLAKY', 'UNTESTED');

-- CreateEnum
CREATE TYPE "CiIngestionStatus" AS ENUM ('RECEIVED', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "QuarantineResultStatus" AS ENUM ('PASSED', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "ResolutionStatus" AS ENUM ('PENDING', 'LINKED', 'CREATED_CASE', 'IGNORED');

-- CreateEnum
CREATE TYPE "EvidenceKind" AS ENUM ('SCREENSHOT', 'VIDEO', 'TRACE', 'HAR', 'LOG', 'ATTACHMENT');

-- CreateEnum
CREATE TYPE "EvidenceStatus" AS ENUM ('PENDING_UPLOAD', 'PROCESSING', 'CLEAN', 'FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "ExternalEntityType" AS ENUM ('TEST_CASE', 'TEST_RUN', 'TEST_RESULT', 'DEFECT');

-- CreateEnum
CREATE TYPE "ExternalProvider" AS ENUM ('JIRA', 'GITHUB', 'LINEAR', 'OTHER');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "avatar_url" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenants" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "plan" TEXT NOT NULL,
    "evidence_retention_days" INTEGER NOT NULL DEFAULT 90,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_memberships" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "TenantRole" NOT NULL,

    CONSTRAINT "tenant_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sso_connections" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "provider" "SsoProvider" NOT NULL,
    "domain" TEXT NOT NULL,
    "config_encrypted" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sso_connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_tokens" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "token_prefix" TEXT NOT NULL,
    "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "expires_at" TIMESTAMP(3),
    "last_used_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_memberships" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "ProjectRole" NOT NULL,

    CONSTRAINT "project_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "environments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "base_url" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "environments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sprints" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "goal" TEXT,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "status" "SprintStatus" NOT NULL DEFAULT 'PLANNED',

    CONSTRAINT "sprints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suites" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "parent_id" UUID,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "suites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "test_cases" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "suite_id" UUID,
    "code" TEXT NOT NULL,
    "automation_key" TEXT,
    "current_version_id" UUID,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "test_cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "test_case_versions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "test_case_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "preconditions" TEXT,
    "steps" JSONB NOT NULL,
    "expected_result" TEXT NOT NULL,
    "priority" "Priority" NOT NULL,
    "severity" "Severity" NOT NULL,
    "automation_status" "AutomationStatus" NOT NULL,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "test_case_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "test_runs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "sprint_id" UUID,
    "environment_id" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "source" "TestRunSource" NOT NULL DEFAULT 'MANUAL',
    "status" "TestRunStatus" NOT NULL DEFAULT 'OPEN',
    "ci_run_id" TEXT,
    "git_branch" TEXT,
    "git_sha" TEXT,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_by_id" UUID,

    CONSTRAINT "test_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "test_run_cases" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "test_run_id" UUID NOT NULL,
    "test_case_id" UUID NOT NULL,
    "test_case_version_id" UUID NOT NULL,
    "assignee_id" UUID,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "test_run_cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "test_results" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "test_run_id" UUID NOT NULL,
    "test_run_case_id" UUID NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "is_latest" BOOLEAN NOT NULL DEFAULT true,
    "status" "TestResultStatus" NOT NULL,
    "duration_ms" INTEGER,
    "comment" TEXT,
    "error_message" TEXT,
    "stack_trace" TEXT,
    "executed_by_id" UUID,
    "executed_at" TIMESTAMP(3),

    CONSTRAINT "test_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ci_ingestions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "test_run_id" UUID,
    "idempotency_key" TEXT NOT NULL,
    "ci_run_id" TEXT NOT NULL,
    "ci_attempt" INTEGER NOT NULL DEFAULT 1,
    "shard_index" INTEGER NOT NULL DEFAULT 0,
    "shard_total" INTEGER NOT NULL DEFAULT 1,
    "status" "CiIngestionStatus" NOT NULL DEFAULT 'RECEIVED',
    "payload_sha256" TEXT NOT NULL,
    "total_tests" INTEGER NOT NULL DEFAULT 0,
    "quarantined_count" INTEGER NOT NULL DEFAULT 0,
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMP(3),

    CONSTRAINT "ci_ingestions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quarantine_items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "test_run_id" UUID NOT NULL,
    "ci_ingestion_id" UUID NOT NULL,
    "automation_key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "suite_path" TEXT,
    "status" "QuarantineResultStatus" NOT NULL,
    "duration_ms" INTEGER,
    "error_message" TEXT,
    "resolution_status" "ResolutionStatus" NOT NULL DEFAULT 'PENDING',
    "resolved_test_case_id" UUID,
    "resolved_by_id" UUID,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quarantine_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidence_artifacts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "test_result_id" UUID NOT NULL,
    "kind" "EvidenceKind" NOT NULL,
    "status" "EvidenceStatus" NOT NULL DEFAULT 'PENDING_UPLOAD',
    "staging_key" TEXT NOT NULL,
    "final_key" TEXT,
    "original_filename" TEXT,
    "mime_type" TEXT,
    "size_bytes" BIGINT,
    "sha256" TEXT,
    "redaction_summary" JSONB,
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMP(3),

    CONSTRAINT "evidence_artifacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "external_links" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "entity_type" "ExternalEntityType" NOT NULL,
    "entity_id" UUID NOT NULL,
    "provider" "ExternalProvider" NOT NULL,
    "external_key" TEXT NOT NULL,
    "external_url" TEXT NOT NULL,
    "title" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "external_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "actor_token_id" UUID,
    "action" TEXT NOT NULL,
    "resource_type" TEXT NOT NULL,
    "resource_id" UUID,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "payload" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "tenants_slug_key" ON "tenants"("slug");

-- CreateIndex
CREATE INDEX "tenant_memberships_user_id_idx" ON "tenant_memberships"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_memberships_tenant_id_user_id_key" ON "tenant_memberships"("tenant_id", "user_id");

-- CreateIndex
CREATE INDEX "sso_connections_tenant_id_domain_idx" ON "sso_connections"("tenant_id", "domain");

-- CreateIndex
CREATE UNIQUE INDEX "api_tokens_token_hash_key" ON "api_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "api_tokens_tenant_id_user_id_idx" ON "api_tokens"("tenant_id", "user_id");

-- CreateIndex
CREATE INDEX "api_tokens_token_prefix_idx" ON "api_tokens"("token_prefix");

-- CreateIndex
CREATE UNIQUE INDEX "api_tokens_tenant_id_id_key" ON "api_tokens"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "projects_tenant_id_id_key" ON "projects"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "projects_tenant_id_code_key" ON "projects"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "project_memberships_user_id_idx" ON "project_memberships"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "project_memberships_tenant_id_project_id_user_id_key" ON "project_memberships"("tenant_id", "project_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "environments_tenant_id_id_key" ON "environments"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "environments_tenant_id_project_id_slug_key" ON "environments"("tenant_id", "project_id", "slug");

-- CreateIndex
CREATE INDEX "sprints_tenant_id_project_id_idx" ON "sprints"("tenant_id", "project_id");

-- CreateIndex
CREATE UNIQUE INDEX "sprints_tenant_id_id_key" ON "sprints"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "suites_tenant_id_project_id_idx" ON "suites"("tenant_id", "project_id");

-- CreateIndex
CREATE INDEX "suites_tenant_id_parent_id_idx" ON "suites"("tenant_id", "parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "suites_tenant_id_id_key" ON "suites"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "test_cases_tenant_id_suite_id_idx" ON "test_cases"("tenant_id", "suite_id");

-- CreateIndex
CREATE INDEX "test_cases_tenant_id_current_version_id_idx" ON "test_cases"("tenant_id", "current_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "test_cases_tenant_id_id_key" ON "test_cases"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "test_cases_tenant_id_project_id_code_key" ON "test_cases"("tenant_id", "project_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "test_cases_tenant_id_project_id_automation_key_key" ON "test_cases"("tenant_id", "project_id", "automation_key");

-- CreateIndex
CREATE UNIQUE INDEX "test_case_versions_tenant_id_id_key" ON "test_case_versions"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "test_case_versions_tenant_id_test_case_id_version_number_key" ON "test_case_versions"("tenant_id", "test_case_id", "version_number");

-- CreateIndex
CREATE INDEX "test_runs_tenant_id_project_id_idx" ON "test_runs"("tenant_id", "project_id");

-- CreateIndex
CREATE INDEX "test_runs_tenant_id_sprint_id_idx" ON "test_runs"("tenant_id", "sprint_id");

-- CreateIndex
CREATE INDEX "test_runs_tenant_id_environment_id_idx" ON "test_runs"("tenant_id", "environment_id");

-- CreateIndex
CREATE UNIQUE INDEX "test_runs_tenant_id_id_key" ON "test_runs"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "test_run_cases_tenant_id_test_case_id_idx" ON "test_run_cases"("tenant_id", "test_case_id");

-- CreateIndex
CREATE INDEX "test_run_cases_tenant_id_test_case_version_id_idx" ON "test_run_cases"("tenant_id", "test_case_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "test_run_cases_tenant_id_id_key" ON "test_run_cases"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "test_run_cases_tenant_id_test_run_id_test_case_id_key" ON "test_run_cases"("tenant_id", "test_run_id", "test_case_id");

-- CreateIndex
CREATE INDEX "test_results_tenant_id_test_run_id_is_latest_idx" ON "test_results"("tenant_id", "test_run_id", "is_latest");

-- CreateIndex
CREATE UNIQUE INDEX "test_results_tenant_id_id_key" ON "test_results"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "test_results_tenant_id_test_run_case_id_attempt_key" ON "test_results"("tenant_id", "test_run_case_id", "attempt");

-- CreateIndex
CREATE INDEX "ci_ingestions_tenant_id_test_run_id_idx" ON "ci_ingestions"("tenant_id", "test_run_id");

-- CreateIndex
CREATE UNIQUE INDEX "ci_ingestions_tenant_id_id_key" ON "ci_ingestions"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ci_ingestions_tenant_id_project_id_idempotency_key_key" ON "ci_ingestions"("tenant_id", "project_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "quarantine_items_tenant_id_project_id_idx" ON "quarantine_items"("tenant_id", "project_id");

-- CreateIndex
CREATE INDEX "quarantine_items_tenant_id_test_run_id_idx" ON "quarantine_items"("tenant_id", "test_run_id");

-- CreateIndex
CREATE INDEX "quarantine_items_tenant_id_ci_ingestion_id_idx" ON "quarantine_items"("tenant_id", "ci_ingestion_id");

-- CreateIndex
CREATE INDEX "quarantine_items_tenant_id_resolved_test_case_id_idx" ON "quarantine_items"("tenant_id", "resolved_test_case_id");

-- CreateIndex
CREATE INDEX "quarantine_items_tenant_id_resolution_status_idx" ON "quarantine_items"("tenant_id", "resolution_status");

-- CreateIndex
CREATE INDEX "evidence_artifacts_tenant_id_project_id_idx" ON "evidence_artifacts"("tenant_id", "project_id");

-- CreateIndex
CREATE INDEX "evidence_artifacts_tenant_id_test_result_id_idx" ON "evidence_artifacts"("tenant_id", "test_result_id");

-- CreateIndex
CREATE INDEX "evidence_artifacts_tenant_id_status_idx" ON "evidence_artifacts"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "external_links_tenant_id_project_id_idx" ON "external_links"("tenant_id", "project_id");

-- CreateIndex
CREATE INDEX "external_links_tenant_id_entity_type_entity_id_idx" ON "external_links"("tenant_id", "entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "external_links_tenant_id_provider_external_key_idx" ON "external_links"("tenant_id", "provider", "external_key");

-- CreateIndex
CREATE INDEX "audit_logs_tenant_id_created_at_idx" ON "audit_logs"("tenant_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_tenant_id_resource_type_resource_id_idx" ON "audit_logs"("tenant_id", "resource_type", "resource_id");

-- CreateIndex
CREATE INDEX "audit_logs_tenant_id_actor_token_id_idx" ON "audit_logs"("tenant_id", "actor_token_id");

-- AddForeignKey
ALTER TABLE "tenant_memberships" ADD CONSTRAINT "tenant_memberships_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_memberships" ADD CONSTRAINT "tenant_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sso_connections" ADD CONSTRAINT "sso_connections_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_tokens" ADD CONSTRAINT "api_tokens_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_tokens" ADD CONSTRAINT "api_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_memberships" ADD CONSTRAINT "project_memberships_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_memberships" ADD CONSTRAINT "project_memberships_tenant_id_project_id_fkey" FOREIGN KEY ("tenant_id", "project_id") REFERENCES "projects"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_memberships" ADD CONSTRAINT "project_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "environments" ADD CONSTRAINT "environments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "environments" ADD CONSTRAINT "environments_tenant_id_project_id_fkey" FOREIGN KEY ("tenant_id", "project_id") REFERENCES "projects"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprints" ADD CONSTRAINT "sprints_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprints" ADD CONSTRAINT "sprints_tenant_id_project_id_fkey" FOREIGN KEY ("tenant_id", "project_id") REFERENCES "projects"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suites" ADD CONSTRAINT "suites_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suites" ADD CONSTRAINT "suites_tenant_id_project_id_fkey" FOREIGN KEY ("tenant_id", "project_id") REFERENCES "projects"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_cases" ADD CONSTRAINT "test_cases_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_cases" ADD CONSTRAINT "test_cases_tenant_id_project_id_fkey" FOREIGN KEY ("tenant_id", "project_id") REFERENCES "projects"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_case_versions" ADD CONSTRAINT "test_case_versions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_case_versions" ADD CONSTRAINT "test_case_versions_tenant_id_test_case_id_fkey" FOREIGN KEY ("tenant_id", "test_case_id") REFERENCES "test_cases"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_case_versions" ADD CONSTRAINT "test_case_versions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_runs" ADD CONSTRAINT "test_runs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_runs" ADD CONSTRAINT "test_runs_tenant_id_project_id_fkey" FOREIGN KEY ("tenant_id", "project_id") REFERENCES "projects"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_runs" ADD CONSTRAINT "test_runs_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_run_cases" ADD CONSTRAINT "test_run_cases_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_run_cases" ADD CONSTRAINT "test_run_cases_tenant_id_test_run_id_fkey" FOREIGN KEY ("tenant_id", "test_run_id") REFERENCES "test_runs"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_run_cases" ADD CONSTRAINT "test_run_cases_tenant_id_test_case_id_fkey" FOREIGN KEY ("tenant_id", "test_case_id") REFERENCES "test_cases"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_run_cases" ADD CONSTRAINT "test_run_cases_tenant_id_test_case_version_id_fkey" FOREIGN KEY ("tenant_id", "test_case_version_id") REFERENCES "test_case_versions"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_run_cases" ADD CONSTRAINT "test_run_cases_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_results" ADD CONSTRAINT "test_results_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_results" ADD CONSTRAINT "test_results_tenant_id_test_run_id_fkey" FOREIGN KEY ("tenant_id", "test_run_id") REFERENCES "test_runs"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_results" ADD CONSTRAINT "test_results_tenant_id_test_run_case_id_fkey" FOREIGN KEY ("tenant_id", "test_run_case_id") REFERENCES "test_run_cases"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_results" ADD CONSTRAINT "test_results_executed_by_id_fkey" FOREIGN KEY ("executed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ci_ingestions" ADD CONSTRAINT "ci_ingestions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ci_ingestions" ADD CONSTRAINT "ci_ingestions_tenant_id_project_id_fkey" FOREIGN KEY ("tenant_id", "project_id") REFERENCES "projects"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quarantine_items" ADD CONSTRAINT "quarantine_items_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quarantine_items" ADD CONSTRAINT "quarantine_items_tenant_id_project_id_fkey" FOREIGN KEY ("tenant_id", "project_id") REFERENCES "projects"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quarantine_items" ADD CONSTRAINT "quarantine_items_tenant_id_test_run_id_fkey" FOREIGN KEY ("tenant_id", "test_run_id") REFERENCES "test_runs"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quarantine_items" ADD CONSTRAINT "quarantine_items_tenant_id_ci_ingestion_id_fkey" FOREIGN KEY ("tenant_id", "ci_ingestion_id") REFERENCES "ci_ingestions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quarantine_items" ADD CONSTRAINT "quarantine_items_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_artifacts" ADD CONSTRAINT "evidence_artifacts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_artifacts" ADD CONSTRAINT "evidence_artifacts_tenant_id_project_id_fkey" FOREIGN KEY ("tenant_id", "project_id") REFERENCES "projects"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_artifacts" ADD CONSTRAINT "evidence_artifacts_tenant_id_test_result_id_fkey" FOREIGN KEY ("tenant_id", "test_result_id") REFERENCES "test_results"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "external_links" ADD CONSTRAINT "external_links_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "external_links" ADD CONSTRAINT "external_links_tenant_id_project_id_fkey" FOREIGN KEY ("tenant_id", "project_id") REFERENCES "projects"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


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
