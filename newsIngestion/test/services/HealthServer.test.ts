import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createHealthServer } from '../../src/services/HealthServer.js';

describe('news ingestion health server', () => {
	let server: Server;
	let baseUrl: string;

	beforeAll(async () => {
		server = createHealthServer();
		await new Promise<void>((resolve) => {
			server.listen(0, '127.0.0.1', resolve);
		});
		const address = server.address() as AddressInfo;
		baseUrl = `http://127.0.0.1:${address.port}`;
	});

	afterAll(async () => {
		await new Promise<void>((resolve, reject) => {
			server.close((error) => {
				if (error) reject(error);
				else resolve();
			});
		});
	});

	it('returns healthy status for Render health checks', async () => {
		const response = await fetch(`${baseUrl}/health`);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			status: 'ok',
			service: 'news-ingestion',
		});
	});

	it('returns not found for other routes', async () => {
		const response = await fetch(`${baseUrl}/`);

		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ status: 'not_found' });
	});
});
