import { execFileSync, execSync } from 'node:child_process';
import path from 'node:path';

const apiDir = path.resolve(process.cwd(), '../api');
const appUrl = 'postgresql://db_app:app_password@127.0.0.1:5432/qa_platform';
const migratorUrl = 'postgresql://db_migrator:migrator_password@127.0.0.1:5432/qa_platform';

const reset = `
TRUNCATE TABLE
  sessions,
  external_links,
  evidence_artifacts,
  quarantine_items,
  ci_ingestions,
  test_results,
  test_run_cases,
  test_runs,
  test_case_versions,
  test_cases,
  suites,
  sprints,
  environments,
  project_memberships,
  projects,
  api_tokens,
  sso_connections,
  tenant_memberships,
  audit_logs,
  users,
  tenants
RESTART IDENTITY CASCADE;
`;

export default function globalSetup(): void {
  const base = { ...process.env };
  execSync('pnpm exec prisma migrate deploy', {
    cwd: apiDir,
    stdio: 'inherit',
    env: { ...base, DATABASE_URL: migratorUrl, DATABASE_MIGRATOR_URL: migratorUrl },
  });
  execFileSync(
    'psql',
    [
      'postgresql://postgres:postgres@127.0.0.1:5432/qa_platform',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      reset,
    ],
    { stdio: 'inherit' },
  );
  execSync('pnpm db:seed', {
    cwd: apiDir,
    stdio: 'inherit',
    env: { ...base, DATABASE_URL: appUrl, DATABASE_MIGRATOR_URL: migratorUrl },
  });
}
