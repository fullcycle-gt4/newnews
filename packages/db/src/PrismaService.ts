import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

export class PrismaService extends PrismaClient {
	private static instance: PrismaService | undefined;

	private constructor(url?: string) {
		const connectionString = url ?? process.env.DATABASE_URL;
		if (!connectionString) {
			throw new Error('DATABASE_URL is required to initialize PrismaService');
		}

		super({
			adapter: new PrismaPg({
				connectionString,
			}),
		});
	}

	public static getInstance(url?: string): PrismaService {
		if (!PrismaService.instance) {
			PrismaService.instance = new PrismaService(url);
		}

		return PrismaService.instance;
	}

	public async healthCheck(): Promise<boolean> {
		try {
			await this.$queryRawUnsafe('SELECT 1');
			return true;
		} catch {
			return false;
		}
	}
}
