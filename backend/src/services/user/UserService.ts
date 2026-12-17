import type { PrismaClient } from '../../../generated/prisma/client.js';
import type { PreferencesPatchInput, ProfilePatchInput } from '../../schemas/userValidation.js';
import { UserError } from './UserError.js';

export class UserService {
	constructor(private readonly prisma: PrismaClient) {}

	async getProfile(userId: string) {
		const user = await this.prisma.user.findUnique({
			where: { id: userId },
			select: { id: true, name: true, email: true, avatar_url: true },
		});
		if (!user) throw new UserError(404, 'Usuário não encontrado');
		return { id: user.id, name: user.name, email: user.email, avatar: user.avatar_url };
	}

	async updateProfile(userId: string, input: ProfilePatchInput) {
		try {
			const user = await this.prisma.user.update({
				where: { id: userId },
				data: {
					...(input.name !== undefined && { name: input.name }),
					...(input.email !== undefined && { email: input.email }),
					...(input.avatar !== undefined && { avatar_url: input.avatar }),
				},
				select: { id: true, name: true, email: true, avatar_url: true },
			});
			return { id: user.id, name: user.name, email: user.email, avatar: user.avatar_url };
		} catch (error) {
			if (
				typeof error === 'object' &&
				error !== null &&
				'code' in error &&
				error.code === 'P2002'
			) {
				throw new UserError(409, 'Este e-mail já está cadastrado');
			}
			throw error;
		}
	}

	async getPreferences(userId: string) {
		const preference = await this.prisma.userPreference.upsert({
			where: { user_id: userId },
			create: { user_id: userId },
			update: {},
		});
		const [categories, followedCategories] = await Promise.all([
			this.prisma.category.findMany({ orderBy: { label: 'asc' } }),
			this.prisma.userCategory.findMany({
				where: { user_id: userId },
				select: { category_id: true },
			}),
		]);

		return {
			preferences: {
				emailNotifications: preference.email_notifications,
				breakingNews: preference.breaking_news,
				compactView: preference.compact_view,
				showReadArticles: preference.show_read_articles,
				theme: preference.theme,
				updatedAt: preference.updated_at,
			},
			categories,
			followedCategoryIds: followedCategories.map(({ category_id }) => category_id),
		};
	}

	async updatePreferences(userId: string, input: PreferencesPatchInput) {
		const { categoryIds: requestedCategoryIds, ...preferenceInput } = input;
		const categoryIds =
			requestedCategoryIds === undefined ? undefined : [...new Set(requestedCategoryIds)];

		if (categoryIds !== undefined) {
			const categories = await this.prisma.category.findMany({
				where: { id: { in: categoryIds } },
				select: { id: true },
			});
			if (categories.length !== new Set(categoryIds).size) {
				throw new UserError(400, 'Uma ou mais categorias não existem');
			}
		}

		await this.prisma.$transaction(async (transaction) => {
			if (Object.keys(preferenceInput).length > 0) {
				await transaction.userPreference.upsert({
					where: { user_id: userId },
					create: {
						user_id: userId,
						...(preferenceInput.emailNotifications !== undefined && {
							email_notifications: preferenceInput.emailNotifications,
						}),
						...(preferenceInput.breakingNews !== undefined && {
							breaking_news: preferenceInput.breakingNews,
						}),
						...(preferenceInput.compactView !== undefined && {
							compact_view: preferenceInput.compactView,
						}),
						...(preferenceInput.showReadArticles !== undefined && {
							show_read_articles: preferenceInput.showReadArticles,
						}),
						...(preferenceInput.theme !== undefined && { theme: preferenceInput.theme }),
					},
					update: {
						...(preferenceInput.emailNotifications !== undefined && {
							email_notifications: preferenceInput.emailNotifications,
						}),
						...(preferenceInput.breakingNews !== undefined && {
							breaking_news: preferenceInput.breakingNews,
						}),
						...(preferenceInput.compactView !== undefined && {
							compact_view: preferenceInput.compactView,
						}),
						...(preferenceInput.showReadArticles !== undefined && {
							show_read_articles: preferenceInput.showReadArticles,
						}),
						...(preferenceInput.theme !== undefined && { theme: preferenceInput.theme }),
					},
				});
			}

			if (categoryIds !== undefined) {
				await transaction.userCategory.deleteMany({ where: { user_id: userId } });
				if (categoryIds.length > 0) {
					await transaction.userCategory.createMany({
						data: categoryIds.map((category_id) => ({ user_id: userId, category_id })),
					});
				}
			}
		});

		return this.getPreferences(userId);
	}

	async getBookmarks(userId: string) {
		const bookmarks = await this.prisma.bookmark.findMany({
			where: { user_id: userId },
			include: { news: true },
			orderBy: { created_at: 'desc' },
		});
		return {
			ids: bookmarks.map(({ news_id }) => news_id),
			articles: bookmarks.map(({ news, created_at }) => ({
				...news,
				bookmarked_at: created_at,
			})),
		};
	}

	async addBookmark(userId: string, newsId: string): Promise<void> {
		const news = await this.prisma.news.findUnique({ where: { id: newsId }, select: { id: true } });
		if (!news) throw new UserError(404, 'Notícia não encontrada');
		await this.prisma.bookmark.upsert({
			where: { user_id_news_id: { user_id: userId, news_id: newsId } },
			create: { user_id: userId, news_id: newsId },
			update: {},
		});
	}

	async removeBookmark(userId: string, newsId: string): Promise<void> {
		await this.prisma.bookmark.deleteMany({ where: { user_id: userId, news_id: newsId } });
	}

	async getReadArticles(userId: string) {
		const readArticles = await this.prisma.readArticle.findMany({
			where: { user_id: userId },
			include: { news: true },
			orderBy: { read_at: 'desc' },
		});
		return {
			ids: readArticles.map(({ news_id }) => news_id),
			articles: readArticles.map(({ news, read_at }) => ({ ...news, read_at })),
		};
	}

	async markArticleAsRead(userId: string, newsId: string): Promise<void> {
		const news = await this.prisma.news.findUnique({ where: { id: newsId }, select: { id: true } });
		if (!news) throw new UserError(404, 'Notícia não encontrada');
		await this.prisma.readArticle.upsert({
			where: { user_id_news_id: { user_id: userId, news_id: newsId } },
			create: { user_id: userId, news_id: newsId },
			update: { read_at: new Date() },
		});
	}
}
