import { News } from '../../models/entities/News.js';
import type { PrismaService } from '../PrismaService.js';

export interface NewsCandidate {
	news: News;
	bookmarkCount: number;
	readCount: number;
}

export interface UserRerankContext {
	showReadArticles: boolean;
	followedCategoryIds: Set<string>;
	categoryAffinity: Map<string, number>;
	sourceAffinity: Map<string, number>;
	readNewsIds: Set<string>;
}

interface ScoredCandidate {
	candidate: NewsCandidate;
	publishedMs: number;
	baseScore: number;
}

const MS_PER_HOUR = 3_600_000;
const RECENCY_HALF_LIFE_HOURS = 24;
const RECENCY_WEIGHT = 3.0;
const POPULARITY_NORM_DENOM = Math.log1p(50);
const POPULARITY_WEIGHT = 1.5;
const FOLLOWED_CATEGORY_BOOST = 3.5;
const CATEGORY_AFFINITY_FACTOR = 0.4;
const CATEGORY_AFFINITY_CAP = 1.2;
const SOURCE_AFFINITY_FACTOR = 0.25;
const SOURCE_AFFINITY_CAP = 0.8;
const READ_PENALTY = 1.0;
const USER_HISTORY_LIMIT = 200;
const BOOKMARK_AFFINITY_WEIGHT = 2;
const READ_AFFINITY_WEIGHT = 1;
const CONSECUTIVE_CATEGORY_PENALTY = 0.8;
const CONSECUTIVE_SOURCE_PENALTY = 0.5;
const RECENT_WINDOW_SIZE = 3;
const RECENT_CATEGORY_PENALTY = 0.2;
const RECENT_SOURCE_PENALTY = 0.15;

export class NewsRerankService {
	public async loadUserContext(
		prisma: PrismaService,
		userId: string,
		candidateIds: string[],
	): Promise<UserRerankContext> {
		const [preference, followedCategories, bookmarks, recentReads, readsInWindow] =
			await Promise.all([
				prisma.userPreference.findUnique({
					where: { user_id: userId },
					select: { show_read_articles: true },
				}),
				prisma.userCategory.findMany({
					where: { user_id: userId },
					select: { category_id: true },
				}),
				prisma.bookmark.findMany({
					where: { user_id: userId },
					take: USER_HISTORY_LIMIT,
					orderBy: { created_at: 'desc' },
					select: { news: { select: { category_id: true, source: true } } },
				}),
				prisma.readArticle.findMany({
					where: { user_id: userId },
					take: USER_HISTORY_LIMIT,
					orderBy: { read_at: 'desc' },
					select: { news: { select: { category_id: true, source: true } } },
				}),
				prisma.readArticle.findMany({
					where: { user_id: userId, news_id: { in: candidateIds } },
					select: { news_id: true },
				}),
			]);

		const categoryAffinity = new Map<string, number>();
		const sourceAffinity = new Map<string, number>();

		for (const item of bookmarks) {
			this.addAffinity(categoryAffinity, item.news.category_id, BOOKMARK_AFFINITY_WEIGHT);
			this.addAffinity(sourceAffinity, item.news.source, BOOKMARK_AFFINITY_WEIGHT);
		}

		for (const item of recentReads) {
			this.addAffinity(categoryAffinity, item.news.category_id, READ_AFFINITY_WEIGHT);
			this.addAffinity(sourceAffinity, item.news.source, READ_AFFINITY_WEIGHT);
		}

		return {
			showReadArticles: preference?.show_read_articles ?? true,
			followedCategoryIds: new Set(followedCategories.map(({ category_id }) => category_id)),
			categoryAffinity,
			sourceAffinity,
			readNewsIds: new Set(readsInWindow.map(({ news_id }) => news_id)),
		};
	}

	private addAffinity(map: Map<string, number>, key: string, weight: number): void {
		map.set(key, (map.get(key) ?? 0) + weight);
	}

	public rerank(
		candidates: NewsCandidate[],
		context?: UserRerankContext,
		now: Date = new Date(),
		maxResults?: number,
	): News[] {
		if (candidates.length === 0) {
			return [];
		}

		const nowMs = now.getTime();
		const filtered =
			context && !context.showReadArticles
				? candidates.filter((candidate) => !context.readNewsIds.has(candidate.news.id))
				: candidates;

		if (filtered.length === 0) {
			return [];
		}

		const scored: ScoredCandidate[] = filtered
			.map((candidate) => {
				const publishedMs = this.toTimestampMs(candidate.news.published_at);
				return {
					candidate,
					publishedMs,
					baseScore: this.calculateBaseScore(candidate, publishedMs, nowMs, context),
				};
			})
			.sort((a, b) => {
				if (b.publishedMs !== a.publishedMs) {
					return b.publishedMs - a.publishedMs;
				}
				return a.candidate.news.id.localeCompare(b.candidate.news.id);
			});

		const targetLength =
			maxResults !== undefined ? Math.min(scored.length, Math.max(0, maxResults)) : scored.length;

		return this.selectWithDiversity(scored, targetLength);
	}

	private calculateBaseScore(
		candidate: NewsCandidate,
		publishedMs: number,
		nowMs: number,
		context?: UserRerankContext,
	): number {
		const { news, bookmarkCount, readCount } = candidate;
		const ageHours = Math.max(0, (nowMs - publishedMs) / MS_PER_HOUR);
		const recencyScore = Math.exp(-ageHours / RECENCY_HALF_LIFE_HOURS) * RECENCY_WEIGHT;

		const popularityRaw = Math.log1p(bookmarkCount * 2 + readCount);
		const popularityScore =
			Math.min(popularityRaw / POPULARITY_NORM_DENOM, 1.0) * POPULARITY_WEIGHT;

		let score = recencyScore + popularityScore;

		if (context) {
			if (context.followedCategoryIds.has(news.category_id)) {
				score += FOLLOWED_CATEGORY_BOOST;
			}

			const categoryWeight = context.categoryAffinity.get(news.category_id) ?? 0;
			if (categoryWeight > 0) {
				score += Math.min(
					Math.log1p(categoryWeight) * CATEGORY_AFFINITY_FACTOR,
					CATEGORY_AFFINITY_CAP,
				);
			}

			const sourceWeight = context.sourceAffinity.get(news.source) ?? 0;
			if (sourceWeight > 0) {
				score += Math.min(
					Math.log1p(sourceWeight) * SOURCE_AFFINITY_FACTOR,
					SOURCE_AFFINITY_CAP,
				);
			}

			if (context.showReadArticles && context.readNewsIds.has(news.id)) {
				score -= READ_PENALTY;
			}
		}

		return score;
	}

	private selectWithDiversity(scored: ScoredCandidate[], targetLength: number): News[] {
		const remaining = [...scored];
		const selected: News[] = [];

		while (selected.length < targetLength && remaining.length > 0) {
			const last = selected[selected.length - 1];
			const recentWindow = selected.slice(-RECENT_WINDOW_SIZE);

			let bestIndex = 0;
			let bestScore = -Infinity;

			for (let i = 0; i < remaining.length; i++) {
				const item = remaining[i];
				const news = item.candidate.news;
				let adjusted = item.baseScore;

				if (last) {
					if (news.category_id === last.category_id) {
						adjusted -= CONSECUTIVE_CATEGORY_PENALTY;
					}
					if (news.source === last.source) {
						adjusted -= CONSECUTIVE_SOURCE_PENALTY;
					}

					const priorWindow = recentWindow.slice(0, -1);
					for (const prev of priorWindow) {
						if (news.category_id === prev.category_id) {
							adjusted -= RECENT_CATEGORY_PENALTY;
						}
						if (news.source === prev.source) {
							adjusted -= RECENT_SOURCE_PENALTY;
						}
					}
				}

				if (adjusted > bestScore) {
					bestScore = adjusted;
					bestIndex = i;
				}
			}

			const [picked] = remaining.splice(bestIndex, 1);
			selected.push(picked.candidate.news);
		}

		return selected;
	}

	private toTimestampMs(value: Date | string): number {
		return typeof value === 'string' ? Date.parse(value) : value.getTime();
	}
}
