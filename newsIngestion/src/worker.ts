import { createHealthServer } from './services/HealthServer.js';
import { createCacheProvider } from './services/cache/createCacheProvider.js';
import { createNewsIngestionWorker } from './workers/NewsIngestionWorker.js';
import { PrismaService } from './services/PrismaService.js';
import { env } from './config/env.js';

const cache = createCacheProvider();
const worker = createNewsIngestionWorker(cache);
const healthServer = createHealthServer();

healthServer.on('error', (error) => {
	console.error('News ingestion health server failed:', error);
	process.exit(1);
});
healthServer.listen(env.PORT, '0.0.0.0', () => {
	console.log(`News ingestion health server listening on port ${env.PORT}.`);
});

worker.start();

const shutdown = async (signal: 'SIGINT' | 'SIGTERM'): Promise<void> => {
	console.log(`Received ${signal}, shutting down news ingestion worker...`);
	worker.stop();
	try {
		await new Promise<void>((resolve, reject) => {
			healthServer.close((error) => {
				if (error) reject(error);
				else resolve();
			});
		});
		await cache.disconnect?.();
		await PrismaService.getInstance().$disconnect();
		console.log('News ingestion worker stopped.');
	} catch (error) {
		console.error('Failed to shut down news ingestion worker cleanly:', error);
		process.exitCode = 1;
	}
};

process.once('SIGINT', () => {
	void shutdown('SIGINT');
});
process.once('SIGTERM', () => {
	void shutdown('SIGTERM');
});
