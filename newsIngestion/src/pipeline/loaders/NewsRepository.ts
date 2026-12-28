import type { PrismaClient } from '../../../generated/prisma/client.js';
import { prisma as defaultPrisma } from '../../infra/prisma.js';
import { toSystemCategory } from '../categories.js';
import type { NormalizedNews } from '../extractors/NewsExtractor.js';
import { normalizeUrl } from '../helpers.js';

const CATEGORY_CACHE_TTL_MS = 5 * 60 * 1000;

interface CategoryRecord {
	id: string;
	name: string;
}

export class NewsRepository {
	private readonly prisma: PrismaClient;
	private categories: ReadonlyArray<CategoryRecord> = Object.freeze([]);
	private categoriesLoadedAt = 0;
	private categoriesLoading?: Promise<void>;

	constructor(prisma: PrismaClient = defaultPrisma) {
		this.prisma = prisma;
	}

	async initialize(): Promise<void> {
		const isExpired =
			this.categories.length === 0 || Date.now() - this.categoriesLoadedAt >= CATEGORY_CACHE_TTL_MS;

		if (!isExpired) {
			return;
		}

		if (!this.categoriesLoading) {
			this.categoriesLoading = this.loadCategories().finally(() => {
				this.categoriesLoading = undefined;
			});
		}

		await this.categoriesLoading;
	}

	private async loadCategories(): Promise<void> {
		const categories = await this.prisma.category.findMany({
			select: { id: true, name: true },
		});
		this.categories = Object.freeze(categories);
		this.categoriesLoadedAt = Date.now();
	}

	private resolveCategoryId(categoryName: string): string | null {
		const findByName = (name: string) =>
			this.categories.find((cat) => cat.name === name)?.id ?? null;

		const direct = findByName(categoryName);
		if (direct) return direct;

		const mappedName = toSystemCategory(categoryName, 'general');
		const mapped = findByName(mappedName);
		if (mapped) return mapped;

		return findByName('general');
	}

	async saveMany(newsItems: NormalizedNews[]) {
		await this.initialize();

		if (newsItems.length === 0) {
			console.log('✅ 0 articles saved to the database.');
			return { count: 0 };
		}

		const existingUrls = await this.fetchExistingUrls(newsItems);
		const data = this.buildInsertRecords(newsItems, existingUrls);

		const result =
			data.length === 0
				? { count: 0 }
				: await this.prisma.news.createMany({ data, skipDuplicates: true });

		console.log(`✅ ${result.count} articles saved to the database.`);
		return result;
	}

	private async fetchExistingUrls(newsItems: NormalizedNews[]): Promise<Set<string>> {
		const candidateUrls = Array.from(new Set(newsItems.map((item) => item.url)));
		const existingNews = await this.prisma.news.findMany({
			where: { url: { in: candidateUrls } },
			select: { url: true },
		});
		return new Set(existingNews.map((item) => normalizeUrl(item.url) ?? item.url));
	}

	private buildInsertRecords(newsItems: NormalizedNews[], existingUrls: Set<string>) {
		const records = [];

		for (const item of newsItems) {
			if (existingUrls.has(item.url)) {
				continue;
			}

			const categoryId = this.resolveCategoryId(item.category);
			if (!categoryId) {
				console.warn(
					`⚠️ Article skipped: category "${item.category}" and fallback "general" do not exist in the database.`,
				);
				continue;
			}

			records.push({
				category_id: categoryId,
				title: item.title,
				description: item.description,
				url: item.url,
				author: item.author,
				image_url: item.image_url,
				language: item.language,
				source: item.source,
				published_at: item.published_at,
			});
		}

		return records;
	}
}
