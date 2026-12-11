import type { Request, Response } from 'express';
import rateLimit, {
	ipKeyGenerator,
	type RateLimitRequestHandler,
} from 'express-rate-limit';

export interface AuthRateLimiters {
	loginIpLimiter: RateLimitRequestHandler;
	loginIpEmailLimiter: RateLimitRequestHandler;
	registerIpLimiter: RateLimitRequestHandler;
}

const rateLimitHandler = (_req: Request, res: Response) => {
	res.status(429).json({
		success: false,
		error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
	});
};

export function createAuthRateLimiters(): AuthRateLimiters {
	const build = (
		windowMs: number,
		limit: number,
		keyGenerator?: (req: Request) => string,
	) =>
		rateLimit({
			windowMs,
			limit,
			standardHeaders: 'draft-7',
			legacyHeaders: false,
			keyGenerator,
			handler: rateLimitHandler,
		});

	return {
		loginIpLimiter: build(15 * 60 * 1000, 20),
		loginIpEmailLimiter: build(15 * 60 * 1000, 10, (req) => {
			const rawEmail = typeof req.body?.email === 'string' ? req.body.email : '';
			const normalizedEmail = rawEmail.trim().toLowerCase().slice(0, 254);
			return `${ipKeyGenerator(req.ip ?? 'unknown')}:${normalizedEmail}`;
		}),
		registerIpLimiter: build(60 * 60 * 1000, 10),
	};
}
