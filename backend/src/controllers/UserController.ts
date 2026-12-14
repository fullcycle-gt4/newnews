import type { NextFunction, Request, Response } from 'express';
import {
	articleIdSchema,
	preferencesPatchSchema,
	profilePatchSchema,
} from '../schemas/userValidation.js';
import type { UserService } from '../services/user/UserService.js';
import { UserError } from '../services/user/UserError.js';

export class UserController {
	constructor(private readonly userService: UserService) {}

	private getUserId(request: Request): string {
		if (!request.user) throw new UserError(401, 'Não autenticado');
		return request.user.id;
	}

	getProfile = async (request: Request, response: Response, next: NextFunction): Promise<void> => {
		try {
			const profile = await this.userService.getProfile(this.getUserId(request));
			response.status(200).json({ success: true, data: { user: profile } });
		} catch (error) {
			next(error);
		}
	};

	updateProfile = async (
		request: Request,
		response: Response,
		next: NextFunction,
	): Promise<void> => {
		try {
			const input = profilePatchSchema.parse(request.body);
			const profile = await this.userService.updateProfile(this.getUserId(request), input);
			response.status(200).json({ success: true, data: { user: profile } });
		} catch (error) {
			next(error);
		}
	};

	getPreferences = async (
		request: Request,
		response: Response,
		next: NextFunction,
	): Promise<void> => {
		try {
			const data = await this.userService.getPreferences(this.getUserId(request));
			response.status(200).json({ success: true, data });
		} catch (error) {
			next(error);
		}
	};

	updatePreferences = async (
		request: Request,
		response: Response,
		next: NextFunction,
	): Promise<void> => {
		try {
			const input = preferencesPatchSchema.parse(request.body);
			const data = await this.userService.updatePreferences(this.getUserId(request), input);
			response.status(200).json({ success: true, data });
		} catch (error) {
			next(error);
		}
	};

	getBookmarks = async (
		request: Request,
		response: Response,
		next: NextFunction,
	): Promise<void> => {
		try {
			const data = await this.userService.getBookmarks(this.getUserId(request));
			response.status(200).json({ success: true, data });
		} catch (error) {
			next(error);
		}
	};

	addBookmark = async (request: Request, response: Response, next: NextFunction): Promise<void> => {
		try {
			const { newsId } = articleIdSchema.parse({ newsId: request.params.newsId });
			await this.userService.addBookmark(this.getUserId(request), newsId);
			response.status(201).json({ success: true, data: { newsId } });
		} catch (error) {
			next(error);
		}
	};

	removeBookmark = async (
		request: Request,
		response: Response,
		next: NextFunction,
	): Promise<void> => {
		try {
			const { newsId } = articleIdSchema.parse({ newsId: request.params.newsId });
			await this.userService.removeBookmark(this.getUserId(request), newsId);
			response.status(200).json({ success: true, data: { newsId } });
		} catch (error) {
			next(error);
		}
	};

	getReadArticles = async (
		request: Request,
		response: Response,
		next: NextFunction,
	): Promise<void> => {
		try {
			const data = await this.userService.getReadArticles(this.getUserId(request));
			response.status(200).json({ success: true, data });
		} catch (error) {
			next(error);
		}
	};

	markArticleAsRead = async (
		request: Request,
		response: Response,
		next: NextFunction,
	): Promise<void> => {
		try {
			const { newsId } = articleIdSchema.parse({ newsId: request.params.newsId });
			await this.userService.markArticleAsRead(this.getUserId(request), newsId);
			response.status(201).json({ success: true, data: { newsId } });
		} catch (error) {
			next(error);
		}
	};
}
