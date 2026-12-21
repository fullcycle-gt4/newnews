import type { NextFunction, Request, Response } from 'express';
import type { AuthUserDTO } from '../services/auth/AuthService.js';
import type { SessionService } from '../services/auth/SessionService.js';

declare global {
	namespace Express {
		interface Request {
			user?: AuthUserDTO;
		}
	}
}

function createSessionMiddleware(sessionService: SessionService, required: boolean) {
	return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
		const cookieName = sessionService.getCookieName();
		const token = req.cookies?.[cookieName];

		if (typeof token !== 'string' || token.length === 0) {
			if (required) {
				res.status(401).json({ success: false, error: 'Não autenticado' });
				return;
			}
			next();
			return;
		}

		try {
			const validated = await sessionService.validateAndRefresh(token);
			if (!validated) {
				res.clearCookie(cookieName, sessionService.getClearCookieOptions());
				if (required) {
					res.status(401).json({ success: false, error: 'Sessão inválida ou expirada' });
					return;
				}
				next();
				return;
			}

			if (validated.renewed) {
				res.cookie(cookieName, token, sessionService.getCookieOptions());
			}

			req.user = validated.user;
			next();
		} catch (error) {
			next(error);
		}
	};
}

export function createAuthMiddleware(sessionService: SessionService) {
	return createSessionMiddleware(sessionService, true);
}

export function createOptionalAuthMiddleware(sessionService: SessionService) {
	return createSessionMiddleware(sessionService, false);
}
