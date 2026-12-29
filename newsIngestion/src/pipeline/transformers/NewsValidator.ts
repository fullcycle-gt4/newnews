import { z } from 'zod';
import type { NormalizedNews } from '../extractors/NewsExtractor.js';

export const newsValidationSchema = z.object({
	title: z.string().min(1).max(255),
	description: z.string().min(1).max(1000),
	url: z.url().max(2048),
	author: z.string().min(1).max(120),
	image_url: z.url().max(2048),
	language: z.string().min(1).max(10),
	category: z.string().min(1).max(120),
	published_at: z.date(),
	source: z.string().min(1).max(120),
});

export class NewsValidator {
	validate(data: NormalizedNews): NormalizedNews | null {
		const result = newsValidationSchema.safeParse(data);
		if (!result.success) {
			console.error('Zod validation failed:', result.error.format());
			return null;
		}
		return result.data;
	}
}
