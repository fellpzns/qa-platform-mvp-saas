import { z } from 'zod';

export const inviteMemberSchema = z.object({
  email: z
    .string()
    .trim()
    .email('E-mail inválido')
    .transform((value) => value.toLowerCase()),
  name: z.string().trim().min(1).max(120).optional(),
  role: z.enum(['OWNER', 'ADMIN', 'MEMBER']).optional(),
  projects: z
    .array(
      z.object({
        projectId: z.string().uuid(),
        role: z.enum(['QA_LEAD', 'QA', 'VIEWER']),
      }),
    )
    .max(50)
    .optional(),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(['OWNER', 'ADMIN', 'MEMBER']),
});

export const assignProjectRoleSchema = z.object({
  role: z.enum(['QA_LEAD', 'QA', 'VIEWER']),
});

export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
export type AssignProjectRoleInput = z.infer<typeof assignProjectRoleSchema>;
