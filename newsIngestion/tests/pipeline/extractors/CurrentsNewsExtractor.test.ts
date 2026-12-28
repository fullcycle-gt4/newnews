import { CurrentsNewsExtractor } from '../../../src/pipeline/extractors/CurrentsNewsExtractor.js';

describe('CurrentsNewsExtractor', () => {
	const originalFetch = global.fetch;
	let consoleLog: jest.SpyInstance;

	beforeEach(() => {
		consoleLog = jest.spyOn(console, 'log').mockImplementation(() => undefined);
	});

	afterEach(() => {
		global.fetch = originalFetch;
		consoleLog.mockRestore();
	});

	it('should not call fetch when apiKey is empty or whitespace', async () => {
		const fetchMock = jest.fn();
		global.fetch = fetchMock as typeof fetch;

		const source = new CurrentsNewsExtractor({ apiKey: '   ', enabled: true });

		expect(source.isEnabled()).toBe(false);
		await expect(source.fetchLatestNews()).resolves.toEqual({ ok: true, items: [] });
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('should not call fetch when enabled is false even with an apiKey set', async () => {
		const fetchMock = jest.fn();
		global.fetch = fetchMock as typeof fetch;

		const source = new CurrentsNewsExtractor({ apiKey: 'valid-key', enabled: false });

		expect(source.isEnabled()).toBe(false);
		await expect(source.fetchLatestNews()).resolves.toEqual({ ok: true, items: [] });
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('should return SourceItems with explicit null fields and image "None" as null', async () => {
		const rawFirst = {
			id: 'ext-123',
			title: 'Important <b>News</b>',
			description: 'News description',
			url: 'http://www.example.com/article/?utm_source=currents',
			author: 'John',
			image: 'None',
			language: 'pt',
			category: ['business'],
			published: '2026-05-01T15:00:00.000Z',
		};
		const rawSecond = {
			title: 'No URL and no date',
			description: 'Preserve null fields',
		};

		global.fetch = jest.fn().mockResolvedValue({
			ok: true,
			status: 200,
			json: async () => ({
				news: [rawFirst, rawSecond],
			}),
		}) as typeof fetch;

		const source = new CurrentsNewsExtractor({ apiKey: 'valid-key', enabled: true });
		const result = await source.fetchLatestNews();

		expect(result.ok).toBe(true);
		expect(result.status).toBe(200);
		expect(result.items).toHaveLength(2);
		expect(result.items[0]).toEqual({
			title: 'Important News',
			description: 'News description',
			url: 'http://www.example.com/article/?utm_source=currents',
			publishedAt: new Date('2026-05-01T15:00:00.000Z'),
			author: 'John',
			imageUrl: null,
			outlet: 'example.com',
			outletId: 'currents-api',
			language: 'pt',
			category: ['business'],
			defaultCategory: 'general',
			raw: rawFirst,
		});
		expect(result.items[1]).toMatchObject({
			url: null,
			publishedAt: null,
			author: null,
			imageUrl: null,
			outlet: 'currents-api',
			outletId: 'currents-api',
			raw: rawSecond,
		});
	});

	it.each([
		[401, 'Unauthorized'],
		[429, 'Too Many Requests'],
		[500, 'Internal Server Error'],
	])('should return ok=false on HTTP %i with status and error', async (status, statusText) => {
		global.fetch = jest.fn().mockResolvedValue({
			ok: false,
			status,
			statusText,
		}) as typeof fetch;

		const source = new CurrentsNewsExtractor({ apiKey: 'valid-key', enabled: true });
		const result = await source.fetchLatestNews();
		expect(result.ok).toBe(false);
		expect(result.items).toEqual([]);
		expect(result.status).toBe(status);
		expect(result.error).toBeDefined();
	});

	it('should return ok=false on timeout with a clear message', async () => {
		global.fetch = jest.fn().mockImplementation(async () => {
			const error = new Error('timeout');
			error.name = 'TimeoutError';
			throw error;
		}) as typeof fetch;

		const source = new CurrentsNewsExtractor({ apiKey: 'valid-key', enabled: true });
		const result = await source.fetchLatestNews();
		expect(result.ok).toBe(false);
		expect(result.items).toEqual([]);
		expect(result.error).toContain('Timeout');
	});
});
