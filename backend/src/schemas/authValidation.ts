import { z } from 'zod';

export const registerSchema = z.object({
	name: z.string().trim().min(2, 'Nome deve ter pelo menos 2 caracteres').max(100),
	email: z.string().trim().toLowerCase().email('E-mail inválido'),
	password: z
		.string()
		.min(8, 'Senha deve ter pelo menos 8 caracteres')
		.max(128, 'Senha deve ter no máximo 128 caracteres'),
});

export const loginSchema = z.object({
	email: z.string().trim().toLowerCase().email('E-mail inválido'),
	password: z
		.string()
		.min(8, 'Senha deve ter pelo menos 8 caracteres')
		.max(128, 'Senha deve ter no máximo 128 caracteres'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
