import { QUEUE_NAMES, TENANT_SCOPED_TABLES } from './constants';
import {
  ciIngestionJobSchema,
  createProjectSchema,
  evidenceRedactionJobSchema,
  queueNameSchema,
  tenantRoleSchema,
  testResultStatusSchema,
} from './schemas';

const tenantId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

describe('shared schemas', () => {
  it('accepts tenant roles and rejects unknown roles', () => {
    expect(tenantRoleSchema.parse('OWNER')).toBe('OWNER');
    expect(tenantRoleSchema.safeParse('SUPER').success).toBe(false);
  });

  it('accepts the result status vocabulary', () => {
    expect(testResultStatusSchema.parse('FLAKY')).toBe('FLAKY');
    expect(testResultStatusSchema.safeParse('ERROR').success).toBe(false);
  });

  it('validates project input', () => {
    expect(createProjectSchema.parse({ code: ' WEB ', name: ' Checkout ' })).toEqual({
      code: 'WEB',
      name: 'Checkout',
    });
    expect(createProjectSchema.safeParse({ code: '', name: 'Checkout' }).success).toBe(false);
  });

  it('validates worker job payloads and queue names', () => {
    const ingestion = {
      tenantId,
      projectId: 'a1000000-0000-4000-8000-000000000001',
      ciIngestionId: 'a1000000-0000-4000-8000-000000000002',
    };
    expect(ciIngestionJobSchema.parse(ingestion)).toEqual(ingestion);
    expect(
      evidenceRedactionJobSchema.safeParse({ ...ingestion, evidenceArtifactId: 'nope' }).success,
    ).toBe(false);
    expect(queueNameSchema.parse(QUEUE_NAMES.ciIngestion)).toBe('ci-ingestion');
    expect(queueNameSchema.parse(QUEUE_NAMES.evidenceRedaction)).toBe('evidence-redaction');
  });

  it('lists every tenant-scoped table that must carry fail-closed RLS', () => {
    expect(TENANT_SCOPED_TABLES).toHaveLength(19);
    expect(TENANT_SCOPED_TABLES).toContain('tenant_invitations');
    expect(TENANT_SCOPED_TABLES).toContain('audit_logs');
    expect(TENANT_SCOPED_TABLES).toContain('test_case_versions');
    expect(TENANT_SCOPED_TABLES).not.toContain('users');
    expect(TENANT_SCOPED_TABLES).not.toContain('tenants');
  });
});
