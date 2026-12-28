import { RssNewsExtractor } from '../../../src/pipeline/extractors/RssNewsExtractor.js';

describe('RssNewsExtractor', () => {
	const originalFetch = global.fetch;

	afterEach(() => {
		global.fetch = originalFetch;
	});

	it('should parse RSS 2.0 returning SourceItem with optional fields and ok=true', async () => {
		const longTitle = `Title ${'A'.repeat(280)}`;
		const longDescription = `<p>Important <b>description</b> ${'B'.repeat(1100)} <img src="https://cdn.example.com/html.jpg" /></p>`;
		const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:dc="http://purl.org/dc/elements/1.1/">
	<channel>
		<title>Test Portal</title>
		<item>
			<title>${longTitle}</title>
			<link>http://www.portal.com/article-1/?utm_source=rss&amp;fbclid=123#top</link>
			<description><![CDATA[${longDescription}]]></description>
			<category>Economia</category>
			<dc:creator>Maria Silva</dc:creator>
			<pubDate>Fri, 01 May 2026 12:00:00 GMT</pubDate>
			<media:content url="https://cdn.example.com/media.jpg" type="image/jpeg" />
		</item>
		<item>
			<title>Article with image in description</title>
			<link>https://portal.com/article-2</link>
			<description><![CDATA[<p><img src="https://cdn.example.com/desc.jpg" />Clean text</p>]]></description>
			<pubDate>Fri, 01 May 2026 13:00:00 GMT</pubDate>
		</item>
		<item>
			<title>Article without URL and date</title>
			<description>Should preserve url=null and publishedAt=null for the transformer</description>
		</item>
	</channel>
</rss>`;

		global.fetch = jest.fn().mockResolvedValue({
			ok: true,
			status: 200,
			text: async () => rssXml,
		}) as typeof fetch;

		const source = new RssNewsExtractor({
			name: 'test-portal',
			url: 'https://portal.com/rss.xml',
			defaultCategory: 'sport',
		});

		const result = await source.fetchLatestNews();

		expect(result.ok).toBe(true);
		expect(result.status).toBe(200);
		expect(result.error).toBeUndefined();
		expect(result.items).toHaveLength(3);

		expect(result.items[0].title).toBe(longTitle);
		expect(result.items[0].description).not.toContain('<b>');
		expect(result.items[0].url).toBe(
			'http://www.portal.com/article-1/?utm_source=rss&fbclid=123#top',
		);
		expect(result.items[0].imageUrl).toBe('https://cdn.example.com/media.jpg');
		expect(result.items[0].category).toEqual(['Economia']);
		expect(result.items[0].defaultCategory).toBe('sport');
		expect(result.items[0].author).toBe('Maria Silva');
		expect(result.items[0].outlet).toBe('portal.com');
		expect(result.items[0].outletId).toBe('test-portal');
		expect(result.items[0].publishedAt?.toISOString()).toBe('2026-05-01T12:00:00.000Z');
		expect(result.items[0].raw).toBeDefined();

		expect(result.items[1].imageUrl).toBe('https://cdn.example.com/desc.jpg');
		expect(result.items[1].author).toBeNull();

		expect(result.items[2].url).toBeNull();
		expect(result.items[2].publishedAt).toBeNull();
	});

	it('should parse RSS 2.0 with a single item without pubDate keeping publishedAt=null', async () => {
		const singleItemXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
	<channel>
		<title>Single Feed</title>
		<item>
			<title>Single article</title>
			<link>https://single.example.com/post</link>
			<description>Article summary</description>
			<enclosure url="https://single.example.com/cover.jpg" type="image/jpeg" />
		</item>
	</channel>
</rss>`;

		global.fetch = jest.fn().mockResolvedValue({
			ok: true,
			status: 200,
			text: async () => singleItemXml,
		}) as typeof fetch;

		const source = new RssNewsExtractor({
			name: 'single-feed',
			url: 'https://single.example.com/rss',
		});

		const result = await source.fetchLatestNews();
		expect(result.ok).toBe(true);
		expect(result.items).toHaveLength(1);
		expect(result.items[0].title).toBe('Single article');
		expect(result.items[0].imageUrl).toBe('https://single.example.com/cover.jpg');
		expect(result.items[0].publishedAt).toBeNull();
	});

	it('should parse Atom XML with link href, summary, updated, and category term', async () => {
		const atomXml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
	<title>Atom Feed</title>
	<entry>
		<title>Atom Article</title>
		<link rel="alternate" href="https://atom.example.com/article/" />
		<summary>Atom summary</summary>
		<category term="Tecnologia" />
		<updated>2026-05-02T10:30:00.000Z</updated>
	</entry>
</feed>`;

		global.fetch = jest.fn().mockResolvedValue({
			ok: true,
			status: 200,
			text: async () => atomXml,
		}) as typeof fetch;

		const source = new RssNewsExtractor({
			name: 'atom-feed',
			url: 'https://atom.example.com/atom.xml',
		});

		const result = await source.fetchLatestNews();
		expect(result.ok).toBe(true);
		expect(result.items).toHaveLength(1);
		expect(result.items[0].url).toBe('https://atom.example.com/article/');
		expect(result.items[0].category).toEqual(['Tecnologia']);
		expect(result.items[0].imageUrl).toBeNull();
		expect(result.items[0].publishedAt?.toISOString()).toBe('2026-05-02T10:30:00.000Z');
	});

	it.each([
		[
			'HTTP 403',
			async () => ({ ok: false, status: 403, statusText: 'Forbidden' }),
			403,
			'HTTP 403 Forbidden',
		],
		[
			'HTTP 500',
			async () => ({ ok: false, status: 500, statusText: 'Internal Server Error' }),
			500,
			'HTTP 500 Internal Server Error',
		],
		[
			'HTTP 429',
			async () => ({ ok: false, status: 429, statusText: 'Too Many Requests' }),
			429,
			'HTTP 429 Too Many Requests',
		],
		[
			'Timeout',
			async () => {
				const err = new Error('timeout');
				err.name = 'TimeoutError';
				throw err;
			},
			undefined,
			'Timeout',
		],
		[
			'Invalid XML without channel',
			async () => ({
				ok: true,
				status: 200,
				text: async () => '<html><body>blocked</body></html>',
			}),
			200,
			'Invalid XML',
		],
	])(
		'should return ok=false on error (%s) with status and message',
		async (_label, mockImpl, expectedStatus, expectedErrorPart) => {
			global.fetch = jest.fn().mockImplementation(mockImpl) as typeof fetch;

			const source = new RssNewsExtractor({
				name: 'failing-feed',
				url: 'https://failing.example.com/rss',
			});

			const result = await source.fetchLatestNews();
			expect(result.ok).toBe(false);
			expect(result.items).toEqual([]);
			expect(result.status).toBe(expectedStatus);
			expect(result.error).toContain(expectedErrorPart);
		},
	);

	it('should return ok=false immediately when global AbortSignal is already aborted', async () => {
		const fetchMock = jest.fn();
		global.fetch = fetchMock as typeof fetch;

		const controller = new AbortController();
		controller.abort(new Error('global timeout'));

		const source = new RssNewsExtractor({
			name: 'aborted-feed',
			url: 'https://aborted.example.com/rss',
		});

		const result = await source.fetchLatestNews({ signal: controller.signal });
		expect(result.ok).toBe(false);
		expect(result.items).toEqual([]);
		expect(result.error).toContain('global timeout');
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('should decode ISO-8859-1 RSS feeds without corrupting accented characters', async () => {
		const xmlLatin1 = `<?xml version="1.0" encoding="ISO-8859-1"?>
<rss version="2.0">
	<channel>
		<title>Folha</title>
		<item>
			<title>Ataque no Paquistão deixa feridos em ação</title>
			<link>https://folha.uol.com.br/mundo/123</link>
			<description>Notícia com acentuação e cedilha</description>
		</item>
	</channel>
</rss>`;
		const bytes = Buffer.from(xmlLatin1, 'latin1');

		global.fetch = jest.fn().mockResolvedValue({
			ok: true,
			status: 200,
			headers: new Headers({ 'content-type': 'application/xml; charset=ISO-8859-1' }),
			arrayBuffer: async () =>
				bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
			text: async () => xmlLatin1,
		}) as typeof fetch;

		const source = new RssNewsExtractor({
			name: 'folha-test',
			url: 'https://feeds.folha.uol.com.br/emcimadahora/rss091.xml',
		});

		const result = await source.fetchLatestNews();
		expect(result.ok).toBe(true);
		expect(result.items).toHaveLength(1);
		expect(result.items[0].title).toBe('Ataque no Paquistão deixa feridos em ação');
		expect(result.items[0].description).toBe('Notícia com acentuação e cedilha');
	});

	it('should not call fetch when disabled', async () => {
		const fetchMock = jest.fn();
		global.fetch = fetchMock as typeof fetch;

		const source = new RssNewsExtractor({
			name: 'disabled-feed',
			url: 'https://disabled.example.com/rss',
			enabled: false,
		});

		expect(source.isEnabled()).toBe(false);
		await expect(source.fetchLatestNews()).resolves.toEqual({ ok: true, items: [] });
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
