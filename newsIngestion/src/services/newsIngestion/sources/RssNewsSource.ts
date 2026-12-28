import { XMLParser } from 'fast-xml-parser';
import { CategoryMapper } from '../../../mappers/CategoryMapper.js';
import type { NormalizedNews } from '../NewsNormalizer.js';
import {
	cleanHtml,
	extractDomain,
	extractImageFromHtml,
	normalizeUrl,
	parseOptionalDate,
	truncateText,
} from '../newsHelpers.js';
import type { RssFeedConfig } from './rssFeeds.js';

const DEFAULT_RSS_IMAGE_URL = 'https://placehold.co/800x400?text=NewNews';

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
		.map((entry) => cleanHtml(extractText(entry)))
		.filter((entry) => entry.length > 0);
}

function extractLink(item: UnknownRecord): string | null {
	const rawLink = item.link;
	if (typeof rawLink === 'string') {
		return normalizeUrl(rawLink);
	}
	for (const candidate of asArray(rawLink)) {
		if (typeof candidate === 'string') {
			const normalized = normalizeUrl(candidate);
			if (normalized) return normalized;
		}
		if (isRecord(candidate)) {
			const rel = typeof candidate['@_rel'] === 'string' ? candidate['@_rel'] : '';
			if (!rel || rel === 'alternate') {
				const href = typeof candidate['@_href'] === 'string' ? candidate['@_href'] : '';
				const normalized = normalizeUrl(href);
				if (normalized) return normalized;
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
				const normalized = normalizeUrl(entry['@_url']);
				if (normalized) return normalized;
			}
		}
	}
	return null;
}

function extractImage(item: UnknownRecord, rawHtmlDescription: string): string {
	return (
		extractMediaUrl(item['media:content']) ??
		extractMediaUrl(item['media:thumbnail']) ??
		extractMediaUrl(item.enclosure) ??
		extractImageFromHtml(rawHtmlDescription) ??
		DEFAULT_RSS_IMAGE_URL
	);
}

function extractAuthor(item: UnknownRecord): string {
	const rawAuthor = item['dc:creator'] ?? item.author;
	const authorText = cleanHtml(extractText(Array.isArray(rawAuthor) ? rawAuthor[0] : rawAuthor));
	return truncateText(authorText || 'Redação', 120);
}

function detectCharset(contentType: string | null, bytes: Uint8Array): string {
	const headerMatch = contentType?.match(/charset\s*=\s*["']?([^;\s"']+)/i);
	if (headerMatch?.[1]) {
		return headerMatch[1].trim().toLowerCase();
	}

	const prolog = new TextDecoder('latin1').decode(bytes.subarray(0, 200));
	const xmlMatch = prolog.match(/<\?xml[^>]*encoding\s*=\s*["']([^"']+)["']/i);
	if (xmlMatch?.[1]) {
		return xmlMatch[1].trim().toLowerCase();
	}

	return 'utf-8';
}

async function decodeResponseText(response: Response): Promise<string> {
	if (typeof response.arrayBuffer !== 'function') {
		return response.text();
	}

	const buffer = await response.arrayBuffer();
	const bytes = new Uint8Array(buffer);
	const charset = detectCharset(response.headers?.get?.('content-type') ?? null, bytes);

	try {
		return new TextDecoder(charset).decode(bytes);
	} catch {
		return new TextDecoder('utf-8').decode(bytes);
	}
}

export class RssNewsSource {
	readonly name: string;
	private readonly url: string;
	private readonly sourceLabel: string;
	private readonly defaultCategory: string;
	private readonly language: string;
	private readonly timeoutMs: number;
	private readonly enabled: boolean;

	constructor(config: RssFeedConfig) {
		this.name = config.name;
		this.url = config.url;
		this.sourceLabel = config.sourceLabel || extractDomain(config.url, config.name);
		this.defaultCategory = config.defaultCategory || 'general';
		this.language = config.language || 'pt-BR';
		this.timeoutMs = config.timeoutMs ?? 8000;
		this.enabled = config.enabled ?? true;
	}

	isEnabled(): boolean {
		return this.enabled && Boolean(normalizeUrl(this.url));
	}

	async fetchLatestNews(): Promise<NormalizedNews[]> {
		if (!this.isEnabled()) {
			return [];
		}

		try {
			const response = await fetch(this.url, {
				headers: {
					Accept:
						'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
					'User-Agent': 'NewNewsIngestion/1.0 (+https://github.com/fullcycle-gt4/newnews)',
				},
				signal: AbortSignal.timeout(this.timeoutMs),
			});

			if (!response.ok) {
				console.error(
					`❌ Erro HTTP no feed RSS "${this.name}": ${response.status} ${response.statusText}`,
				);
				return [];
			}

			const xmlText = await decodeResponseText(response);
			return this.parseXml(xmlText);
		} catch (error: unknown) {
			if (
				error instanceof Error &&
				(error.name === 'AbortError' || error.name === 'TimeoutError')
			) {
				console.error(`❌ Timeout no feed RSS "${this.name}" após ${this.timeoutMs}ms.`);
			} else {
				const message = error instanceof Error ? error.message : String(error);
				console.error(`❌ Erro ao coletar feed RSS "${this.name}": ${message}`);
			}
			return [];
		}
	}

	private parseXml(xmlText: string): NormalizedNews[] {
		let parsed: unknown;
		try {
			parsed = xmlParser.parse(xmlText);
		} catch (error: unknown) {
			const message = error instanceof Error ? error.message : String(error);
			console.error(`❌ XML inválido no feed RSS "${this.name}": ${message}`);
			return [];
		}

		if (!isRecord(parsed)) {
			return [];
		}

		const rssChannel =
			isRecord(parsed.rss) && isRecord(parsed.rss.channel) ? parsed.rss.channel : null;
		const atomFeed = isRecord(parsed.feed) ? parsed.feed : null;

		const rawItems = rssChannel
			? asArray(rssChannel.item)
			: atomFeed
				? asArray(atomFeed.entry)
				: [];

		const articles: NormalizedNews[] = [];
		for (const rawItem of rawItems) {
			if (!isRecord(rawItem)) continue;

			const url = extractLink(rawItem);
			if (!url) continue;

			const rawHtmlDescription =
				extractText(rawItem.description) ||
				extractText(rawItem.summary) ||
				extractText(rawItem.content) ||
				extractText(rawItem['content:encoded']);

			const cleanedDescription = cleanHtml(rawHtmlDescription);
			const cleanedTitle = cleanHtml(extractText(rawItem.title));
			const title = truncateText(
				cleanedTitle || cleanedDescription.slice(0, 80) || 'Sem título',
				255,
			);
			const description = truncateText(
				cleanedDescription || cleanedTitle || 'Conteúdo não informado.',
				1000,
			);

			const publishedRaw =
				extractText(rawItem.pubDate) ||
				extractText(rawItem.published) ||
				extractText(rawItem.updated) ||
				extractText(rawItem['dc:date']);

			articles.push({
				title,
				description,
				url,
				author: extractAuthor(rawItem),
				image_url: extractImage(rawItem, rawHtmlDescription),
				language: this.language,
				category: CategoryMapper.toSystemCategory(
					extractCategories(rawItem.category),
					this.defaultCategory,
				),
				source: truncateText(this.sourceLabel, 120),
				published_at: parseOptionalDate(publishedRaw) ?? new Date(),
			});
		}

		return articles;
	}
}
