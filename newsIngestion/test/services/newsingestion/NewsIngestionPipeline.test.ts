import { NewsIngestionPipeline } from '../../../src/services/newsIngestion/NewsIngestionPipeline.js';
import type { RssNewsSource } from '../../../src/services/newsIngestion/sources/RssNewsSource.js';
import { NullCacheProvider } from '../../../src/services/cache/NullCacheProvider.js';

describe('NewsIngestionPipeline', () => {
	let consoleLog: jest.SpyInstance;
	let consoleError: jest.SpyInstance;

	beforeEach(() => {
		consoleLog = jest.spyOn(console, 'log').mockImplementation(() => undefined);
		consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
	});

	afterEach(() => {
		consoleLog.mockRestore();
		consoleError.mockRestore();
	});

	it('agrega Currents e RSS com isolamento de falhas e invalida cache ao salvar', async () => {
		const cache = new NullCacheProvider();
		const delByPattern = jest.spyOn(cache, 'delByPattern');
		const saveMany = jest.fn().mockResolvedValue({ count: 2 });

		const disabledRss = {
			name: 'off',
			isEnabled: () => false,
			fetchLatestNews: jest.fn(),
		} as unknown as RssNewsSource;
		const failingRss = {
			name: 'failing',
			isEnabled: () => true,
			fetchLatestNews: jest.fn().mockRejectedValue(new Error('network error')),
		} as unknown as RssNewsSource;
		const okRss = {
			name: 'ok',
			isEnabled: () => true,
			fetchLatestNews: jest.fn().mockResolvedValue([
				{
					title: 'Notícia RSS',
					description: 'Descrição RSS',
					url: 'https://g1.globo.com/noticia-rss',
					author: 'Redação',
					image_url: 'https://cdn.example.com/rss.jpg',
					language: 'pt-BR',
					category: 'general',
					source: 'g1.globo.com',
					published_at: new Date('2026-12-01T10:00:00.000Z'),
				},
			]),
		} as unknown as RssNewsSource;

		const pipeline = new NewsIngestionPipeline(cache, {
			apiClient: {
				fetchLatestNews: jest.fn().mockResolvedValue([
					{
						id: 'currents-1',
						title: 'Notícia Currents',
						description: 'Descrição Currents',
						url: 'https://portal.com.br/noticia-currents',
						author: 'Autor',
						image: 'https://cdn.example.com/currents.jpg',
						language: 'pt',
						category: ['general'],
						published: '2026-12-01T11:00:00.000Z',
					},
				]),
			},
			rssSources: [disabledRss, failingRss, okRss],
			repository: { saveMany },
			concurrency: 2,
		});

		await pipeline.execute();

		expect(disabledRss.fetchLatestNews).not.toHaveBeenCalled();
		expect(saveMany).toHaveBeenCalledTimes(1);
		expect(saveMany.mock.calls[0][0]).toHaveLength(2);
		expect(delByPattern).toHaveBeenCalledWith('news:list:*');
	});

	it('não salva nem invalida cache quando todas as fontes retornam vazio', async () => {
		const cache = new NullCacheProvider();
		const delByPattern = jest.spyOn(cache, 'delByPattern');
		const saveMany = jest.fn();

		const pipeline = new NewsIngestionPipeline(cache, {
			apiClient: { fetchLatestNews: jest.fn().mockResolvedValue([]) },
			rssSources: [],
			repository: { saveMany },
		});

		await pipeline.execute();

		expect(saveMany).not.toHaveBeenCalled();
		expect(delByPattern).not.toHaveBeenCalled();
	});
});
