import { DEFAULT_NEWS_IMAGE_URL } from '../../config/env.js';
import { toSystemCategory } from '../categories.js';
import type { NormalizedNews, SourceItem } from '../extractors/NewsExtractor.js';
import {
	cleanHtml,
	extractDomain,
	normalizeTitleKey,
	normalizeUrl,
	truncateText,
} from '../helpers.js';

const MIN_TITLE_DEDUP_KEY_LENGTH = 15;
const TITLE_DEDUP_WINDOW_MS = 24 * 60 * 60 * 1000;

function toValidDate(date: Date | null): Date | null {
	if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
		return null;
	}
	return date;
}

function isDuplicateTitle(
	title: string,
	publishedAt: Date | null,
	seenTitleTimestamps: Map<string, Array<number | null>>,
): boolean {
	const titleKey = normalizeTitleKey(title);
	if (titleKey.length < MIN_TITLE_DEDUP_KEY_LENGTH || titleKey === 'untitled') {
		return false;
	}

	const publishedTimestamp = publishedAt ? publishedAt.getTime() : null;
	const existingTimestamps = seenTitleTimestamps.get(titleKey) ?? [];
	const hasMatchInWindow = existingTimestamps.some(
		(existingTs) =>
			existingTs === null ||
			publishedTimestamp === null ||
			Math.abs(publishedTimestamp - existingTs) <= TITLE_DEDUP_WINDOW_MS,
	);

	if (hasMatchInWindow) {
		return true;
	}

	existingTimestamps.push(publishedTimestamp);
	seenTitleTimestamps.set(titleKey, existingTimestamps);
	return false;
}

function buildNormalizedNews(
	item: SourceItem,
	canonicalUrl: string,
	title: string,
	cleanedDescription: string,
	validPublishedAt: Date | null,
): NormalizedNews {
	const description = truncateText(
		cleanedDescription || cleanHtml(item.title) || 'Content not provided.',
		1000,
	);
	const author = truncateText(cleanHtml(item.author) || 'Editorial Staff', 120);
	const imageUrl = normalizeUrl(item.imageUrl) ?? DEFAULT_NEWS_IMAGE_URL;
	const language = truncateText(cleanHtml(item.language) || 'pt-BR', 10);
	const category = toSystemCategory(item.category, item.defaultCategory ?? 'general');
	const source = truncateText(
		cleanHtml(item.outlet) || extractDomain(canonicalUrl, item.outletId),
		120,
	);

	return {
		title,
		description,
		url: canonicalUrl,
		author,
		image_url: imageUrl,
		language,
		category,
		source,
		published_at: validPublishedAt ?? new Date(),
	};
}

export class NewsTransformer {
	transformMany(items: SourceItem[]): NormalizedNews[] {
		const seenUrls = new Set<string>();
		const seenTitleTimestamps = new Map<string, Array<number | null>>();
		const transformed: NormalizedNews[] = [];

		for (const item of items) {
			const canonicalUrl = normalizeUrl(item.url);
			if (!canonicalUrl) {
				console.warn(
					`⚠️ Article skipped due to invalid or missing URL: ${item.title || 'untitled'}`,
				);
				continue;
			}

			if (seenUrls.has(canonicalUrl)) {
				continue;
			}

			const cleanedTitle = cleanHtml(item.title);
			const cleanedDescription = cleanHtml(item.description);
			const title = truncateText(
				cleanedTitle || cleanedDescription.slice(0, 80) || 'Untitled',
				255,
			);
			const validPublishedAt = toValidDate(item.publishedAt);

			if (isDuplicateTitle(title, validPublishedAt, seenTitleTimestamps)) {
				continue;
			}

			seenUrls.add(canonicalUrl);
			transformed.push(
				buildNormalizedNews(item, canonicalUrl, title, cleanedDescription, validPublishedAt),
			);
		}

		return transformed;
	}
}
