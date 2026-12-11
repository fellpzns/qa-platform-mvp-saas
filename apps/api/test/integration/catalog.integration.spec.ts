import { execSync } from 'child_process';
import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/configure-app';
import { PasswordService } from '../../src/auth/password.service';
import { PrismaService } from '../../src/prisma/prisma.service';

const PASSWORD = 'Password123!';

function cookieHeader(value: string | string[] | undefined): string {
  const cookies = !value ? [] : Array.isArray(value) ? value : [value];
  return cookies.map((cookie) => cookie.split(';')[0]).join('; ');
}

describe('project catalog', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let admin: PrismaClient;

  beforeAll(async () => {
    execSync('pnpm exec prisma migrate deploy', {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: process.env.DATABASE_MIGRATOR_URL },
      stdio: 'inherit',
    });
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    server = app.getHttpServer();
    admin = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL_ADMIN });
  });

  beforeEach(async () => {
    await admin.$executeRawUnsafe(`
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
      RESTART IDENTITY CASCADE
    `);
  });

  afterAll(async () => {
    if (app) await app.close();
    if (admin) await admin.$disconnect();
  });

  async function fixture() {
    const hash = await app.get(PasswordService).hash(PASSWORD);
    const acme = await admin.tenant.create({ data: { name: 'Acme', slug: 'acme', plan: 'pro' } });
    const globex = await admin.tenant.create({
      data: { name: 'Globex', slug: 'globex', plan: 'free' },
    });
    const user = (email: string, name: string) =>
      admin.user.create({ data: { email, name, passwordHash: hash } });
    const owner = await user('owner@test.dev', 'Owner');
    const other = await user('other@test.dev', 'Other');
    const viewer = await user('viewer@test.dev', 'Viewer');
    const qa = await user('qa@test.dev', 'QA');
    const lead = await user('lead@test.dev', 'Lead');
    const stranger = await user('stranger@test.dev', 'Stranger');
    await admin.tenantMembership.create({
      data: { userId: owner.id, tenantId: acme.id, role: 'OWNER' },
    });
    await admin.tenantMembership.create({
      data: { userId: other.id, tenantId: globex.id, role: 'OWNER' },
    });
    await admin.tenantMembership.create({
      data: { userId: viewer.id, tenantId: acme.id, role: 'MEMBER' },
    });
    await admin.tenantMembership.create({
      data: { userId: qa.id, tenantId: acme.id, role: 'MEMBER' },
    });
    await admin.tenantMembership.create({
      data: { userId: lead.id, tenantId: acme.id, role: 'MEMBER' },
    });
    await admin.tenantMembership.create({
      data: { userId: stranger.id, tenantId: acme.id, role: 'MEMBER' },
    });
    return { acme, globex, owner, other, viewer, qa, lead, stranger };
  }

  async function login(email: string) {
    const res = await request(server).post('/auth/login').send({ email, password: PASSWORD });
    expect(res.status).toBe(200);
    return { cookie: cookieHeader(res.headers['set-cookie']), csrf: res.body.csrfToken as string };
  }

  it('rejects a duplicate project code in the same tenant and allows it in another, as db_app', async () => {
    const who = await app.get(PrismaService).$queryRaw<
      Array<{ current_user: string }>
    >`SELECT current_user`;
    expect(who[0]?.current_user).toBe('db_app');

    const data = await fixture();
    const owner = await login(data.owner.email);
    const other = await login(data.other.email);
    const create = (session: { cookie: string; csrf: string }, code: string) =>
      request(server)
        .post('/projects')
        .set('Cookie', session.cookie)
        .set('X-CSRF-Token', session.csrf)
        .send({ code, name: 'Fisban Checkout' });

    const first = await create(owner, 'fsbc');
    expect(first.status).toBe(201);
    expect(first.body.code).toBe('FSBC');
    const duplicate = await create(owner, 'FSBC');
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.message).toBe('Já existe um projeto com este código');
    const elsewhere = await create(other, 'FSBC');
    expect(elsewhere.status).toBe(201);
    expect(elsewhere.body.id).not.toBe(first.body.id);

    const archived = await request(server)
      .post(`/projects/${first.body.id}/archive`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf);
    expect(archived.status).toBe(200);
    expect(archived.body.archivedAt).toEqual(expect.any(String));

    const hidden = await request(server).get('/projects').set('Cookie', owner.cookie);
    expect(hidden.body.projects.map((project: { code: string }) => project.code)).not.toContain(
      'FSBC',
    );
    const shown = await request(server)
      .get('/projects?includeArchived=true')
      .set('Cookie', owner.cookie);
    expect(shown.body.projects.map((project: { code: string }) => project.code)).toContain('FSBC');

    const actions = (
      await admin.auditLog.findMany({
        where: { tenantId: data.acme.id },
        orderBy: { createdAt: 'asc' },
      })
    ).map((entry) => entry.action);
    expect(actions).toEqual(['project.created', 'project.archived']);
  });

  it('isolates projects, environments, sprints and suites across tenants', async () => {
    const data = await fixture();
    const owner = await login(data.owner.email);
    const other = await login(data.other.email);
    const created = await request(server)
      .post('/projects')
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ code: 'FSBC', name: 'Fisban' });
    const projectId = created.body.id as string;

    const environment = await request(server)
      .post(`/projects/${projectId}/environments`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({
        name: 'Preview QA2',
        slug: 'preview-qa2',
        baseUrl: 'https://preview.example',
        isDefault: true,
      });
    const sprint = await request(server)
      .post(`/projects/${projectId}/sprints`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({
        name: 'Sprint QA',
        startDate: '2026-12-01',
        endDate: '2026-12-14',
        status: 'ACTIVE',
        externalId: 'JIRA-42',
      });
    const suite = await request(server)
      .post(`/projects/${projectId}/suites`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'Regressão' });
    expect(environment.status).toBe(201);
    expect(sprint.status).toBe(201);
    expect(sprint.body.externalId).toBe('JIRA-42');
    expect(suite.status).toBe(201);

    const db = app.get(PrismaService);
    await db.withTenantContext(data.globex.id, async (tx) => {
      expect(await tx.project.findMany({ where: { id: projectId } })).toEqual([]);
      expect(await tx.environment.findMany({ where: { id: environment.body.id } })).toEqual([]);
      expect(await tx.sprint.findMany({ where: { id: sprint.body.id } })).toEqual([]);
      expect(await tx.suite.findMany({ where: { id: suite.body.id } })).toEqual([]);
    });

    expect(
      (await request(server).get(`/projects/${projectId}`).set('Cookie', other.cookie)).status,
    ).toBe(404);
    expect(
      (await request(server).get(`/projects/${projectId}/environments`).set('Cookie', other.cookie))
        .status,
    ).toBe(404);
    expect(
      (await request(server).get(`/projects/${projectId}/sprints`).set('Cookie', other.cookie))
        .status,
    ).toBe(404);
    expect(
      (await request(server).get(`/projects/${projectId}/suites`).set('Cookie', other.cookie))
        .status,
    ).toBe(404);
  });

  it('rejects moving a suite under a descendant and enforces viewer and membership rules', async () => {
    const data = await fixture();
    const owner = await login(data.owner.email);
    const viewer = await login(data.viewer.email);
    const stranger = await login(data.stranger.email);
    const created = await request(server)
      .post('/projects')
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ code: 'TREE', name: 'Árvore' });
    const projectId = created.body.id as string;
    await admin.projectMembership.create({
      data: { tenantId: data.acme.id, projectId, userId: data.viewer.id, role: 'VIEWER' },
    });

    const root = await request(server)
      .post(`/projects/${projectId}/suites`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'Raiz' });
    const child = await request(server)
      .post(`/projects/${projectId}/suites`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'Filha', parentId: root.body.id });
    const grand = await request(server)
      .post(`/projects/${projectId}/suites`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'Neta', parentId: child.body.id });
    const cycle = await request(server)
      .patch(`/projects/${projectId}/suites/${root.body.id}`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ parentId: grand.body.id });
    expect(cycle.status).toBe(400);
    expect(cycle.body.message).toBe('Não é possível mover uma suíte para dentro de uma sub-suíte');

    const viewerWrite = await request(server)
      .post(`/projects/${projectId}/environments`)
      .set('Cookie', viewer.cookie)
      .set('X-CSRF-Token', viewer.csrf)
      .send({ name: 'Preview', slug: 'preview' });
    expect(viewerWrite.status).toBe(403);

    const hidden = await request(server)
      .get(`/projects/${projectId}/suites`)
      .set('Cookie', stranger.cookie);
    expect(hidden.status).toBe(404);
    const hiddenEnv = await request(server)
      .get(`/projects/${projectId}/environments`)
      .set('Cookie', stranger.cookie);
    expect(hiddenEnv.status).toBe(404);
  });

  it('serializes crossed suite moves so exactly one succeeds and the tree stays acyclic', async () => {
    const data = await fixture();
    const owner = await login(data.owner.email);
    const created = await request(server)
      .post('/projects')
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ code: 'RACE', name: 'Corrida' });
    const projectId = created.body.id as string;
    const suiteA = await request(server)
      .post(`/projects/${projectId}/suites`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'A' });
    const suiteB = await request(server)
      .post(`/projects/${projectId}/suites`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'B' });
    const move = (suiteId: string, parentId: string) =>
      request(server)
        .patch(`/projects/${projectId}/suites/${suiteId}`)
        .set('Cookie', owner.cookie)
        .set('X-CSRF-Token', owner.csrf)
        .send({ parentId });
    const [first, second] = await Promise.all([
      move(suiteA.body.id as string, suiteB.body.id as string),
      move(suiteB.body.id as string, suiteA.body.id as string),
    ]);
    expect([first.status, second.status].sort()).toEqual([200, 400]);
    const rejected = first.status === 400 ? first : second;
    expect(rejected.body.message).toBe(
      'Não é possível mover uma suíte para dentro de uma sub-suíte',
    );
    const moved = await admin.auditLog.findFirst({
      where: { tenantId: data.acme.id, action: 'suite.moved' },
    });
    expect(moved?.resourceType).toBe('suite');

    const rows = await admin.suite.findMany({
      where: { projectId },
      select: { id: true, parentId: true },
    });
    const parentById = new Map(rows.map((row) => [row.id, row.parentId]));
    for (const row of rows) {
      const seen = new Set<string>();
      let current = row.parentId;
      while (current) {
        expect(current).not.toBe(row.id);
        expect(seen.has(current)).toBe(false);
        seen.add(current);
        current = parentById.get(current) ?? null;
      }
    }
  });

  it('nulls only the environment and sprint on linked runs when they are deleted', async () => {
    const data = await fixture();
    const owner = await login(data.owner.email);
    const created = await request(server)
      .post('/projects')
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ code: 'RUNS', name: 'Runs' });
    const projectId = created.body.id as string;
    const environment = await request(server)
      .post(`/projects/${projectId}/environments`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'Preview', slug: 'preview', isDefault: true });
    const sprint = await request(server)
      .post(`/projects/${projectId}/sprints`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'Sprint', startDate: '2026-12-01', endDate: '2026-12-14' });
    expect(environment.status).toBe(201);
    expect(sprint.status).toBe(201);
    const run = await admin.testRun.create({
      data: {
        tenantId: data.acme.id,
        projectId,
        environmentId: environment.body.id as string,
        sprintId: sprint.body.id as string,
        title: 'Run vinculado',
      },
    });

    const deletedEnvironment = await request(server)
      .delete(`/projects/${projectId}/environments/${environment.body.id}`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf);
    expect(deletedEnvironment.status).toBe(200);
    const afterEnvironment = await admin.testRun.findUniqueOrThrow({ where: { id: run.id } });
    expect(afterEnvironment.tenantId).toBe(data.acme.id);
    expect(afterEnvironment.environmentId).toBeNull();
    expect(afterEnvironment.sprintId).toBe(sprint.body.id);

    const deletedSprint = await request(server)
      .delete(`/projects/${projectId}/sprints/${sprint.body.id}`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf);
    expect(deletedSprint.status).toBe(200);
    const afterSprint = await admin.testRun.findUniqueOrThrow({ where: { id: run.id } });
    expect(afterSprint.tenantId).toBe(data.acme.id);
    expect(afterSprint.environmentId).toBeNull();
    expect(afterSprint.sprintId).toBeNull();

    const constraints = await admin.$queryRaw<Array<{ name: string; def: string }>>`
      SELECT conname AS name, pg_get_constraintdef(oid) AS def
      FROM pg_constraint
      WHERE conname IN (
        'test_runs_tenant_project_environment_fkey',
        'test_runs_tenant_project_sprint_fkey'
      )
    `;
    const joined = constraints.map((row) => row.def.toLowerCase()).join('\n');
    expect(joined).toContain('on delete set null (environment_id)');
    expect(joined).toContain('on delete set null (sprint_id)');
    const indexes = await admin.$queryRaw<Array<{ indexname: string }>>`
      SELECT indexname FROM pg_indexes WHERE indexname = 'environments_one_default_per_project_idx'
    `;
    expect(indexes).toHaveLength(1);
  });

  it('rejects archived mutations, bad dates, credential urls, foreign parents, and weak roles', async () => {
    const data = await fixture();
    const owner = await login(data.owner.email);
    const other = await login(data.other.email);
    const viewer = await login(data.viewer.email);
    const qa = await login(data.qa.email);
    const lead = await login(data.lead.email);
    const created = await request(server)
      .post('/projects')
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ code: 'GATE', name: 'Gate' });
    const otherProject = await request(server)
      .post('/projects')
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ code: 'OTHER', name: 'Outro' });
    const projectId = created.body.id as string;
    const otherProjectId = otherProject.body.id as string;
    const link = (userId: string, role: 'VIEWER' | 'QA' | 'QA_LEAD') =>
      admin.projectMembership.create({
        data: { tenantId: data.acme.id, projectId, userId, role },
      });
    await link(data.viewer.id, 'VIEWER');
    await link(data.qa.id, 'QA');
    await link(data.lead.id, 'QA_LEAD');

    const foreignSuite = await request(server)
      .post(`/projects/${otherProjectId}/suites`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'Fora' });
    const crossParent = await request(server)
      .post(`/projects/${projectId}/suites`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'Dentro', parentId: foreignSuite.body.id });
    expect(crossParent.status).toBe(400);
    expect(crossParent.body.message).toBe('A suíte pai não pertence a este projeto');

    const impossible = await request(server)
      .post(`/projects/${projectId}/sprints`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'Inválida', startDate: '2026-02-31', endDate: '2026-03-01' });
    expect(impossible.status).toBe(400);

    const credentials = await request(server)
      .post(`/projects/${projectId}/environments`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'Segredo', slug: 'segredo', baseUrl: 'https://user:pass@preview.example' });
    expect(credentials.status).toBe(400);

    const badId = await request(server)
      .patch(`/projects/${projectId}/environments/not-a-uuid`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'Nope' });
    expect(badId.status).toBe(400);

    const environment = await request(server)
      .post(`/projects/${projectId}/environments`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'Preview', slug: 'preview' });
    const sprint = await request(server)
      .post(`/projects/${projectId}/sprints`)
      .set('Cookie', lead.cookie)
      .set('X-CSRF-Token', lead.csrf)
      .send({ name: 'Sprint', startDate: '2026-12-01', endDate: '2026-12-14' });
    const suite = await request(server)
      .post(`/projects/${projectId}/suites`)
      .set('Cookie', qa.cookie)
      .set('X-CSRF-Token', qa.csrf)
      .send({ name: 'Raiz' });
    expect(environment.status).toBe(201);
    expect(sprint.status).toBe(201);
    expect(suite.status).toBe(201);

    const qaEnvironment = await request(server)
      .patch(`/projects/${projectId}/environments/${environment.body.id}`)
      .set('Cookie', qa.cookie)
      .set('X-CSRF-Token', qa.csrf)
      .send({ name: 'QA não edita' });
    const viewerSuite = await request(server)
      .patch(`/projects/${projectId}/suites/${suite.body.id}`)
      .set('Cookie', viewer.cookie)
      .set('X-CSRF-Token', viewer.csrf)
      .send({ name: 'Viewer não edita' });
    const leadSuite = await request(server)
      .patch(`/projects/${projectId}/suites/${suite.body.id}`)
      .set('Cookie', lead.cookie)
      .set('X-CSRF-Token', lead.csrf)
      .send({ name: 'Lead edita' });
    expect(qaEnvironment.status).toBe(403);
    expect(viewerSuite.status).toBe(403);
    expect(leadSuite.status).toBe(200);

    const child = await request(server)
      .post(`/projects/${projectId}/suites`)
      .set('Cookie', qa.cookie)
      .set('X-CSRF-Token', qa.csrf)
      .send({ name: 'Filha', parentId: suite.body.id });
    await admin.testCase.create({
      data: {
        tenantId: data.acme.id,
        projectId,
        suiteId: suite.body.id as string,
        code: 'GATE-1',
      },
    });
    await admin.testCase.create({
      data: {
        tenantId: data.acme.id,
        projectId,
        suiteId: child.body.id as string,
        code: 'GATE-2',
      },
    });
    const removed = await request(server)
      .delete(`/projects/${projectId}/suites/${suite.body.id}`)
      .set('Cookie', qa.cookie)
      .set('X-CSRF-Token', qa.csrf);
    expect(removed.status).toBe(200);
    const surviving = await admin.suite.findUniqueOrThrow({
      where: { id: child.body.id as string },
    });
    expect(surviving.parentId).toBeNull();
    const movedCase = await admin.testCase.findFirstOrThrow({ where: { code: 'GATE-1' } });
    const childCase = await admin.testCase.findFirstOrThrow({ where: { code: 'GATE-2' } });
    expect(movedCase.suiteId).toBeNull();
    expect(movedCase.tenantId).toBe(data.acme.id);
    expect(childCase.suiteId).toBe(child.body.id);

    const foreignPatch = await request(server)
      .patch(`/projects/${projectId}/environments/${environment.body.id}`)
      .set('Cookie', other.cookie)
      .set('X-CSRF-Token', other.csrf)
      .send({ name: 'Vazado' });
    const foreignSprint = await request(server)
      .delete(`/projects/${projectId}/sprints/${sprint.body.id}`)
      .set('Cookie', other.cookie)
      .set('X-CSRF-Token', other.csrf);
    const foreignSuiteDelete = await request(server)
      .delete(`/projects/${projectId}/suites/${child.body.id}`)
      .set('Cookie', other.cookie)
      .set('X-CSRF-Token', other.csrf);
    expect(foreignPatch.status).toBe(404);
    expect(foreignSprint.status).toBe(404);
    expect(foreignSuiteDelete.status).toBe(404);

    const archived = await request(server)
      .post(`/projects/${projectId}/archive`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf);
    expect(archived.status).toBe(200);
    const archivedWrite = await request(server)
      .post(`/projects/${projectId}/environments`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'Bloqueado', slug: 'bloqueado' });
    const archivedMeta = await request(server)
      .patch(`/projects/${projectId}`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'Não muda' });
    expect(archivedWrite.status).toBe(409);
    expect(archivedMeta.status).toBe(409);
    const leadUnarchive = await request(server)
      .post(`/projects/${projectId}/unarchive`)
      .set('Cookie', lead.cookie)
      .set('X-CSRF-Token', lead.csrf);
    const stranger = await login(data.stranger.email);
    const hiddenUnarchive = await request(server)
      .post(`/projects/${projectId}/unarchive`)
      .set('Cookie', stranger.cookie)
      .set('X-CSRF-Token', stranger.csrf);
    expect(leadUnarchive.status).toBe(403);
    expect(hiddenUnarchive.status).toBe(404);

    const restored = await request(server)
      .post(`/projects/${projectId}/unarchive`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf);
    expect(restored.status).toBe(200);
    expect(restored.body.archivedAt).toBeNull();
    const afterRestore = await request(server)
      .patch(`/projects/${projectId}`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'Restaurado' });
    expect(afterRestore.status).toBe(200);

    const actions = (
      await admin.auditLog.findMany({
        where: { tenantId: data.acme.id },
        orderBy: { createdAt: 'asc' },
      })
    ).map((entry) => entry.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'project.created',
        'project.archived',
        'project.unarchived',
        'project.updated',
        'environment.created',
        'sprint.created',
        'suite.created',
        'suite.updated',
        'suite.deleted',
      ]),
    );
  });
});
