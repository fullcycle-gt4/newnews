import { Redis } from 'ioredis';
import { createCacheProvider } from '../../src/infra/cache.js';

describe('createCacheProvider', () => {
	it('returns a no-op cache without connecting to Redis when disabled', async () => {
		const provider = createCacheProvider(false);

		await expect(provider.delByPattern('key:*')).resolves.toBeUndefined();
		await expect(provider.disconnect()).resolves.toBeUndefined();
	});

	it('operates fail-open when Redis fails on delByPattern or disconnect', async () => {
		const consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
		const scanSpy = jest
			.spyOn(Redis.prototype, 'scan')
			.mockRejectedValueOnce(new Error('redis down'));
		const quitSpy = jest
			.spyOn(Redis.prototype, 'quit')
			.mockRejectedValueOnce(new Error('quit failed'));

		try {
			const provider = createCacheProvider(true);
			await expect(provider.delByPattern('news:candidates:*')).resolves.toBeUndefined();
			await expect(provider.disconnect()).resolves.toBeUndefined();
			expect(consoleWarn).toHaveBeenCalledTimes(2);
		} finally {
			scanSpy.mockRestore();
			quitSpy.mockRestore();
			consoleWarn.mockRestore();
		}
	});
});
