import { Router, type RequestHandler } from 'express';
import { NewsController } from '../controllers/NewsController.js';
import type { INewsController } from '../controllers/interfaces/INewsController.js';
import { createOptionalAuthMiddleware } from '../middlewares/authMiddleware.js';
import { PrismaService } from '../services/PrismaService.js';
import { SessionService } from '../services/auth/SessionService.js';

export class NewsRouter {
  public readonly router: Router;
  private readonly controller: INewsController;
  private readonly optionalAuthMiddleware: RequestHandler;

  public constructor(
    controller: INewsController = new NewsController(),
    optionalAuthMiddleware: RequestHandler = createOptionalAuthMiddleware(
      new SessionService(PrismaService.getInstance()),
    ),
  ) {
    this.router = Router();
    this.controller = controller;
    this.optionalAuthMiddleware = optionalAuthMiddleware;
    this.setupRoutes();
  }

  private setupRoutes(): void {
    this.router.get('/', this.optionalAuthMiddleware, this.controller.getNews.bind(this.controller));
    this.router.get(
      '/search',
      this.optionalAuthMiddleware,
      this.controller.searchNews.bind(this.controller),
    );
    this.router.get('/:id', this.controller.getNewsById.bind(this.controller));
    this.router.get('/:id/related', this.controller.getRelatedNews.bind(this.controller));
  }
}
