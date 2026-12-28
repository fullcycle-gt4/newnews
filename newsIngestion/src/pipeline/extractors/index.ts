import { env } from '../../config/env.js';
import type { NewsExtractor } from './NewsExtractor.js';
import { CurrentsNewsExtractor } from './CurrentsNewsExtractor.js';
import { RssNewsExtractor } from './RssNewsExtractor.js';
import { RSS_FEEDS } from '../../config/rssFeeds.js';

export interface ExtractorFactoryConfig {
	ENABLE_RSS_SOURCES: boolean;
	ENABLE_CURRENTS_API: boolean;
	CURRENTS_API_KEY?: string;
	RSS_TIMEOUT_MS: number;
}

export function createNewsExtractors(config: ExtractorFactoryConfig = env): NewsExtractor[] {
	const extractors: NewsExtractor[] = [];

	if (config.ENABLE_RSS_SOURCES) {
		for (const feed of RSS_FEEDS) {
			extractors.push(
				new RssNewsExtractor({
					...feed,
					timeoutMs: feed.timeoutMs ?? config.RSS_TIMEOUT_MS,
				}),
			);
		}
	}

	extractors.push(
		new CurrentsNewsExtractor({
			apiKey: config.CURRENTS_API_KEY,
			enabled: config.ENABLE_CURRENTS_API,
			timeoutMs: config.RSS_TIMEOUT_MS,
		}),
	);

	return extractors;
}
