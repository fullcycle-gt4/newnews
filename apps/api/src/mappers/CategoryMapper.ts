import type { Category as PrismaCategory } from '@newnews/db';
import { Category } from '../models/entities/Category.js';

export class CategoryMapper {
	static fromPrisma(category: PrismaCategory): Category {
		return new Category(category.id, category.name, category.label, category.icon);
	}
}
