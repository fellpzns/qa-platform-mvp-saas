import { z } from 'zod';
import {
  AUTOMATION_STATUSES,
  CI_INGESTION_STATUSES,
  EXTERNAL_ENTITY_TYPES,
  EXTERNAL_PROVIDERS,
  PRIORITIES,
  PROJECT_ROLES,
  QUEUE_NAMES,
  SEVERITIES,
  SSO_PROVIDERS,
  TENANT_ROLES,
  TEST_RESULT_STATUSES,
  TEST_RUN_SOURCES,
  TEST_RUN_STATUSES,
} from './constants';

export const tenantIdSchema = z.string().uuid();

export const tenantRoleSchema = z.enum(TENANT_ROLES);
export const projectRoleSchema = z.enum(PROJECT_ROLES);
export const ssoProviderSchema = z.enum(SSO_PROVIDERS);
export const prioritySchema = z.enum(PRIORITIES);
export const severitySchema = z.enum(SEVERITIES);
export const automationStatusSchema = z.enum(AUTOMATION_STATUSES);
export const testRunSourceSchema = z.enum(TEST_RUN_SOURCES);
export const testRunStatusSchema = z.enum(TEST_RUN_STATUSES);
export const testResultStatusSchema = z.enum(TEST_RESULT_STATUSES);
export const ciIngestionStatusSchema = z.enum(CI_INGESTION_STATUSES);
export const externalEntityTypeSchema = z.enum(EXTERNAL_ENTITY_TYPES);
export const externalProviderSchema = z.enum(EXTERNAL_PROVIDERS);

export const projectCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{2,10}$/, 'O código deve ter de 2 a 10 caracteres alfanuméricos');

export const createProjectSchema = z.object({
  code: projectCodeSchema,
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).optional(),
});

export const ciIngestionJobSchema = z.object({
  tenantId: tenantIdSchema,
  projectId: z.string().uuid(),
  ciIngestionId: z.string().uuid(),
});

export const evidenceRedactionJobSchema = z.object({
  tenantId: tenantIdSchema,
  projectId: z.string().uuid(),
  evidenceArtifactId: z.string().uuid(),
});

export const queueNameSchema = z.enum([QUEUE_NAMES.ciIngestion, QUEUE_NAMES.evidenceRedaction]);

export type TenantRole = z.infer<typeof tenantRoleSchema>;
export type ProjectRole = z.infer<typeof projectRoleSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type CiIngestionJob = z.infer<typeof ciIngestionJobSchema>;
export type EvidenceRedactionJob = z.infer<typeof evidenceRedactionJobSchema>;
export type QueueName = z.infer<typeof queueNameSchema>;
