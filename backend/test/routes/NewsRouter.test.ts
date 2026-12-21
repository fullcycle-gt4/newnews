import { describe, expect, it, jest } from '@jest/globals';
import express, { type RequestHandler } from 'express';
import request from 'supertest';
import { NewsController } from '../../src/controllers/NewsController.js';
import { News } from '../../src/models/entities/News.js';
import { NewsRouter } from '../../src/routes/NewsRouter.js';
import type { INewsService } from '../../src/services/interfaces/INewsService.js';

function makeNews(id: string): News {
	return new News(
		id,
		'cat-tech',
		`Title ${id}`,
		`Description ${id}`,
		`https://example.com/${id}`,
		'Author',
		'https://example.com/img.png',
		'pt',
		'Source',
		new Date('2026-12-21T10:00:00.000Z'),
	);
}

function createTestApp(optionalAuth: RequestHandler) {
	const service: jest.Mocked<INewsService> = {
		getNews: jest.fn<INewsService['getNews']>().mockResolvedValue([makeNews('n1')]),
		getNewsById: jest.fn<INewsService['getNewsById']>().mockResolvedValue(makeNews('n1')),
		getRelatedNews: jest.fn<INewsService['getRelatedNews']>().mockResolvedValue([makeNews('n2')]),
	};

	const app = express();
	app.use('/api/news', new NewsRouter(new NewsController(service), optionalAuth).router);

	return { app, service };
}

describe('NewsRouter', () => {
	it('passes undefined userId for guest requests to GET / and preserves response contract', async () => {
		const optionalAuth = jest.fn<RequestHandler>((_req, _res, next) => next());
		const { app, service } = createTestApp(optionalAuth);

		const response = await request(app).get('/api/news?page=1&limit=5');

		expect(response.status).toBe(200);
		expect(response.body.success).toBe(true);
		expect(response.body.data).toHaveLength(1);
		expect(response.body.data[0].id).toBe('n1');
		expect(optionalAuth).toHaveBeenCalledTimes(1);
		expect(service.getNews).toHaveBeenCalledWith(expect.anything(), undefined);
	});

	it('passes authenticated userId to GET / and GET /search', async () => {
		const optionalAuth = jest.fn<RequestHandler>((req, _res, next) => {
			req.user = { id: 'user-42', name: 'Vini', email: 'vini@example.com', avatar: null };
			next();
		});
		const { app, service } = createTestApp(optionalAuth);

		const listRes = await request(app).get('/api/news');
		const searchRes = await request(app).get('/api/news/search?q=ai');

		expect(listRes.status).toBe(200);
		expect(searchRes.status).toBe(200);
		expect(optionalAuth).toHaveBeenCalledTimes(2);
		expect(service.getNews).toHaveBeenNthCalledWith(1, expect.anything(), 'user-42');
		expect(service.getNews).toHaveBeenNthCalledWith(2, expect.anything(), 'user-42');
	});

	it('does not run optionalAuthMiddleware on GET /:id or GET /:id/related', async () => {
		const optionalAuth = jest.fn<RequestHandler>((_req, _res, next) => next());
		const { app, service } = createTestApp(optionalAuth);

		const detailRes = await request(app).get('/api/news/n1');
		const relatedRes = await request(app).get('/api/news/n1/related');

		expect(detailRes.status).toBe(200);
		expect(relatedRes.status).toBe(200);
		expect(optionalAuth).not.toHaveBeenCalled();
		expect(service.getNewsById).toHaveBeenCalledTimes(1);
		expect(service.getRelatedNews).toHaveBeenCalledTimes(1);
	});
});
