import express, {
	type Application,
	type Request,
	type Response,
	type NextFunction,
	type ErrorRequestHandler,
} from 'express';
import type { Server } from 'http';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { ZodError } from 'zod';
import { env } from './config/env.js';
import { AuthRouter } from './routes/AuthRouter.js';
import { CategoryRouter } from './routes/CategoryRouter.js';
import { HealthRouter } from './routes/HealthRouter.js';
import { IndexRouter } from './routes/IndexRouter.js';
import { NewsRouter } from './routes/NewsRouter.js';
import { UserRouter } from './routes/UserRouter.js';
import { AuthError } from './services/auth/AuthError.js';
import { UserError } from './services/user/UserError.js';

function redactErrorMessage(error: unknown): string {
	const raw = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
	return raw.replace(
		/(password|password_hash|token|cookie|authorization)\s*[:=]\s*([^\s,;]+)/gi,
		'$1=[REDACTED]',
	);
}

export const appErrorHandler: ErrorRequestHandler = (
	error: unknown,
	_request: Request,
	response: Response,
	_next: NextFunction,
): void => {
	if (error instanceof ZodError) {
		response.status(400).json({
			success: false,
			error: error.issues[0]?.message ?? 'Dados inválidos',
			issues: error.issues,
		});
		return;
	}

	if (error instanceof AuthError) {
		response.status(error.statusCode).json({
			success: false,
			error: error.message,
		});
		return;
	}

	if (error instanceof UserError) {
		response.status(error.statusCode).json({
			success: false,
			error: error.message,
		});
		return;
	}

	if (
		error instanceof SyntaxError &&
		'status' in error &&
		(error as { status?: unknown }).status === 400
	) {
		response.status(400).json({ success: false, error: 'JSON inválido' });
		return;
	}

	if (
		typeof error === 'object' &&
		error !== null &&
		'status' in error &&
		(error as { status?: unknown }).status === 413
	) {
		response.status(413).json({ success: false, error: 'Payload muito grande' });
		return;
	}

	console.error('[UnhandledError]', redactErrorMessage(error));
	response.status(500).json({ success: false, error: 'Internal server error' });
};

export class App {
	public readonly instance: Application;

	constructor() {
		this.instance = express();
		this.setupMiddlewares();
		this.setupRoutes();
		this.setupErrorHandling();
	}

	private setupMiddlewares(): void {
		this.instance.set('trust proxy', env.TRUST_PROXY);
		this.instance.use(helmet());
		this.instance.use(cors({ origin: '*' }));
		this.instance.use(cookieParser());
		this.instance.use(express.json({ limit: '1mb' }));
	}

	private setupRoutes(): void {
		const indexRouter = new IndexRouter();
		const newsRouter = new NewsRouter();
		const healthRouter = new HealthRouter();
		const categoryRouter = new CategoryRouter();
		const authRouter = new AuthRouter();
		const userRouter = new UserRouter();

		this.instance.use('/', indexRouter.router);
		this.instance.use('/api/news', newsRouter.router);
		this.instance.use('/api/health', healthRouter.router);
		this.instance.use('/api/categories', categoryRouter.router);
		this.instance.use('/api/auth', authRouter.router);
		this.instance.use('/api/user', userRouter.router);
	}

	private setupErrorHandling(): void {
		this.instance.use((_request: Request, response: Response): void => {
			response.status(404).json({ success: false, error: 'Not found' });
		});

		this.instance.use(appErrorHandler);
	}

	public listen(port: number | string, callback?: () => void): Server {
		return this.instance.listen(port, callback);
	}
}
