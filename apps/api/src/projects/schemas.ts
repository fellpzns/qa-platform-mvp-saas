import { SPRINT_STATUSES } from '@qa/shared';
import { z } from 'zod';

export const updateProjectSchema = z
  .object({
    name: z.string().trim().min(1, 'Informe o nome').max(120).optional(),
    description: z.string().max(2000).nullable().optional(),
  })
  .refine((value) => value.name !== undefined || value.description !== undefined, {
    message: 'Informe nome ou descrição',
  });

export const listProjectsQuerySchema = z.object({
  includeArchived: z.enum(['true', 'false']).optional(),
});

function isHttpUrlWithoutCredentials(value: string): boolean {
  if (!value.startsWith('http://') && !value.startsWith('https://')) return false;
  try {
    const url = new URL(value);
    return url.username === '' && url.password === '';
  } catch {
    return false;
  }
}

const httpUrl = z
  .string()
  .trim()
  .url('Informe uma URL http(s)')
  .max(2000)
  .refine(isHttpUrlWithoutCredentials, {
    message: 'Informe uma URL http(s) sem credenciais',
  });

const optionalHttpUrl = z
  .union([httpUrl, z.null(), z.literal('').transform(() => null)])
  .optional();

export const environmentSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(48)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'O identificador deve estar em kebab-case');

export const createEnvironmentSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome').max(120),
  slug: environmentSlugSchema,
  baseUrl: optionalHttpUrl,
  isDefault: z.boolean().optional(),
});

export const updateEnvironmentSchema = z
  .object({
    name: z.string().trim().min(1, 'Informe o nome').max(120).optional(),
    baseUrl: optionalHttpUrl,
    isDefault: z.boolean().optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.name !== undefined || value.baseUrl !== undefined || value.isDefault !== undefined,
    { message: 'Nada para atualizar' },
  );

function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD')
  .refine(isCalendarDate, 'Informe uma data de calendário válida');

export const createSprintSchema = z
  .object({
    name: z.string().trim().min(1, 'Informe o nome').max(160),
    goal: z.string().trim().max(5000).nullable().optional(),
    startDate: dateOnly,
    endDate: dateOnly,
    status: z.enum(SPRINT_STATUSES).optional(),
    externalId: z.string().trim().min(1).max(120).nullable().optional(),
  })
  .refine((value) => value.endDate >= value.startDate, {
    message: 'A data final deve ser igual ou posterior à inicial',
    path: ['endDate'],
  });

export const updateSprintSchema = z
  .object({
    name: z.string().trim().min(1, 'Informe o nome').max(160).optional(),
    goal: z.string().trim().max(5000).nullable().optional(),
    startDate: dateOnly.optional(),
    endDate: dateOnly.optional(),
    status: z.enum(SPRINT_STATUSES).optional(),
    externalId: z.string().trim().min(1).max(120).nullable().optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Nada para atualizar',
  });

export const createSuiteSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome').max(160),
  description: z.string().trim().max(5000).optional(),
  parentId: z.string().uuid().nullable().optional(),
});

export const updateSuiteSchema = z
  .object({
    name: z.string().trim().min(1, 'Informe o nome').max(160).optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    parentId: z.string().uuid().nullable().optional(),
    position: z.number().int().min(0).max(100_000).optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Nada para atualizar',
  });

export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type ListProjectsQuery = z.infer<typeof listProjectsQuerySchema>;
export type CreateEnvironmentInput = z.infer<typeof createEnvironmentSchema>;
export type UpdateEnvironmentInput = z.infer<typeof updateEnvironmentSchema>;
export type CreateSprintInput = z.infer<typeof createSprintSchema>;
export type UpdateSprintInput = z.infer<typeof updateSprintSchema>;
export type CreateSuiteInput = z.infer<typeof createSuiteSchema>;
export type UpdateSuiteInput = z.infer<typeof updateSuiteSchema>;
