import { createHash } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { withTenantContext } from '../src/prisma/tenant-context';

const id = {
  ada: '11111111-1111-4111-8111-111111111111',
  grace: '22222222-2222-4222-8222-222222222222',
  bob: '33333333-3333-4333-8333-333333333333',
  tenantA: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  tenantB: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  projectA: 'a1000000-0000-4000-8000-000000000001',
  projectB: 'b1000000-0000-4000-8000-000000000001',
  envA: 'a1000000-0000-4000-8000-000000000011',
  envB: 'b1000000-0000-4000-8000-000000000011',
  sprintA: 'a1000000-0000-4000-8000-000000000021',
  sprintB: 'b1000000-0000-4000-8000-000000000021',
  suiteA: 'a1000000-0000-4000-8000-000000000031',
  childSuiteA: 'a1000000-0000-4000-8000-000000000032',
  suiteB: 'b1000000-0000-4000-8000-000000000031',
  caseA: 'a1000000-0000-4000-8000-000000000041',
  caseB: 'b1000000-0000-4000-8000-000000000041',
  versionA1: 'a1000000-0000-4000-8000-000000000051',
  versionA2: 'a1000000-0000-4000-8000-000000000052',
  versionB1: 'b1000000-0000-4000-8000-000000000051',
  runA: 'a1000000-0000-4000-8000-000000000061',
  runB: 'b1000000-0000-4000-8000-000000000061',
  runCaseA: 'a1000000-0000-4000-8000-000000000071',
  runCaseB: 'b1000000-0000-4000-8000-000000000071',
  resultA: 'a1000000-0000-4000-8000-000000000081',
  resultB: 'b1000000-0000-4000-8000-000000000081',
  ingestionA: 'a1000000-0000-4000-8000-000000000091',
  ingestionB: 'b1000000-0000-4000-8000-000000000091',
  quarantineA: 'a1000000-0000-4000-8000-0000000000a1',
  quarantineB: 'b1000000-0000-4000-8000-0000000000a1',
  tokenA: 'a1000000-0000-4000-8000-0000000000b1',
  tokenB: 'b1000000-0000-4000-8000-0000000000b1',
} as const;

const DEMO_PASSWORD = 'Password123!';

async function passwordHash(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

const loginSteps = [
  { position: 1, action: 'Open the sign-in page', expected: 'The form is visible' },
  { position: 2, action: 'Submit valid credentials', expected: 'The home page loads' },
] as Prisma.InputJsonValue;

async function seedTenantA(prisma: PrismaClient): Promise<void> {
  await withTenantContext(prisma, id.tenantA, async (tx) => {
    await tx.tenantMembership.createMany({
      data: [
        { tenantId: id.tenantA, userId: id.ada, role: 'OWNER' },
        { tenantId: id.tenantA, userId: id.grace, role: 'MEMBER' },
      ],
    });
    await tx.ssoConnection.create({
      data: {
        tenantId: id.tenantA,
        provider: 'OIDC',
        domain: 'acme.test',
        configEncrypted: 'enc:oidc:acme',
        enabled: true,
      },
    });
    await tx.apiToken.create({
      data: {
        id: id.tokenA,
        tenantId: id.tenantA,
        userId: id.ada,
        name: 'Acme CI',
        tokenHash: sha256('qat_acme_seed_token'),
        tokenPrefix: 'qat_acme',
        scopes: ['ci:ingest', 'evidence:write'],
      },
    });
    await tx.project.create({
      data: {
        id: id.projectA,
        tenantId: id.tenantA,
        code: 'WEB',
        name: 'Checkout Web',
        description: 'Customer checkout for Tenant A',
      },
    });
    await tx.project.create({
      data: {
        tenantId: id.tenantA,
        code: 'API',
        name: 'API de pedidos',
        description: 'Serviço de pedidos da Acme',
      },
    });
    await tx.projectMembership.createMany({
      data: [
        { tenantId: id.tenantA, projectId: id.projectA, userId: id.ada, role: 'QA_LEAD' },
        { tenantId: id.tenantA, projectId: id.projectA, userId: id.grace, role: 'QA' },
      ],
    });
    await tx.environment.create({
      data: {
        id: id.envA,
        tenantId: id.tenantA,
        projectId: id.projectA,
        slug: 'staging',
        name: 'Staging',
        baseUrl: 'https://staging.acme.test',
        isDefault: true,
      },
    });
    await tx.sprint.create({
      data: {
        id: id.sprintA,
        tenantId: id.tenantA,
        projectId: id.projectA,
        name: 'Sprint 12',
        goal: 'Cover the payment regression',
        startDate: new Date('2026-12-01'),
        endDate: new Date('2026-12-14'),
        status: 'ACTIVE',
      },
    });
    await tx.suite.create({
      data: {
        id: id.suiteA,
        tenantId: id.tenantA,
        projectId: id.projectA,
        name: 'Checkout',
        description: 'Checkout scenarios',
        position: 0,
      },
    });
    await tx.suite.create({
      data: {
        id: id.childSuiteA,
        tenantId: id.tenantA,
        projectId: id.projectA,
        parentId: id.suiteA,
        name: 'Payment',
        description: 'Payment step',
        position: 1,
      },
    });
    await tx.testCase.create({
      data: {
        id: id.caseA,
        tenantId: id.tenantA,
        projectId: id.projectA,
        suiteId: id.childSuiteA,
        code: 'WEB-1',
        automationKey: 'checkout.payment.success',
      },
    });
    await tx.testCaseVersion.create({
      data: {
        id: id.versionA1,
        tenantId: id.tenantA,
        testCaseId: id.caseA,
        versionNumber: 1,
        title: 'Successful card payment',
        description: 'A shopper pays with a valid card.',
        preconditions: 'The cart has one item.',
        steps: loginSteps,
        expectedResult: 'The order is confirmed.',
        priority: 'HIGH',
        severity: 'MAJOR',
        automationStatus: 'AUTOMATED',
        tags: ['smoke', 'payment'],
        createdById: id.ada,
      },
    });
    await tx.testCaseVersion.create({
      data: {
        id: id.versionA2,
        tenantId: id.tenantA,
        testCaseId: id.caseA,
        versionNumber: 2,
        title: 'Successful card payment with 3DS',
        description: 'Version 2 adds a 3-D Secure challenge.',
        preconditions: 'The card requires 3DS.',
        steps: loginSteps,
        expectedResult: 'The order is confirmed after the challenge.',
        priority: 'CRITICAL',
        severity: 'CRITICAL',
        automationStatus: 'TO_BE_AUTOMATED',
        tags: ['smoke', 'payment', '3ds'],
        createdById: id.grace,
      },
    });
    await tx.testCase.update({
      where: { id: id.caseA },
      data: { currentVersionId: id.versionA2 },
    });
    await tx.testRun.create({
      data: {
        id: id.runA,
        tenantId: id.tenantA,
        projectId: id.projectA,
        sprintId: id.sprintA,
        environmentId: id.envA,
        title: 'Sprint 12 regression',
        description: 'Frozen against version 1 of WEB-1.',
        source: 'HYBRID',
        status: 'IN_PROGRESS',
        ciRunId: 'gha-1842',
        gitBranch: 'main',
        gitSha: 'abc123def456',
        startedAt: new Date('2026-12-11T15:00:00.000Z'),
        createdById: id.ada,
      },
    });
    await tx.testRunCase.create({
      data: {
        id: id.runCaseA,
        tenantId: id.tenantA,
        testRunId: id.runA,
        testCaseId: id.caseA,
        testCaseVersionId: id.versionA1,
        assigneeId: id.grace,
        position: 0,
      },
    });
    await tx.testResult.create({
      data: {
        id: id.resultA,
        tenantId: id.tenantA,
        testRunId: id.runA,
        testRunCaseId: id.runCaseA,
        attempt: 1,
        isLatest: true,
        status: 'PASSED',
        durationMs: 1840,
        comment: 'Paid with the test card.',
        executedById: id.grace,
        executedAt: new Date('2026-12-11T15:04:00.000Z'),
      },
    });
    await tx.ciIngestion.create({
      data: {
        id: id.ingestionA,
        tenantId: id.tenantA,
        projectId: id.projectA,
        testRunId: id.runA,
        idempotencyKey: 'gha-1842-attempt-1-shard-0',
        ciRunId: 'gha-1842',
        ciAttempt: 1,
        shardIndex: 0,
        shardTotal: 2,
        status: 'COMPLETED',
        payloadSha256: sha256('acme-payload'),
        totalTests: 12,
        quarantinedCount: 1,
        processedAt: new Date('2026-12-11T15:05:00.000Z'),
      },
    });
    await tx.quarantineItem.create({
      data: {
        id: id.quarantineA,
        tenantId: id.tenantA,
        projectId: id.projectA,
        testRunId: id.runA,
        ciIngestionId: id.ingestionA,
        automationKey: 'checkout.giftcard.unknown',
        title: 'Gift card balance is applied',
        suitePath: 'checkout/payment',
        status: 'FAILED',
        durationMs: 320,
        errorMessage: 'No repository case matches this automation key.',
        resolutionStatus: 'PENDING',
      },
    });
    await tx.evidenceArtifact.create({
      data: {
        tenantId: id.tenantA,
        projectId: id.projectA,
        testResultId: id.resultA,
        kind: 'SCREENSHOT',
        status: 'CLEAN',
        stagingKey: 'staging/acme/web-1.png',
        finalKey: 'evidence/acme/web-1.png',
        originalFilename: 'confirmation.png',
        mimeType: 'image/png',
        sizeBytes: BigInt(4096),
        sha256: sha256('acme-screenshot'),
        redactionSummary: { regions: 1, fields: ['card-number'] } as Prisma.InputJsonValue,
        expiresAt: new Date('2027-03-11T15:04:00.000Z'),
        processedAt: new Date('2026-12-11T15:06:00.000Z'),
      },
    });
    await tx.externalLink.create({
      data: {
        tenantId: id.tenantA,
        projectId: id.projectA,
        entityType: 'TEST_CASE',
        entityId: id.caseA,
        provider: 'JIRA',
        externalKey: 'ACME-100',
        externalUrl: 'https://jira.acme.test/browse/ACME-100',
        title: 'Checkout payment story',
        metadata: { project: 'ACME' } as Prisma.InputJsonValue,
      },
    });
    await tx.auditLog.create({
      data: {
        tenantId: id.tenantA,
        actorUserId: id.ada,
        actorTokenId: id.tokenA,
        action: 'test_case.version_created',
        resourceType: 'test_case_version',
        resourceId: id.versionA2,
        ipAddress: '203.0.113.10',
        userAgent: 'seed/1.0',
        payload: { versionNumber: 2, frozenRunVersion: 1 } as Prisma.InputJsonValue,
      },
    });
  });
}

async function seedTenantB(prisma: PrismaClient): Promise<void> {
  await withTenantContext(prisma, id.tenantB, async (tx) => {
    await tx.tenantMembership.create({
      data: { tenantId: id.tenantB, userId: id.bob, role: 'OWNER' },
    });
    await tx.ssoConnection.create({
      data: {
        tenantId: id.tenantB,
        provider: 'SAML',
        domain: 'globex.test',
        configEncrypted: 'enc:saml:globex',
        enabled: true,
      },
    });
    await tx.apiToken.create({
      data: {
        id: id.tokenB,
        tenantId: id.tenantB,
        userId: id.bob,
        name: 'Globex CI',
        tokenHash: sha256('qat_globex_seed_token'),
        tokenPrefix: 'qat_glob',
        scopes: ['ci:ingest'],
      },
    });
    await tx.project.create({
      data: {
        id: id.projectB,
        tenantId: id.tenantB,
        code: 'BILL',
        name: 'Billing API',
        description: 'Invoice API for Tenant B',
      },
    });
    await tx.projectMembership.create({
      data: { tenantId: id.tenantB, projectId: id.projectB, userId: id.bob, role: 'QA_LEAD' },
    });
    await tx.environment.create({
      data: {
        id: id.envB,
        tenantId: id.tenantB,
        projectId: id.projectB,
        slug: 'production',
        name: 'Production',
        baseUrl: 'https://billing.globex.test',
        isDefault: true,
      },
    });
    await tx.sprint.create({
      data: {
        id: id.sprintB,
        tenantId: id.tenantB,
        projectId: id.projectB,
        name: 'Sprint 3',
        goal: 'Invoice totals',
        startDate: new Date('2026-12-01'),
        endDate: new Date('2026-12-21'),
        status: 'PLANNED',
      },
    });
    await tx.suite.create({
      data: {
        id: id.suiteB,
        tenantId: id.tenantB,
        projectId: id.projectB,
        name: 'Invoices',
        position: 0,
      },
    });
    await tx.testCase.create({
      data: {
        id: id.caseB,
        tenantId: id.tenantB,
        projectId: id.projectB,
        suiteId: id.suiteB,
        code: 'BILL-1',
        automationKey: 'billing.invoice.total',
      },
    });
    await tx.testCaseVersion.create({
      data: {
        id: id.versionB1,
        tenantId: id.tenantB,
        testCaseId: id.caseB,
        versionNumber: 1,
        title: 'Invoice total includes tax',
        steps: [{ position: 1, action: 'Create an invoice', expected: 'Tax is applied' }],
        expectedResult: 'The total equals subtotal plus tax.',
        priority: 'MEDIUM',
        severity: 'NORMAL',
        automationStatus: 'MANUAL',
        tags: ['billing'],
        createdById: id.bob,
      },
    });
    await tx.testCase.update({
      where: { id: id.caseB },
      data: { currentVersionId: id.versionB1 },
    });
    await tx.testRun.create({
      data: {
        id: id.runB,
        tenantId: id.tenantB,
        projectId: id.projectB,
        sprintId: id.sprintB,
        environmentId: id.envB,
        title: 'Billing smoke',
        source: 'MANUAL',
        status: 'COMPLETED',
        startedAt: new Date('2026-12-10T09:00:00.000Z'),
        completedAt: new Date('2026-12-10T09:20:00.000Z'),
        createdById: id.bob,
      },
    });
    await tx.testRunCase.create({
      data: {
        id: id.runCaseB,
        tenantId: id.tenantB,
        testRunId: id.runB,
        testCaseId: id.caseB,
        testCaseVersionId: id.versionB1,
        position: 0,
      },
    });
    await tx.testResult.create({
      data: {
        id: id.resultB,
        tenantId: id.tenantB,
        testRunId: id.runB,
        testRunCaseId: id.runCaseB,
        status: 'FAILED',
        durationMs: 800,
        errorMessage: 'Tax line was omitted.',
        executedById: id.bob,
        executedAt: new Date('2026-12-10T09:15:00.000Z'),
      },
    });
    await tx.ciIngestion.create({
      data: {
        id: id.ingestionB,
        tenantId: id.tenantB,
        projectId: id.projectB,
        idempotencyKey: 'manual-import-1',
        ciRunId: 'local-1',
        status: 'FAILED',
        payloadSha256: sha256('globex-payload'),
        totalTests: 1,
        quarantinedCount: 1,
        errorMessage: 'One result could not be linked.',
      },
    });
    await tx.quarantineItem.create({
      data: {
        id: id.quarantineB,
        tenantId: id.tenantB,
        projectId: id.projectB,
        testRunId: id.runB,
        ciIngestionId: id.ingestionB,
        automationKey: 'billing.invoice.unknown',
        title: 'Unknown invoice spec',
        status: 'FAILED',
        resolutionStatus: 'PENDING',
      },
    });
    await tx.auditLog.create({
      data: {
        tenantId: id.tenantB,
        actorUserId: id.bob,
        action: 'test_run.completed',
        resourceType: 'test_run',
        resourceId: id.runB,
        ipAddress: '198.51.100.20',
        userAgent: 'seed/1.0',
        payload: { status: 'COMPLETED' },
      },
    });
  });
}

async function seedDemoAccounts(prisma: PrismaClient, hash: string): Promise<void> {
  const alice = await prisma.user.create({
    data: { email: 'alice@acme.test', name: 'Alice Moraes', passwordHash: hash },
  });
  const bob = await prisma.user.create({
    data: { email: 'bob@acme.test', name: 'Bob Lima', passwordHash: hash },
  });
  const carol = await prisma.user.create({
    data: { email: 'carol@globex.test', name: 'Carol Dias', passwordHash: hash },
  });
  await withTenantContext(prisma, id.tenantA, async (tx) => {
    await tx.tenantMembership.createMany({
      data: [
        { tenantId: id.tenantA, userId: alice.id, role: 'OWNER' },
        { tenantId: id.tenantA, userId: bob.id, role: 'MEMBER' },
      ],
    });
  });
  await withTenantContext(prisma, id.tenantB, async (tx) => {
    await tx.tenantMembership.createMany({
      data: [
        { tenantId: id.tenantB, userId: alice.id, role: 'ADMIN' },
        { tenantId: id.tenantB, userId: carol.id, role: 'OWNER' },
      ],
    });
  });
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    const existing = await prisma.tenant.findUnique({ where: { slug: 'acme' } });
    if (existing) {
      console.log('Seed already applied (tenant slug acme exists). Skipping.');
      return;
    }

    const hash = await passwordHash(DEMO_PASSWORD);
    await prisma.user.createMany({
      data: [
        { id: id.ada, email: 'ada@acme.test', name: 'Ada Owner', passwordHash: hash },
        { id: id.grace, email: 'grace@acme.test', name: 'Grace QA', passwordHash: hash },
        { id: id.bob, email: 'bob@globex.test', name: 'Bob Owner', passwordHash: hash },
      ],
    });
    await prisma.tenant.createMany({
      data: [
        { id: id.tenantA, slug: 'acme', name: 'Acme', plan: 'pro' },
        {
          id: id.tenantB,
          slug: 'globex',
          name: 'Globex',
          plan: 'free',
          evidenceRetentionDays: 30,
        },
      ],
    });

    await seedTenantA(prisma);
    await seedTenantB(prisma);
    await seedDemoAccounts(prisma, hash);
    console.log('Seeded Acme and Globex. Demo password for every user: Password123!');
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
