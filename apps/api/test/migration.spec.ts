import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('init migration', () => {
  it('embeds the fail-closed RLS and composite foreign key script', () => {
    const root = join(__dirname, '..', 'prisma');
    const migration = readFileSync(
      join(root, 'migrations', '20251211150000_init_multitenant', 'migration.sql'),
      'utf8',
    );
    const rls = readFileSync(join(root, 'sql', 'fail-closed-rls.sql'), 'utf8').trim();
    expect(migration).toContain(rls);
    expect(migration).toContain('FORCE ROW LEVEL SECURITY');
    expect(migration).toContain('reject_immutable_mutation');
  });

  it('adds project-scoped foreign keys, column-specific ON DELETE SET NULL, and invitation RLS', () => {
    const root = join(__dirname, '..', 'prisma');
    const sql = readFileSync(
      join(root, 'migrations', '20261211203000_security_hardening', 'migration.sql'),
      'utf8',
    ).replace(/\s+/g, ' ');
    expect(sql).toContain('UNIQUE ("tenant_id", "project_id", "id")');
    expect(sql).toContain(
      'FOREIGN KEY ("tenant_id", "project_id", "parent_id") REFERENCES "suites" ("tenant_id", "project_id", "id")',
    );
    expect(sql).toContain('ON DELETE SET NULL ("parent_id")');
    expect(sql).toContain('ON DELETE SET NULL ("suite_id")');
    expect(sql).toContain('ON DELETE SET NULL ("sprint_id")');
    expect(sql).toContain('ON DELETE SET NULL ("environment_id")');
    expect(sql).toContain('ON DELETE SET NULL ("test_run_id")');
    expect(sql).toContain('ON DELETE SET NULL ("resolved_test_case_id")');
    expect(sql).toContain('ON DELETE SET NULL ("actor_token_id")');
    expect(sql).toContain('CREATE TABLE "tenant_invitations"');
    expect(sql).toContain('"token_hash" TEXT NOT NULL');
    expect(sql).toContain('ALTER TABLE "tenant_invitations" ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('ALTER TABLE "tenant_invitations" FORCE ROW LEVEL SECURITY');
    expect(sql).not.toContain('temporary_password');
  });
});

describe('project catalog migration', () => {
  const sql = readFileSync(
    join(
      __dirname,
      '..',
      'prisma',
      'migrations',
      '20261211213000_project_archive_sprint_external_id',
      'migration.sql',
    ),
    'utf8',
  );

  it('adds archive and external id without dropping fail-closed policies', () => {
    expect(sql).toContain('ADD COLUMN "archived_at"');
    expect(sql).toContain('ADD COLUMN "external_id"');
    expect(sql).toContain('DROP NOT NULL');
    expect(sql).toContain('GRANT SELECT, INSERT, UPDATE, DELETE');
    expect(sql).toContain('TO db_app');
    expect(sql).not.toContain('DISABLE ROW LEVEL SECURITY');
    expect(sql).not.toContain('DROP CONSTRAINT "suites_tenant_parent_fkey"');
  });
});

describe('catalog integrity migration', () => {
  const sql = readFileSync(
    join(
      __dirname,
      '..',
      'prisma',
      'migrations',
      '20261211220000_catalog_integrity',
      'migration.sql',
    ),
    'utf8',
  );

  it('adds one default environment per project and leaves the run foreign keys alone', () => {
    expect(sql).toContain('environments_one_default_per_project_idx');
    expect(sql).toContain('WHERE "is_default" = true');
    expect(sql).toContain('test_runs_tenant_project_environment_fkey');
    expect(sql).toContain('test_runs_tenant_project_sprint_fkey');
    expect(sql).not.toContain('DROP CONSTRAINT');
    expect(sql).not.toContain('ADD CONSTRAINT');
    expect(sql).not.toContain('DISABLE ROW LEVEL SECURITY');
  });
});
