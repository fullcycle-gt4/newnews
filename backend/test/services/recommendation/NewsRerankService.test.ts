import { describe, expect, it } from '@jest/globals';
import { News } from '../../../src/models/entities/News.js';
import {
	NewsRerankService,
	type NewsCandidate,
	type UserRerankContext,
} from '../../../src/services/recommendation/NewsRerankService.js';

const NOW = new Date('2026-12-21T12:00:00.000Z');

function hoursAgo(hours: number): Date {
	return new Date(NOW.getTime() - hours * 3_600_000);
}

function makeCandidate(
	overrides: Omit<Partial<News>, 'published_at'> & {
		id: string;
		category_id?: string;
		source?: string;
		published_at?: Date | string;
		bookmarkCount?: number;
		readCount?: number;
	},
): NewsCandidate {
	const {
		bookmarkCount = 0,
		readCount = 0,
		category_id = 'cat-tech',
		source = 'Source A',
		published_at = NOW,
		...newsOverrides
	} = overrides;

	const news = new News(
		newsOverrides.id,
		category_id,
		newsOverrides.title ?? `Title ${newsOverrides.id}`,
		newsOverrides.description ?? `Description ${newsOverrides.id}`,
		newsOverrides.url ?? `https://example.com/${newsOverrides.id}`,
		newsOverrides.author ?? 'Author',
		newsOverrides.image_url ?? 'https://example.com/img.png',
		newsOverrides.language ?? 'pt',
		source,
		published_at as Date,
	);

	return { news, bookmarkCount, readCount };
}

function makeContext(overrides: Partial<UserRerankContext> = {}): UserRerankContext {
	return {
		showReadArticles: true,
		followedCategoryIds: new Set(),
		categoryAffinity: new Map(),
		sourceAffinity: new Map(),
		readNewsIds: new Set(),
		...overrides,
	};
}

describe('NewsRerankService', () => {
	const service = new NewsRerankService();

	it('returns empty array when candidates is empty', () => {
		expect(service.rerank([], undefined, NOW)).toEqual([]);
	});

	it('prioritizes more recent news for guests when popularity is equal', () => {
		const candidates = [
			makeCandidate({ id: 'old', category_id: 'cat-1', source: 'S1', published_at: hoursAgo(36) }),
			makeCandidate({ id: 'new', category_id: 'cat-2', source: 'S2', published_at: hoursAgo(1) }),
			makeCandidate({ id: 'mid', category_id: 'cat-3', source: 'S3', published_at: hoursAgo(12) }),
		];

		const ranked = service.rerank(candidates, undefined, NOW);
		expect(ranked.map((n) => n.id)).toEqual(['new', 'mid', 'old']);
	});

	it('handles ISO string published_at values from Redis cache identically to Date', () => {
		const candidates = [
			makeCandidate({
				id: 'older-iso',
				category_id: 'cat-1',
				source: 'S1',
				published_at: hoursAgo(10).toISOString(),
			}),
			makeCandidate({
				id: 'newer-iso',
				category_id: 'cat-2',
				source: 'S2',
				published_at: hoursAgo(1).toISOString(),
			}),
		];

		const ranked = service.rerank(candidates, undefined, NOW);
		expect(ranked.map((n) => n.id)).toEqual(['newer-iso', 'older-iso']);
	});

	it('boosts popular news with bookmarks weighted higher than reads without letting viral news crush very recent items', () => {
		const sameAge = [
			makeCandidate({
				id: 'reads-only',
				category_id: 'cat-1',
				source: 'S1',
				published_at: hoursAgo(4),
				readCount: 10,
			}),
			makeCandidate({
				id: 'bookmarked',
				category_id: 'cat-2',
				source: 'S2',
				published_at: hoursAgo(4),
				bookmarkCount: 10,
			}),
		];
		expect(service.rerank(sameAge, undefined, NOW).map((n) => n.id)).toEqual([
			'bookmarked',
			'reads-only',
		]);

		const viralVsFresh = [
			makeCandidate({
				id: 'viral-old',
				category_id: 'cat-1',
				source: 'S1',
				published_at: hoursAgo(72),
				bookmarkCount: 1000,
				readCount: 5000,
			}),
			makeCandidate({
				id: 'fresh',
				category_id: 'cat-2',
				source: 'S2',
				published_at: hoursAgo(1),
				bookmarkCount: 0,
				readCount: 0,
			}),
		];
		expect(service.rerank(viralVsFresh, undefined, NOW).map((n) => n.id)).toEqual([
			'fresh',
			'viral-old',
		]);
	});

	it('penalizes consecutive duplicate category and source for diversity', () => {
		const candidates = [
			makeCandidate({ id: 't1', category_id: 'cat-tech', source: 'S1', published_at: hoursAgo(1) }),
			makeCandidate({ id: 't2', category_id: 'cat-tech', source: 'S1', published_at: hoursAgo(1.2) }),
			makeCandidate({ id: 's1', category_id: 'cat-sport', source: 'S2', published_at: hoursAgo(2) }),
		];

		const ranked = service.rerank(candidates, undefined, NOW);
		expect(ranked.map((n) => n.id)).toEqual(['t1', 's1', 't2']);
	});

	it('boosts followed categories for authenticated users', () => {
		const candidates = [
			makeCandidate({ id: 'general-fresh', category_id: 'cat-general', source: 'S1', published_at: hoursAgo(1) }),
			makeCandidate({ id: 'followed-older', category_id: 'cat-science', source: 'S2', published_at: hoursAgo(12) }),
		];

		const ranked = service.rerank(
			candidates,
			makeContext({ followedCategoryIds: new Set(['cat-science']) }),
			NOW,
		);
		expect(ranked.map((n) => n.id)).toEqual(['followed-older', 'general-fresh']);
	});

	it('boosts implicit affinity from category and source history', () => {
		const candidates = [
			makeCandidate({ id: 'neutral', category_id: 'cat-a', source: 'S1', published_at: hoursAgo(4) }),
			makeCandidate({ id: 'affinity', category_id: 'cat-b', source: 'S2', published_at: hoursAgo(4) }),
		];

		const ranked = service.rerank(
			candidates,
			makeContext({
				categoryAffinity: new Map([['cat-b', 6]]),
				sourceAffinity: new Map([['S2', 4]]),
			}),
			NOW,
		);
		expect(ranked.map((n) => n.id)).toEqual(['affinity', 'neutral']);
	});

	it('filters out read articles when showReadArticles is false', () => {
		const candidates = [
			makeCandidate({ id: 'read-1', category_id: 'cat-1', source: 'S1', published_at: hoursAgo(1) }),
			makeCandidate({ id: 'unread-1', category_id: 'cat-2', source: 'S2', published_at: hoursAgo(2) }),
		];

		const ranked = service.rerank(
			candidates,
			makeContext({ showReadArticles: false, readNewsIds: new Set(['read-1']) }),
			NOW,
		);
		expect(ranked.map((n) => n.id)).toEqual(['unread-1']);
	});

	it('keeps read articles with penalty when showReadArticles is true', () => {
		const candidates = [
			makeCandidate({ id: 'read-fresh', category_id: 'cat-1', source: 'S1', published_at: hoursAgo(1) }),
			makeCandidate({ id: 'unread-slightly-older', category_id: 'cat-2', source: 'S2', published_at: hoursAgo(2) }),
		];

		const ranked = service.rerank(
			candidates,
			makeContext({ showReadArticles: true, readNewsIds: new Set(['read-fresh']) }),
			NOW,
		);
		expect(ranked.map((n) => n.id)).toEqual(['unread-slightly-older', 'read-fresh']);
	});

	it('falls back cleanly when user has empty context', () => {
		const candidates = [
			makeCandidate({ id: 'old', category_id: 'cat-1', source: 'S1', published_at: hoursAgo(10) }),
			makeCandidate({ id: 'new', category_id: 'cat-2', source: 'S2', published_at: hoursAgo(1) }),
		];

		const ranked = service.rerank(candidates, makeContext(), NOW);
		expect(ranked.map((n) => n.id)).toEqual(['new', 'old']);
	});

	it('stops early when maxResults is provided', () => {
		const candidates = [
			makeCandidate({ id: 'a', category_id: 'cat-1', source: 'S1', published_at: hoursAgo(1) }),
			makeCandidate({ id: 'b', category_id: 'cat-2', source: 'S2', published_at: hoursAgo(2) }),
			makeCandidate({ id: 'c', category_id: 'cat-3', source: 'S3', published_at: hoursAgo(3) }),
		];

		const ranked = service.rerank(candidates, undefined, NOW, 2);
		expect(ranked.map((n) => n.id)).toEqual(['a', 'b']);
	});
});
