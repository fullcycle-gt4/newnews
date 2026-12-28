import { Redis } from 'ioredis';
import { env } from '../config/env.js';

export interface CacheProvider {
	delByPattern(pattern: string): Promise<void>;
	disconnect(): Promise<void>;
}

const nullCacheProvider: CacheProvider = {
	async delByPattern(): Promise<void> {},
	async disconnect(): Promise<void> {},
};

const SCAN_COUNT = 100;

class RedisCacheProvider implements CacheProvider {
	private readonly client: Redis;

	constructor(redisUrl: string) {
		this.client = new Redis(redisUrl, {
			lazyConnect: true,
			maxRetriesPerRequest: 1,
			retryStrategy: (times: number): number => Math.min(times * 100, 3000),
		});
		this.client.on('error', (error: unknown) => {
			console.warn(`Redis unavailable: ${this.errorMessage(error)}`);
		});
	}

	async delByPattern(pattern: string): Promise<void> {
		try {
			let cursor = '0';
			do {
				const [nextCursor, keys] = await this.client.scan(
					cursor,
					'MATCH',
					pattern,
					'COUNT',
					SCAN_COUNT,
				);
				cursor = nextCursor;
				if (keys.length > 0) {
					await this.client.del(...keys);
				}
			} while (cursor !== '0');
		} catch (error: unknown) {
			console.warn(
				`Non-blocking failure deleting cache by pattern (${pattern}):`,
				this.errorMessage(error),
			);
		}
	}

	async disconnect(): Promise<void> {
		try {
			await this.client.quit();
		} catch (error: unknown) {
			console.warn('Non-blocking failure disconnecting Redis:', this.errorMessage(error));
		}
	}

	private errorMessage(error: unknown): string {
		return error instanceof Error ? error.message : String(error);
	}
}

export function createCacheProvider(useRedis: boolean = env.USE_REDIS): CacheProvider {
	if (!useRedis) {
		return nullCacheProvider;
	}
	return new RedisCacheProvider(env.REDIS_URL);
}
