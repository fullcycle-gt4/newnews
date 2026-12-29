import { env } from '../../config/env.js';
import { cleanHtml, extractDomain, parseOptionalDate } from '../helpers.js';
import {
	NewsExtractor,
	type ExtractionResult,
	type FetchNewsOptions,
	type SourceItem,
} from './NewsExtractor.js';

export interface CurrentsArticle {
	id?: string;
	title?: string;
	description?: string;
	url?: string;
	author?: string;
	image?: string;
	language?: string;
	category?: string[];
	source_category?: string[];
	published?: string;
}

export interface CurrentsNewsExtractorOptions {
	apiKey?: string;
	enabled?: boolean;
	timeoutMs?: number;
}

function resolveHttpError(response: Response): string | null {
	if (response.status === 401) {
		return 'Unauthorized - Invalid or expired Currents API key.';
	}
	if (response.status === 429) {
		return 'Too Many Requests - Currents API quota exhausted.';
	}
	if (!response.ok) {
		return `HTTP ${response.status} ${response.statusText}`;
	}
	return null;
}

export class CurrentsNewsExtractor extends NewsExtractor {
	private readonly apiKey: string;
	private readonly baseUrl = 'https://api.currentsapi.services/v2/latest-news';

	constructor(options: CurrentsNewsExtractorOptions = {}) {
		super({
			name: 'currents-api',
			enabled: options.enabled ?? env.ENABLE_CURRENTS_API,
			timeoutMs: options.timeoutMs ?? 8000,
		});
		this.apiKey = (options.apiKey ?? env.CURRENTS_API_KEY ?? '').trim();
	}

	isEnabled(): boolean {
		return this.enabled && this.apiKey.length > 0;
	}

	async fetchLatestNews(options: FetchNewsOptions = {}): Promise<ExtractionResult> {
		if (!this.isEnabled()) {
			return { ok: true, items: [] };
		}

		const url = `${this.baseUrl}?language=pt&apiKey=${encodeURIComponent(this.apiKey)}`;
		console.log(`🔗 Requesting Currents API: ${this.baseUrl}?language=pt`);

		const fetchResult = await this.fetchWithTimeout(url, {}, options.signal);
		if (!fetchResult.ok) {
			return { ok: false, items: [], error: fetchResult.error };
		}

		const { response } = fetchResult;
		const httpError = resolveHttpError(response);
		if (httpError) {
			return { ok: false, items: [], status: response.status, error: httpError };
		}

		try {
			const data = (await response.json()) as { news?: CurrentsArticle[] };
			const rawArticles = Array.isArray(data.news) ? data.news : [];
			return {
				ok: true,
				items: rawArticles.map((article) => this.toSourceItem(article)),
				status: response.status,
			};
		} catch (error: unknown) {
			const message = error instanceof Error ? error.message : String(error);
			return {
				ok: false,
				items: [],
				status: response.status,
				error: `Failed to parse JSON response: ${message}`,
			};
		}
	}

	private toSourceItem(raw: CurrentsArticle): SourceItem {
		const rawUrl = typeof raw.url === 'string' && raw.url.trim().length > 0 ? raw.url.trim() : null;
		const cleanedImage =
			raw.image && raw.image !== 'None' && raw.image.trim().length > 0 ? raw.image.trim() : null;

		return {
			title: cleanHtml(raw.title) || null,
			description: cleanHtml(raw.description) || null,
			url: rawUrl,
			publishedAt: parseOptionalDate(raw.published),
			author: cleanHtml(raw.author) || null,
			imageUrl: cleanedImage,
			outlet: rawUrl ? extractDomain(rawUrl, this.name) : this.name,
			outletId: this.name,
			language: cleanHtml(raw.language) || null,
			category: raw.category ?? raw.source_category ?? null,
			defaultCategory: 'general',
			raw,
		};
	}
}
