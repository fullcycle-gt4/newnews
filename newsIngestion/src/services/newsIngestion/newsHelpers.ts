import striptags from 'striptags';

const TRACKING_QUERY_PARAMS = new Set(['fbclid', 'gclid', 'ref', 'ref_src', 'mc_cid', 'mc_eid']);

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
	return decodeHtmlEntities(striptags(input, [], ' '))
		.replace(/\s+/g, ' ')
		.trim();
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

export function normalizeUrl(rawUrl?: string | null): string | null {
	if (!rawUrl) {
		return null;
	}
	const trimmed = rawUrl.trim();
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
	parsed.hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
	parsed.hash = '';

	const keptEntries: Array<[string, string]> = [];
	parsed.searchParams.forEach((value, key) => {
		const lowerKey = key.toLowerCase();
		if (lowerKey.startsWith('utm_') || TRACKING_QUERY_PARAMS.has(lowerKey)) {
			return;
		}
		keptEntries.push([key, value]);
	});
	keptEntries.sort(([a], [b]) => a.localeCompare(b));

	const sortedParams = new URLSearchParams();
	for (const [key, value] of keptEntries) {
		sortedParams.append(key, value);
	}
	parsed.search = sortedParams.toString() ? `?${sortedParams.toString()}` : '';

	if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
		parsed.pathname = parsed.pathname.replace(/\/+$/, '');
	}

	return parsed.toString();
}

export function parseOptionalDate(rawDate?: string | null): Date | null {
	if (!rawDate) {
		return null;
	}
	const parsed = new Date(rawDate);
	return Number.isNaN(parsed.getTime()) ? null : parsed;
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
		throw new RangeError('concurrency deve ser um número inteiro maior ou igual a 1.');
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
