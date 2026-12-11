import { describe, expect, it } from '@jest/globals';
import { parseEnv } from '../../src/config/env.js';

describe('env config', () => {
	it('applies defaults for session expiration and trust proxy', () => {
		const parsed = parseEnv({
			DATABASE_URL: 'postgresql://x',
		});
		expect(parsed.SESSION_EXPIRES_DAYS).toBe(7);
		expect(parsed.TRUST_PROXY).toBe(1);
	});

	it('rejects invalid USE_REDIS and SESSION_EXPIRES_DAYS values', () => {
		expect(() =>
			parseEnv({
				DATABASE_URL: 'postgresql://x',
				USE_REDIS: 'flase',
			}),
		).toThrow();

		expect(() =>
			parseEnv({
				DATABASE_URL: 'postgresql://x',
				SESSION_EXPIRES_DAYS: '0',
			}),
		).toThrow();
	});
});
