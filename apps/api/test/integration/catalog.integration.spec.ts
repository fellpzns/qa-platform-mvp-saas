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
      data: { userId: stranger.id, tenantId: acme.id, role: 'MEMBER' },
    });
    return { acme, globex, owner, other, viewer, stranger };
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
});
