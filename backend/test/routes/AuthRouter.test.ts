import { describe, expect, it, jest } from '@jest/globals';
import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { appErrorHandler } from '../../src/app.js';
import { AuthController } from '../../src/controllers/AuthController.js';
import { AuthRouter } from '../../src/routes/AuthRouter.js';
import { createAuthMiddleware } from '../../src/middlewares/authMiddleware.js';
import { AuthError } from '../../src/services/auth/AuthError.js';
import { SessionService } from '../../src/services/auth/SessionService.js';

function createTestApp() {
	const prisma = {
		session: {
			create: jest.fn<(...args: any[]) => any>(),
			findUnique: jest.fn<(...args: any[]) => any>(),
			update: jest.fn<(...args: any[]) => any>(),
			deleteMany: jest.fn<(...args: any[]) => any>(),
		},
	};
	const sessionService = new SessionService(prisma as never, {
		nodeEnv: 'test',
		sessionExpiresDays: 7,
	});

	const authService = {
		register: jest.fn<(...args: any[]) => any>(),
		login: jest.fn<(...args: any[]) => any>(),
		logout: jest.fn<(...args: any[]) => any>(),
	};

	const noopLimiter = (_req: any, _res: any, next: any) => next();
	const authController = new AuthController(authService as any, sessionService);
	const authRouter = new AuthRouter(
		authController,
		createAuthMiddleware(sessionService),
		{
			loginIpLimiter: noopLimiter as any,
			loginIpEmailLimiter: noopLimiter as any,
			registerIpLimiter: noopLimiter as any,
		},
	);

	const app = express();
	app.use(cookieParser());
	app.use(express.json());
	app.use('/api/auth', authRouter.router);
	app.use(appErrorHandler);
	return { app, authService, prisma, sessionService };
}

describe('AuthRouter integration', () => {
	it('POST /api/auth/register sets single HttpOnly session cookie and returns 201 without token in JSON', async () => {
		const { app, authService } = createTestApp();
		authService.register.mockResolvedValue({
			user: { id: 'u1', name: 'Vinicius', email: 'vini@example.com', avatar: null },
			sessionToken: 'raw-session-token-1',
		});

		const res = await request(app)
			.post('/api/auth/register')
			.send({ name: 'Vinicius', email: 'vini@example.com', password: 'Password123' });

		expect(res.status).toBe(201);
		expect(res.body).toEqual({
			success: true,
			data: { user: { id: 'u1', name: 'Vinicius', email: 'vini@example.com', avatar: null } },
		});
		expect(res.body.data.sessionToken).toBeUndefined();
		const cookies = res.headers['set-cookie'] as unknown as string[];
		expect(cookies).toHaveLength(1);
		expect(cookies[0]).toContain('session=raw-session-token-1');
		expect(cookies[0]).toContain('HttpOnly');
		expect(cookies[0]).toContain('Path=/');
	});

	it('POST /api/auth/login returns 404, 401, or 200 with session cookie', async () => {
		const { app, authService } = createTestApp();

		authService.login.mockRejectedValueOnce(new AuthError(404, 'Nenhuma conta encontrada com este e-mail'));
		const res404 = await request(app)
			.post('/api/auth/login')
			.send({ email: 'missing@example.com', password: 'Password123' });
		expect(res404.status).toBe(404);
		expect(res404.body).toEqual({ success: false, error: 'Nenhuma conta encontrada com este e-mail' });

		authService.login.mockRejectedValueOnce(new AuthError(401, 'Senha incorreta'));
		const res401 = await request(app)
			.post('/api/auth/login')
			.send({ email: 'vini@example.com', password: 'WrongPassword' });
		expect(res401.status).toBe(401);
		expect(res401.body).toEqual({ success: false, error: 'Senha incorreta' });

		authService.login.mockResolvedValueOnce({
			user: { id: 'u1', name: 'Vinicius', email: 'vini@example.com', avatar: null },
			sessionToken: 'raw-session-token-2',
		});
		const res200 = await request(app)
			.post('/api/auth/login')
			.send({ email: 'vini@example.com', password: 'Password123' });
		expect(res200.status).toBe(200);
		expect(res200.body.success).toBe(true);
		const cookies = res200.headers['set-cookie'] as unknown as string[];
		expect(cookies.some((c) => c.startsWith('session=raw-session-token-2'))).toBe(true);
	});

	it('POST /api/auth/logout clears session cookie and returns 200', async () => {
		const { app, authService } = createTestApp();
		authService.logout.mockResolvedValue(undefined);

		const res = await request(app)
			.post('/api/auth/logout')
			.set('Cookie', ['session=raw-session-token-2']);

		expect(res.status).toBe(200);
		expect(authService.logout).toHaveBeenCalledWith('raw-session-token-2');
		expect(res.body).toEqual({ success: true, data: { message: 'Logout realizado com sucesso' } });
		const cookies = res.headers['set-cookie'] as unknown as string[];
		expect(cookies.some((c) => c.startsWith('session=;') || c.includes('Expires=Thu, 01 Jan 1970'))).toBe(true);
	});

	it('GET /api/auth/me returns 401 without cookie and 200 with valid session cookie', async () => {
		const { app, prisma } = createTestApp();

		const res401 = await request(app).get('/api/auth/me');
		expect(res401.status).toBe(401);

		prisma.session.findUnique.mockResolvedValue({
			id: 'sess-1',
			expires_at: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
			user: {
				id: 'u1',
				name: 'Vinicius',
				email: 'vini@example.com',
				avatar_url: null,
			},
		});

		const res200 = await request(app)
			.get('/api/auth/me')
			.set('Cookie', ['session=valid-session-token']);

		expect(res200.status).toBe(200);
		expect(res200.body).toEqual({
			success: true,
			data: {
				user: {
					id: 'u1',
					name: 'Vinicius',
					email: 'vini@example.com',
					avatar: null,
				},
			},
		});
	});
});
