import { describe, expect, it, jest } from '@jest/globals';
import { createAuthRateLimiters } from '../../src/middlewares/rateLimitMiddleware.js';

describe('rateLimitMiddleware', () => {
	it('enforces rate limit via native MemoryStore', async () => {
		const { registerIpLimiter } = createAuthRateLimiters();
		let lastStatus = 200;

		for (let i = 0; i < 11; i += 1) {
			const req = {
				ip: '10.0.0.99',
				method: 'POST',
				path: '/api/auth/register',
				headers: {},
				app: { get: () => false },
			} as any;
			const res = {
				statusCode: 200,
				status(code: number) {
					this.statusCode = code;
					lastStatus = code;
					return this;
				},
				json: jest.fn<(...args: any[]) => any>(),
				setHeader: jest.fn<(...args: any[]) => any>(),
				getHeader: jest.fn<(...args: any[]) => any>(),
			} as any;
			await new Promise<void>((resolve) => {
				res.json = jest.fn<(...args: any[]) => any>(() => {
					resolve();
					return res;
				});
				registerIpLimiter(req, res, () => {
					lastStatus = 200;
					resolve();
				});
			});
		}

		expect(lastStatus).toBe(429);
	});
});
