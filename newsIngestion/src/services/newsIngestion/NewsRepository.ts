import { PrismaService } from '../PrismaService.js';
import { Category } from '../../models/entities/Category.js';
import { NormalizedNews } from './NewsNormalizer.js';
import { CategoryMapper } from '../../mappers/CategoryMapper.js';
import { normalizeUrl } from './newsHelpers.js';

export class NewsRepository {
	private readonly prisma: PrismaService;
	private categories: ReadonlyArray<Category> = Object.freeze([]);
	private categoriesInitialization?: Promise<void>;

	constructor(prisma: PrismaService = PrismaService.getInstance()) {
		this.prisma = prisma;
	}

	async initialize(): Promise<void> {
		if (!this.categoriesInitialization) {
			this.categoriesInitialization = this.loadCategories();
		}

		await this.categoriesInitialization;
	}

	private async loadCategories(): Promise<void> {
		const categories = (await this.prisma.category.findMany()).map(CategoryMapper.fromPrisma);
		this.categories = Object.freeze(categories);
	}

	private resolveCategoryId(categoryName: string): string | null {
		const findByName = (name: string) =>
			this.categories.find((cat) => cat.getName() === name)?.getId() ?? null;

		const direct = findByName(categoryName);
		if (direct) return direct;

		const mapped = findByName(CategoryMapper.toSystemCategory(categoryName, 'general'));
		if (mapped) return mapped;

		return findByName('general');
	}

	async saveMany(newsItems: NormalizedNews[]) {
		await this.initialize();

		const itemsWithUrls: Array<NormalizedNews & { url: string }> = [];
		for (const item of newsItems) {
			const canonicalUrl = normalizeUrl(item.url);
			if (!canonicalUrl) {
				console.warn(
					`⚠️ Notícia ignorada por URL inválida ou ausente: ${item.title ?? 'sem título'}`,
				);
				continue;
			}
			itemsWithUrls.push({ ...item, url: canonicalUrl });
		}

		if (itemsWithUrls.length === 0) {
			console.log('✅ 0 notícias salvas no banco de dados.');
			return { count: 0 };
		}

		const existingNews = await this.prisma.news.findMany({
			where: { url: { in: itemsWithUrls.map((item) => item.url) } },
			select: { url: true },
		});
		const existingUrls = new Set(existingNews.map((item) => normalizeUrl(item.url) ?? item.url));
		const batchUrls = new Set<string>();

		const data = [];
		for (const item of itemsWithUrls) {
			if (existingUrls.has(item.url) || batchUrls.has(item.url)) {
				continue;
			}

			const categoryId = this.resolveCategoryId(item.category);
			if (!categoryId) {
				console.warn(
					`⚠️ Notícia ignorada: categoria "${item.category}" e fallback "general" não existem no banco.`,
				);
				continue;
			}

			batchUrls.add(item.url);
			data.push({
				...(item.id ? { id: item.id } : {}),
				category_id: categoryId,
				title: item.title || item.description || '',
				description: item.description || '',
				url: item.url,
				author: item.author,
				image_url: item.image_url || 'https://via.placeholder.com/800x400',
				language: item.language || 'pt-BR',
				source: item.source,
				published_at: item.published_at,
			});
		}

		const result =
			data.length === 0
				? { count: 0 }
				: await this.prisma.news.createMany({ data, skipDuplicates: true });
		console.log(`✅ ${result.count} notícias salvas no banco de dados.`);
		return result;
	}
}
