import striptags from 'striptags';

const TRACKING_QUERY_PARAMS = new Set([
	'fbclid',
	'gclid',
	'ref',
	'ref_src',
	'mc_cid',
	'mc_eid',
	'amp',
]);

const NAMED_HTML_ENTITIES: Readonly<Record<string, string>> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: ' ',
};

function decodeHtmlEntities(input: string): string {
	return input.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, entity: string) => {
		if (entity.startsWith('#x') || entity.startsWith('#X')) {
			const codePoint = Number.parseInt(entity.slice(2), 16);
			return Number.isNaN(codePoint) ? match : String.fromCodePoint(codePoint);
		}
		if (entity.startsWith('#')) {
			const codePoint = Number.parseInt(entity.slice(1), 10);
			return Number.isNaN(codePoint) ? match : String.fromCodePoint(codePoint);
		}
		return NAMED_HTML_ENTITIES[entity.toLowerCase()] ?? match;
	});
}

export function cleanHtml(input?: string | null): string {
	if (!input) {
		return '';
	}
	const withoutTags = striptags(input, [], ' ');
	const decoded = decodeHtmlEntities(withoutTags);
	return decoded.replace(/\s+/g, ' ').trim();
}

export function truncateText(input: string, maxLength: number): string {
	if (input.length <= maxLength) {
		return input;
	}
	if (maxLength <= 3) {
		return input.slice(0, maxLength);
	}
	return `${input.slice(0, maxLength - 3).trimEnd()}...`;
}

function isTrackingQueryParam(key: string, value: string): boolean {
	const lowerKey = key.toLowerCase();
	const lowerValue = value.toLowerCase();

	return (
		lowerKey.startsWith('utm_') ||
		TRACKING_QUERY_PARAMS.has(lowerKey) ||
		(lowerKey === 'outputtype' && lowerValue === 'amp')
	);
}

function cleanAndSortSearchParams(searchParams: URLSearchParams): string {
	const keptEntries: Array<[string, string]> = [];
	searchParams.forEach((value, key) => {
		if (!isTrackingQueryParam(key, value)) {
			keptEntries.push([key, value]);
		}
	});
	keptEntries.sort(([keyA], [keyB]) => keyA.localeCompare(keyB));

	const sorted = new URLSearchParams();
	for (const [key, value] of keptEntries) {
		sorted.append(key, value);
	}

	const serialized = sorted.toString();
	return serialized ? `?${serialized}` : '';
}

function normalizePathname(pathname: string): string {
	let normalized = pathname;
	if (normalized.length > 1 && normalized.endsWith('/')) {
		normalized = normalized.replace(/\/+$/, '');
	}
	if (/\/amp$/i.test(normalized)) {
		normalized = normalized.replace(/\/amp$/i, '') || '/';
	}
	return normalized;
}

export function normalizeUrl(rawUrl?: string | null): string | null {
	const trimmed = rawUrl?.trim();
	if (!trimmed) {
		return null;
	}

	let parsed: URL;
	try {
		parsed = new URL(trimmed);
	} catch {
		return null;
	}

	if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
		return null;
	}

	parsed.protocol = 'https:';
	parsed.hostname = parsed.hostname.toLowerCase().replace(/^(?:www\.|amp\.)+/, '');
	parsed.hash = '';
	parsed.search = cleanAndSortSearchParams(parsed.searchParams);
	parsed.pathname = normalizePathname(parsed.pathname);

	return parsed.toString();
}

export function normalizeTitleKey(title: string): string {
	return cleanHtml(title)
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s]+/gu, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

export function parseOptionalDate(rawDate?: string | null): Date | null {
	if (!rawDate) {
		return null;
	}
	const parsed = new Date(rawDate);
	if (Number.isNaN(parsed.getTime())) {
		return null;
	}
	return parsed;
}

export function safeParseDate(rawDate?: string | null): Date {
	return parseOptionalDate(rawDate) ?? new Date();
}

export function extractDomain(url?: string | null, fallback = 'unknown'): string {
	if (!url) {
		return fallback;
	}
	try {
		return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
	} catch {
		return fallback;
	}
}

export function extractImageFromHtml(html?: string | null): string | null {
	if (!html) {
		return null;
	}
	const match = html.match(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i);
	if (!match?.[1]) {
		return null;
	}
	return normalizeUrl(decodeHtmlEntities(match[1]));
}

export async function runWithConcurrency<T, R>(
	items: readonly T[],
	concurrency: number,
	worker: (item: T) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
	if (!Number.isInteger(concurrency) || concurrency < 1) {
		throw new RangeError('concurrency must be an integer greater than or equal to 1.');
	}

	const results = new Array<PromiseSettledResult<R>>(items.length);
	let nextIndex = 0;

	const runWorker = async (): Promise<void> => {
		while (nextIndex < items.length) {
			const currentIndex = nextIndex;
			nextIndex += 1;
			try {
				const value = await worker(items[currentIndex]);
				results[currentIndex] = { status: 'fulfilled', value };
			} catch (reason) {
				results[currentIndex] = { status: 'rejected', reason };
			}
		}
	};

	const workerCount = Math.min(concurrency, items.length);
	await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
	return results;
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

export async function decodeResponseText(response: Response): Promise<string> {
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
