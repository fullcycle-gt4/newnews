import { Router, type Request, type Response } from 'express';
import { PrismaService } from '@newnews/db';

export class HealthRouter {
	public readonly router: Router;

	constructor() {
		this.router = Router();
		this.setupRoutes();
	}

	private setupRoutes(): void {
		this.router.get('/', this.getHealth);
	}

	private getHealth = async (_request: Request, response: Response): Promise<void> => {
		const dbHealthy = await PrismaService.getInstance().healthCheck();
		const statusCode = dbHealthy ? 200 : 503;

		response.status(statusCode).json({
			status: dbHealthy ? 'ok' : 'degraded',
			service: 'newnews-api',
			db: dbHealthy ? 'up' : 'down',
			timestamp: new Date().toISOString(),
		});
	};
}
