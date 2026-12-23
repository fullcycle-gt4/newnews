import { createServer } from 'node:http';

export function createHealthServer() {
	return createServer((request, response) => {
		if (request.method === 'GET' && request.url === '/health') {
			response.writeHead(200, { 'Content-Type': 'application/json' });
			response.end(JSON.stringify({ status: 'ok', service: 'news-ingestion' }));
			return;
		}

		response.writeHead(404, { 'Content-Type': 'application/json' });
		response.end(JSON.stringify({ status: 'not_found' }));
	});
}
