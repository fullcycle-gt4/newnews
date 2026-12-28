import { NewsRepository } from '../../../src/services/newsIngestion/NewsRepository.js';
import type { PrismaService } from '../../../src/services/PrismaService.js';

describe('NewsRepository', () => {
	let consoleLog: jest.SpyInstance;
	let consoleWarn: jest.SpyInstance;

	beforeEach(() => {
		consoleLog = jest.spyOn(console, 'log').mockImplementation(() => undefined);
		consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
	});

	afterEach(() => {
		consoleLog.mockRestore();
		consoleWarn.mockRestore();
	});

	it('deduplica por URL canônica, preserva id opcional e usa fallback general', async () => {
		const prisma = {
			category: {
				findMany: jest.fn().mockResolvedValue([
					{ id: 'cat-general', name: 'general', label: 'Geral', icon: 'U+1F4F0' },
					{ id: 'cat-pol', name: 'politics_government', label: 'Política', icon: 'U+1F3E0' },
				]),
			},
			news: {
				findMany: jest.fn().mockResolvedValue([{ url: 'https://portal.com.br/existente' }]),
				createMany: jest.fn().mockResolvedValue({ count: 2 }),
			},
		};

		const repository = new NewsRepository(prisma as unknown as PrismaService);
		const publishedAt = new Date('2026-12-01T12:00:00.000Z');

		const result = await repository.saveMany([
			{
				title: 'Sem URL',
				description: 'desc',
				url: undefined,
				author: 'Redação',
				image_url: 'https://cdn.example.com/a.jpg',
				language: 'pt-BR',
				category: 'general',
				source: 'portal.com.br',
				published_at: publishedAt,
			},
			{
				title: 'Existente',
				description: 'desc',
				url: 'http://www.portal.com.br/existente/?utm_source=rss',
				author: 'Redação',
				image_url: 'https://cdn.example.com/a.jpg',
				language: 'pt-BR',
				category: 'general',
				source: 'portal.com.br',
				published_at: publishedAt,
			},
			{
				id: 'currents-id-1',
				title: 'Nova Currents',
				description: 'desc',
				url: 'https://portal.com.br/nova-1',
				author: 'Autor',
				image_url: 'https://cdn.example.com/1.jpg',
				language: 'pt',
				category: 'Política',
				source: 'portal.com.br',
				published_at: publishedAt,
			},
			{
				title: 'Nova RSS categoria desconhecida',
				description: 'desc',
				url: 'https://portal.com.br/nova-2',
				author: 'Redação',
				image_url: 'https://cdn.example.com/2.jpg',
				language: 'pt-BR',
				category: 'desconhecida',
				source: 'portal.com.br',
				published_at: publishedAt,
			},
		]);

		expect(result).toEqual({ count: 2 });
		expect(prisma.news.createMany).toHaveBeenCalledWith({
			data: [
				{
					id: 'currents-id-1',
					category_id: 'cat-pol',
					title: 'Nova Currents',
					description: 'desc',
					url: 'https://portal.com.br/nova-1',
					author: 'Autor',
					image_url: 'https://cdn.example.com/1.jpg',
					language: 'pt',
					source: 'portal.com.br',
					published_at: publishedAt,
				},
				{
					category_id: 'cat-general',
					title: 'Nova RSS categoria desconhecida',
					description: 'desc',
					url: 'https://portal.com.br/nova-2',
					author: 'Redação',
					image_url: 'https://cdn.example.com/2.jpg',
					language: 'pt-BR',
					source: 'portal.com.br',
					published_at: publishedAt,
				},
			],
			skipDuplicates: true,
		});
	});
});
