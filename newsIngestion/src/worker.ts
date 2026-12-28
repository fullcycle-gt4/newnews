import { createServer } from 'node:http';
import { promisify } from 'node:util';
import { env } from './config/env.js';
import { createCacheProvider } from './infra/cache.js';
import { prisma } from './infra/prisma.js';
import { createNewsIngestor } from './NewsIngestor.js';

function startHealthServer(): ReturnType<typeof createServer> {
	const server = createServer((req, res) => {
		const isHealthCheck = req.method === 'GET' && req.url?.split('?')[0] === '/health';
		const status = isHealthCheck ? 200 : 404;
		const body = isHealthCheck
			? { status: 'ok', service: 'news-ingestion' }
			: { status: 'not_found' };

		res.writeHead(status, { 'Content-Type': 'application/json' });
		res.end(JSON.stringify(body));
	});

	server.on('error', (error) => {
		console.error('Health server failed:', error);
		process.exit(1);
	});

	server.listen(env.PORT, '0.0.0.0', () => {
		console.log(`Health server listening on port ${env.PORT}.`);
	});

	return server;
}

function getRejectedReasons(results: PromiseSettledResult<unknown>[]): unknown[] {
	return results
		.filter((result): result is PromiseRejectedResult => result.status === 'rejected')
		.map((result) => result.reason);
}

const cache = createCacheProvider();
const ingestor = createNewsIngestor(cache);
const healthServer = startHealthServer();

let timer: NodeJS.Timeout | undefined;
let activeRun: Promise<unknown> | undefined;
let isShuttingDown = false;

const scheduleNext = () => {
	if (isShuttingDown) return;

	activeRun = ingestor
		.runOnce()
		.catch((error) => console.error('Ingestion run failed:', error))
		.finally(() => {
			activeRun = undefined;
			if (!isShuttingDown) {
				timer = setTimeout(scheduleNext, env.INGESTION_INTERVAL_MS);
			}
		});
};

const shutdown = async (signal: NodeJS.Signals) => {
	if (isShuttingDown) return;
	isShuttingDown = true;

	console.log(`Received ${signal}, shutting down...`);
	clearTimeout(timer);
	healthServer.closeIdleConnections();

	const closeServer = promisify(healthServer.close.bind(healthServer));
	const drainResults = await Promise.allSettled([activeRun, closeServer()]);
	const teardownResults = await Promise.allSettled([cache.disconnect(), prisma.$disconnect()]);
	const failures = getRejectedReasons([...drainResults, ...teardownResults]);

	if (failures.length > 0) {
		console.error('Shutdown completed with errors:', failures);
		process.exitCode = 1;
		return;
	}

	console.log('News ingestion worker stopped.');
};

console.log(`NewsIngestor started (interval: ${env.INGESTION_INTERVAL_MS}ms).`);
scheduleNext();

(['SIGINT', 'SIGTERM'] as const).forEach((signal) => {
	process.once(signal, () => void shutdown(signal));
});
