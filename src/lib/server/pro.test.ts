import { beforeEach, describe, expect, it, vi } from 'vitest';

const limitMock = vi.fn();

vi.mock('./db', () => ({
	db: {
		select: () => ({
			from: () => ({
				where: () => ({
					limit: limitMock
				})
			})
		})
	}
}));

vi.mock('./logger', () => ({
	createLogger: () => ({
		debug: vi.fn(),
		info: vi.fn(),
		warn: vi.fn(),
		error: vi.fn()
	})
}));

import { getProStatus, invalidateProCache, isUserPro } from './pro';

describe('pro L1 LRUCache', () => {
	beforeEach(() => {
		limitMock.mockReset();
		invalidateProCache('user-active');
		invalidateProCache('user-expired');
		invalidateProCache('user-missing');
	});

	it('populates L1 cache on active DB lookup and serves subsequent calls from memory', async () => {
		const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
		limitMock.mockResolvedValueOnce([{ userId: 'user-active', expiration: future }]);

		const first = await getProStatus('user-active');
		const second = await getProStatus('user-active');
		const check = await isUserPro('user-active');

		expect(first).toEqual({ isPro: true, expirationDate: future });
		expect(second).toEqual({ isPro: true, expirationDate: future });
		expect(check).toBe(true);
		expect(limitMock).toHaveBeenCalledTimes(1);
	});

	it('re-queries DB after invalidateProCache', async () => {
		const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
		limitMock
			.mockResolvedValueOnce([{ userId: 'user-active', expiration: future }])
			.mockResolvedValueOnce([{ userId: 'user-active', expiration: null }]);

		expect(await isUserPro('user-active')).toBe(true);
		invalidateProCache('user-active');
		expect(await isUserPro('user-active')).toBe(false);
		expect(limitMock).toHaveBeenCalledTimes(2);
	});

	it('does not cache missing or expired rows as active', async () => {
		const past = new Date(Date.now() - 1000);
		limitMock
			.mockResolvedValueOnce([])
			.mockResolvedValueOnce([])
			.mockResolvedValueOnce([{ userId: 'user-expired', expiration: past }])
			.mockResolvedValueOnce([{ userId: 'user-expired', expiration: past }]);

		expect(await getProStatus('user-missing')).toEqual({ isPro: false, expirationDate: null });
		expect(await getProStatus('user-missing')).toEqual({ isPro: false, expirationDate: null });
		expect(await getProStatus('user-expired')).toEqual({ isPro: false, expirationDate: null });
		expect(await getProStatus('user-expired')).toEqual({ isPro: false, expirationDate: null });
		expect(limitMock).toHaveBeenCalledTimes(4);
	});
});
