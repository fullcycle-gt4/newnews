import { env } from '../../config/env.js';
import { CurrentsApiClient } from './CurrentsApiClient.js';
import { NewsNormalizer, type NormalizedNews } from './NewsNormalizer.js';
import { NewsValidator } from './NewsValidator.js';
import { NewsRepository } from './NewsRepository.js';
import { runWithConcurrency } from './newsHelpers.js';
import { RssNewsSource } from './sources/RssNewsSource.js';
import { RSS_FEEDS } from './sources/rssFeeds.js';
import type { CacheProvider } from '../cache/CacheProvider.js';
import { createCacheProvider } from '../cache/createCacheProvider.js';

export interface NewsIngestionPipelineOptions {
	apiClient?: Pick<CurrentsApiClient, 'fetchLatestNews'>;
	rssSources?: RssNewsSource[];
	normalizer?: Pick<NewsNormalizer, 'normalize'>;
	validator?: Pick<NewsValidator, 'validate'>;
	repository?: Pick<NewsRepository, 'saveMany'>;
	concurrency?: number;
}

export class NewsIngestionPipeline {
	private readonly repository: Pick<NewsRepository, 'saveMany'>;
	private readonly apiClient: Pick<CurrentsApiClient, 'fetchLatestNews'>;
	private readonly rssSources: RssNewsSource[];
	private readonly normalizer: Pick<NewsNormalizer, 'normalize'>;
	private readonly validator: Pick<NewsValidator, 'validate'>;
	private readonly cache: CacheProvider;
	private readonly concurrency: number;

	constructor(
		cache: CacheProvider = createCacheProvider(),
		options: NewsIngestionPipelineOptions = {},
	) {
		this.cache = cache;
		this.repository = options.repository ?? new NewsRepository();
		this.apiClient = options.apiClient ?? new CurrentsApiClient();
		this.rssSources =
			options.rssSources ??
			(env.ENABLE_RSS_SOURCES
				? RSS_FEEDS.map(
						(feed) =>
							new RssNewsSource({
								...feed,
								timeoutMs: feed.timeoutMs ?? env.RSS_TIMEOUT_MS,
							}),
					)
				: []);
		this.normalizer = options.normalizer ?? new NewsNormalizer();
		this.validator = options.validator ?? new NewsValidator();
		this.concurrency = options.concurrency ?? env.RSS_CONCURRENCY;
	}

	async execute() {
		console.log('🔄 Iniciando ingestão de notícias...');

		const enabledRssSources = this.rssSources.filter((source) => source.isEnabled());
		const [currentsArticles, rssResults] = await Promise.all([
			this.apiClient.fetchLatestNews().catch((error: unknown) => {
				console.error('❌ Erro ao coletar Currents API:', error);
				return [];
			}),
			runWithConcurrency(enabledRssSources, this.concurrency, (source) => source.fetchLatestNews()),
		]);

		const candidates: NormalizedNews[] = currentsArticles.map((raw) =>
			this.normalizer.normalize(raw),
		);

		rssResults.forEach((result, index) => {
			if (result.status === 'fulfilled') {
				candidates.push(...result.value);
			} else {
				const sourceName = enabledRssSources[index]?.name ?? 'unknown';
				console.error(`❌ Fonte RSS "${sourceName}" falhou:`, result.reason);
			}
		});

		if (candidates.length === 0) {
			console.log('⚠️ Nenhuma notícia obtida das fontes.');
			return;
		}

		const processedItems: NormalizedNews[] = [];
		for (const item of candidates) {
			const validated = this.validator.validate(item);
			if (validated) {
				processedItems.push(validated);
			}
		}

		const result = await this.repository.saveMany(processedItems);
		const savedCount = result.count || 0;

		if (savedCount > 0) {
			await this.cache.delByPattern('news:list:*');
			console.log('🧹 Cache de listagem de notícias invalidado com sucesso.');
		}

		console.log(
			`✨ Ingestão finalizada! ${savedCount}/${processedItems.length} notícias únicas salvas.`,
		);
	}
}
