export interface SourceItem {
	title: string | null;
	description: string | null;
	url: string | null;
	publishedAt: Date | null;
	author: string | null;
	imageUrl: string | null;
	outlet: string | null;
	outletId: string;
	language: string | null;
	category: string[] | string | null;
	defaultCategory?: string;
	raw?: unknown;
}

export interface NormalizedNews {
	title: string;
	description: string;
	url: string;
	author: string;
	image_url: string;
	language: string;
	category: string;
	source: string;
	published_at: Date;
}

export interface ExtractionResult {
	ok: boolean;
	items: SourceItem[];
	status?: number;
	error?: string;
}

export interface FetchNewsOptions {
	signal?: AbortSignal;
}

export interface NewsExtractorOptions {
	name: string;
	timeoutMs?: number;
	enabled?: boolean;
}

export type FetchResult = { ok: true; response: Response } | { ok: false; error: string };

export abstract class NewsExtractor {
	readonly name: string;
	protected readonly timeoutMs: number;
	protected readonly enabled: boolean;

	protected constructor(options: NewsExtractorOptions) {
		this.name = options.name;
		this.timeoutMs = options.timeoutMs ?? 8000;
		this.enabled = options.enabled ?? true;
	}

	abstract isEnabled(): boolean;
	abstract fetchLatestNews(options?: FetchNewsOptions): Promise<ExtractionResult>;

	protected async fetchWithTimeout(
		url: string,
		init: RequestInit = {},
		parentSignal?: AbortSignal,
	): Promise<FetchResult> {
		if (parentSignal?.aborted) {
			return {
				ok: false,
				error: 'Execution aborted due to global timeout.',
			};
		}

		const timeoutSignal = AbortSignal.timeout(this.timeoutMs);
		const signal = parentSignal ? AbortSignal.any([timeoutSignal, parentSignal]) : timeoutSignal;

		try {
			const response = await fetch(url, {
				...init,
				signal,
			});
			return { ok: true, response };
		} catch (error: unknown) {
			if (parentSignal?.aborted) {
				return {
					ok: false,
					error: 'Execution aborted due to global timeout.',
				};
			}
			if (
				error instanceof Error &&
				(error.name === 'AbortError' || error.name === 'TimeoutError')
			) {
				return {
					ok: false,
					error: `Timeout after ${this.timeoutMs}ms.`,
				};
			}
			const message = error instanceof Error ? error.message : String(error);
			return {
				ok: false,
				error: message,
			};
		}
	}
}
