import { z } from 'zod';

export const loginSchema = z.object({
  email: z
    .string({ message: 'Informe o e-mail' })
    .trim()
    .email('E-mail inválido')
    .transform((value) => value.toLowerCase()),
  password: z.string({ message: 'Informe a senha' }).min(1, 'Informe a senha'),
});

export const switchTenantSchema = z.object({
  tenantId: z.string().uuid('Organização inválida'),
});

export const ssoStatusSchema = z.object({
  domain: z
    .string()
    .trim()
    .min(1, 'Informe o domínio')
    .transform((value) => value.toLowerCase()),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type SwitchTenantInput = z.infer<typeof switchTenantSchema>;
