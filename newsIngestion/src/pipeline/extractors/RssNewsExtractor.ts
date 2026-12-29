import { XMLParser } from 'fast-xml-parser';
import type { RssFeedConfig } from '../../config/rssFeeds.js';
import {
	cleanHtml,
	decodeResponseText,
	extractDomain,
	extractImageFromHtml,
	normalizeUrl,
	parseOptionalDate,
} from '../helpers.js';
import {
	NewsExtractor,
	type ExtractionResult,
	type FetchNewsOptions,
	type SourceItem,
} from './NewsExtractor.js';

type UnknownRecord = Record<string, unknown>;

const xmlParser = new XMLParser({
	ignoreAttributes: false,
	attributeNamePrefix: '@_',
	trimValues: true,
	parseTagValue: false,
});

function asArray<T>(value: T | T[] | undefined | null): T[] {
	if (value === undefined || value === null) return [];
	return Array.isArray(value) ? value : [value];
}

function isRecord(value: unknown): value is UnknownRecord {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractText(value: unknown): string {
	if (typeof value === 'string') return value;
	if (typeof value === 'number' || typeof value === 'boolean') return String(value);
	if (isRecord(value)) {
		if (typeof value['#text'] === 'string') return value['#text'];
		if (typeof value['#cdata-section'] === 'string') return value['#cdata-section'];
		if (typeof value['@_term'] === 'string') return value['@_term'];
		if (typeof value.name === 'string') return value.name;
	}
	return '';
}

function extractCategories(rawCategory: unknown): string[] {
	return asArray(rawCategory)
		.map((entry) => extractText(entry))
		.map((entry) => cleanHtml(entry))
		.filter((entry) => entry.length > 0);
}

function extractLink(item: UnknownRecord): string | null {
	const rawLink = item.link;
	if (typeof rawLink === 'string') {
		const trimmed = rawLink.trim();
		return trimmed.length > 0 ? trimmed : null;
	}
	for (const candidate of asArray(rawLink)) {
		if (typeof candidate === 'string') {
			const trimmed = candidate.trim();
			if (trimmed.length > 0) return trimmed;
		}
		if (isRecord(candidate)) {
			const rel = typeof candidate['@_rel'] === 'string' ? candidate['@_rel'] : '';
			if (!rel || rel === 'alternate') {
				const href = typeof candidate['@_href'] === 'string' ? candidate['@_href'].trim() : '';
				if (href.length > 0) return href;
			}
		}
	}
	return null;
}

function extractMediaUrl(node: unknown): string | null {
	for (const entry of asArray(node)) {
		if (isRecord(entry) && typeof entry['@_url'] === 'string') {
			const type = typeof entry['@_type'] === 'string' ? entry['@_type'] : '';
			if (!type || type.startsWith('image/')) {
				const trimmed = entry['@_url'].trim();
				if (trimmed.length > 0) return trimmed;
			}
		}
	}
	return null;
}

function extractImage(item: UnknownRecord, rawHtmlDescription: string): string | null {
	return (
		extractMediaUrl(item['media:content']) ??
		extractMediaUrl(item['media:thumbnail']) ??
		extractMediaUrl(item.enclosure) ??
		extractImageFromHtml(rawHtmlDescription)
	);
}

function extractAuthor(item: UnknownRecord): string | null {
	const rawAuthor = item['dc:creator'] ?? item.author;
	const authorText = cleanHtml(extractText(Array.isArray(rawAuthor) ? rawAuthor[0] : rawAuthor));
	return authorText.length > 0 ? authorText : null;
}

function getRawFeedItems(
	parsed: unknown,
): { ok: true; rawItems: UnknownRecord[] } | { ok: false; error: string } {
	if (!isRecord(parsed)) {
		return { ok: false, error: 'Invalid XML: unexpected root element.' };
	}

	const rssChannel =
		isRecord(parsed.rss) && isRecord(parsed.rss.channel) ? parsed.rss.channel : null;
	if (rssChannel) {
		return { ok: true, rawItems: asArray(rssChannel.item).filter(isRecord) };
	}

	const atomFeed = isRecord(parsed.feed) ? parsed.feed : null;
	if (atomFeed) {
		return { ok: true, rawItems: asArray(atomFeed.entry).filter(isRecord) };
	}

	return { ok: false, error: 'Invalid XML: RSS channel or Atom feed not found.' };
}

export class RssNewsExtractor extends NewsExtractor {
	private readonly url: string;
	private readonly sourceLabel: string;
	private readonly defaultCategory: string;
	private readonly language: string;

	constructor(config: RssFeedConfig) {
		super({
			name: config.name,
			timeoutMs: config.timeoutMs ?? 8000,
			enabled: config.enabled ?? true,
		});
		this.url = config.url;
		this.sourceLabel = config.sourceLabel || extractDomain(config.url, config.name);
		this.defaultCategory = config.defaultCategory || 'general';
		this.language = config.language || 'pt-BR';
	}

	isEnabled(): boolean {
		return this.enabled && Boolean(normalizeUrl(this.url));
	}

	async fetchLatestNews(options: FetchNewsOptions = {}): Promise<ExtractionResult> {
		if (!this.isEnabled()) {
			return { ok: true, items: [] };
		}

		const fetchResult = await this.fetchWithTimeout(
			this.url,
			{
				headers: {
					Accept:
						'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
					'User-Agent': 'NewNewsIngestion/1.0 (+https://github.com/fullcycle-gt4/newnews)',
				},
			},
			options.signal,
		);
		if (!fetchResult.ok) {
			return { ok: false, items: [], error: fetchResult.error };
		}

		const { response } = fetchResult;
		if (!response.ok) {
			return {
				ok: false,
				items: [],
				status: response.status,
				error: `HTTP ${response.status} ${response.statusText}`,
			};
		}

		try {
			const xmlText = await decodeResponseText(response);
			return this.parseXml(xmlText, response.status);
		} catch (error: unknown) {
			const message = error instanceof Error ? error.message : String(error);
			return {
				ok: false,
				items: [],
				status: response.status,
				error: `Failed to decode/parse XML: ${message}`,
			};
		}
	}

	private parseXml(xmlText: string, status: number): ExtractionResult {
		let parsed: unknown;
		try {
			parsed = xmlParser.parse(xmlText);
		} catch (error: unknown) {
			const message = error instanceof Error ? error.message : String(error);
			return { ok: false, items: [], status, error: `Invalid XML: ${message}` };
		}

		const feed = getRawFeedItems(parsed);
		if (!feed.ok) {
			return { ok: false, items: [], status, error: feed.error };
		}

		return {
			ok: true,
			items: feed.rawItems.map((rawItem) => this.toSourceItem(rawItem)),
			status,
		};
	}

	private toSourceItem(rawItem: UnknownRecord): SourceItem {
		const rawHtmlDescription =
			extractText(rawItem.description) ||
			extractText(rawItem.summary) ||
			extractText(rawItem.content) ||
			extractText(rawItem['content:encoded']);
		const publishedRaw =
			extractText(rawItem.pubDate) ||
			extractText(rawItem.published) ||
			extractText(rawItem.updated) ||
			extractText(rawItem['dc:date']);

		return {
			title: cleanHtml(extractText(rawItem.title)) || null,
			description: cleanHtml(rawHtmlDescription) || null,
			url: extractLink(rawItem),
			publishedAt: parseOptionalDate(publishedRaw),
			author: extractAuthor(rawItem),
			imageUrl: extractImage(rawItem, rawHtmlDescription),
			outlet: this.sourceLabel || null,
			outletId: this.name,
			language: this.language,
			category: extractCategories(rawItem.category),
			defaultCategory: this.defaultCategory,
			raw: rawItem,
		};
	}
}
