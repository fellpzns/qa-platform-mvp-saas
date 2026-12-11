import { z } from 'zod';

export const acceptInvitationSchema = z.object({
  token: z.string().min(20, 'Convite inválido ou expirado'),
  name: z.string().trim().min(1).max(120).optional(),
  password: z
    .string()
    .min(8, 'A senha precisa ter pelo menos 8 caracteres')
    .max(200)
    .optional(),
  currentPassword: z
    .string()
    .min(8, 'A senha precisa ter pelo menos 8 caracteres')
    .max(200)
    .optional(),
});

export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
