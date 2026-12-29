import { NewsValidator } from '../../../src/pipeline/transformers/NewsValidator.js';
import type { NormalizedNews } from '../../../src/pipeline/extractors/NewsExtractor.js';

describe('NewsValidator', () => {
	const validator = new NewsValidator();
	let consoleError: jest.SpyInstance;

	beforeEach(() => {
		consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
	});

	afterEach(() => {
		consoleError.mockRestore();
	});

	const validNews: NormalizedNews = {
		title: 'New feature available',
		description: 'Article description with relevant details.',
		url: 'https://example.com/article',
		author: 'Editorial Staff',
		image_url: 'https://example.com/image.jpg',
		language: 'pt-BR',
		category: 'general',
		source: 'example.com',
		published_at: new Date('2026-01-01T00:00:00.000Z'),
	};

	it('should accept a valid news item', () => {
		expect(validator.validate(validNews)).toEqual(validNews);
	});

	it.each([
		['missing title', { ...validNews, title: '' }],
		['missing description', { ...validNews, description: '' }],
		['missing URL', { ...validNews, url: '' }],
		['invalid URL', { ...validNews, url: 'not-a-url' }],
		['missing author', { ...validNews, author: '' }],
		['missing language', { ...validNews, language: '' }],
		['missing category', { ...validNews, category: '' }],
		['missing source', { ...validNews, source: '' }],
		['missing image URL', { ...validNews, image_url: '' }],
		['invalid image URL', { ...validNews, image_url: 'not-a-url' }],
	])('should reject a news item with %s', (_description, news) => {
		expect(validator.validate(news)).toBeNull();
	});
});
