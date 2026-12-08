import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
	DATABASE_URL: z.string().min(1),
	PORT: z.coerce.number().int().min(1).max(65535).default(3000),
	CORS_ORIGIN: z.string().default('*'),
	USE_REDIS: z
		.preprocess((value) => {
			if (typeof value !== 'string') return value;
			return !['false', '0', 'no', 'off'].includes(value.trim().toLowerCase());
		}, z.boolean())
		.default(true),
	REDIS_URL: z.string().default('redis://localhost:6379'),
});

export const env = envSchema.parse(process.env);
