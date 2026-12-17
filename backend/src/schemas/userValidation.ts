import { z } from 'zod';

export const profilePatchSchema = z
	.object({
		name: z.string().trim().min(2).max(100).optional(),
		email: z.string().trim().toLowerCase().email().optional(),
		avatar: z.string().url().nullable().optional(),
	})
	.refine((value) => Object.keys(value).length > 0, 'Informe ao menos um campo');

export const preferencesPatchSchema = z
	.object({
		emailNotifications: z.boolean().optional(),
		breakingNews: z.boolean().optional(),
		compactView: z.boolean().optional(),
		showReadArticles: z.boolean().optional(),
		theme: z.enum(['light', 'dark']).optional(),
		categoryIds: z.array(z.string().uuid()).optional(),
	})
	.refine((value) => Object.keys(value).length > 0, 'Informe ao menos um campo');

export const articleIdSchema = z.object({
	newsId: z.string().uuid(),
});

export type ProfilePatchInput = z.infer<typeof profilePatchSchema>;
export type PreferencesPatchInput = z.infer<typeof preferencesPatchSchema>;
