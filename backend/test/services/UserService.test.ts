import { describe, expect, it, jest } from '@jest/globals';
import { UserService } from '../../src/services/user/UserService.js';

describe('UserService', () => {
	it('writes preferences and replaces categories in one transaction for the session user', async () => {
		const categoryId = 'c56a4180-65aa-42ec-a945-5fd21dec0538';
		const transaction = {
			userPreference: { upsert: jest.fn<(...args: any[]) => any>() },
			userCategory: {
				deleteMany: jest.fn<(...args: any[]) => any>(),
				createMany: jest.fn<(...args: any[]) => any>(),
			},
		};
		transaction.userPreference.upsert.mockResolvedValue({});
		transaction.userCategory.deleteMany.mockResolvedValue({ count: 0 });
		transaction.userCategory.createMany.mockResolvedValue({ count: 1 });

		const preference = {
			email_notifications: true,
			breaking_news: true,
			compact_view: true,
			show_read_articles: true,
			theme: 'light',
			updated_at: new Date(),
		};
		const prisma = {
			category: {
				findMany: jest
					.fn<(...args: any[]) => any>()
					.mockResolvedValueOnce([{ id: categoryId }])
					.mockResolvedValueOnce([]),
			},
			$transaction: jest
				.fn<(...args: any[]) => any>()
				.mockImplementation(async (callback) => callback(transaction)),
			userPreference: {
				upsert: jest.fn<(...args: any[]) => any>().mockResolvedValue(preference),
			},
			userCategory: {
				findMany: jest.fn<(...args: any[]) => any>().mockResolvedValue([]),
			},
		};
		const service = new UserService(prisma as never);

		await service.updatePreferences('user-a', {
			compactView: true,
			categoryIds: [categoryId, categoryId],
		});

		expect(prisma.$transaction).toHaveBeenCalledTimes(1);
		expect(transaction.userPreference.upsert).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { user_id: 'user-a' },
				update: expect.objectContaining({ compact_view: true }),
			}),
		);
		expect(transaction.userCategory.deleteMany).toHaveBeenCalledWith({
			where: { user_id: 'user-a' },
		});
		expect(transaction.userCategory.createMany).toHaveBeenCalledWith({
			data: [{ user_id: 'user-a', category_id: categoryId }],
		});
	});

	it('never deletes another user bookmark when removing an article', async () => {
		const prisma = {
			bookmark: {
				deleteMany: jest.fn<(...args: any[]) => any>().mockResolvedValue({ count: 0 }),
			},
		};
		const service = new UserService(prisma as never);

		await service.removeBookmark('user-a', 'c56a4180-65aa-42ec-a945-5fd21dec0538');

		expect(prisma.bookmark.deleteMany).toHaveBeenCalledWith({
			where: {
				user_id: 'user-a',
				news_id: 'c56a4180-65aa-42ec-a945-5fd21dec0538',
			},
		});
	});
});
