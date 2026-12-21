import { describe, expect, it, jest } from '@jest/globals';
import {
	createAuthMiddleware,
	createOptionalAuthMiddleware,
} from '../../src/middlewares/authMiddleware.js';
import { SessionService } from '../../src/services/auth/SessionService.js';

function createMockRes() {
	const res = {
		status: jest.fn<(...args: any[]) => any>(),
		json: jest.fn<(...args: any[]) => any>(),
		cookie: jest.fn<(...args: any[]) => any>(),
		clearCookie: jest.fn<(...args: any[]) => any>(),
	};
	res.status.mockReturnValue(res);
	return res;
}

describe('authMiddleware', () => {
	const DAY_MS = 24 * 60 * 60 * 1000;

	it('returns 401 when session cookie is missing', async () => {
		const prisma = { session: { findUnique: jest.fn(), update: jest.fn() } };
		const sessionService = new SessionService(prisma as never, { nodeEnv: 'test', sessionExpiresDays: 7 });
		const middleware = createAuthMiddleware(sessionService);

		const req = { cookies: {} } as any;
		const res = createMockRes();
		const next = jest.fn();

		await middleware(req, res as any, next);

		expect(res.status).toHaveBeenCalledWith(401);
		expect(res.json).toHaveBeenCalledWith({
			success: false,
			error: 'Não autenticado',
		});
		expect(res.clearCookie).not.toHaveBeenCalled();
		expect(next).not.toHaveBeenCalled();
	});

	it('clears stale cookie and returns 401 when session is invalid or expired', async () => {
		const prisma = {
			session: {
				findUnique: jest.fn<(...args: any[]) => any>().mockResolvedValue(null),
				update: jest.fn(),
			},
		};
		const sessionService = new SessionService(prisma as never, { nodeEnv: 'test', sessionExpiresDays: 7 });
		const middleware = createAuthMiddleware(sessionService);

		const req = { cookies: { session: 'stale-token' } } as any;
		const res = createMockRes();
		const next = jest.fn();

		await middleware(req, res as any, next);

		expect(res.clearCookie).toHaveBeenCalledWith('session', {
			httpOnly: true,
			sameSite: 'lax',
			secure: false,
			path: '/',
		});
		expect(res.status).toHaveBeenCalledWith(401);
		expect(next).not.toHaveBeenCalled();
	});

	it('attaches req.user without re-issuing cookie when session is fresh', async () => {
		const prisma = {
			session: {
				findUnique: jest.fn<(...args: any[]) => any>().mockResolvedValue({
					id: 'sess-1',
					expires_at: new Date(Date.now() + 5 * DAY_MS),
					user: {
						id: 'user-1',
						name: 'Vinicius',
						email: 'vini@example.com',
						avatar_url: 'https://img.example/a.png',
					},
				}),
				update: jest.fn(),
			},
		};
		const sessionService = new SessionService(prisma as never, { nodeEnv: 'test', sessionExpiresDays: 7 });
		const middleware = createAuthMiddleware(sessionService);

		const req = { cookies: { session: 'valid-token' } } as any;
		const res = createMockRes();
		const next = jest.fn();

		await middleware(req, res as any, next);

		expect(next).toHaveBeenCalledTimes(1);
		expect(res.cookie).not.toHaveBeenCalled();
		expect(req.user).toEqual({
			id: 'user-1',
			name: 'Vinicius',
			email: 'vini@example.com',
			avatar: 'https://img.example/a.png',
		});
	});

	it('re-issues session cookie when sliding window renews session', async () => {
		const prisma = {
			session: {
				findUnique: jest.fn<(...args: any[]) => any>().mockResolvedValue({
					id: 'sess-1',
					expires_at: new Date(Date.now() + 2 * DAY_MS),
					user: {
						id: 'user-1',
						name: 'Vinicius',
						email: 'vini@example.com',
						avatar_url: null,
					},
				}),
				update: jest.fn<(...args: any[]) => any>().mockResolvedValue({ id: 'sess-1' }),
			},
		};
		const sessionService = new SessionService(prisma as never, { nodeEnv: 'test', sessionExpiresDays: 7 });
		const middleware = createAuthMiddleware(sessionService);

		const req = { cookies: { session: 'aging-token' } } as any;
		const res = createMockRes();
		const next = jest.fn();

		await middleware(req, res as any, next);

		expect(next).toHaveBeenCalledTimes(1);
		expect(res.cookie).toHaveBeenCalledWith('session', 'aging-token', sessionService.getCookieOptions());
		expect(req.user).toEqual({
			id: 'user-1',
			name: 'Vinicius',
			email: 'vini@example.com',
			avatar: null,
		});
	});
});

describe('optionalAuthMiddleware', () => {
	const DAY_MS = 24 * 60 * 60 * 1000;

	it('calls next without req.user or 401 when session cookie is missing', async () => {
		const prisma = { session: { findUnique: jest.fn(), update: jest.fn() } };
		const sessionService = new SessionService(prisma as never, { nodeEnv: 'test', sessionExpiresDays: 7 });
		const middleware = createOptionalAuthMiddleware(sessionService);

		const req = { cookies: {} } as any;
		const res = createMockRes();
		const next = jest.fn();

		await middleware(req, res as any, next);

		expect(next).toHaveBeenCalledTimes(1);
		expect(next).toHaveBeenCalledWith();
		expect(req.user).toBeUndefined();
		expect(res.status).not.toHaveBeenCalled();
		expect(res.clearCookie).not.toHaveBeenCalled();
	});

	it('clears stale cookie and calls next without req.user when session is invalid or expired', async () => {
		const prisma = {
			session: {
				findUnique: jest.fn<(...args: any[]) => any>().mockResolvedValue(null),
				update: jest.fn(),
			},
		};
		const sessionService = new SessionService(prisma as never, { nodeEnv: 'test', sessionExpiresDays: 7 });
		const middleware = createOptionalAuthMiddleware(sessionService);

		const req = { cookies: { session: 'stale-token' } } as any;
		const res = createMockRes();
		const next = jest.fn();

		await middleware(req, res as any, next);

		expect(res.clearCookie).toHaveBeenCalledWith('session', sessionService.getClearCookieOptions());
		expect(res.status).not.toHaveBeenCalled();
		expect(req.user).toBeUndefined();
		expect(next).toHaveBeenCalledTimes(1);
	});

	it('attaches req.user and calls next when session is valid', async () => {
		const prisma = {
			session: {
				findUnique: jest.fn<(...args: any[]) => any>().mockResolvedValue({
					id: 'sess-1',
					expires_at: new Date(Date.now() + 5 * DAY_MS),
					user: {
						id: 'user-1',
						name: 'Vinicius',
						email: 'vini@example.com',
						avatar_url: null,
					},
				}),
				update: jest.fn(),
			},
		};
		const sessionService = new SessionService(prisma as never, { nodeEnv: 'test', sessionExpiresDays: 7 });
		const middleware = createOptionalAuthMiddleware(sessionService);

		const req = { cookies: { session: 'valid-token' } } as any;
		const res = createMockRes();
		const next = jest.fn();

		await middleware(req, res as any, next);

		expect(next).toHaveBeenCalledTimes(1);
		expect(res.cookie).not.toHaveBeenCalled();
		expect(req.user).toEqual({
			id: 'user-1',
			name: 'Vinicius',
			email: 'vini@example.com',
			avatar: null,
		});
	});

	it('re-issues cookie when sliding window renews session', async () => {
		const prisma = {
			session: {
				findUnique: jest.fn<(...args: any[]) => any>().mockResolvedValue({
					id: 'sess-1',
					expires_at: new Date(Date.now() + 2 * DAY_MS),
					user: {
						id: 'user-1',
						name: 'Vinicius',
						email: 'vini@example.com',
						avatar_url: null,
					},
				}),
				update: jest.fn<(...args: any[]) => any>().mockResolvedValue({ id: 'sess-1' }),
			},
		};
		const sessionService = new SessionService(prisma as never, { nodeEnv: 'test', sessionExpiresDays: 7 });
		const middleware = createOptionalAuthMiddleware(sessionService);

		const req = { cookies: { session: 'aging-token' } } as any;
		const res = createMockRes();
		const next = jest.fn();

		await middleware(req, res as any, next);

		expect(next).toHaveBeenCalledTimes(1);
		expect(res.cookie).toHaveBeenCalledWith('session', 'aging-token', sessionService.getCookieOptions());
		expect(req.user?.id).toBe('user-1');
	});

	it('forwards unexpected infrastructure errors to next(error)', async () => {
		const dbError = new Error('DB down');
		const prisma = {
			session: {
				findUnique: jest.fn<(...args: any[]) => any>().mockRejectedValue(dbError),
				update: jest.fn(),
			},
		};
		const sessionService = new SessionService(prisma as never, { nodeEnv: 'test', sessionExpiresDays: 7 });
		const middleware = createOptionalAuthMiddleware(sessionService);

		const req = { cookies: { session: 'valid-token' } } as any;
		const res = createMockRes();
		const next = jest.fn();

		await middleware(req, res as any, next);

		expect(next).toHaveBeenCalledWith(dbError);
		expect(res.status).not.toHaveBeenCalled();
	});
});
