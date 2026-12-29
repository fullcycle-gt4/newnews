import type { NormalizedNews } from '../../src/pipeline/extractors/NewsExtractor.js';

export const mockInputNews: NormalizedNews[] = [
	{
		title: 'TypeScript 5.5 Released',
		description: 'Highlights from the new TypeScript release.',
		url: 'https://site.com/ts1',
		author: 'Editorial Staff',
		image_url: 'https://placehold.co/800x400?text=NewNews',
		language: 'pt-BR',
		category: 'science_technology',
		source: 'site.com',
		published_at: new Date('2026-01-01T00:00:00.000Z'),
	},
	{
		title: 'Existing Database Article',
		description: 'Content already stored in the database.',
		url: 'https://site.com/existing',
		author: 'Editorial Staff',
		image_url: 'https://placehold.co/800x400?text=NewNews',
		language: 'pt-BR',
		category: 'general',
		source: 'site.com',
		published_at: new Date('2026-01-01T00:00:00.000Z'),
	},
	{
		title: 'TypeScript 5.5 Released',
		description: 'Duplicate with tracking query parameter.',
		url: 'http://www.site.com/ts1/?utm_source=rss',
		author: 'Editorial Staff',
		image_url: 'https://placehold.co/800x400?text=NewNews',
		language: 'pt-BR',
		category: 'science_technology',
		source: 'site.com',
		published_at: new Date('2026-01-01T00:00:00.000Z'),
	},
	{
		title: 'Node.js v22 Updates',
		description: 'Summary of what is new in Node.js.',
		url: 'https://site.com/node',
		author: 'Editorial Staff',
		image_url: 'https://placehold.co/800x400?text=NewNews',
		language: 'pt-BR',
		category: 'science_technology',
		source: 'site.com',
		published_at: new Date('2026-01-01T00:00:00.000Z'),
	},
];

export const mockExistingPrismaRows = [{ url: 'https://site.com/existing' }];
