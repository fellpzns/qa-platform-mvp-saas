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
