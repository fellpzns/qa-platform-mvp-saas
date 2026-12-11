-- Logical project archive, optional environment URL, and Jira sprint id.
-- Composite foreign keys (including suites_tenant_parent_fkey on
-- (tenant_id, parent_id)), fail-closed FORCE ROW LEVEL SECURITY policies,
-- and the db_migrator / db_app grants from earlier migrations stay in place.
-- suites.parent_id and suites.position already exist.

ALTER TABLE "projects" ADD COLUMN "archived_at" TIMESTAMP(3);

ALTER TABLE "sprints" ADD COLUMN "external_id" TEXT;

ALTER TABLE "environments" ALTER COLUMN "base_url" DROP NOT NULL;

-- Table privileges already cover new columns. Re-affirm DML for db_app.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  "projects",
  "environments",
  "sprints",
  "suites"
TO db_app;
