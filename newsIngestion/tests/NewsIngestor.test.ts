import { NewsIngestor } from '../src/NewsIngestor.js';
import type { CacheProvider } from '../src/infra/cache.js';
import type {
	FetchNewsOptions,
	NewsExtractor,
	SourceItem,
} from '../src/pipeline/extractors/NewsExtractor.js';

function makeSourceItem(overrides: Partial<SourceItem> = {}): SourceItem {
	return {
		title: 'Valid news article for pipeline',
		description: 'Valid article description.',
		url: 'https://portal.com/article-1',
		publishedAt: new Date('2026-05-01T12:00:00.000Z'),
		author: 'Editorial Staff',
		imageUrl: 'https://cdn.example.com/cover.jpg',
		outlet: 'portal.com',
		outletId: 'portal',
		language: 'pt-BR',
		category: ['general'],
		defaultCategory: 'general',
		...overrides,
	};
}

describe('NewsIngestor', () => {
	let consoleLog: jest.SpyInstance;
	let consoleWarn: jest.SpyInstance;
	let consoleError: jest.SpyInstance;

	beforeEach(() => {
		consoleLog = jest.spyOn(console, 'log').mockImplementation(() => undefined);
		consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
		consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
	});

	afterEach(() => {
		consoleLog.mockRestore();
		consoleWarn.mockRestore();
		consoleError.mockRestore();
	});

	it('should distinguish empty source (ok=true), HTTP error (ok=false), exception, and item without date', async () => {
		const disabledFetch = jest.fn();
		const extractors = [
			{
				name: 'disabled',
				isEnabled: () => false,
				fetchLatestNews: disabledFetch,
			},
			{
				name: 'empty',
				isEnabled: () => true,
				fetchLatestNews: async () => ({ ok: true, items: [], status: 200 }),
			},
			{
				name: 'forbidden',
				isEnabled: () => true,
				fetchLatestNews: async () => ({
					ok: false,
					items: [],
					status: 403,
					error: 'HTTP 403 Forbidden',
				}),
			},
			{
				name: 'throwing',
				isEnabled: () => true,
				fetchLatestNews: async () => {
					throw new Error('network unavailable');
				},
			},
			{
				name: 'ok',
				isEnabled: () => true,
				fetchLatestNews: async () => ({
					ok: true,
					status: 200,
					items: [
						makeSourceItem({
							url: 'http://www.portal.com.br/ok-1/?utm_source=rss',
							publishedAt: null,
						}),
						makeSourceItem({ url: 'https://portal.com.br/ok-1/amp/' }),
						makeSourceItem({ url: 'invalid', title: null }),
					],
				}),
			},
		] as unknown as NewsExtractor[];

		const loader = {
			saveMany: jest.fn().mockResolvedValue({ count: 1 }),
		};
		const cache: CacheProvider = {
			delByPattern: jest.fn().mockResolvedValue(undefined),
			disconnect: jest.fn().mockResolvedValue(undefined),
		};

		const ingestor = new NewsIngestor({
			extractors,
			loader,
			cache,
			concurrency: 2,
		});

		const summary = await ingestor.runOnce();

		expect(disabledFetch).not.toHaveBeenCalled();
		expect(loader.saveMany).toHaveBeenCalledTimes(1);
		const savedBatch = loader.saveMany.mock.calls[0][0] as Array<{
			url: string;
			published_at: Date;
		}>;
		expect(savedBatch).toHaveLength(1);
		expect(savedBatch[0].url).toBe('https://portal.com.br/ok-1');
		expect(savedBatch[0].published_at).toBeInstanceOf(Date);
		expect(Number.isNaN(savedBatch[0].published_at.getTime())).toBe(false);

		expect(cache.delByPattern).toHaveBeenCalledWith('news:candidates:*');
		expect(summary).toEqual({
			totalSources: 5,
			enabledSources: 4,
			skippedSources: 1,
			failedSources: 2,
			timedOut: false,
			fetchedCount: 3,
			validCount: 1,
			savedCount: 1,
			sourceResults: [
				{ name: 'empty', ok: true, status: 200, itemCount: 0 },
				{ name: 'forbidden', ok: false, status: 403, itemCount: 0, error: 'HTTP 403 Forbidden' },
				{ name: 'throwing', ok: false, itemCount: 0, error: 'network unavailable' },
				{ name: 'ok', ok: true, status: 200, itemCount: 3 },
			],
		});
	});

	it('should abort execution when runTimeoutMs is reached and record timedOut=true', async () => {
		const queuedFetch = jest.fn();
		const extractors = [
			{
				name: 'slow',
				isEnabled: () => true,
				fetchLatestNews: (options?: FetchNewsOptions) =>
					new Promise((resolve) => {
						options?.signal?.addEventListener('abort', () => {
							resolve({
								ok: false,
								items: [],
								error: 'Execution aborted due to global timeout.',
							});
						});
					}),
			},
			{
				name: 'queued',
				isEnabled: () => true,
				fetchLatestNews: queuedFetch,
			},
		] as unknown as NewsExtractor[];

		const loader = {
			saveMany: jest.fn().mockResolvedValue({ count: 0 }),
		};

		const ingestor = new NewsIngestor({
			extractors,
			loader,
			concurrency: 1,
			runTimeoutMs: 30,
		});

		const summary = await ingestor.runOnce();

		expect(summary?.timedOut).toBe(true);
		expect(summary?.failedSources).toBe(2);
		expect(queuedFetch).not.toHaveBeenCalled();
		expect(loader.saveMany).not.toHaveBeenCalled();
	});

	it('should not invalidate cache when no new articles are saved', async () => {
		const loader = {
			saveMany: jest.fn().mockResolvedValue({ count: 0 }),
		};
		const cache: CacheProvider = {
			delByPattern: jest.fn().mockResolvedValue(undefined),
			disconnect: jest.fn().mockResolvedValue(undefined),
		};

		const ingestor = new NewsIngestor({
			extractors: [
				{
					name: 'ok',
					isEnabled: () => true,
					fetchLatestNews: async () => ({ ok: true, status: 200, items: [makeSourceItem()] }),
				},
			] as unknown as NewsExtractor[],
			loader,
			cache,
		});

		await ingestor.runOnce();
		expect(cache.delByPattern).not.toHaveBeenCalled();
	});

	it('should avoid overlapping concurrent executions in runOnce()', async () => {
		let resolveFirst!: (value: { ok: true; items: SourceItem[]; status: number }) => void;
		const fetchMock = jest
			.fn()
			.mockImplementationOnce(
				() =>
					new Promise<{ ok: true; items: SourceItem[]; status: number }>((resolve) => {
						resolveFirst = resolve;
					}),
			)
			.mockResolvedValue({ ok: true, status: 200, items: [makeSourceItem()] });

		const loader = {
			saveMany: jest.fn().mockResolvedValue({ count: 1 }),
		};

		const ingestor = new NewsIngestor({
			extractors: [
				{
					name: 'slow',
					isEnabled: () => true,
					fetchLatestNews: fetchMock,
				},
			] as unknown as NewsExtractor[],
			loader,
		});

		const firstRun = ingestor.runOnce();
		const overlappingRun = await ingestor.runOnce();

		expect(overlappingRun).toBeNull();
		expect(fetchMock).toHaveBeenCalledTimes(1);

		resolveFirst({ ok: true, status: 200, items: [makeSourceItem()] });
		await firstRun;

		const nextRun = await ingestor.runOnce();
		expect(nextRun?.savedCount).toBe(1);
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});
});
