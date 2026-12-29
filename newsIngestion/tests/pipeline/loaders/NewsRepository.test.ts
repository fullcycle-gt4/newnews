import type { PrismaClient } from '../../../generated/prisma/client.js';
import type { NormalizedNews } from '../../../src/pipeline/extractors/NewsExtractor.js';
import { NewsRepository } from '../../../src/pipeline/loaders/NewsRepository.js';

function makeNews(overrides: Partial<NormalizedNews> = {}): NormalizedNews {
	return {
		title: 'Test article',
		description: 'Test description',
		url: 'https://portal.com/article-1',
		author: 'Editorial Staff',
		image_url: 'https://placehold.co/800x400?text=NewNews',
		language: 'pt-BR',
		category: 'general',
		source: 'portal.com',
		published_at: new Date('2026-05-01T12:00:00.000Z'),
		...overrides,
	};
}

describe('NewsRepository', () => {
	let consoleLog: jest.SpyInstance;
	let consoleWarn: jest.SpyInstance;

	beforeEach(() => {
		consoleLog = jest.spyOn(console, 'log').mockImplementation(() => undefined);
		consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
	});

	afterEach(() => {
		jest.useRealTimers();
		consoleLog.mockRestore();
		consoleWarn.mockRestore();
	});

	function createMockPrisma() {
		return {
			category: {
				findMany: jest.fn().mockResolvedValue([
					{ id: 'cat-general', name: 'general', label: 'General', icon: 'newspaper' },
					{
						id: 'cat-tech',
						name: 'science_technology',
						label: 'Science and Technology',
						icon: 'cpu',
					},
				]),
			},
			news: {
				findMany: jest.fn().mockResolvedValue([]),
				createMany: jest.fn().mockImplementation(async ({ data }: { data: unknown[] }) => ({
					count: data.length,
				})),
			},
		};
	}

	it('should deduplicate against existing DB URLs without sending external id', async () => {
		const prisma = createMockPrisma();
		prisma.news.findMany.mockResolvedValue([{ url: 'https://portal.com/existing' }]);

		const repo = new NewsRepository(prisma as unknown as PrismaClient);
		const result = await repo.saveMany([
			makeNews({ url: 'https://portal.com/new' }),
			makeNews({ url: 'https://portal.com/existing' }),
		]);

		expect(result).toEqual({ count: 1 });
		expect(prisma.news.createMany).toHaveBeenCalledTimes(1);
		const callArg = prisma.news.createMany.mock.calls[0][0] as {
			data: Array<Record<string, unknown>>;
			skipDuplicates: boolean;
		};
		expect(callArg.skipDuplicates).toBe(true);
		expect(callArg.data).toHaveLength(1);
		expect(callArg.data[0].url).toBe('https://portal.com/new');
		expect(callArg.data[0]).not.toHaveProperty('id');
	});

	it('should fall back to general category when receiving an unknown category', async () => {
		const prisma = createMockPrisma();
		const repo = new NewsRepository(prisma as unknown as PrismaClient);

		const result = await repo.saveMany([
			makeNews({
				url: 'https://portal.com/unknown-cat',
				category: 'nonexistent_category',
			}),
			makeNews({
				url: 'https://portal.com/tech',
				category: 'science_technology',
			}),
		]);

		expect(result).toEqual({ count: 2 });
		const callArg = prisma.news.createMany.mock.calls[0][0] as {
			data: Array<{ url: string; category_id: string }>;
		};
		expect(callArg.data[0].category_id).toBe('cat-general');
		expect(callArg.data[1].category_id).toBe('cat-tech');
	});

	it('should skip item when no valid category exists in the database', async () => {
		const prisma = createMockPrisma();
		prisma.category.findMany.mockResolvedValue([]);
		const repo = new NewsRepository(prisma as unknown as PrismaClient);

		const result = await repo.saveMany([makeNews({ url: 'https://portal.com/no-cat' })]);

		expect(result).toEqual({ count: 0 });
		expect(prisma.news.createMany).not.toHaveBeenCalled();
		expect(consoleWarn).toHaveBeenCalled();
	});

	it('should reload categories when cache TTL expires', async () => {
		jest.useFakeTimers();
		jest.setSystemTime(new Date('2026-05-01T12:00:00.000Z'));

		const prisma = createMockPrisma();
		const repo = new NewsRepository(prisma as unknown as PrismaClient);

		await repo.saveMany([makeNews({ url: 'https://portal.com.br/1' })]);
		expect(prisma.category.findMany).toHaveBeenCalledTimes(1);

		await repo.saveMany([makeNews({ url: 'https://portal.com.br/2' })]);
		expect(prisma.category.findMany).toHaveBeenCalledTimes(1);

		jest.advanceTimersByTime(5 * 60 * 1000 + 1);
		await repo.saveMany([makeNews({ url: 'https://portal.com.br/3' })]);
		expect(prisma.category.findMany).toHaveBeenCalledTimes(2);
	});
});
