import { PrismaClient, ProjectRole, TenantRole } from '@prisma/client';
import * as argon2 from 'argon2';

/**
 * Demo password for every seeded user: Password123!
 * The seed is idempotent: running it again updates hashes and memberships.
 */
export const DEMO_PASSWORD = 'Password123!';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const passwordHash = await argon2.hash(DEMO_PASSWORD, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  const acme = await prisma.tenant.upsert({
    where: { slug: 'acme' },
    update: { name: 'Acme' },
    create: { name: 'Acme', slug: 'acme' },
  });
  const globex = await prisma.tenant.upsert({
    where: { slug: 'globex' },
    update: { name: 'Globex' },
    create: { name: 'Globex', slug: 'globex' },
  });

  const alice = await upsertUser('alice@acme.test', 'Alice Moraes', passwordHash);
  const bob = await upsertUser('bob@acme.test', 'Bob Lima', passwordHash);
  const carol = await upsertUser('carol@globex.test', 'Carol Dias', passwordHash);

  await upsertMembership(alice.id, acme.id, 'OWNER');
  await upsertMembership(alice.id, globex.id, 'ADMIN');
  await upsertMembership(bob.id, acme.id, 'MEMBER');
  await upsertMembership(carol.id, globex.id, 'OWNER');

  const web = await upsertProject(acme.id, 'WEB', 'Site institucional', 'Portal público da Acme');
  const api = await upsertProject(acme.id, 'API', 'API de pedidos', 'Serviço de pedidos da Acme');
  await upsertProject(globex.id, 'PAY', 'Pagamentos', 'Plataforma de pagamentos da Globex');

  await prisma.projectMembership.deleteMany({ where: { userId: bob.id, tenantId: acme.id } });
  await upsertProjectRole(alice.id, web.id, acme.id, 'QA_LEAD');
  await upsertProjectRole(alice.id, api.id, acme.id, 'QA');

  await prisma.ssoConnection.upsert({
    where: { domain: 'acme.test' },
    update: { provider: 'oidc', enabled: false, tenantId: acme.id },
    create: { domain: 'acme.test', provider: 'oidc', enabled: false, tenantId: acme.id },
  });
}

async function upsertUser(email: string, name: string, passwordHash: string) {
  return prisma.user.upsert({
    where: { email },
    update: { name, passwordHash },
    create: { email, name, passwordHash },
  });
}

async function upsertMembership(userId: string, tenantId: string, role: TenantRole) {
  return prisma.tenantMembership.upsert({
    where: { userId_tenantId: { userId, tenantId } },
    update: { role },
    create: { userId, tenantId, role },
  });
}

async function upsertProject(tenantId: string, code: string, name: string, description: string) {
  return prisma.project.upsert({
    where: { tenantId_code: { tenantId, code } },
    update: { name, description },
    create: { tenantId, code, name, description },
  });
}

async function upsertProjectRole(
  userId: string,
  projectId: string,
  tenantId: string,
  role: ProjectRole,
) {
  return prisma.projectMembership.upsert({
    where: { userId_projectId: { userId, projectId } },
    update: { role, tenantId },
    create: { userId, projectId, tenantId, role },
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
