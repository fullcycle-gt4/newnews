export const SYSTEM_CATEGORY_SLUGS = new Set([
	'general',
	'entertainment',
	'society',
	'science_technology',
	'politics_government',
	'economy_business_finance',
	'arts_culture_entertainment',
	'lifestyle_leisure',
	'sport',
	'crime_law_justice',
	'education',
	'health_medicine',
	'environment_sustainability',
	'travel_tourism',
	'culture_leisure',
]);

const CATEGORY_ALIASES: Readonly<Record<string, string>> = {
	politica: 'politics_government',
	poder: 'politics_government',
	republica: 'politics_government',
	governo: 'politics_government',
	politics: 'politics_government',
	government: 'politics_government',

	economia: 'economy_business_finance',
	mercado: 'economy_business_finance',
	financas: 'economy_business_finance',
	negocios: 'economy_business_finance',
	business: 'economy_business_finance',
	finance: 'economy_business_finance',
	economy: 'economy_business_finance',

	tecnologia: 'science_technology',
	ciencia: 'science_technology',
	tec: 'science_technology',
	technology: 'science_technology',
	tech: 'science_technology',
	science: 'science_technology',

	esporte: 'sport',
	esportes: 'sport',
	sports: 'sport',

	saude: 'health_medicine',
	medicina: 'health_medicine',
	health: 'health_medicine',
	medicine: 'health_medicine',

	justica: 'crime_law_justice',
	crime: 'crime_law_justice',
	direito: 'crime_law_justice',
	law: 'crime_law_justice',

	educacao: 'education',

	'meio ambiente': 'environment_sustainability',
	sustentabilidade: 'environment_sustainability',
	environment: 'environment_sustainability',

	turismo: 'travel_tourism',
	viagem: 'travel_tourism',
	travel: 'travel_tourism',

	ilustrada: 'arts_culture_entertainment',
	arte: 'arts_culture_entertainment',
	artes: 'arts_culture_entertainment',
	cultura: 'arts_culture_entertainment',
	arts: 'arts_culture_entertainment',
	culture: 'arts_culture_entertainment',

	entretenimento: 'entertainment',
	entertainment: 'entertainment',

	lazer: 'lifestyle_leisure',
	'estilo de vida': 'lifestyle_leisure',
	lifestyle: 'lifestyle_leisure',
	leisure: 'lifestyle_leisure',

	cotidiano: 'society',
	sociedade: 'society',
	geral: 'general',
	brasil: 'general',
	mundo: 'general',
	world: 'general',
	regional: 'general',
	national: 'general',
};

function normalizeCategoryKey(value: string): string {
	return value
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase()
		.trim()
		.replace(/\s+/g, ' ');
}

export function isKnownSystemCategory(slug: string): boolean {
	return SYSTEM_CATEGORY_SLUGS.has(slug);
}

function mapSingleCategory(raw: string): string | null {
	const normalized = normalizeCategoryKey(raw);
	if (!normalized) {
		return null;
	}
	if (SYSTEM_CATEGORY_SLUGS.has(normalized)) {
		return normalized;
	}
	return CATEGORY_ALIASES[normalized] ?? null;
}

export function toSystemCategory(
	rawCategory: string | string[] | null | undefined,
	fallback = 'general',
): string {
	const resolvedFallback = isKnownSystemCategory(fallback) ? fallback : 'general';

	if (!rawCategory) {
		return resolvedFallback;
	}

	const candidates = Array.isArray(rawCategory) ? rawCategory : [rawCategory];
	for (const candidate of candidates) {
		if (typeof candidate !== 'string') continue;
		const mapped = mapSingleCategory(candidate);
		if (mapped) {
			return mapped;
		}
	}

	return resolvedFallback;
}
