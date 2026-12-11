import type { Server } from 'http';
import { App } from './app.js';
import { env } from './config/env.js';
import { SessionService } from './services/auth/SessionService.js';
import { PrismaService } from './services/PrismaService.js';

const app = new App();
const sessionService = new SessionService(PrismaService.getInstance());

const purgeTimer = setInterval(() => {
	sessionService.purgeExpiredSessions().catch((err) => {
		console.warn('[AuthCleanup] Failed to purge expired sessions:', err);
	});
}, 6 * 60 * 60 * 1000);
purgeTimer.unref();

const server: Server = app.listen(env.PORT, () => {
	console.log(`API server listening on http://localhost:${env.PORT}`);
});

const shutdown = (signal: 'SIGINT' | 'SIGTERM'): void => {
	console.log(`Received ${signal}, shutting down...`);
	clearInterval(purgeTimer);
	const forceExitTimer = setTimeout(() => {
		console.error('Forced shutdown after timeout.');
		process.exit(1);
	}, 10_000);
	forceExitTimer.unref();

	server.close(async (error?: Error) => {
		if (error) {
			console.error('Error while closing HTTP server:', error);
			process.exit(1);
		}
		try {
			await PrismaService.getInstance().$disconnect();
		} catch (disconnectError) {
			console.error('Error during shutdown cleanup:', disconnectError);
		}
		console.log('HTTP server closed.');
		process.exit(0);
	});
};

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
