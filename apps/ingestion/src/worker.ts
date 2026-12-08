import { createCacheProvider } from '@newnews/cache';
import { PrismaService } from '@newnews/db';
import { env } from './config/env.js';
import { createNewsIngestionWorker } from './workers/NewsIngestionWorker.js';

const cache = createCacheProvider(env);
const worker = createNewsIngestionWorker(cache);
worker.start();

const shutdown = async (signal: 'SIGINT' | 'SIGTERM'): Promise<void> => {
	console.log(`Received ${signal}, shutting down news ingestion worker...`);
	worker.stop();
	await cache.disconnect?.();
	await PrismaService.getInstance().$disconnect();
	console.log('News ingestion worker stopped.');
	process.exit(0);
};

process.once('SIGINT', () => {
	void shutdown('SIGINT');
});
process.once('SIGTERM', () => {
	void shutdown('SIGTERM');
});
