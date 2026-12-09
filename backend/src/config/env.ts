import 'dotenv/config';
import { z } from 'zod';

const booleanFromEnv = z.preprocess((value) => {
	if (typeof value !== 'string') return value;
	const normalized = value.trim().toLowerCase();
	if (normalized === '') return undefined;
	if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
	if (['false', '0', 'no', 'off'].includes(normalized)) return false;
	return value;
}, z.boolean());

export const envSchema = z.object({
	DATABASE_URL: z.string().min(1),
	PORT: z.coerce.number().int().min(1).max(65535).default(3000),
	NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
	USE_REDIS: booleanFromEnv.default(true),
	REDIS_URL: z.string().default('redis://localhost:6379'),
	SESSION_EXPIRES_DAYS: z.coerce.number().int().min(1).max(90).default(7),
	TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(1),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: NodeJS.ProcessEnv): Env {
	return envSchema.parse(source);
}

export const env = parseEnv(process.env);
