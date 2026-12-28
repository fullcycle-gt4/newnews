import 'dotenv/config';
import { z } from 'zod';

const booleanEnv = (defaultValue: boolean) =>
	z
		.preprocess((value) => {
			if (typeof value !== 'string') return value;
			return !['false', '0', 'no', 'off'].includes(value.trim().toLowerCase());
		}, z.boolean())
		.default(defaultValue);

const envSchema = z.object({
	DATABASE_URL: z.string().min(1),
	PORT: z.coerce.number().int().min(1).max(65535).default(10000),
	USE_REDIS: booleanEnv(true),
	REDIS_URL: z.string().default('redis://localhost:6379'),
	CURRENTS_API_KEY: z.string().optional(),
	ENABLE_CURRENTS_API: booleanEnv(true),
	ENABLE_RSS_SOURCES: booleanEnv(true),
	RSS_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(8000),
	RSS_CONCURRENCY: z.coerce.number().int().min(1).max(10).default(3),
});

export const env = envSchema.parse(process.env);
