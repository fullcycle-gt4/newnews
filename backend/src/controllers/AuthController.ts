import type { NextFunction, Request, Response } from 'express';
import { loginSchema, registerSchema } from '../schemas/authValidation.js';
import type { AuthService, AuthSessionResult } from '../services/auth/AuthService.js';
import type { SessionService } from '../services/auth/SessionService.js';

export class AuthController {
	constructor(
		private readonly authService: AuthService,
		private readonly sessionService: SessionService,
	) {}

	private setSessionCookie(res: Response, session: AuthSessionResult): void {
		res.cookie(
			this.sessionService.getCookieName(),
			session.sessionToken,
			this.sessionService.getCookieOptions(),
		);
	}

	private clearSessionCookie(res: Response): void {
		res.clearCookie(
			this.sessionService.getCookieName(),
			this.sessionService.getClearCookieOptions(),
		);
	}

	public register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
		try {
			const input = registerSchema.parse(req.body);
			const session = await this.authService.register(input);
			this.setSessionCookie(res, session);
			res.status(201).json({ success: true, data: { user: session.user } });
		} catch (error) {
			next(error);
		}
	};

	public login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
		try {
			const input = loginSchema.parse(req.body);
			const session = await this.authService.login(input);
			this.setSessionCookie(res, session);
			res.status(200).json({ success: true, data: { user: session.user } });
		} catch (error) {
			next(error);
		}
	};

	public logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
		try {
			const rawCookie = req.cookies?.[this.sessionService.getCookieName()];
			const rawToken = typeof rawCookie === 'string' ? rawCookie : undefined;
			await this.authService.logout(rawToken);
			this.clearSessionCookie(res);
			res.status(200).json({
				success: true,
				data: { message: 'Logout realizado com sucesso' },
			});
		} catch (error) {
			if (!res.headersSent) {
				this.clearSessionCookie(res);
			}
			next(error);
		}
	};

	public me = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
		try {
			if (!req.user) {
				res.status(401).json({ success: false, error: 'Não autenticado' });
				return;
			}
			res.status(200).json({ success: true, data: { user: req.user } });
		} catch (error) {
			next(error);
		}
	};
}
