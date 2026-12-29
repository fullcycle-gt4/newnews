import { isKnownSystemCategory, toSystemCategory } from '../../src/pipeline/categories.js';

describe('categories', () => {
	it('should preserve the 15 official system slugs', () => {
		const officialSlugs = [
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
		];

		for (const slug of officialSlugs) {
			expect(isKnownSystemCategory(slug)).toBe(true);
			expect(toSystemCategory(slug)).toBe(slug);
		}
	});

	it.each([
		['Política', 'politics_government'],
		['Poder', 'politics_government'],
		['República', 'politics_government'],
		['Economia', 'economy_business_finance'],
		['Mercado', 'economy_business_finance'],
		['Finanças', 'economy_business_finance'],
		['Tecnologia', 'science_technology'],
		['Ciência', 'science_technology'],
		['Tec', 'science_technology'],
		['Esportes', 'sport'],
		['Esporte', 'sport'],
		['Saúde', 'health_medicine'],
		['Justiça', 'crime_law_justice'],
		['Educação', 'education'],
		['Meio Ambiente', 'environment_sustainability'],
		['Turismo', 'travel_tourism'],
		['Ilustrada', 'arts_culture_entertainment'],
		['Entretenimento', 'entertainment'],
		['Lazer', 'lifestyle_leisure'],
		['Cotidiano', 'society'],
		['business', 'economy_business_finance'],
		['technology', 'science_technology'],
		['sports', 'sport'],
		['health', 'health_medicine'],
		['politics', 'politics_government'],
	])('should map "%s" to "%s"', (raw, expected) => {
		expect(toSystemCategory(raw)).toBe(expected);
	});

	it('should pick the first valid element in a category array', () => {
		expect(toSystemCategory(['unknown', 'economia'])).toBe('economy_business_finance');
	});

	it('should use the provided fallback or general when the category is unknown', () => {
		expect(toSystemCategory('nonexistent_category')).toBe('general');
		expect(toSystemCategory('nonexistent_category', 'sport')).toBe('sport');
		expect(toSystemCategory(undefined)).toBe('general');
		expect(toSystemCategory(null)).toBe('general');
		expect(toSystemCategory('nonexistent', 'also_nonexistent')).toBe('general');
	});
});
