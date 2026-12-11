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
});

describe('project catalog migration', () => {
  const sql = readFileSync(
    join(
      __dirname,
      '..',
      'prisma',
      'migrations',
      '20261211203000_project_archive_sprint_external_id',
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

  it('nulls only the nullable side of run foreign keys and keeps one default environment', () => {
    expect(sql).toContain('ON DELETE SET NULL ("environment_id")');
    expect(sql).toContain('ON DELETE SET NULL ("sprint_id")');
    expect(sql).toContain('environments_one_default_per_project_idx');
    expect(sql).toContain('WHERE "is_default" = true');
    expect(sql).not.toContain('DISABLE ROW LEVEL SECURITY');
  });
});
