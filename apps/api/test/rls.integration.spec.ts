import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  DEFAULT_EVIDENCE_RETENTION_DAYS,
  GLOBAL_TABLES,
  IMMUTABLE_TABLES,
  TENANT_SCOPED_TABLES,
} from '@qa/shared';
import { Prisma, PrismaClient } from '@prisma/client';
import { withTenantContext } from '../src/prisma/tenant-context';

const APP_URL =
  process.env.DATABASE_URL ?? 'postgresql://db_app:app_password@localhost:5432/qa_platform';
const MIGRATOR_URL =
  process.env.DATABASE_MIGRATOR_URL ??
  'postgresql://db_migrator:migrator_password@localhost:5432/qa_platform';
const ADMIN_URL =
  process.env.DATABASE_ADMIN_URL ?? 'postgresql://postgres:postgres@localhost:5432/qa_platform';

function withConnectionLimit(url: string, limit: number): string {
  const parsed = new URL(url);
  parsed.searchParams.set('connection_limit', String(limit));
  return parsed.toString();
}

const admin = new PrismaClient({ datasourceUrl: ADMIN_URL });
const app = new PrismaClient({ datasourceUrl: withConnectionLimit(APP_URL, 1) });
const migrator = new PrismaClient({ datasourceUrl: withConnectionLimit(MIGRATOR_URL, 1) });

interface TenantGraph {
  tenantId: string;
  userId: string;
  projectId: string;
  suiteId: string;
  childSuiteId: string;
  testCaseId: string;
  versionId: string;
  sprintId: string;
  environmentId: string;
  testRunId: string;
  testRunCaseId: string;
  testResultId: string;
  ciIngestionId: string;
  quarantineId: string;
  auditId: string;
  apiTokenId: string;
  membershipId: string;
  projectName: string;
}

let graphA!: TenantGraph;
let graphB!: TenantGraph;

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function normalizeSql(value: string): string {
  return value.replace(/"/g, '').replace(/\s+/g, ' ').toLowerCase();
}

async function buildGraph(tenantId: string, userId: string, label: string): Promise<TenantGraph> {
  const projectName = `Project ${label}`;
  return withTenantContext(app, tenantId, async (tx) => {
    const membership = await tx.tenantMembership.create({
      data: { tenantId, userId, role: 'OWNER' },
    });
    const token = await tx.apiToken.create({
      data: {
        tenantId,
        userId,
        name: `${label} CI`,
        tokenHash: sha256(`token-${label}-${tenantId}`),
        tokenPrefix: `qat_${label}`,
        scopes: ['ci:ingest'],
      },
    });
    await tx.ssoConnection.create({
      data: {
        tenantId,
        provider: 'OIDC',
        domain: `${label.toLowerCase()}.isolation.test`,
        configEncrypted: `enc:${label}`,
        enabled: true,
      },
    });
    const project = await tx.project.create({
      data: { tenantId, code: `P${label}`, name: projectName, description: projectName },
    });
    await tx.projectMembership.create({
      data: { tenantId, projectId: project.id, userId, role: 'QA_LEAD' },
    });
    const environment = await tx.environment.create({
      data: {
        tenantId,
        projectId: project.id,
        slug: 'staging',
        name: 'Staging',
        baseUrl: `https://${label.toLowerCase()}.staging.test`,
        isDefault: true,
      },
    });
    const sprint = await tx.sprint.create({
      data: {
        tenantId,
        projectId: project.id,
        name: `Sprint ${label}`,
        goal: 'Isolation coverage',
        startDate: new Date('2026-12-01'),
        endDate: new Date('2026-12-14'),
        status: 'ACTIVE',
      },
    });
    const suite = await tx.suite.create({
      data: { tenantId, projectId: project.id, name: 'Root', position: 0 },
    });
    const childSuite = await tx.suite.create({
      data: {
        tenantId,
        projectId: project.id,
        parentId: suite.id,
        name: 'Child',
        position: 1,
      },
    });
    const testCase = await tx.testCase.create({
      data: {
        tenantId,
        projectId: project.id,
        suiteId: childSuite.id,
        code: `${label}-1`,
        automationKey: `auto.${label}.login`,
      },
    });
    const version = await tx.testCaseVersion.create({
      data: {
        tenantId,
        testCaseId: testCase.id,
        versionNumber: 1,
        title: `Login ${label}`,
        steps: [{ position: 1, action: 'Sign in', expected: 'Home' }] as Prisma.InputJsonValue,
        expectedResult: 'Signed in',
        priority: 'HIGH',
        severity: 'MAJOR',
        automationStatus: 'MANUAL',
        tags: ['isolation'],
        createdById: userId,
      },
    });
    await tx.testCase.update({
      where: { id: testCase.id },
      data: { currentVersionId: version.id },
    });
    const testRun = await tx.testRun.create({
      data: {
        tenantId,
        projectId: project.id,
        sprintId: sprint.id,
        environmentId: environment.id,
        title: `Run ${label}`,
        source: 'CI',
        status: 'IN_PROGRESS',
        createdById: userId,
      },
    });
    const runCase = await tx.testRunCase.create({
      data: {
        tenantId,
        testRunId: testRun.id,
        testCaseId: testCase.id,
        testCaseVersionId: version.id,
        position: 0,
      },
    });
    const result = await tx.testResult.create({
      data: {
        tenantId,
        testRunId: testRun.id,
        testRunCaseId: runCase.id,
        status: 'PASSED',
        executedById: userId,
        executedAt: new Date('2026-12-11T12:00:00.000Z'),
      },
    });
    const ingestion = await tx.ciIngestion.create({
      data: {
        tenantId,
        projectId: project.id,
        testRunId: testRun.id,
        idempotencyKey: `idem-${label}`,
        ciRunId: `ci-${label}`,
        status: 'COMPLETED',
        payloadSha256: sha256(`payload-${label}`),
        totalTests: 1,
        quarantinedCount: 1,
      },
    });
    const quarantine = await tx.quarantineItem.create({
      data: {
        tenantId,
        projectId: project.id,
        testRunId: testRun.id,
        ciIngestionId: ingestion.id,
        automationKey: `auto.${label}.unknown`,
        title: `Unknown ${label}`,
        status: 'FAILED',
        resolutionStatus: 'PENDING',
      },
    });
    await tx.evidenceArtifact.create({
      data: {
        tenantId,
        projectId: project.id,
        testResultId: result.id,
        kind: 'LOG',
        status: 'PENDING_UPLOAD',
        stagingKey: `staging/${label}/log.txt`,
      },
    });
    await tx.externalLink.create({
      data: {
        tenantId,
        projectId: project.id,
        entityType: 'TEST_RUN',
        entityId: testRun.id,
        provider: 'GITHUB',
        externalKey: `${label}-1`,
        externalUrl: `https://github.com/example/${label}/1`,
      },
    });
    const audit = await tx.auditLog.create({
      data: {
        tenantId,
        actorUserId: userId,
        actorTokenId: token.id,
        action: 'test_run.started',
        resourceType: 'test_run',
        resourceId: testRun.id,
        payload: { label } as Prisma.InputJsonValue,
      },
    });

    return {
      tenantId,
      userId,
      projectId: project.id,
      suiteId: suite.id,
      childSuiteId: childSuite.id,
      testCaseId: testCase.id,
      versionId: version.id,
      sprintId: sprint.id,
      environmentId: environment.id,
      testRunId: testRun.id,
      testRunCaseId: runCase.id,
      testResultId: result.id,
      ciIngestionId: ingestion.id,
      quarantineId: quarantine.id,
      auditId: audit.id,
      apiTokenId: token.id,
      membershipId: membership.id,
      projectName,
    };
  });
}

beforeAll(async () => {
  execSync('pnpm exec prisma migrate deploy', {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_MIGRATOR_URL },
    stdio: 'inherit',
  });
  await admin.$executeRawUnsafe(`
    TRUNCATE TABLE
      "tenant_invitations",
      "audit_logs",
      "external_links",
      "evidence_artifacts",
      "quarantine_items",
      "ci_ingestions",
      "test_results",
      "test_run_cases",
      "test_runs",
      "test_case_versions",
      "test_cases",
      "suites",
      "sprints",
      "environments",
      "project_memberships",
      "projects",
      "api_tokens",
      "sso_connections",
      "tenant_memberships",
      "users",
      "tenants"
    RESTART IDENTITY CASCADE
  `);

  const userA = await app.user.create({
    data: {
      email: 'a@isolation.test',
      name: 'Tenant A User',
      passwordHash: 'hash-a',
    },
  });
  const userB = await app.user.create({
    data: {
      email: 'b@isolation.test',
      name: 'Tenant B User',
      passwordHash: 'hash-b',
    },
  });
  const tenantA = await app.tenant.create({
    data: { slug: 'tenant-a', name: 'Tenant A', plan: 'pro' },
  });
  const tenantB = await app.tenant.create({
    data: { slug: 'tenant-b', name: 'Tenant B', plan: 'free', evidenceRetentionDays: 30 },
  });

  graphA = await buildGraph(tenantA.id, userA.id, 'A');
  graphB = await buildGraph(tenantB.id, userB.id, 'B');
}, 60_000);

afterAll(async () => {
  await Promise.all([app.$disconnect(), migrator.$disconnect(), admin.$disconnect()]);
});

describe('database roles and fail-closed policies', () => {
  it('creates db_app as NOINHERIT LOGIN NOBYPASSRLS and keeps db_migrator off the bypass list', async () => {
    const roles = await admin.$queryRaw<
      Array<{ rolname: string; rolbypassrls: boolean; rolinherit: boolean; rolsuper: boolean }>
    >`
      SELECT rolname, rolbypassrls, rolinherit, rolsuper
      FROM pg_roles
      WHERE rolname IN ('db_app', 'db_migrator')
      ORDER BY rolname
    `;
    const appRole = roles.find((role) => role.rolname === 'db_app');
    const migratorRole = roles.find((role) => role.rolname === 'db_migrator');
    expect(appRole).toMatchObject({ rolbypassrls: false, rolinherit: false, rolsuper: false });
    expect(migratorRole).toMatchObject({ rolbypassrls: false, rolsuper: false });
  });

  it('enables and forces RLS with the fail-closed tenant policy on every tenant-scoped table', async () => {
    const classes = await admin.$queryRaw<
      Array<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }>
    >`
      SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'
    `;
    const policies = await admin.$queryRaw<
      Array<{
        relname: string;
        polname: string;
        using_expr: string | null;
        check_expr: string | null;
      }>
    >`
      SELECT cls.relname, pol.polname,
             pg_get_expr(pol.polqual, pol.polrelid) AS using_expr,
             pg_get_expr(pol.polwithcheck, pol.polrelid) AS check_expr
      FROM pg_policy pol
      JOIN pg_class cls ON cls.oid = pol.polrelid
    `;

    for (const table of TENANT_SCOPED_TABLES) {
      const entry = classes.find((row) => row.relname === table);
      expect(entry).toMatchObject({ relrowsecurity: true, relforcerowsecurity: true });
      const policy = policies.find(
        (row) => row.relname === table && row.polname === 'tenant_isolation',
      );
      expect(policy?.using_expr ?? '').toContain('app.current_tenant_id');
      expect(policy?.using_expr ?? '').toContain('NULLIF');
      expect(policy?.check_expr ?? '').toContain('app.current_tenant_id');
      expect(policy?.check_expr ?? '').toContain('NULLIF');
    }

    for (const table of GLOBAL_TABLES) {
      const entry = classes.find((row) => row.relname === table);
      expect(entry).toMatchObject({ relrowsecurity: false, relforcerowsecurity: false });
    }
  });

  it('grants db_app DML except UPDATE and DELETE on immutable tables', async () => {
    const grants = await admin.$queryRaw<Array<{ table_name: string; privilege_type: string }>>`
      SELECT table_name, privilege_type
      FROM information_schema.role_table_grants
      WHERE grantee = 'db_app' AND table_schema = 'public'
    `;
    for (const table of IMMUTABLE_TABLES) {
      const privileges = grants
        .filter((grant) => grant.table_name === table)
        .map((grant) => grant.privilege_type)
        .sort();
      expect(privileges).toEqual(['INSERT', 'SELECT']);
    }
    const projectPrivileges = grants
      .filter((grant) => grant.table_name === 'projects')
      .map((grant) => grant.privilege_type);
    expect(projectPrivileges).toEqual(
      expect.arrayContaining(['SELECT', 'INSERT', 'UPDATE', 'DELETE']),
    );
  });

  it('rejects DDL from db_app', async () => {
    await expect(app.$executeRawUnsafe('CREATE TABLE rls_should_fail (id int)')).rejects.toThrow(
      /permission denied/i,
    );
  });

  it('stores the evidence retention default of 90 days', async () => {
    const rows = await admin.$queryRaw<Array<{ column_default: string | null }>>`
      SELECT column_default
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'tenants'
        AND column_name = 'evidence_retention_days'
    `;
    expect(rows[0]?.column_default).toContain(String(DEFAULT_EVIDENCE_RETENTION_DAYS));
    const created = await app.tenant.create({
      data: { slug: 'retention-default', name: 'Retention', plan: 'free' },
    });
    expect(created.evidenceRetentionDays).toBe(90);
    await app.tenant.delete({ where: { id: created.id } });
  });

  it('installs composite foreign keys for every tenant-scoped relationship', async () => {
    const constraints = await admin.$queryRaw<Array<{ def: string }>>`
      SELECT pg_get_constraintdef(oid) AS def
      FROM pg_constraint
      WHERE contype = 'f'
    `;
    const joined = normalizeSql(constraints.map((row) => row.def).join('\n'));
    const snippets = [
      'foreign key (tenant_id, project_id) references projects(tenant_id, id)',
      'foreign key (tenant_id, project_id, parent_id) references suites(tenant_id, project_id, id)',
      'foreign key (tenant_id, project_id, suite_id) references suites(tenant_id, project_id, id)',
      'foreign key (tenant_id, current_version_id) references test_case_versions(tenant_id, id)',
      'foreign key (tenant_id, test_case_id) references test_cases(tenant_id, id)',
      'foreign key (tenant_id, test_case_version_id) references test_case_versions(tenant_id, id)',
      'foreign key (tenant_id, test_run_id) references test_runs(tenant_id, id)',
      'foreign key (tenant_id, test_run_case_id) references test_run_cases(tenant_id, id)',
      'foreign key (tenant_id, project_id, sprint_id) references sprints(tenant_id, project_id, id)',
      'foreign key (tenant_id, project_id, environment_id) references environments(tenant_id, project_id, id)',
      'foreign key (tenant_id, ci_ingestion_id) references ci_ingestions(tenant_id, id)',
      'foreign key (tenant_id, test_result_id) references test_results(tenant_id, id)',
      'foreign key (tenant_id, resolved_test_case_id) references test_cases(tenant_id, id)',
      'foreign key (tenant_id, actor_token_id) references api_tokens(tenant_id, id)',
    ];
    for (const snippet of snippets) {
      expect(joined).toContain(snippet);
    }
    expect(joined).not.toContain('foreign key (tenant_id, parent_id) references suites(tenant_id, id)');
    for (const column of [
      'parent_id',
      'suite_id',
      'sprint_id',
      'environment_id',
      'test_run_id',
      'resolved_test_case_id',
      'actor_token_id',
    ]) {
      expect(joined).toContain(`on delete set null (${column})`);
    }

    const uniques = await admin.$queryRaw<Array<{ def: string }>>`
      SELECT pg_get_constraintdef(oid) AS def
      FROM pg_constraint
      WHERE contype = 'u'
    `;
    const uniqueJoined = normalizeSql(uniques.map((row) => row.def).join('\n'));
    const projectScoped = uniqueJoined.split('unique (tenant_id, project_id, id)').length - 1;
    expect(projectScoped).toBeGreaterThanOrEqual(3);
  });
});

describe('fail-closed access', () => {
  it('returns no tenant rows and rejects inserts when the tenant GUC is unset', async () => {
    expect(await app.project.findMany()).toEqual([]);
    expect(await app.testCase.findMany()).toEqual([]);
    expect(await app.testRun.findMany()).toEqual([]);
    expect(await app.testResult.findMany()).toEqual([]);
    expect(await app.auditLog.findMany()).toEqual([]);
    expect(await app.tenantInvitation.findMany()).toEqual([]);
    expect(await app.user.findMany()).toHaveLength(2);

    await expect(
      app.project.create({
        data: { tenantId: graphA.tenantId, code: 'LEAK', name: 'Leak' },
      }),
    ).rejects.toThrow(/row-level security/i);

    await expect(app.$executeRaw`
      INSERT INTO projects (id, tenant_id, code, name, updated_at)
      VALUES (gen_random_uuid(), ${graphA.tenantId}::uuid, 'RAW', 'Raw', NOW())
    `).rejects.toThrow(/row-level security/i);

    await expect(
      app.tenantInvitation.create({
        data: {
          tenantId: graphA.tenantId,
          email: 'leak@isolation.test',
          role: 'MEMBER',
          tokenHash: sha256('leak-token'),
          expiresAt: new Date(Date.now() + 60_000),
          invitedById: graphA.userId,
        },
      }),
    ).rejects.toThrow(/row-level security/i);
  });

  it('stays closed when the tenant GUC is an empty string', async () => {
    await expect(
      app.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.current_tenant_id', '', true)`;
        const rows = await tx.project.findMany();
        if (rows.length !== 0) {
          throw new Error(`expected no rows when the tenant GUC is empty, saw ${rows.length}`);
        }
        await tx.project.create({
          data: { tenantId: graphA.tenantId, code: 'EMPTY', name: 'Empty' },
        });
      }),
    ).rejects.toThrow(/row-level security/i);
  });
});

describe('cross-tenant isolation', () => {
  async function expectTenantSeesOnlyItself(
    reader: TenantGraph,
    other: TenantGraph,
  ): Promise<void> {
    await withTenantContext(app, reader.tenantId, async (tx) => {
      const groups = [
        await tx.tenantMembership.findMany(),
        await tx.ssoConnection.findMany(),
        await tx.apiToken.findMany(),
        await tx.project.findMany(),
        await tx.projectMembership.findMany(),
        await tx.environment.findMany(),
        await tx.sprint.findMany(),
        await tx.suite.findMany(),
        await tx.testCase.findMany(),
        await tx.testCaseVersion.findMany(),
        await tx.testRun.findMany(),
        await tx.testRunCase.findMany(),
        await tx.testResult.findMany(),
        await tx.ciIngestion.findMany(),
        await tx.quarantineItem.findMany(),
        await tx.evidenceArtifact.findMany(),
        await tx.externalLink.findMany(),
        await tx.auditLog.findMany(),
      ];
      for (const rows of groups) {
        expect(rows.length).toBeGreaterThan(0);
        expect(rows.every((row) => row.tenantId === reader.tenantId)).toBe(true);
      }

      expect(await tx.project.findMany({ where: { id: other.projectId } })).toHaveLength(0);
      expect(
        (await tx.project.updateMany({ where: { id: other.projectId }, data: { name: 'hacked' } }))
          .count,
      ).toBe(0);
      expect((await tx.project.deleteMany({ where: { id: other.projectId } })).count).toBe(0);
      expect(
        (
          await tx.testCase.updateMany({
            where: { id: other.testCaseId },
            data: { isArchived: true },
          })
        ).count,
      ).toBe(0);
      expect((await tx.testRun.deleteMany({ where: { id: other.testRunId } })).count).toBe(0);
      expect(
        (
          await tx.testResult.updateMany({
            where: { id: other.testResultId },
            data: { comment: 'hacked' },
          })
        ).count,
      ).toBe(0);
      expect(
        (await tx.tenantMembership.deleteMany({ where: { id: other.membershipId } })).count,
      ).toBe(0);

      const removed = await tx.$executeRaw`
        DELETE FROM projects WHERE id = ${other.projectId}::uuid
      `;
      expect(removed).toBe(0);

      const visibleProjects = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM projects`;
      expect(visibleProjects.map((row) => row.id)).toEqual([reader.projectId]);
    });

    const surviving = await withTenantContext(app, other.tenantId, (tx) =>
      tx.project.findFirst({ where: { id: other.projectId } }),
    );
    expect(surviving?.name).toBe(other.projectName);
    expect(surviving?.tenantId).toBe(other.tenantId);
  }

  it('hides, and refuses to change, Tenant B rows while the session is Tenant A', async () => {
    await expectTenantSeesOnlyItself(graphA, graphB);
  });

  it('hides, and refuses to change, Tenant A rows while the session is Tenant B', async () => {
    await expectTenantSeesOnlyItself(graphB, graphA);
  });
});

describe('composite foreign keys', () => {
  it('rejects a project reference that belongs to another tenant', async () => {
    await expect(
      withTenantContext(app, graphA.tenantId, (tx) =>
        tx.environment.create({
          data: {
            tenantId: graphA.tenantId,
            projectId: graphB.projectId,
            slug: 'evil',
            name: 'Evil',
            baseUrl: 'https://evil.test',
          },
        }),
      ),
    ).rejects.toThrow(/foreign key constraint/i);

    await expect(
      withTenantContext(app, graphA.tenantId, (tx) =>
        tx.projectMembership.create({
          data: {
            tenantId: graphA.tenantId,
            projectId: graphB.projectId,
            userId: graphA.userId,
            role: 'VIEWER',
          },
        }),
      ),
    ).rejects.toThrow(/foreign key constraint/i);
  });

  it('rejects cross-tenant suite, sprint, run, version, and token references', async () => {
    await expect(
      withTenantContext(app, graphA.tenantId, (tx) =>
        tx.suite.update({
          where: { id: graphA.childSuiteId },
          data: { parentId: graphB.suiteId },
        }),
      ),
    ).rejects.toThrow(/foreign key constraint/i);

    await expect(
      withTenantContext(app, graphA.tenantId, (tx) =>
        tx.testCase.update({
          where: { id: graphA.testCaseId },
          data: { suiteId: graphB.suiteId },
        }),
      ),
    ).rejects.toThrow(/foreign key constraint/i);

    await expect(
      withTenantContext(app, graphA.tenantId, (tx) =>
        tx.testRun.update({
          where: { id: graphA.testRunId },
          data: { sprintId: graphB.sprintId, environmentId: graphB.environmentId },
        }),
      ),
    ).rejects.toThrow(/foreign key constraint/i);

    await expect(
      withTenantContext(app, graphB.tenantId, (tx) =>
        tx.testRunCase.update({
          where: { id: graphB.testRunCaseId },
          data: { testCaseVersionId: graphA.versionId },
        }),
      ),
    ).rejects.toThrow(/foreign key constraint/i);

    await expect(
      withTenantContext(app, graphA.tenantId, (tx) =>
        tx.ciIngestion.update({
          where: { id: graphA.ciIngestionId },
          data: { testRunId: graphB.testRunId },
        }),
      ),
    ).rejects.toThrow(/foreign key constraint/i);

    await expect(
      withTenantContext(app, graphB.tenantId, (tx) =>
        tx.quarantineItem.update({
          where: { id: graphB.quarantineId },
          data: { resolvedTestCaseId: graphA.testCaseId },
        }),
      ),
    ).rejects.toThrow(/foreign key constraint/i);

    await expect(
      withTenantContext(app, graphA.tenantId, (tx) =>
        tx.auditLog.create({
          data: {
            tenantId: graphA.tenantId,
            actorTokenId: graphB.apiTokenId,
            action: 'cross.tenant',
            resourceType: 'api_token',
            resourceId: graphB.apiTokenId,
          },
        }),
      ),
    ).rejects.toThrow(/foreign key constraint/i);
  });

  it('rejects a suite, sprint, or environment reference from another project in the same tenant', async () => {
    const codes = ['PX-SUITE', 'PX-CASE', 'PX-SPRINT', 'PX-ENV'];
    try {
      await expect(
        withTenantContext(app, graphA.tenantId, async (tx) => {
          const other = await tx.project.create({
            data: { tenantId: graphA.tenantId, code: 'PX-SUITE', name: 'Other suite project' },
          });
          const foreign = await tx.suite.create({
            data: { tenantId: graphA.tenantId, projectId: other.id, name: 'Foreign root' },
          });
          await tx.suite.update({
            where: { id: graphA.childSuiteId },
            data: { parentId: foreign.id },
          });
        }),
      ).rejects.toThrow(/foreign key constraint/i);

      await expect(
        withTenantContext(app, graphA.tenantId, async (tx) => {
          const other = await tx.project.create({
            data: { tenantId: graphA.tenantId, code: 'PX-CASE', name: 'Other case project' },
          });
          const foreign = await tx.suite.create({
            data: { tenantId: graphA.tenantId, projectId: other.id, name: 'Foreign case suite' },
          });
          await tx.testCase.update({
            where: { id: graphA.testCaseId },
            data: { suiteId: foreign.id },
          });
        }),
      ).rejects.toThrow(/foreign key constraint/i);

      await expect(
        withTenantContext(app, graphA.tenantId, async (tx) => {
          const other = await tx.project.create({
            data: { tenantId: graphA.tenantId, code: 'PX-SPRINT', name: 'Other sprint project' },
          });
          const sprint = await tx.sprint.create({
            data: {
              tenantId: graphA.tenantId,
              projectId: other.id,
              name: 'Foreign sprint',
              startDate: new Date('2026-12-01'),
              endDate: new Date('2026-12-14'),
            },
          });
          await tx.testRun.update({
            where: { id: graphA.testRunId },
            data: { sprintId: sprint.id },
          });
        }),
      ).rejects.toThrow(/foreign key constraint/i);

      await expect(
        withTenantContext(app, graphA.tenantId, async (tx) => {
          const other = await tx.project.create({
            data: { tenantId: graphA.tenantId, code: 'PX-ENV', name: 'Other env project' },
          });
          const environment = await tx.environment.create({
            data: {
              tenantId: graphA.tenantId,
              projectId: other.id,
              slug: 'foreign',
              name: 'Foreign',
              baseUrl: 'https://foreign.example',
            },
          });
          await tx.testRun.update({
            where: { id: graphA.testRunId },
            data: { environmentId: environment.id },
          });
        }),
      ).rejects.toThrow(/foreign key constraint/i);
    } finally {
      await admin.project.deleteMany({
        where: { tenantId: graphA.tenantId, code: { in: codes } },
      });
    }
  });
});

describe('frozen test case versions', () => {
  it('keeps the run snapshot on version 1 after a newer case version is published', async () => {
    const version2 = await withTenantContext(app, graphA.tenantId, async (tx) => {
      const created = await tx.testCaseVersion.create({
        data: {
          tenantId: graphA.tenantId,
          testCaseId: graphA.testCaseId,
          versionNumber: 2,
          title: 'Login A revised',
          steps: [] as Prisma.InputJsonValue,
          expectedResult: 'Still signed in',
          priority: 'MEDIUM',
          severity: 'NORMAL',
          automationStatus: 'TO_BE_AUTOMATED',
          createdById: graphA.userId,
        },
      });
      await tx.testCase.update({
        where: { id: graphA.testCaseId },
        data: { currentVersionId: created.id },
      });
      return created;
    });

    const frozen = await withTenantContext(app, graphA.tenantId, (tx) =>
      tx.testRunCase.findFirst({ where: { id: graphA.testRunCaseId } }),
    );
    const original = await withTenantContext(app, graphA.tenantId, (tx) =>
      tx.testCaseVersion.findFirst({ where: { id: graphA.versionId } }),
    );
    const current = await withTenantContext(app, graphA.tenantId, (tx) =>
      tx.testCase.findFirst({ where: { id: graphA.testCaseId } }),
    );

    expect(frozen?.testCaseVersionId).toBe(graphA.versionId);
    expect(frozen?.testCaseVersionId).not.toBe(version2.id);
    expect(original?.title).toBe('Login A');
    expect(original?.versionNumber).toBe(1);
    expect(current?.currentVersionId).toBe(version2.id);
  });
});

describe('immutable audit logs and case versions', () => {
  it('rejects UPDATE and DELETE from db_app and leaves the rows in place', async () => {
    await expect(
      withTenantContext(app, graphA.tenantId, (tx) =>
        tx.auditLog.update({ where: { id: graphA.auditId }, data: { action: 'tampered' } }),
      ),
    ).rejects.toThrow(/permission denied|immutable/i);
    await expect(
      withTenantContext(app, graphA.tenantId, (tx) =>
        tx.auditLog.delete({ where: { id: graphA.auditId } }),
      ),
    ).rejects.toThrow(/permission denied|immutable/i);
    await expect(
      withTenantContext(app, graphA.tenantId, (tx) =>
        tx.testCaseVersion.update({
          where: { id: graphA.versionId },
          data: { title: 'tampered' },
        }),
      ),
    ).rejects.toThrow(/permission denied|immutable/i);
    await expect(
      withTenantContext(app, graphA.tenantId, (tx) =>
        tx.testCaseVersion.delete({ where: { id: graphA.versionId } }),
      ),
    ).rejects.toThrow(/permission denied|immutable/i);

    const audit = await withTenantContext(app, graphA.tenantId, (tx) =>
      tx.auditLog.findFirst({ where: { id: graphA.auditId } }),
    );
    const version = await withTenantContext(app, graphA.tenantId, (tx) =>
      tx.testCaseVersion.findFirst({ where: { id: graphA.versionId } }),
    );
    expect(audit?.action).toBe('test_run.started');
    expect(version?.title).toBe('Login A');
  });

  it('rejects UPDATE and DELETE from the table owner via the immutability triggers', async () => {
    await expect(
      withTenantContext(
        migrator,
        graphA.tenantId,
        (tx) =>
          tx.$executeRaw`UPDATE audit_logs SET action = 'tampered' WHERE id = ${graphA.auditId}::uuid`,
      ),
    ).rejects.toThrow(/immutable/i);
    await expect(
      withTenantContext(
        migrator,
        graphA.tenantId,
        (tx) => tx.$executeRaw`DELETE FROM audit_logs WHERE id = ${graphA.auditId}::uuid`,
      ),
    ).rejects.toThrow(/immutable/i);
    await expect(
      withTenantContext(
        migrator,
        graphA.tenantId,
        (tx) =>
          tx.$executeRaw`UPDATE test_case_versions SET title = 'tampered' WHERE id = ${graphA.versionId}::uuid`,
      ),
    ).rejects.toThrow(/immutable/i);
    await expect(
      withTenantContext(
        migrator,
        graphA.tenantId,
        (tx) => tx.$executeRaw`DELETE FROM test_case_versions WHERE id = ${graphA.versionId}::uuid`,
      ),
    ).rejects.toThrow(/immutable/i);
  });
});

describe('pool safety of withTenantContext', () => {
  it('does not leak the tenant GUC across sequential transactions on one pooled connection', async () => {
    const pidDuringA = await withTenantContext(app, graphA.tenantId, async (tx) => {
      const projects = await tx.project.findMany();
      expect(projects.map((row) => row.id)).toEqual([graphA.projectId]);
      const rows = await tx.$queryRaw<Array<{ pid: number }>>`SELECT pg_backend_pid() AS pid`;
      const row = rows[0];
      if (!row) {
        throw new Error('missing backend pid');
      }
      return Number(row.pid);
    });

    const between = await app.$queryRaw<Array<{ pid: number; tenant: string | null }>>`
      SELECT pg_backend_pid() AS pid, current_setting('app.current_tenant_id', true) AS tenant
    `;
    expect(Number(between[0]?.pid)).toBe(pidDuringA);
    expect(between[0]?.tenant ?? '').toBe('');
    expect(await app.project.findMany()).toHaveLength(0);

    const pidDuringB = await withTenantContext(app, graphB.tenantId, async (tx) => {
      const projects = await tx.project.findMany();
      expect(projects.map((row) => row.tenantId)).toEqual([graphB.tenantId]);
      expect(projects.map((row) => row.id)).toEqual([graphB.projectId]);
      const rows = await tx.$queryRaw<Array<{ pid: number }>>`SELECT pg_backend_pid() AS pid`;
      const row = rows[0];
      if (!row) {
        throw new Error('missing backend pid');
      }
      return Number(row.pid);
    });

    expect(pidDuringB).toBe(pidDuringA);
    expect(await app.project.findMany()).toHaveLength(0);
    const after = await app.$queryRaw<Array<{ tenant: string | null }>>`
      SELECT current_setting('app.current_tenant_id', true) AS tenant
    `;
    expect(after[0]?.tenant ?? '').toBe('');
  });
});

describe('column-specific ON DELETE SET NULL', () => {
  it('deletes a referenced parent without nulling tenant_id', async () => {
    await withTenantContext(app, graphA.tenantId, async (tx) => {
      await tx.environment.delete({ where: { id: graphA.environmentId } });
      const withoutEnvironment = await tx.testRun.findUnique({ where: { id: graphA.testRunId } });
      expect(withoutEnvironment?.environmentId).toBeNull();
      expect(withoutEnvironment?.tenantId).toBe(graphA.tenantId);
      expect(withoutEnvironment?.projectId).toBe(graphA.projectId);
      expect(withoutEnvironment?.sprintId).toBe(graphA.sprintId);

      await tx.sprint.delete({ where: { id: graphA.sprintId } });
      const withoutSprint = await tx.testRun.findUnique({ where: { id: graphA.testRunId } });
      expect(withoutSprint?.sprintId).toBeNull();
      expect(withoutSprint?.tenantId).toBe(graphA.tenantId);

      await tx.suite.delete({ where: { id: graphA.suiteId } });
      const child = await tx.suite.findUnique({ where: { id: graphA.childSuiteId } });
      expect(child?.parentId).toBeNull();
      expect(child?.tenantId).toBe(graphA.tenantId);
      expect(child?.projectId).toBe(graphA.projectId);
    });
  });
});
