import { DEFAULT_NEWS_IMAGE_URL } from '../../../src/config/env.js';
import type { SourceItem } from '../../../src/pipeline/extractors/NewsExtractor.js';
import { NewsTransformer } from '../../../src/pipeline/transformers/NewsTransformer.js';

function makeSourceItem(overrides: Partial<SourceItem> = {}): SourceItem {
	return {
		title: 'Relevant test news article',
		description: 'Test description',
		url: 'https://portal.com/article-1',
		publishedAt: new Date('2026-05-01T12:00:00.000Z'),
		author: 'Editorial Staff',
		imageUrl: 'https://cdn.example.com/image.jpg',
		outlet: 'portal.com',
		outletId: 'portal-rss',
		language: 'pt-BR',
		category: ['general'],
		defaultCategory: 'general',
		...overrides,
	};
}

describe('NewsTransformer', () => {
	const transformer = new NewsTransformer();
	let consoleWarn: jest.SpyInstance;

	beforeEach(() => {
		consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
	});

	afterEach(() => {
		consoleWarn.mockRestore();
	});

	it('should canonicalize URLs (including AMP) and deduplicate repeated items in batch', () => {
		const result = transformer.transformMany([
			makeSourceItem({
				title: 'First article about federal budget',
				url: 'http://www.portal.com/new/?utm_source=rss',
			}),
			makeSourceItem({
				title: 'First article about federal budget',
				url: 'https://amp.portal.com/new/amp/?outputType=amp',
			}),
			makeSourceItem({
				title: 'Second distinct article about solar energy',
				url: 'https://portal.com/other?fbclid=123',
			}),
		]);

		expect(result).toHaveLength(2);
		expect(result[0].url).toBe('https://portal.com/new');
		expect(result[1].url).toBe('https://portal.com/other');
	});

	it('should deduplicate by normalized title within a 24h window across different URLs', () => {
		const result = transformer.transformMany([
			makeSourceItem({
				title: 'Inflation slows down in April across Brazil!',
				url: 'https://g1.globo.com/article-a',
				publishedAt: new Date('2026-05-01T12:00:00.000Z'),
			}),
			makeSourceItem({
				title: 'inflation slows down in april across brazil',
				url: 'https://folha.uol.com.br/article-b',
				publishedAt: new Date('2026-05-01T18:00:00.000Z'),
			}),
			makeSourceItem({
				title: 'Inflation slows down in April across Brazil!',
				url: 'https://agenciabrasil.ebc.com.br/old-archive',
				publishedAt: new Date('2026-04-28T10:00:00.000Z'),
			}),
		]);

		expect(result).toHaveLength(2);
		expect(result.map((item) => item.url)).toEqual([
			'https://g1.globo.com/article-a',
			'https://agenciabrasil.ebc.com.br/old-archive',
		]);
	});

	it('should not deduplicate very short or generic titles', () => {
		const result = transformer.transformMany([
			makeSourceItem({ title: 'Breaking', url: 'https://portal-a.com/1' }),
			makeSourceItem({ title: 'Breaking', url: 'https://portal-b.com/2' }),
		]);

		expect(result).toHaveLength(2);
	});

	it('should skip items with invalid or null URLs without aborting others', () => {
		const result = transformer.transformMany([
			makeSourceItem({ url: null }),
			makeSourceItem({ url: 'invalid' }),
			makeSourceItem({ url: 'https://portal.com/valid' }),
		]);

		expect(result).toHaveLength(1);
		expect(result[0].url).toBe('https://portal.com/valid');
		expect(consoleWarn).toHaveBeenCalledTimes(2);
	});

	it('should apply fallbacks for null/empty fields including missing publishedAt', () => {
		const before = Date.now();
		const result = transformer.transformMany([
			makeSourceItem({
				title: null,
				description: 'Fallback text for title',
				publishedAt: null,
				author: null,
				imageUrl: null,
				outlet: null,
				language: null,
				category: ['Economia'],
				defaultCategory: 'general',
			}),
		]);
		const after = Date.now();

		expect(result).toHaveLength(1);
		expect(result[0].title).toBe('Fallback text for title');
		expect(result[0].author).toBe('Editorial Staff');
		expect(result[0].image_url).toBe(DEFAULT_NEWS_IMAGE_URL);
		expect(result[0].language).toBe('pt-BR');
		expect(result[0].category).toBe('economy_business_finance');
		expect(result[0].source).toBe('portal.com');
		expect(result[0].published_at.getTime()).toBeGreaterThanOrEqual(before);
		expect(result[0].published_at.getTime()).toBeLessThanOrEqual(after);
	});
});
