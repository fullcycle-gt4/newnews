import { describe, expect, it, jest } from '@jest/globals';
import { loginSchema, registerSchema } from '../../src/schemas/authValidation.js';
import { AuthError } from '../../src/services/auth/AuthError.js';
import { AuthService } from '../../src/services/auth/AuthService.js';
import { SessionService } from '../../src/services/auth/SessionService.js';

function createMockPrisma() {
	return {
		user: {
			findUnique: jest.fn<(...args: any[]) => any>(),
			create: jest.fn<(...args: any[]) => any>(),
		},
		session: {
			create: jest.fn<(...args: any[]) => any>(),
			findUnique: jest.fn<(...args: any[]) => any>(),
			update: jest.fn<(...args: any[]) => any>(),
			deleteMany: jest.fn<(...args: any[]) => any>(),
		},
	};
}

function createSessionService(prisma: ReturnType<typeof createMockPrisma>) {
	return new SessionService(prisma as never, {
		nodeEnv: 'test',
		sessionExpiresDays: 7,
	});
}

describe('authValidation schemas', () => {
	it('rejects password shorter than 8 or longer than 128 chars', () => {
		expect(
			registerSchema.safeParse({
				name: 'Vinicius',
				email: 'Vini@Example.com',
				password: '123',
			}).success,
		).toBe(false);

		expect(
			loginSchema.safeParse({
				email: 'vini@example.com',
				password: 'a'.repeat(129),
			}).success,
		).toBe(false);
	});

	it('normalizes email and trims name', () => {
		const res = registerSchema.parse({
			name: '  Vinicius  ',
			email: '  Vini@Example.COM ',
			password: 'Password123',
		});
		expect(res.name).toBe('Vinicius');
		expect(res.email).toBe('vini@example.com');
	});
});

describe('AuthService', () => {
	it('register throws 409 when email already exists', async () => {
		const prisma = createMockPrisma();
		const passwordService = { hash: jest.fn<(...args: any[]) => any>(), verify: jest.fn<(...args: any[]) => any>() };
		const sessionService = createSessionService(prisma);
		const authService = new AuthService(prisma as any, passwordService as any, sessionService);

		prisma.user.findUnique.mockResolvedValue({ id: 'u1', email: 'vini@example.com' });

		await expect(
			authService.register({
				name: 'Vinicius',
				email: 'Vini@Example.com',
				password: 'Password123',
			}),
		).rejects.toMatchObject({ statusCode: 409 });
		expect(passwordService.hash).not.toHaveBeenCalled();
	});

	it('register creates user with normalized email and returns sessionToken without password_hash', async () => {
		const prisma = createMockPrisma();
		const passwordService = {
			hash: jest.fn<(...args: any[]) => any>().mockResolvedValue('hashed-pw'),
			verify: jest.fn<(...args: any[]) => any>(),
		};
		const sessionService = createSessionService(prisma);
		const authService = new AuthService(prisma as any, passwordService as any, sessionService);

		prisma.user.findUnique.mockResolvedValue(null);
		prisma.user.create.mockResolvedValue({
			id: 'user-1',
			name: 'Vinicius',
			email: 'vini@example.com',
			password_hash: 'hashed-pw',
			avatar_url: null,
		});
		prisma.session.create.mockResolvedValue({ id: 'sess-1' });

		const result = await authService.register({
			name: 'Vinicius',
			email: 'Vini@Example.com',
			password: 'Password123',
		});

		expect(prisma.user.create).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					email: 'vini@example.com',
					password_hash: 'hashed-pw',
				}),
			}),
		);
		expect(prisma.session.create).toHaveBeenCalledTimes(1);
		expect(result.user).toEqual({
			id: 'user-1',
			name: 'Vinicius',
			email: 'vini@example.com',
			avatar: null,
		});
		expect((result.user as any).password_hash).toBeUndefined();
		expect(typeof result.sessionToken).toBe('string');
		expect(result.sessionToken.length).toBeGreaterThanOrEqual(40);
	});

	it('login throws 404 without calling verify when user does not exist', async () => {
		const prisma = createMockPrisma();
		const passwordService = { hash: jest.fn<(...args: any[]) => any>(), verify: jest.fn<(...args: any[]) => any>() };
		const sessionService = createSessionService(prisma);
		const authService = new AuthService(prisma as any, passwordService as any, sessionService);

		prisma.user.findUnique.mockResolvedValue(null);

		await expect(
			authService.login({ email: 'missing@example.com', password: 'Password123' }),
		).rejects.toEqual(new AuthError(404, 'Nenhuma conta encontrada com este e-mail'));
		expect(passwordService.verify).not.toHaveBeenCalled();
	});

	it('login throws 401 when password is incorrect and returns sessionToken when valid', async () => {
		const prisma = createMockPrisma();
		const passwordService = {
			hash: jest.fn<(...args: any[]) => any>(),
			verify: jest.fn<(...args: any[]) => any>().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
		};
		const sessionService = createSessionService(prisma);
		const authService = new AuthService(prisma as any, passwordService as any, sessionService);

		prisma.user.findUnique.mockResolvedValue({
			id: 'user-1',
			name: 'Vinicius',
			email: 'vini@example.com',
			password_hash: 'hashed-pw',
			avatar_url: 'https://img.example/a.png',
		});
		prisma.session.create.mockResolvedValue({ id: 'sess-1' });

		await expect(
			authService.login({ email: 'vini@example.com', password: 'WrongPassword' }),
		).rejects.toEqual(new AuthError(401, 'Senha incorreta'));

		const ok = await authService.login({ email: 'vini@example.com', password: 'Password123' });
		expect(ok.user).toEqual({
			id: 'user-1',
			name: 'Vinicius',
			email: 'vini@example.com',
			avatar: 'https://img.example/a.png',
		});
		expect(typeof ok.sessionToken).toBe('string');
		expect(ok.sessionToken.length).toBeGreaterThanOrEqual(40);
	});

	it('logout deletes matching session', async () => {
		const prisma = createMockPrisma();
		const passwordService = { hash: jest.fn<(...args: any[]) => any>(), verify: jest.fn<(...args: any[]) => any>() };
		const sessionService = createSessionService(prisma);
		const authService = new AuthService(prisma as any, passwordService as any, sessionService);

		prisma.session.deleteMany.mockResolvedValue({ count: 1 });
		await authService.logout('raw-session-token');
		expect(prisma.session.deleteMany).toHaveBeenCalledWith({
			where: { token_hash: sessionService.hashToken('raw-session-token') },
		});
	});

	it('maps concurrent Prisma P2002 unique violation in register to 409 AuthError', async () => {
		const prisma = createMockPrisma();
		const passwordService = { hash: jest.fn<(...args: any[]) => any>(), verify: jest.fn<(...args: any[]) => any>() };
		const sessionService = createSessionService(prisma);
		const authService = new AuthService(prisma as any, passwordService as any, sessionService);

		prisma.user.findUnique.mockResolvedValueOnce(null);
		passwordService.hash.mockResolvedValueOnce('hashed');
		prisma.user.create.mockRejectedValueOnce(Object.assign(new Error('Unique constraint'), { code: 'P2002' }));

		await expect(
			authService.register({
				name: 'Vinicius',
				email: 'vini@example.com',
				password: 'Password123',
			}),
		).rejects.toMatchObject({ statusCode: 409 });
	});
});
