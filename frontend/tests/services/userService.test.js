import { describe, it, expect, vi, beforeEach } from 'vitest';
import { api, userService } from '@/services/userService.js';
import { useUserStore } from '@/stores/userStore.js';

describe('userService', () => {
	beforeEach(() => {
		vi.restoreAllMocks();
		useUserStore.setState({ user: { id: 'u1', name: 'Vinicius' } });
	});

	it('configures axios with withCredentials: true', () => {
		expect(api.defaults.withCredentials).toBe(true);
	});

	it('clears user state on 401 without calling /auth/refresh', async () => {
		const originalAdapter = api.defaults.adapter;
		const seenUrls = [];

		api.defaults.adapter = async (config) => {
			seenUrls.push(config.url);
			const err = new Error('Unauthorized');
			err.config = config;
			err.response = { status: 401 };
			throw err;
		};

		try {
			await expect(userService.getMe()).rejects.toThrow('Unauthorized');
			expect(seenUrls).toEqual(['/auth/me']);
			expect(useUserStore.getState().user).toBeNull();
		} finally {
			api.defaults.adapter = originalAdapter;
		}
	});

	it('does NOT clear user state when request fails with 500', async () => {
		const originalAdapter = api.defaults.adapter;

		api.defaults.adapter = async (config) => {
			const serverErr = new Error('Internal Server Error');
			serverErr.config = config;
			serverErr.response = { status: 500 };
			throw serverErr;
		};

		try {
			await expect(userService.getMe()).rejects.toThrow('Internal Server Error');
			expect(useUserStore.getState().user).toEqual({ id: 'u1', name: 'Vinicius' });
		} finally {
			api.defaults.adapter = originalAdapter;
		}
	});
});
