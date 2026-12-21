import { describe, expect, it, jest } from '@jest/globals';
import { QueryOptions } from '../../src/queries/QueryOptions.js';
import { NewsService } from '../../src/services/NewsService.js';
import type { CacheProvider } from '../../src/services/cache/CacheProvider.js';
import { NewsRerankService } from '../../src/services/recommendation/NewsRerankService.js';

function createMemoryCache(): CacheProvider & {
	store: Map<string, unknown>;
	get: jest.Mock;
	set: jest.Mock;
	del: jest.Mock;
	delByPattern: jest.Mock;
} {
	const store = new Map<string, unknown>();
	return {
		store,
		get: jest.fn(async (key: string) => (store.has(key) ? store.get(key) : null)),
		set: jest.fn(async (key: string, value: unknown) => {
			store.set(key, value);
		}),
		del: jest.fn(async () => undefined),
		delByPattern: jest.fn(async () => undefined),
	} as never;
}

function makePrismaNewsRow(
	id: string,
	overrides: Partial<{
		category_id: string;
		source: string;
		published_at: Date;
		bookmarks: number;
		read_articles: number;
	}> = {},
) {
	return {
		id,
		category_id: overrides.category_id ?? 'cat-tech',
		title: `Title ${id}`,
		description: `Description ${id}`,
		url: `https://example.com/${id}`,
		author: 'Author',
		image_url: 'https://example.com/img.png',
		language: 'pt',
		source: overrides.source ?? `Source ${id}`,
		published_at: overrides.published_at ?? new Date(),
		_count: {
			bookmarks: overrides.bookmarks ?? 0,
			read_articles: overrides.read_articles ?? 0,
		},
	};
}

function createPrismaMock() {
	return {
		news: {
			findMany: jest.fn<(...args: any[]) => any>().mockResolvedValue([]),
			findUnique: jest.fn<(...args: any[]) => any>().mockResolvedValue(null),
		},
		userPreference: {
			findUnique: jest.fn<(...args: any[]) => any>().mockResolvedValue(null),
		},
		userCategory: {
			findMany: jest.fn<(...args: any[]) => any>().mockResolvedValue([]),
		},
		bookmark: {
			findMany: jest.fn<(...args: any[]) => any>().mockResolvedValue([]),
		},
		readArticle: {
			findMany: jest.fn<(...args: any[]) => any>().mockResolvedValue([]),
		},
	};
}

describe('NewsService', () => {
	it('uses shared public cache key independent of userId, page, and limit and caches for 180s', async () => {
		const prisma = createPrismaMock();
		const cache = createMemoryCache();
		prisma.news.findMany.mockResolvedValue([
			makePrismaNewsRow('n1', { category_id: 'cat-1', source: 'S1', bookmarks: 2, read_articles: 5 }),
		]);

		const service = new NewsService(prisma as never, cache, new NewsRerankService());

		await service.getNews(new QueryOptions({ page: 1, limit: 10 }));
		await service.getNews(new QueryOptions({ page: 2, limit: 5 }), 'user-1');

		expect(cache.get).toHaveBeenNthCalledWith(1, 'news:candidates:q:all:cat:all');
		expect(cache.get).toHaveBeenNthCalledWith(2, 'news:candidates:q:all:cat:all');
		expect(cache.set).toHaveBeenCalledTimes(1);
		expect(cache.set).toHaveBeenCalledWith(
			'news:candidates:q:all:cat:all',
			expect.any(Array),
			180,
		);
		expect(prisma.news.findMany).toHaveBeenCalledTimes(1);
		expect(prisma.news.findMany).toHaveBeenCalledWith(
			expect.objectContaining({
				take: 200,
				orderBy: { published_at: 'desc' },
				include: {
					_count: {
						select: { bookmarks: true, read_articles: true },
					},
				},
			}),
		);
	});

	it('encodes query and category in the public candidates cache key', async () => {
		const prisma = createPrismaMock();
		const cache = createMemoryCache();
		const service = new NewsService(prisma as never, cache, new NewsRerankService());

		await service.getNews(
			new QueryOptions({ query: 'IA Generativa', category: 'tech', page: 1, limit: 10 }),
		);

		expect(cache.get).toHaveBeenCalledWith('news:candidates:q:ia%20generativa:cat:tech');
	});

	it('reranks cached candidates on every call without caching personalized output', async () => {
		const now = new Date();
		const prisma = createPrismaMock();
		const cache = createMemoryCache();
		prisma.news.findMany.mockResolvedValue([
			makePrismaNewsRow('n-tech', { category_id: 'cat-tech', source: 'S1', published_at: now }),
			makePrismaNewsRow('n-science', {
				category_id: 'cat-science',
				source: 'S2',
				published_at: new Date(now.getTime() - 3_600_000),
			}),
		]);

		const service = new NewsService(prisma as never, cache, new NewsRerankService());

		// Prime public cache as guest
		const guestFeed = await service.getNews(new QueryOptions({ page: 1, limit: 10 }));
		expect(guestFeed.map((n) => n.id)).toEqual(['n-tech', 'n-science']);

		// user-1 follows cat-science
		prisma.userPreference.findUnique.mockResolvedValueOnce({ show_read_articles: true });
		prisma.userCategory.findMany.mockResolvedValueOnce([{ category_id: 'cat-science' }]);
		prisma.bookmark.findMany.mockResolvedValueOnce([]);
		prisma.readArticle.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]);

		const user1Feed = await service.getNews(new QueryOptions({ page: 1, limit: 10 }), 'user-1');
		expect(user1Feed.map((n) => n.id)).toEqual(['n-science', 'n-tech']);

		// user-2 hides read articles and has read n-tech
		prisma.userPreference.findUnique.mockResolvedValueOnce({ show_read_articles: false });
		prisma.userCategory.findMany.mockResolvedValueOnce([]);
		prisma.bookmark.findMany.mockResolvedValueOnce([]);
		prisma.readArticle.findMany
			.mockResolvedValueOnce([])
			.mockResolvedValueOnce([{ news_id: 'n-tech' }]);

		const user2Feed = await service.getNews(new QueryOptions({ page: 1, limit: 10 }), 'user-2');
		expect(user2Feed.map((n) => n.id)).toEqual(['n-science']);

		// Only the initial public candidate load hit prisma.news.findMany
		expect(prisma.news.findMany).toHaveBeenCalledTimes(1);
	});

	it('bounds user history queries to 200 items and filters readNewsIds to candidateIds', async () => {
		const prisma = createPrismaMock();
		const cache = createMemoryCache();
		prisma.news.findMany.mockResolvedValue([makePrismaNewsRow('n1'), makePrismaNewsRow('n2')]);

		const service = new NewsService(prisma as never, cache, new NewsRerankService());
		await service.getNews(new QueryOptions({ page: 1, limit: 10 }), 'user-1');

		expect(prisma.bookmark.findMany).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { user_id: 'user-1' },
				take: 200,
				orderBy: { created_at: 'desc' },
			}),
		);
		expect(prisma.readArticle.findMany).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining({
				where: { user_id: 'user-1' },
				take: 200,
				orderBy: { read_at: 'desc' },
			}),
		);
		expect(prisma.readArticle.findMany).toHaveBeenNthCalledWith(
			2,
			expect.objectContaining({
				where: { user_id: 'user-1', news_id: { in: ['n1', 'n2'] } },
				select: { news_id: true },
			}),
		);
	});

	it('paginates reranked results in memory and returns empty array past shorter candidate window', async () => {
		const now = new Date();
		const prisma = createPrismaMock();
		const cache = createMemoryCache();
		prisma.news.findMany.mockResolvedValue([
			makePrismaNewsRow('n1', { category_id: 'c1', source: 's1', published_at: now }),
			makePrismaNewsRow('n2', {
				category_id: 'c2',
				source: 's2',
				published_at: new Date(now.getTime() - 1000),
			}),
			makePrismaNewsRow('n3', {
				category_id: 'c3',
				source: 's3',
				published_at: new Date(now.getTime() - 2000),
			}),
		]);

		const service = new NewsService(prisma as never, cache, new NewsRerankService());
		const page2 = await service.getNews(new QueryOptions({ page: 2, limit: 2 }));
		const page3 = await service.getNews(new QueryOptions({ page: 3, limit: 2 }));

		expect(page2.map((n) => n.id)).toEqual(['n3']);
		expect(page3).toEqual([]);
	});

	it('falls back to paginated prisma query beyond 200 candidates without overwriting cache and respects showReadArticles=false', async () => {
		const now = new Date();
		const prisma = createPrismaMock();
		const cache = createMemoryCache();
		const windowRows = Array.from({ length: 200 }, (_, i) =>
			makePrismaNewsRow(`n-${i}`, {
				category_id: `c-${i % 5}`,
				source: `s-${i % 5}`,
				published_at: new Date(now.getTime() - i * 1000),
			}),
		);
		const overflowRow = makePrismaNewsRow('n-200', { published_at: new Date(now.getTime() - 300_000) });

		prisma.news.findMany
			.mockResolvedValueOnce(windowRows)
			.mockResolvedValueOnce([overflowRow]);
		prisma.userPreference.findUnique.mockResolvedValueOnce({ show_read_articles: false });

		const service = new NewsService(prisma as never, cache, new NewsRerankService());
		const overflow = await service.getNews(new QueryOptions({ page: 21, limit: 10 }), 'user-1');

		expect(overflow.map((n) => n.id)).toEqual(['n-200']);
		expect(cache.set).toHaveBeenCalledTimes(1);
		expect(prisma.news.findMany).toHaveBeenNthCalledWith(
			2,
			expect.objectContaining({
				skip: 200,
				take: 10,
				where: expect.objectContaining({
					read_articles: { none: { user_id: 'user-1' } },
				}),
				orderBy: { published_at: 'desc' },
			}),
		);
	});
});
