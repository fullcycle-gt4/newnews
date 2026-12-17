import { describe, expect, it, jest } from '@jest/globals';
import type { RequestHandler } from 'express';
import express from 'express';
import request from 'supertest';
import { appErrorHandler } from '../../src/app.js';
import { UserController } from '../../src/controllers/UserController.js';
import { UserRouter } from '../../src/routes/UserRouter.js';
import type { UserService } from '../../src/services/user/UserService.js';

function createTestApp() {
	const service = {
		getProfile: jest.fn<(...args: any[]) => any>(),
		updateProfile: jest.fn<(...args: any[]) => any>(),
		getPreferences: jest.fn<(...args: any[]) => any>(),
		updatePreferences: jest.fn<(...args: any[]) => any>(),
		getBookmarks: jest.fn<(...args: any[]) => any>(),
		addBookmark: jest.fn<(...args: any[]) => any>(),
		removeBookmark: jest.fn<(...args: any[]) => any>(),
		getReadArticles: jest.fn<(...args: any[]) => any>(),
		markArticleAsRead: jest.fn<(...args: any[]) => any>(),
	};
	const authenticate: RequestHandler = (req, res, next) => {
		const id = req.header('x-user-id');
		if (!id) {
			res.status(401).json({ success: false, error: 'Não autenticado' });
			return;
		}
		req.user = { id, name: 'Teste', email: 'teste@example.com', avatar: null };
		next();
	};

	const app = express();
	app.use(express.json());
	app.use(
		'/api/user',
		new UserRouter(new UserController(service as unknown as UserService), authenticate).router,
	);
	app.use(appErrorHandler);
	return { app, service };
}

describe('UserRouter', () => {
	it('requires authentication for user data', async () => {
		const { app, service } = createTestApp();

		const response = await request(app).get('/api/user/profile');

		expect(response.status).toBe(401);
		expect(service.getProfile).not.toHaveBeenCalled();
	});

	it('reads and updates only the authenticated user profile', async () => {
		const { app, service } = createTestApp();
		service.getProfile.mockResolvedValue({
			id: 'user-a',
			name: 'Teste',
			email: 'teste@example.com',
			avatar: null,
		});
		service.updateProfile.mockResolvedValue({
			id: 'user-a',
			name: 'Novo nome',
			email: 'novo@example.com',
			avatar: null,
		});

		const profileResponse = await request(app).get('/api/user/profile').set('x-user-id', 'user-a');
		const updateResponse = await request(app)
			.patch('/api/user/profile')
			.set('x-user-id', 'user-a')
			.send({ name: 'Novo nome', email: 'novo@example.com', userId: 'user-b' });

		expect(profileResponse.status).toBe(200);
		expect(service.getProfile).toHaveBeenCalledWith('user-a');
		expect(updateResponse.status).toBe(200);
		expect(service.updateProfile).toHaveBeenCalledWith('user-a', {
			name: 'Novo nome',
			email: 'novo@example.com',
		});
	});

	it('scopes bookmarks and read history to the authenticated user', async () => {
		const { app, service } = createTestApp();
		service.getBookmarks.mockResolvedValue({ ids: [], articles: [] });
		service.addBookmark.mockResolvedValue(undefined);
		service.getReadArticles.mockResolvedValue({ ids: [], articles: [] });
		service.markArticleAsRead.mockResolvedValue(undefined);
		const newsId = 'c56a4180-65aa-42ec-a945-5fd21dec0538';

		const listResponse = await request(app).get('/api/user/bookmarks').set('x-user-id', 'user-a');
		const addResponse = await request(app)
			.post(`/api/user/bookmarks/${newsId}`)
			.set('x-user-id', 'user-a');
		const historyResponse = await request(app)
			.get('/api/user/read-articles')
			.set('x-user-id', 'user-a');
		const readResponse = await request(app)
			.post(`/api/user/read-articles/${newsId}`)
			.set('x-user-id', 'user-a');

		expect(listResponse.status).toBe(200);
		expect(service.getBookmarks).toHaveBeenCalledWith('user-a');
		expect(addResponse.status).toBe(201);
		expect(service.addBookmark).toHaveBeenCalledWith('user-a', newsId);
		expect(historyResponse.status).toBe(200);
		expect(service.getReadArticles).toHaveBeenCalledWith('user-a');
		expect(readResponse.status).toBe(201);
		expect(service.markArticleAsRead).toHaveBeenCalledWith('user-a', newsId);
	});

	it('updates preferences and followed categories using the session user', async () => {
		const { app, service } = createTestApp();
		service.updatePreferences.mockResolvedValue({ followedCategoryIds: [] });
		const categoryId = 'c56a4180-65aa-42ec-a945-5fd21dec0538';

		const response = await request(app)
			.patch('/api/user/preferences')
			.set('x-user-id', 'user-a')
			.send({ compactView: true, categoryIds: [categoryId], user_id: 'user-b' });

		expect(response.status).toBe(200);
		expect(service.updatePreferences).toHaveBeenCalledWith('user-a', {
			compactView: true,
			categoryIds: [categoryId],
		});
	});
});
