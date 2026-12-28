import { CategoryMapper } from '../../src/mappers/CategoryMapper.js';

describe('CategoryMapper', () => {
	it('converte modelo Prisma para entidade Category', () => {
		const entity = CategoryMapper.fromPrisma({
			id: 'cat-1',
			name: 'general',
			label: 'Geral',
			icon: 'U+1F4F0',
		});

		expect(entity.getId()).toBe('cat-1');
		expect(entity.getName()).toBe('general');
	});

	it('mapeia aliases PT/EN e acentos para slugs do sistema', () => {
		expect(CategoryMapper.toSystemCategory('Política')).toBe('politics_government');
		expect(CategoryMapper.toSystemCategory('Economia')).toBe('economy_business_finance');
		expect(CategoryMapper.toSystemCategory('technology')).toBe('science_technology');
		expect(CategoryMapper.toSystemCategory(['desconhecida', 'Saúde'])).toBe('health_medicine');
	});

	it('faz fallback para default ou general quando categoria é desconhecida', () => {
		expect(CategoryMapper.toSystemCategory('inexistente', 'sport')).toBe('sport');
		expect(CategoryMapper.toSystemCategory('inexistente', 'invalida')).toBe('general');
		expect(CategoryMapper.toSystemCategory(undefined, 'education')).toBe('education');
	});
});
