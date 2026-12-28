import {
	cleanHtml,
	extractDomain,
	extractImageFromHtml,
	normalizeUrl,
	parseOptionalDate,
	runWithConcurrency,
	truncateText,
} from '../../../src/services/newsIngestion/newsHelpers.js';

describe('newsHelpers', () => {
	it('limpa HTML e decodifica entidades', () => {
		expect(cleanHtml('<p>Olá &amp; <b>mundo&#33;</b></p>')).toBe('Olá & mundo!');
	});

	it('normaliza URLs removendo tracking params, www, hash e barra final', () => {
		expect(
			normalizeUrl('http://www.Portal.com.br/materia/?utm_source=rss&b=2&fbclid=x&a=1#topo'),
		).toBe('https://portal.com.br/materia?a=1&b=2');
		expect(normalizeUrl('javascript:alert(1)')).toBeNull();
	});

	it('trunca texto, extrai domínio, imagem e data opcional', () => {
		expect(truncateText('abcdef', 5)).toBe('ab...');
		expect(extractDomain('https://www.g1.globo.com/politica')).toBe('g1.globo.com');
		expect(extractImageFromHtml('<img src="http://cdn.example.com/a.jpg?utm_medium=rss" />')).toBe(
			'https://cdn.example.com/a.jpg',
		);
		expect(parseOptionalDate('invalida')).toBeNull();
		expect(parseOptionalDate('2026-12-01T12:00:00Z')).toEqual(new Date('2026-12-01T12:00:00.000Z'));
	});

	it('executa itens respeitando limite de concorrência e isolando erros', async () => {
		let active = 0;
		let maxActive = 0;
		const results = await runWithConcurrency([1, 2, 3, 4], 2, async (item) => {
			active += 1;
			maxActive = Math.max(maxActive, active);
			await new Promise((resolve) => setTimeout(resolve, 10));
			active -= 1;
			if (item === 2) throw new Error('boom');
			return item * 10;
		});

		expect(maxActive).toBeLessThanOrEqual(2);
		expect(results[0]).toEqual({ status: 'fulfilled', value: 10 });
		expect(results[1].status).toBe('rejected');
		expect(results[2]).toEqual({ status: 'fulfilled', value: 30 });
		expect(results[3]).toEqual({ status: 'fulfilled', value: 40 });
	});
});
