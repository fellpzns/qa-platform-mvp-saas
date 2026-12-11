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
