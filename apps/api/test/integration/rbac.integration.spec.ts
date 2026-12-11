import { execSync } from 'child_process';
import { BadRequestException, INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/configure-app';
import { LoginRateLimiter } from '../../src/auth/login-rate-limiter';
import { InvitationRateLimiter } from '../../src/invitations/invitation-rate-limiter';
import { PasswordService } from '../../src/auth/password.service';
import { MembersService } from '../../src/members/members.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { sha256 } from '../../src/common/crypto';

const PASSWORD = 'Password123!';

function setCookies(value: string | string[] | undefined): string[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function cookieHeader(value: string | string[] | undefined): string {
  return setCookies(value)
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

describe('auth, RLS and RBAC', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let admin: PrismaClient;
  let limiter: LoginRateLimiter;
  let inviteLimiter: InvitationRateLimiter;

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
    limiter = app.get(LoginRateLimiter);
    inviteLimiter = app.get(InvitationRateLimiter);
  });

  beforeEach(async () => {
    await admin.$executeRawUnsafe(`
      TRUNCATE TABLE
        sessions,
        tenant_invitations,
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
    limiter.configure(100, 60_000);
    limiter.reset();
    inviteLimiter.configure(100, 60_000);
    inviteLimiter.reset();
  });

  afterAll(async () => {
    if (app) await app.close();
    if (admin) await admin.$disconnect();
  });

  async function fixture() {
    const hash = await app.get(PasswordService).hash(PASSWORD);
    const acme = await admin.tenant.create({ data: { name: 'Acme', slug: 'acme', plan: 'pro' } });
    const globex = await admin.tenant.create({ data: { name: 'Globex', slug: 'globex', plan: 'free' } });
    const user = (email: string, name: string) =>
      admin.user.create({ data: { email, name, passwordHash: hash } });
    const owner = await user('owner@test.dev', 'Owner');
    const orgAdmin = await user('admin@test.dev', 'Admin');
    const viewer = await user('viewer@test.dev', 'Viewer');
    const qa = await user('qa@test.dev', 'QA');
    const lead = await user('lead@test.dev', 'Lead');
    const stranger = await user('stranger@test.dev', 'Stranger');
    const outsider = await user('outsider@test.dev', 'Outsider');
    const member = (userId: string, tenantId: string, role: 'OWNER' | 'ADMIN' | 'MEMBER') =>
      admin.tenantMembership.create({ data: { userId, tenantId, role } });
    await member(owner.id, acme.id, 'OWNER');
    await member(orgAdmin.id, acme.id, 'ADMIN');
    await member(viewer.id, acme.id, 'MEMBER');
    await member(qa.id, acme.id, 'MEMBER');
    await member(lead.id, acme.id, 'MEMBER');
    await member(stranger.id, acme.id, 'MEMBER');
    await member(outsider.id, globex.id, 'OWNER');
    const p1 = await admin.project.create({
      data: { tenantId: acme.id, code: 'P1', name: 'Um', description: 'primeiro' },
    });
    const p2 = await admin.project.create({
      data: { tenantId: acme.id, code: 'P2', name: 'Dois', description: 'segundo' },
    });
    const p3 = await admin.project.create({
      data: { tenantId: globex.id, code: 'P3', name: 'Tres', description: 'outro tenant' },
    });
    const link = (userId: string, projectId: string, role: 'VIEWER' | 'QA' | 'QA_LEAD') =>
      admin.projectMembership.create({ data: { userId, projectId, tenantId: acme.id, role } });
    await link(viewer.id, p1.id, 'VIEWER');
    await link(qa.id, p1.id, 'QA');
    await link(lead.id, p2.id, 'QA_LEAD');
    return { acme, globex, owner, orgAdmin, viewer, qa, lead, stranger, outsider, p1, p2, p3 };
  }

  async function login(email: string) {
    const res = await request(server).post('/auth/login').send({ email, password: PASSWORD });
    expect(res.status).toBe(200);
    return {
      res,
      cookie: cookieHeader(res.headers['set-cookie']),
      csrf: res.body.csrfToken as string,
    };
  }

  it('uses a generic login error and stores only the session hash', async () => {
    const data = await fixture();
    const missing = await request(server).post('/auth/login').send({
      email: 'nobody@test.dev',
      password: PASSWORD,
    });
    const wrong = await request(server).post('/auth/login').send({
      email: data.owner.email,
      password: 'nope',
    });
    expect(missing.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(missing.body.message).toBe('E-mail ou senha inválidos');
    expect(wrong.body.message).toBe(missing.body.message);

    const session = await login(data.owner.email);
    const raw = session.cookie.split(';').find((part) => part.startsWith('session='))?.slice(8);
    const row = await admin.session.findFirst({
      where: { userId: data.owner.id, revokedAt: null },
    });
    expect(raw).toBeTruthy();
    expect(row?.tokenHash).toBe(sha256(raw!));
    expect(row?.tokenHash).not.toBe(raw);
  });

  it('sets HttpOnly and SameSite cookies and enforces Secure in production config', async () => {
    const data = await fixture();
    const local = await login(data.owner.email);
    const sessionCookie = setCookies(local.res.headers['set-cookie']).find((cookie) =>
      cookie.startsWith('session='),
    );
    const csrfCookie = setCookies(local.res.headers['set-cookie']).find((cookie) =>
      cookie.startsWith('csrf_token='),
    );
    expect(sessionCookie).toMatch(/HttpOnly/i);
    expect(sessionCookie).toMatch(/SameSite=Lax/i);
    expect(sessionCookie).not.toMatch(/;\s*Secure/i);
    expect(csrfCookie).toMatch(/SameSite=Lax/i);
    expect(csrfCookie).not.toMatch(/HttpOnly/i);

    process.env.COOKIE_SECURE = 'true';
    const secure = await request(server)
      .post('/auth/login')
      .send({ email: data.orgAdmin.email, password: PASSWORD });
    process.env.COOKIE_SECURE = 'false';
    const secureSession = setCookies(secure.headers['set-cookie']).find((cookie) =>
      cookie.startsWith('session='),
    );
    expect(secure.status).toBe(200);
    expect(secureSession).toMatch(/;\s*Secure/i);
    expect(secureSession).toMatch(/HttpOnly/i);
  });

  it('rotates the session on login and on tenant switch', async () => {
    const data = await fixture();
    await admin.tenantMembership.create({
      data: { userId: data.owner.id, tenantId: data.globex.id, role: 'ADMIN' },
    });
    const first = await login(data.owner.email);
    const second = await login(data.owner.email);
    expect(second.cookie).not.toBe(first.cookie);
    const stale = await request(server).get('/auth/me').set('Cookie', first.cookie);
    expect(stale.status).toBe(401);
    const current = await request(server).get('/auth/me').set('Cookie', second.cookie);
    expect(current.status).toBe(200);
    expect(current.body.activeTenant.slug).toBe('acme');

    const switched = await request(server)
      .post('/auth/switch-tenant')
      .set('Cookie', second.cookie)
      .set('X-CSRF-Token', second.csrf)
      .send({ tenantId: data.globex.id });
    expect(switched.status).toBe(200);
    expect(switched.body.activeTenant.id).toBe(data.globex.id);
    const rotated = cookieHeader(switched.headers['set-cookie']);
    const previousToken = second.cookie.split(';')[0]?.split('=')[1];
    expect(previousToken).toBeTruthy();
    expect(rotated).not.toContain(previousToken ?? '');
    expect((await request(server).get('/auth/me').set('Cookie', second.cookie)).status).toBe(401);
    const after = await request(server).get('/auth/me').set('Cookie', rotated);
    expect(after.body.activeTenant.slug).toBe('globex');
    const denied = await request(server)
      .post('/auth/switch-tenant')
      .set('Cookie', rotated)
      .set('X-CSRF-Token', switched.body.csrfToken)
      .send({ tenantId: '00000000-0000-4000-8000-000000000000' });
    expect(denied.status).toBe(403);
  });

  it('rejects state changes without a valid CSRF token and rate limits login', async () => {
    const data = await fixture();
    const session = await login(data.owner.email);
    const missing = await request(server).post('/auth/logout').set('Cookie', session.cookie);
    const invalid = await request(server)
      .post('/auth/logout')
      .set('Cookie', session.cookie)
      .set('X-CSRF-Token', 'not-the-token');
    expect(missing.status).toBe(403);
    expect(invalid.status).toBe(403);
    const ok = await request(server)
      .post('/auth/logout')
      .set('Cookie', session.cookie)
      .set('X-CSRF-Token', session.csrf);
    expect(ok.status).toBe(200);
    expect((await request(server).get('/auth/me').set('Cookie', session.cookie)).status).toBe(401);

    limiter.configure(2, 60_000);
    limiter.reset();
    const attempt = () =>
      request(server).post('/auth/login').send({ email: 'nobody@test.dev', password: 'nope' });
    expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(401);
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('enforces the role matrix and hides other tenants through RLS', async () => {
    const data = await fixture();
    const owner = await login(data.owner.email);
    const orgAdmin = await login(data.orgAdmin.email);
    const viewer = await login(data.viewer.email);
    const qa = await login(data.qa.email);
    const lead = await login(data.lead.email);
    const stranger = await login(data.stranger.email);
    const outsider = await login(data.outsider.email);

    const codes = async (cookie: string) => {
      const res = await request(server).get('/projects').set('Cookie', cookie);
      expect(res.status).toBe(200);
      return (res.body.projects as { code: string }[]).map((project) => project.code).sort();
    };
    expect(await codes(owner.cookie)).toEqual(['P1', 'P2']);
    expect(await codes(orgAdmin.cookie)).toEqual(['P1', 'P2']);
    expect(await codes(viewer.cookie)).toEqual(['P1']);
    expect(await codes(qa.cookie)).toEqual(['P1']);
    expect(await codes(lead.cookie)).toEqual(['P2']);
    expect(await codes(stranger.cookie)).toEqual([]);
    expect(await codes(outsider.cookie)).toEqual(['P3']);

    const hidden = await request(server).get(`/projects/${data.p1.id}`).set('Cookie', stranger.cookie);
    const otherTenant = await request(server)
      .get(`/projects/${data.p3.id}`)
      .set('Cookie', owner.cookie);
    const missing = await request(server)
      .get('/projects/00000000-0000-4000-8000-000000000099')
      .set('Cookie', stranger.cookie);
    expect(hidden.status).toBe(404);
    expect(otherTenant.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(hidden.body.message).toBe(missing.body.message);

    expect((await request(server).get(`/projects/${data.p1.id}`).set('Cookie', viewer.cookie)).status).toBe(200);
    const viewerPatch = await request(server)
      .patch(`/projects/${data.p1.id}`)
      .set('Cookie', viewer.cookie)
      .set('X-CSRF-Token', viewer.csrf)
      .send({ name: 'Alterado' });
    expect(viewerPatch.status).toBe(403);
    const qaPatch = await request(server)
      .patch(`/projects/${data.p1.id}`)
      .set('Cookie', qa.cookie)
      .set('X-CSRF-Token', qa.csrf)
      .send({ name: 'Alterado' });
    expect(qaPatch.status).toBe(403);
    const leadPatch = await request(server)
      .patch(`/projects/${data.p2.id}`)
      .set('Cookie', lead.cookie)
      .set('X-CSRF-Token', lead.csrf)
      .send({ description: 'gerenciado' });
    expect(leadPatch.status).toBe(200);
    expect(leadPatch.body.description).toBe('gerenciado');
    const ownerPatch = await request(server)
      .patch(`/projects/${data.p1.id}`)
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ name: 'Um novo' });
    expect(ownerPatch.status).toBe(200);

    const db = app.get(PrismaService);
    expect(await db.project.findMany()).toEqual([]);
    const visible = await db.withTenantContext(data.acme.id, (tx) => tx.project.findMany());
    expect(visible.map((project) => project.id).sort()).toEqual([data.p1.id, data.p2.id].sort());
  });

  it('audits member invite, role changes and removal, and keeps the last owner', async () => {
    const data = await fixture();
    const owner = await login(data.owner.email);
    const call = (method: 'post' | 'patch' | 'put' | 'delete', url: string, body?: object) => {
      const req = request(server)[method](url).set('Cookie', owner.cookie).set('X-CSRF-Token', owner.csrf);
      return body ? req.send(body) : req;
    };

    const invited = await call('post', '/members/invite', {
      email: 'nova@test.dev',
      name: 'Nova Pessoa',
    });
    expect(invited.status).toBe(201);
    expect(invited.body.role).toBe('MEMBER');
    expect(invited.body.email).toBe('nova@test.dev');
    expect(Object.keys(invited.body).sort()).toEqual(['email', 'expiresAt', 'inviteToken', 'role']);
    expect(invited.body).not.toHaveProperty('temporaryPassword');
    expect(invited.body).not.toHaveProperty('created');
    expect(invited.body).not.toHaveProperty('user');
    const storedInvite = await admin.tenantInvitation.findFirst({ where: { email: 'nova@test.dev' } });
    expect(storedInvite?.tokenHash).toBe(sha256(invited.body.inviteToken));
    expect(JSON.stringify(storedInvite)).not.toContain(invited.body.inviteToken);

    const accepted = await request(server)
      .post('/auth/invitations/accept')
      .send({ token: invited.body.inviteToken, password: PASSWORD });
    expect(accepted.status).toBe(200);
    const createdUser = await admin.user.findUnique({ where: { email: 'nova@test.dev' } });
    expect(createdUser?.id).toBeTruthy();

    const listed = await request(server).get('/members').set('Cookie', owner.cookie);
    expect(listed.body.members.find((member: { email: string }) => member.email === 'nova@test.dev').projects).toEqual([]);

    const memberDenied = await request(server)
      .get('/members')
      .set('Cookie', (await login(data.stranger.email)).cookie);
    expect(memberDenied.status).toBe(403);

    const promoted = await call('patch', `/members/${createdUser!.id}/role`, { role: 'ADMIN' });
    expect(promoted.status).toBe(200);
    const assigned = await call('put', `/members/${createdUser!.id}/projects/${data.p1.id}`, {
      role: 'VIEWER',
    });
    expect(assigned.status).toBe(200);
    const revoked = await call('delete', `/members/${createdUser!.id}/projects/${data.p1.id}`);
    expect(revoked.status).toBe(200);
    const removed = await call('delete', `/members/${createdUser!.id}`);
    expect(removed.status).toBe(200);

    const demote = await call('patch', `/members/${data.owner.id}/role`, { role: 'MEMBER' });
    expect(demote.status).toBe(400);
    const drop = await call('delete', `/members/${data.owner.id}`);
    expect(drop.status).toBe(400);

    const actions = (
      await admin.auditLog.findMany({ where: { tenantId: data.acme.id }, orderBy: { createdAt: 'asc' } })
    ).map((entry) => entry.action);
    expect(actions).toEqual([
      'member.invited',
      'member.accepted',
      'member.role_changed',
      'project_membership.assigned',
      'project_membership.revoked',
      'member.removed',
    ]);
  });

  it('rejects every admin attempt to grant, change, or remove the owner role', async () => {
    const data = await fixture();
    const orgAdmin = await login(data.orgAdmin.email);
    const call = (method: 'post' | 'patch' | 'put' | 'delete', url: string, body?: object) => {
      const req = request(server)
        [method](url)
        .set('Cookie', orgAdmin.cookie)
        .set('X-CSRF-Token', orgAdmin.csrf);
      return body ? req.send(body) : req;
    };

    const inviteOwner = await call('post', '/members/invite', {
      email: 'escalated@test.dev',
      name: 'Escalated',
      role: 'OWNER',
    });
    expect(inviteOwner.status).toBe(403);
    expect(await admin.tenantInvitation.count({ where: { email: 'escalated@test.dev' } })).toBe(0);

    const selfPromote = await call('patch', `/members/${data.orgAdmin.id}/role`, { role: 'OWNER' });
    expect(selfPromote.status).toBe(403);
    const demote = await call('patch', `/members/${data.owner.id}/role`, { role: 'MEMBER' });
    expect(demote.status).toBe(403);
    const modify = await call('patch', `/members/${data.owner.id}/role`, { role: 'OWNER' });
    expect(modify.status).toBe(403);
    const assign = await call('put', `/members/${data.owner.id}/projects/${data.p1.id}`, {
      role: 'QA_LEAD',
    });
    expect(assign.status).toBe(403);
    const revoke = await call('delete', `/members/${data.owner.id}/projects/${data.p1.id}`);
    expect(revoke.status).toBe(403);
    const remove = await call('delete', `/members/${data.owner.id}`);
    expect(remove.status).toBe(403);

    const owner = await admin.tenantMembership.findUnique({
      where: { tenantId_userId: { tenantId: data.acme.id, userId: data.owner.id } },
    });
    const adminRole = await admin.tenantMembership.findUnique({
      where: { tenantId_userId: { tenantId: data.acme.id, userId: data.orgAdmin.id } },
    });
    expect(owner?.role).toBe('OWNER');
    expect(adminRole?.role).toBe('ADMIN');
  });

  it('returns one invite shape, keeps only a token hash, and accepts new or existing accounts', async () => {
    const data = await fixture();
    const owner = await login(data.owner.email);
    const invite = (email: string, extra: Record<string, unknown> = {}) =>
      request(server)
        .post('/members/invite')
        .set('Cookie', owner.cookie)
        .set('X-CSRF-Token', owner.csrf)
        .send({ email, name: 'Pessoa', ...extra });

    const fresh = await invite('fresh-person@test.dev');
    const existing = await invite(data.outsider.email, {
      projects: [{ projectId: data.p1.id, role: 'QA' }],
    });
    expect(fresh.status).toBe(201);
    expect(existing.status).toBe(201);
    expect(Object.keys(fresh.body).sort()).toEqual(Object.keys(existing.body).sort());
    expect(fresh.body).not.toHaveProperty('temporaryPassword');
    expect(fresh.body).not.toHaveProperty('created');
    expect(existing.body).not.toHaveProperty('user');

    const duplicate = await invite(data.owner.email);
    expect(duplicate.status).toBe(409);

    const preview = await request(server).get(`/auth/invitations/${fresh.body.inviteToken}`);
    expect(preview.status).toBe(200);
    expect(preview.body).not.toHaveProperty('passwordRequired');
    expect(preview.body.email).toBe('fresh-person@test.dev');
    const missingPassword = await request(server)
      .post('/auth/invitations/accept')
      .send({ token: fresh.body.inviteToken });
    expect(missingPassword.status).toBe(400);

    const passwordBefore = (await admin.user.findUnique({ where: { id: data.outsider.id } }))!
      .passwordHash;
    const wrongPassword = await request(server).post('/auth/invitations/accept').send({
      token: existing.body.inviteToken,
      password: 'DifferentPassword1!',
    });
    expect(wrongPassword.status).toBe(401);
    const linked = await request(server).post('/auth/invitations/accept').send({
      token: existing.body.inviteToken,
      currentPassword: PASSWORD,
    });
    expect(linked.status).toBe(200);
    const passwordAfter = (await admin.user.findUnique({ where: { id: data.outsider.id } }))!
      .passwordHash;
    expect(passwordAfter).toBe(passwordBefore);
    const stillOldPassword = await request(server)
      .post('/auth/login')
      .send({ email: data.outsider.email, password: PASSWORD });
    expect(stillOldPassword.status).toBe(200);
    const link = await admin.projectMembership.findUnique({
      where: {
        tenantId_projectId_userId: {
          tenantId: data.acme.id,
          projectId: data.p1.id,
          userId: data.outsider.id,
        },
      },
    });
    expect(link?.role).toBe('QA');

    const created = await request(server)
      .post('/auth/invitations/accept')
      .send({ token: fresh.body.inviteToken, password: PASSWORD, name: 'Pessoa Nova' });
    expect(created.status).toBe(200);
    const createdLogin = await request(server)
      .post('/auth/login')
      .send({ email: 'fresh-person@test.dev', password: PASSWORD });
    expect(createdLogin.status).toBe(200);

    const expired = await invite('expired-person@test.dev');
    await admin.tenantInvitation.updateMany({
      where: { email: 'expired-person@test.dev' },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const rejected = await request(server)
      .post('/auth/invitations/accept')
      .send({ token: expired.body.inviteToken, password: PASSWORD });
    const unknown = await request(server)
      .post('/auth/invitations/accept')
      .send({ token: 'not-a-real-invitation-token-value', password: PASSWORD });
    expect(rejected.status).toBe(400);
    expect(unknown.status).toBe(400);
    expect(rejected.body.message).toBe(unknown.body.message);
  });

  it('does not attach an existing account without that password or a matching session', async () => {
    const data = await fixture();
    const owner = await login(data.owner.email);
    const invited = await request(server)
      .post('/members/invite')
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ email: data.outsider.email, name: 'Outsider' });
    expect(invited.status).toBe(201);

    const silent = await request(server)
      .post('/auth/invitations/accept')
      .send({ token: invited.body.inviteToken });
    const wrong = await request(server)
      .post('/auth/invitations/accept')
      .send({ token: invited.body.inviteToken, currentPassword: 'not-the-password' });
    expect(silent.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(
      await admin.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId: data.acme.id, userId: data.outsider.id } },
      }),
    ).toBeNull();

    const outsider = await login(data.outsider.email);
    const accepted = await request(server)
      .post('/auth/invitations/accept')
      .set('Cookie', outsider.cookie)
      .set('X-CSRF-Token', outsider.csrf)
      .send({ token: invited.body.inviteToken });
    expect(accepted.status).toBe(200);
    expect(
      await admin.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId: data.acme.id, userId: data.outsider.id } },
      }),
    ).toMatchObject({ role: 'MEMBER' });
  });

  it('omits inviteToken in production and when the dev flag is not true', async () => {
    const data = await fixture();
    const owner = await login(data.owner.email);
    const previousNode = process.env.NODE_ENV;
    const previousFlag = process.env.EXPOSE_INVITE_TOKEN_FOR_DEV;
    const invite = (email: string) =>
      request(server)
        .post('/members/invite')
        .set('Cookie', owner.cookie)
        .set('X-CSRF-Token', owner.csrf)
        .send({ email, name: 'Pessoa' });
    try {
      process.env.EXPOSE_INVITE_TOKEN_FOR_DEV = 'false';
      const off = await invite('flag-off@test.dev');
      expect(off.status).toBe(201);
      expect(off.body).not.toHaveProperty('inviteToken');

      process.env.NODE_ENV = 'production';
      process.env.EXPOSE_INVITE_TOKEN_FOR_DEV = 'true';
      const production = await invite('flag-prod@test.dev');
      expect(production.status).toBe(201);
      expect(production.body).not.toHaveProperty('inviteToken');
      expect(Object.keys(off.body).sort()).toEqual(Object.keys(production.body).sort());
    } finally {
      process.env.NODE_ENV = previousNode;
      if (previousFlag === undefined) delete process.env.EXPOSE_INVITE_TOKEN_FOR_DEV;
      else process.env.EXPOSE_INVITE_TOKEN_FOR_DEV = previousFlag;
    }
  });

  it('accepts one concurrent replay of the same invite token', async () => {
    const data = await fixture();
    const owner = await login(data.owner.email);
    const email = 'race-person@test.dev';
    const invited = await request(server)
      .post('/members/invite')
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ email, name: 'Race' });
    expect(invited.status).toBe(201);
    const accept = () =>
      request(server)
        .post('/auth/invitations/accept')
        .send({ token: invited.body.inviteToken, password: PASSWORD });
    const [first, second] = await Promise.all([accept(), accept()]);
    expect([first.status, second.status].sort()).toEqual([200, 400]);
    expect(await admin.user.count({ where: { email } })).toBe(1);
    const user = await admin.user.findUnique({ where: { email } });
    expect(
      await admin.tenantMembership.count({
        where: { tenantId: data.acme.id, userId: user!.id },
      }),
    ).toBe(1);
  });

  it('rate limits invitation preview and accept', async () => {
    const data = await fixture();
    const owner = await login(data.owner.email);
    const invited = await request(server)
      .post('/members/invite')
      .set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.csrf)
      .send({ email: 'limited@test.dev', name: 'Limited' });
    inviteLimiter.configure(2, 60_000);
    inviteLimiter.reset();
    const token = invited.body.inviteToken as string;
    expect((await request(server).get(`/auth/invitations/${token}`)).status).toBe(200);
    expect((await request(server).post('/auth/invitations/accept').send({ token })).status).toBe(400);
    const blocked = await request(server).get(`/auth/invitations/${token}`);
    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeTruthy();
  });

  it('rejects login and an existing session after the user is deactivated', async () => {
    const data = await fixture();
    const session = await login(data.viewer.email);
    await admin.user.update({ where: { id: data.viewer.id }, data: { isActive: false } });
    const current = await request(server).get('/auth/me').set('Cookie', session.cookie);
    expect(current.status).toBe(401);
    const again = await request(server)
      .post('/auth/login')
      .send({ email: data.viewer.email, password: PASSWORD });
    const missing = await request(server)
      .post('/auth/login')
      .send({ email: 'nobody@test.dev', password: PASSWORD });
    expect(again.status).toBe(401);
    expect(again.body.message).toBe('E-mail ou senha inválidos');
    expect(again.body.message).toBe(missing.body.message);
  });

  it('keeps one owner when two owners demote each other concurrently', async () => {
    const data = await fixture();
    const second = await admin.user.create({
      data: {
        email: 'owner2@test.dev',
        name: 'Owner Two',
        passwordHash: data.owner.passwordHash,
      },
    });
    await admin.tenantMembership.create({
      data: { userId: second.id, tenantId: data.acme.id, role: 'OWNER' },
    });
    const members = app.get(MembersService);
    const results = await Promise.allSettled([
      members.updateRole(data.acme.id, data.owner.id, 'OWNER', second.id, 'ADMIN'),
      members.updateRole(data.acme.id, second.id, 'OWNER', data.owner.id, 'ADMIN'),
    ]);
    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.status === 'rejected' && rejected[0].reason).toBeInstanceOf(BadRequestException);
    const owners = await admin.tenantMembership.count({
      where: { tenantId: data.acme.id, role: 'OWNER' },
    });
    expect(owners).toBe(1);
  });

  it('reports SSO status without starting an identity-provider flow', async () => {
    const data = await fixture();
    await admin.ssoConnection.create({
      data: { domain: 'acme.test', provider: 'OIDC', enabled: false, tenantId: data.acme.id, configEncrypted: 'enc:test' },
    });
    const known = await request(server).get('/auth/sso/status').query({ domain: 'acme.test' });
    const unknown = await request(server).get('/auth/sso/status').query({ domain: 'missing.test' });
    expect(known.body).toEqual({ domain: 'acme.test', enabled: false, provider: 'OIDC' });
    expect(unknown.body).toEqual({ domain: 'missing.test', enabled: false, provider: null });
  });
});
