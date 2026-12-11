import { Router, type RequestHandler } from 'express';
import { AuthController } from '../controllers/AuthController.js';
import { createAuthMiddleware } from '../middlewares/authMiddleware.js';
import { createAuthRateLimiters, type AuthRateLimiters } from '../middlewares/rateLimitMiddleware.js';
import { AuthService } from '../services/auth/AuthService.js';
import { PasswordService } from '../services/auth/PasswordService.js';
import { SessionService } from '../services/auth/SessionService.js';
import { PrismaService } from '../services/PrismaService.js';

function createDefaultAuthDependencies() {
	const prisma = PrismaService.getInstance();
	const sessionService = new SessionService(prisma);
	const authService = new AuthService(prisma, new PasswordService(), sessionService);
	return {
		authController: new AuthController(authService, sessionService),
		authMiddleware: createAuthMiddleware(sessionService),
		rateLimiters: createAuthRateLimiters(),
	};
}

export class AuthRouter {
	public readonly router: Router;
	private readonly authController: AuthController;
	private readonly authMiddleware: RequestHandler;
	private readonly rateLimiters: AuthRateLimiters;

	constructor(
		authController?: AuthController,
		authMiddleware?: RequestHandler,
		rateLimiters?: AuthRateLimiters,
	) {
		const defaults =
			authController && authMiddleware && rateLimiters
				? undefined
				: createDefaultAuthDependencies();
		this.authController = authController ?? defaults!.authController;
		this.authMiddleware = authMiddleware ?? defaults!.authMiddleware;
		this.rateLimiters = rateLimiters ?? defaults!.rateLimiters;
		this.router = Router();
		this.setupRoutes();
	}

	private setupRoutes(): void {
		this.router.post(
			'/register',
			this.rateLimiters.registerIpLimiter,
			this.authController.register,
		);
		this.router.post(
			'/login',
			this.rateLimiters.loginIpLimiter,
			this.rateLimiters.loginIpEmailLimiter,
			this.authController.login,
		);
		this.router.post('/logout', this.authController.logout);
		this.router.get('/me', this.authMiddleware, this.authController.me);
	}
}
