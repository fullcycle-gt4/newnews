import {
	cleanHtml,
	extractDomain,
	extractImageFromHtml,
	normalizeTitleKey,
	normalizeUrl,
	parseOptionalDate,
	runWithConcurrency,
	safeParseDate,
	truncateText,
} from '../../src/pipeline/helpers.js';

describe('newsHelpers', () => {
	describe('cleanHtml', () => {
		it('should strip HTML tags and preserve text', () => {
			expect(cleanHtml('<p>Hello <b>world</b><br/><img src="x.jpg"/></p>')).toBe('Hello world');
		});

		it('should normalize whitespace and line breaks', () => {
			expect(cleanHtml('  Text   with \n spaces  ')).toBe('Text with spaces');
		});

		it('should decode common HTML entities', () => {
			expect(cleanHtml('News &amp; more &quot;details&quot;')).toBe('News & more "details"');
			expect(cleanHtml('It&apos;s &#39;ok&#39; &lt;tag&gt; a&nbsp;b')).toBe("It's 'ok' <tag> a b");
		});

		it('should return empty string for null or undefined input', () => {
			expect(cleanHtml(null)).toBe('');
			expect(cleanHtml(undefined)).toBe('');
		});
	});

	describe('truncateText', () => {
		it('should truncate texts longer than maxLength ending with ellipsis', () => {
			const truncated = truncateText('a'.repeat(300), 255);
			expect(truncated).toHaveLength(255);
			expect(truncated.endsWith('...')).toBe(true);
		});

		it('should keep texts shorter than or equal to the limit', () => {
			expect(truncateText('Short', 255)).toBe('Short');
		});
	});

	describe('normalizeUrl', () => {
		it('should normalize protocol, www, tracking params, trailing slash, and hash', () => {
			expect(
				normalizeUrl('http://www.g1.globo.com/article/?utm_source=rss&fbclid=123&a=1#top'),
			).toBe('https://g1.globo.com/article?a=1');
		});

		it('should preserve trailing slash at root', () => {
			expect(normalizeUrl('https://example.com/')).toBe('https://example.com/');
		});

		it('should sort remaining query params and strip gclid, ref, mc_*', () => {
			expect(normalizeUrl('https://example.com/p/?z=2&gclid=abc&ref=x&mc_cid=1&a=1')).toBe(
				'https://example.com/p?a=1&z=2',
			);
		});

		it('should strip AMP variations (subdomain, /amp suffix, and query params)', () => {
			expect(normalizeUrl('https://amp.g1.globo.com/economy/article/amp/?outputType=amp')).toBe(
				'https://g1.globo.com/economy/article',
			);
			expect(normalizeUrl('https://www.portal.com/article/amp/')).toBe(
				'https://portal.com/article',
			);
			expect(normalizeUrl('https://portal.com/article?amp=1&id=42')).toBe(
				'https://portal.com/article?id=42',
			);
			expect(normalizeUrl('https://portal.com/vaccination-campaign')).toBe(
				'https://portal.com/vaccination-campaign',
			);
		});

		it('should return null for invalid or non-HTTP URLs', () => {
			expect(normalizeUrl('not-a-url')).toBeNull();
			expect(normalizeUrl('ftp://example.com/file')).toBeNull();
			expect(normalizeUrl('')).toBeNull();
			expect(normalizeUrl(null)).toBeNull();
		});
	});

	describe('normalizeTitleKey', () => {
		it('should normalize accents, case, punctuation, and HTML for secondary dedup', () => {
			expect(normalizeTitleKey('<b>Inflação</b> cai em abril: veja análise!')).toBe(
				'inflacao cai em abril veja analise',
			);
		});
	});

	describe('parseOptionalDate', () => {
		it('should return Date for valid dates and null for missing or invalid values', () => {
			expect(parseOptionalDate('2026-05-01T12:00:00.000Z')?.toISOString()).toBe(
				'2026-05-01T12:00:00.000Z',
			);
			expect(parseOptionalDate(undefined)).toBeNull();
			expect(parseOptionalDate('')).toBeNull();
			expect(parseOptionalDate('invalid-date')).toBeNull();
		});
	});

	describe('safeParseDate', () => {
		it('should parse valid dates', () => {
			expect(safeParseDate('2026-05-01T12:00:00.000Z').toISOString()).toBe(
				'2026-05-01T12:00:00.000Z',
			);
		});

		it('should return a valid Date for invalid or empty inputs', () => {
			const invalid = safeParseDate('invalid-date');
			expect(Number.isNaN(invalid.getTime())).toBe(false);

			const empty = safeParseDate(undefined);
			expect(Number.isNaN(empty.getTime())).toBe(false);
		});
	});

	describe('extractDomain', () => {
		it('should extract domain without www prefix', () => {
			expect(extractDomain('https://www.folha.uol.com.br/poder/123', 'fallback')).toBe(
				'folha.uol.com.br',
			);
		});

		it('should return fallback when URL is invalid', () => {
			expect(extractDomain('invalid', 'fallback')).toBe('fallback');
			expect(extractDomain(undefined, 'fallback')).toBe('fallback');
		});
	});

	describe('extractImageFromHtml', () => {
		it('should extract image URL from a valid img tag', () => {
			expect(
				extractImageFromHtml('<p><img src="https://cdn.example.com/photo.jpg" alt="x" /></p>'),
			).toBe('https://cdn.example.com/photo.jpg');
		});

		it('should return null when no image is present', () => {
			expect(extractImageFromHtml('<p>no image</p>')).toBeNull();
			expect(extractImageFromHtml(null)).toBeNull();
		});
	});

	describe('runWithConcurrency', () => {
		it('should respect concurrency limit and preserve fulfilled and rejected results', async () => {
			let active = 0;
			let maxActive = 0;

			const results = await runWithConcurrency([1, 2, 3, 4], 2, async (item) => {
				active += 1;
				maxActive = Math.max(maxActive, active);
				await new Promise((resolve) => setTimeout(resolve, 15));
				active -= 1;
				if (item === 2) {
					throw new Error('failure on item 2');
				}
				return item * 10;
			});

			expect(maxActive).toBeLessThanOrEqual(2);
			expect(results).toHaveLength(4);
			expect(results[0]).toEqual({ status: 'fulfilled', value: 10 });
			expect(results[1].status).toBe('rejected');
			expect(results[2]).toEqual({ status: 'fulfilled', value: 30 });
			expect(results[3]).toEqual({ status: 'fulfilled', value: 40 });
		});
	});
});
