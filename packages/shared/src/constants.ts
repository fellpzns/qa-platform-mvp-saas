export const TENANT_ROLES = ['OWNER', 'ADMIN', 'MEMBER'] as const;
export const PROJECT_ROLES = ['QA_LEAD', 'QA', 'VIEWER'] as const;
export const SSO_PROVIDERS = ['OIDC', 'SAML'] as const;
export const SPRINT_STATUSES = ['PLANNED', 'ACTIVE', 'CLOSED'] as const;
export const PRIORITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const;
export const SEVERITIES = ['BLOCKER', 'CRITICAL', 'MAJOR', 'NORMAL', 'MINOR', 'TRIVIAL'] as const;
export const AUTOMATION_STATUSES = ['MANUAL', 'AUTOMATED', 'TO_BE_AUTOMATED'] as const;
export const TEST_RUN_SOURCES = ['MANUAL', 'CI', 'HYBRID'] as const;
export const TEST_RUN_STATUSES = ['OPEN', 'IN_PROGRESS', 'COMPLETED', 'ABORTED'] as const;
export const TEST_RESULT_STATUSES = [
  'PASSED',
  'FAILED',
  'BLOCKED',
  'SKIPPED',
  'FLAKY',
  'UNTESTED',
] as const;
export const CI_INGESTION_STATUSES = ['RECEIVED', 'PROCESSING', 'COMPLETED', 'FAILED'] as const;
export const QUARANTINE_RESULT_STATUSES = ['PASSED', 'FAILED', 'SKIPPED'] as const;
export const RESOLUTION_STATUSES = ['PENDING', 'LINKED', 'CREATED_CASE', 'IGNORED'] as const;
export const EVIDENCE_KINDS = ['SCREENSHOT', 'VIDEO', 'TRACE', 'HAR', 'LOG', 'ATTACHMENT'] as const;
export const EVIDENCE_STATUSES = [
  'PENDING_UPLOAD',
  'PROCESSING',
  'CLEAN',
  'FAILED',
  'EXPIRED',
] as const;
export const EXTERNAL_ENTITY_TYPES = ['TEST_CASE', 'TEST_RUN', 'TEST_RESULT', 'DEFECT'] as const;
export const EXTERNAL_PROVIDERS = ['JIRA', 'GITHUB', 'LINEAR', 'OTHER'] as const;

export const DEFAULT_EVIDENCE_RETENTION_DAYS = 90;

export const QUEUE_NAMES = {
  ciIngestion: 'ci-ingestion',
  evidenceRedaction: 'evidence-redaction',
} as const;

export const TENANT_SCOPED_TABLES = [
  'tenant_memberships',
  'tenant_invitations',
  'sso_connections',
  'api_tokens',
  'projects',
  'project_memberships',
  'environments',
  'sprints',
  'suites',
  'test_cases',
  'test_case_versions',
  'test_runs',
  'test_run_cases',
  'test_results',
  'ci_ingestions',
  'quarantine_items',
  'evidence_artifacts',
  'external_links',
  'audit_logs',
] as const;

export const GLOBAL_TABLES = ['users', 'tenants', 'sessions'] as const;

export const IMMUTABLE_TABLES = ['audit_logs', 'test_case_versions'] as const;
