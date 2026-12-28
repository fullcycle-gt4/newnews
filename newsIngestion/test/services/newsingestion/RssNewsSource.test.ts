import { RssNewsSource } from '../../../src/services/newsIngestion/sources/RssNewsSource.js';

describe('RssNewsSource', () => {
	const originalFetch = global.fetch;
	let consoleError: jest.SpyInstance;

	beforeEach(() => {
		consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
	});

	afterEach(() => {
		global.fetch = originalFetch;
		consoleError.mockRestore();
	});

	it('faz parse de RSS 2.0 com limpeza de HTML, categoria e imagem', async () => {
		const xml = `<?xml version="1.0" encoding="UTF-8"?>
			<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
				<channel>
					<item>
						<title><![CDATA[Nova <b>lei</b> aprovada]]></title>
						<link>http://www.g1.globo.com/politica/noticia/?utm_source=rss</link>
						<description><![CDATA[<p>Resumo &amp; detalhes.</p><img src="https://cdn.example.com/fallback.jpg" />]]></description>
						<category>Política</category>
						<pubDate>Tue, 01 Dec 2026 12:00:00 GMT</pubDate>
						<media:content url="https://cdn.example.com/capa.jpg" type="image/jpeg" />
					</item>
				</channel>
			</rss>`;

		global.fetch = jest.fn().mockResolvedValue(
			new Response(xml, {
				status: 200,
				headers: { 'content-type': 'application/rss+xml; charset=utf-8' },
			}),
		) as unknown as typeof fetch;

		const source = new RssNewsSource({
			name: 'g1-politica',
			url: 'https://g1.globo.com/rss/g1/politica/',
			sourceLabel: 'g1.globo.com',
			defaultCategory: 'general',
		});

		const articles = await source.fetchLatestNews();

		expect(articles).toHaveLength(1);
		expect(articles[0]).toMatchObject({
			title: 'Nova lei aprovada',
			description: 'Resumo & detalhes.',
			url: 'https://g1.globo.com/politica/noticia',
			author: 'Redação',
			image_url: 'https://cdn.example.com/capa.jpg',
			language: 'pt-BR',
			category: 'politics_government',
			source: 'g1.globo.com',
		});
		expect(articles[0].published_at).toEqual(new Date('2026-12-01T12:00:00.000Z'));
	});

	it('faz parse de feed Atom e decodifica ISO-8859-1', async () => {
		const xml = `<?xml version="1.0" encoding="ISO-8859-1"?>
			<feed xmlns="http://www.w3.org/2005/Atom">
				<entry>
					<title>Educação em foco</title>
					<link rel="alternate" href="https://portal.com.br/educacao/" />
					<summary>Resumo com acentuação</summary>
					<author><name>Ana</name></author>
					<updated>2026-12-02T10:00:00Z</updated>
				</entry>
			</feed>`;

		const bytes = Buffer.from(xml, 'latin1');
		global.fetch = jest.fn().mockResolvedValue(
			new Response(bytes, {
				status: 200,
				headers: { 'content-type': 'application/atom+xml; charset=iso-8859-1' },
			}),
		) as unknown as typeof fetch;

		const source = new RssNewsSource({
			name: 'portal-educacao',
			url: 'https://portal.com.br/atom.xml',
			defaultCategory: 'education',
		});

		const articles = await source.fetchLatestNews();
		expect(articles).toHaveLength(1);
		expect(articles[0]).toMatchObject({
			title: 'Educação em foco',
			url: 'https://portal.com.br/educacao',
			author: 'Ana',
			category: 'education',
		});
	});

	it('retorna lista vazia em erro HTTP ou XML inválido', async () => {
		global.fetch = jest
			.fn()
			.mockResolvedValueOnce(new Response('forbidden', { status: 403, statusText: 'Forbidden' }))
			.mockResolvedValueOnce(new Response('<broken', { status: 200 })) as unknown as typeof fetch;

		const source = new RssNewsSource({
			name: 'falha',
			url: 'https://portal.com.br/rss.xml',
		});

		await expect(source.fetchLatestNews()).resolves.toEqual([]);
		await expect(source.fetchLatestNews()).resolves.toEqual([]);
	});

	it('ignora requisição quando desabilitado', async () => {
		const fetchMock = jest.fn();
		global.fetch = fetchMock as unknown as typeof fetch;

		const source = new RssNewsSource({
			name: 'off',
			url: 'https://portal.com.br/rss.xml',
			enabled: false,
		});

		expect(source.isEnabled()).toBe(false);
		await expect(source.fetchLatestNews()).resolves.toEqual([]);
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
