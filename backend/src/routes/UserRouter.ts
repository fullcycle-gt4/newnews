import { Router, type RequestHandler } from 'express';
import { UserController } from '../controllers/UserController.js';
import { createAuthMiddleware } from '../middlewares/authMiddleware.js';
import { PrismaService } from '../services/PrismaService.js';
import { SessionService } from '../services/auth/SessionService.js';
import { UserService } from '../services/user/UserService.js';

function createDefaultDependencies() {
	const prisma = PrismaService.getInstance();
	const sessionService = new SessionService(prisma);
	return {
		controller: new UserController(new UserService(prisma)),
		authMiddleware: createAuthMiddleware(sessionService),
	};
}

export class UserRouter {
	public readonly router: Router;

	constructor(controller?: UserController, authMiddleware?: RequestHandler) {
		const defaults = controller && authMiddleware ? undefined : createDefaultDependencies();
		const userController = controller ?? defaults!.controller;
		const authenticate = authMiddleware ?? defaults!.authMiddleware;
		this.router = Router();
		this.router.use(authenticate);
		this.router.get('/profile', userController.getProfile);
		this.router.patch('/profile', userController.updateProfile);
		this.router.get('/preferences', userController.getPreferences);
		this.router.patch('/preferences', userController.updatePreferences);
		this.router.get('/bookmarks', userController.getBookmarks);
		this.router.post('/bookmarks/:newsId', userController.addBookmark);
		this.router.delete('/bookmarks/:newsId', userController.removeBookmark);
		this.router.get('/read-articles', userController.getReadArticles);
		this.router.post('/read-articles/:newsId', userController.markArticleAsRead);
	}
}
