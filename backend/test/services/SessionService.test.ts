import { jest, describe, expect, it, beforeEach } from '@jest/globals';
import { SessionService } from '../../src/services/auth/SessionService.js';

function createMockPrisma() {
	return {
		session: {
			create: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
			findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
			update: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
			deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
		},
	};
}

describe('SessionService', () => {
	const DAY_MS = 24 * 60 * 60 * 1000;
	let prisma: ReturnType<typeof createMockPrisma>;
	let service: SessionService;

	beforeEach(() => {
		prisma = createMockPrisma();
		service = new SessionService(prisma as never, {
			nodeEnv: 'test',
			sessionExpiresDays: 7,
		});
	});

	it('generates opaque base64url tokens and deterministic 64-char SHA-256 hex hashes', () => {
		const tokenA = service.generateToken();
		const tokenB = service.generateToken();

		expect(tokenA).not.toBe(tokenB);
		expect(tokenA.length).toBeGreaterThanOrEqual(40);
		const hash = service.hashToken(tokenA);
		expect(hash).toMatch(/^[a-f0-9]{64}$/);
		expect(service.hashToken(tokenA)).toBe(hash);
	});

	it('returns environment-specific cookie name and secure options', () => {
		expect(service.getCookieName()).toBe('session');
		expect(service.getCookieOptions()).toEqual({
			httpOnly: true,
			sameSite: 'lax',
			secure: false,
			path: '/',
			maxAge: 7 * DAY_MS,
		});

		const prodService = new SessionService(prisma as never, {
			nodeEnv: 'production',
			sessionExpiresDays: 7,
		});
		expect(prodService.getCookieName()).toBe('__Host-session');
		expect(prodService.getCookieOptions()).toEqual({
			httpOnly: true,
			sameSite: 'lax',
			secure: true,
			path: '/',
			maxAge: 7 * DAY_MS,
		});
	});

	it('createSession stores hashed token with 7-day expiration and returns raw token', async () => {
		prisma.session.create.mockResolvedValue({ id: 'sess-1' });
		const before = Date.now();

		const rawToken = await service.createSession('user-1');

		expect(typeof rawToken).toBe('string');
		expect(prisma.session.create).toHaveBeenCalledTimes(1);
		const createArg = prisma.session.create.mock.calls[0][0] as {
			data: { user_id: string; token_hash: string; expires_at: Date };
		};
		expect(createArg.data.user_id).toBe('user-1');
		expect(createArg.data.token_hash).toBe(service.hashToken(rawToken));
		expect(createArg.data.expires_at.getTime()).toBeGreaterThanOrEqual(before + 7 * DAY_MS - 1000);
	});

	it('validateAndRefresh returns null when session is missing or expired', async () => {
		prisma.session.findUnique.mockResolvedValueOnce(null);
		expect(await service.validateAndRefresh('missing')).toBeNull();

		prisma.session.findUnique.mockResolvedValueOnce({
			id: 'sess-expired',
			expires_at: new Date(Date.now() - 1000),
			user: { id: 'u1', name: 'Ana', email: 'ana@example.com', avatar_url: null },
		});
		expect(await service.validateAndRefresh('expired')).toBeNull();
		expect(prisma.session.update).not.toHaveBeenCalled();
	});

	it('validateAndRefresh does not renew when >= 3.5 days remain', async () => {
		prisma.session.findUnique.mockResolvedValue({
			id: 'sess-fresh',
			expires_at: new Date(Date.now() + 4 * DAY_MS),
			user: { id: 'u1', name: 'Ana', email: 'ana@example.com', avatar_url: 'https://img/a.png' },
		});

		const result = await service.validateAndRefresh('fresh-token');

		expect(result).toEqual({
			user: { id: 'u1', name: 'Ana', email: 'ana@example.com', avatar: 'https://img/a.png' },
			renewed: false,
		});
		expect(prisma.session.update).not.toHaveBeenCalled();
	});

	it('validateAndRefresh extends expires_at and sets renewed=true when < 3.5 days remain', async () => {
		prisma.session.findUnique.mockResolvedValue({
			id: 'sess-aging',
			expires_at: new Date(Date.now() + 3.4 * DAY_MS),
			user: { id: 'u1', name: 'Ana', email: 'ana@example.com', avatar_url: null },
		});
		prisma.session.update.mockResolvedValue({ id: 'sess-aging' });
		const before = Date.now();

		const result = await service.validateAndRefresh('aging-token');

		expect(result).toEqual({
			user: { id: 'u1', name: 'Ana', email: 'ana@example.com', avatar: null },
			renewed: true,
		});
		expect(prisma.session.update).toHaveBeenCalledTimes(1);
		const updateArg = prisma.session.update.mock.calls[0][0] as {
			where: { id: string };
			data: { expires_at: Date };
		};
		expect(updateArg.where).toEqual({ id: 'sess-aging' });
		expect(updateArg.data.expires_at.getTime()).toBeGreaterThanOrEqual(before + 7 * DAY_MS - 1000);
	});

	it('deleteSession is a no-op without token and deletes by hash when provided', async () => {
		await service.deleteSession(undefined);
		await service.deleteSession('');
		expect(prisma.session.deleteMany).not.toHaveBeenCalled();

		prisma.session.deleteMany.mockResolvedValue({ count: 1 });
		await service.deleteSession('raw-token');
		expect(prisma.session.deleteMany).toHaveBeenCalledWith({
			where: { token_hash: service.hashToken('raw-token') },
		});
	});

	it('purgeExpiredSessions deletes expired rows and returns count', async () => {
		prisma.session.deleteMany.mockResolvedValue({ count: 5 });
		const count = await service.purgeExpiredSessions();
		expect(count).toBe(5);
		expect(prisma.session.deleteMany).toHaveBeenCalledWith({
			where: { expires_at: { lte: expect.any(Date) } },
		});
	});
});
