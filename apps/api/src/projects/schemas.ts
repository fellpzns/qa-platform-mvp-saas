import { z } from 'zod';

export const updateProjectSchema = z
  .object({
    name: z.string().trim().min(1, 'Informe o nome').max(120).optional(),
    description: z.string().max(2000).optional(),
  })
  .refine((value) => value.name !== undefined || value.description !== undefined, {
    message: 'Informe nome ou descrição',
  });

export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
