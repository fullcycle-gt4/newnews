import { env } from './config/env.js';
import type { CacheProvider } from './infra/cache.js';
import { createNewsExtractors } from './pipeline/extractors/index.js';
import type {
	ExtractionResult,
	NewsExtractor,
	NormalizedNews,
	SourceItem,
} from './pipeline/extractors/NewsExtractor.js';
import { runWithConcurrency } from './pipeline/helpers.js';
import { NewsRepository } from './pipeline/loaders/NewsRepository.js';
import { NewsTransformer } from './pipeline/transformers/NewsTransformer.js';
import { NewsValidator } from './pipeline/transformers/NewsValidator.js';

export interface SourceExecutionSummary {
	name: string;
	ok: boolean;
	status?: number;
	itemCount: number;
	error?: string;
}

export interface NewsIngestorSummary {
	totalSources: number;
	enabledSources: number;
	skippedSources: number;
	failedSources: number;
	timedOut: boolean;
	fetchedCount: number;
	validCount: number;
	savedCount: number;
	sourceResults: SourceExecutionSummary[];
}

export interface NewsIngestorOptions {
	extractors?: NewsExtractor[];
	validator?: Pick<NewsValidator, 'validate'>;
	transformer?: Pick<NewsTransformer, 'transformMany'>;
	loader?: Pick<NewsRepository, 'saveMany'>;
	cache?: CacheProvider;
	concurrency?: number;
	runTimeoutMs?: number;
}

const CANDIDATES_CACHE_PATTERN = 'news:candidates:*';

interface GlobalTimeout {
	signal: AbortSignal;
	isTimedOut: () => boolean;
	clear: () => void;
}

interface CollectedExtractions {
	fetchedItems: SourceItem[];
	failedSources: number;
	sourceResults: SourceExecutionSummary[];
}

function createGlobalTimeout(timeoutMs: number): GlobalTimeout {
	const controller = new AbortController();
	let timedOut = false;

	const timeoutId = setTimeout(() => {
		timedOut = true;
		controller.abort(new Error(`Global timeout after ${timeoutMs}ms.`));
	}, timeoutMs);

	return {
		signal: controller.signal,
		isTimedOut: () => timedOut,
		clear: () => clearTimeout(timeoutId),
	};
}

function toSourceSummary(
	sourceName: string,
	result: PromiseSettledResult<ExtractionResult>,
): { summary: SourceExecutionSummary; items: SourceItem[] } {
	if (result.status === 'rejected') {
		const message = result.reason instanceof Error ? result.reason.message : String(result.reason);
		console.error(`❌ Source "${sourceName}" threw an exception: ${message}`);
		return {
			items: [],
			summary: { name: sourceName, ok: false, itemCount: 0, error: message },
		};
	}

	const extraction = result.value;
	if (!extraction.ok) {
		console.error(
			`❌ Source "${sourceName}" failed (status=${extraction.status ?? 'n/a'}): ${extraction.error ?? 'unknown error'}`,
		);
		return {
			items: [],
			summary: {
				name: sourceName,
				ok: false,
				status: extraction.status,
				itemCount: 0,
				error: extraction.error,
			},
		};
	}

	return {
		items: extraction.items,
		summary: {
			name: sourceName,
			ok: true,
			status: extraction.status,
			itemCount: extraction.items.length,
		},
	};
}

export class NewsIngestor {
	private readonly extractors: NewsExtractor[];
	private readonly validator: Pick<NewsValidator, 'validate'>;
	private readonly transformer: Pick<NewsTransformer, 'transformMany'>;
	private readonly loader: Pick<NewsRepository, 'saveMany'>;
	private readonly cache?: CacheProvider;
	private readonly concurrency: number;
	private readonly runTimeoutMs: number;
	private isRunning = false;

	constructor(options: NewsIngestorOptions = {}) {
		this.extractors = options.extractors ?? createNewsExtractors();
		this.validator = options.validator ?? new NewsValidator();
		this.transformer = options.transformer ?? new NewsTransformer();
		this.loader = options.loader ?? new NewsRepository();
		this.cache = options.cache;
		this.concurrency = options.concurrency ?? env.RSS_CONCURRENCY;
		this.runTimeoutMs = options.runTimeoutMs ?? env.INGESTION_TIMEOUT_MS;
	}

	async runOnce(): Promise<NewsIngestorSummary | null> {
		if (this.isRunning) {
			console.warn('⚠️ Previous ingestion cycle is still running; skipping this cycle.');
			return null;
		}

		this.isRunning = true;
		const timeout = createGlobalTimeout(this.runTimeoutMs);

		try {
			const enabledExtractors = this.extractors.filter((extractor) => extractor.isEnabled());
			const skippedSources = this.extractors.length - enabledExtractors.length;

			const rawResults = await this.fetchFromExtractors(enabledExtractors, timeout.signal);
			const { fetchedItems, failedSources, sourceResults } = this.collectResults(
				enabledExtractors,
				rawResults,
			);

			const transformedArticles = this.transformer.transformMany(fetchedItems);
			const validArticles = transformedArticles
				.map((article) => this.validator.validate(article))
				.filter((article): article is NormalizedNews => article !== null);

			const savedCount = await this.saveAndInvalidateCache(validArticles);

			const summary: NewsIngestorSummary = {
				totalSources: this.extractors.length,
				enabledSources: enabledExtractors.length,
				skippedSources,
				failedSources,
				timedOut: timeout.isTimedOut(),
				fetchedCount: fetchedItems.length,
				validCount: validArticles.length,
				savedCount,
				sourceResults,
			};

			console.log(
				`📊 Ingestion summary: sources=${summary.enabledSources}/${summary.totalSources} (skipped=${summary.skippedSources}, failed=${summary.failedSources}, timedOut=${summary.timedOut}), fetched=${summary.fetchedCount}, valid=${summary.validCount}, saved=${summary.savedCount}`,
			);

			return summary;
		} finally {
			timeout.clear();
			this.isRunning = false;
		}
	}

	private fetchFromExtractors(
		extractors: NewsExtractor[],
		signal: AbortSignal,
	): Promise<PromiseSettledResult<ExtractionResult>[]> {
		return runWithConcurrency(extractors, this.concurrency, (extractor) => {
			if (signal.aborted) {
				return Promise.resolve({
					ok: false,
					items: [],
					error: `Execution aborted due to global timeout (${this.runTimeoutMs}ms).`,
				});
			}
			return extractor.fetchLatestNews({ signal });
		});
	}

	private collectResults(
		extractors: NewsExtractor[],
		results: PromiseSettledResult<ExtractionResult>[],
	): CollectedExtractions {
		const fetchedItems: SourceItem[] = [];
		const sourceResults: SourceExecutionSummary[] = [];
		let failedSources = 0;

		results.forEach((result, index) => {
			const sourceName = extractors[index]?.name ?? 'unknown';
			const { summary, items } = toSourceSummary(sourceName, result);

			sourceResults.push(summary);
			if (summary.ok) {
				fetchedItems.push(...items);
			} else {
				failedSources += 1;
			}
		});

		return { fetchedItems, failedSources, sourceResults };
	}

	private async saveAndInvalidateCache(articles: NormalizedNews[]): Promise<number> {
		if (articles.length === 0) {
			return 0;
		}

		const { count } = await this.loader.saveMany(articles);
		if (count > 0 && this.cache) {
			await this.cache.delByPattern(CANDIDATES_CACHE_PATTERN);
		}
		return count;
	}
}

export function createNewsIngestor(cache?: CacheProvider): NewsIngestor {
	return new NewsIngestor({ cache });
}
