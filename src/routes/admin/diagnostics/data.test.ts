import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	getRequestEvent: vi.fn(),
	getSession: vi.fn(),
	readDiagnostics: vi.fn()
}));
vi.mock('@solidjs/web/server-functions', () => ({
	createServerReference: ({ fn }: { fn: unknown }) => fn,
	registerServerReference: (_id: string, fn: unknown) => ({ fn })
}));
vi.mock('@solidjs/router', () => ({ query: (fn: unknown) => fn }));
vi.mock('@solidjs/web', () => ({
	getRequestEvent: mocks.getRequestEvent,
	redirect: () => new Response(null, { status: 303 })
}));
vi.mock('$lib/server/auth', () => ({
	auth: { api: { getSession: mocks.getSession } }
}));
vi.mock('$lib/server/diagnostics', () => ({
	readDiagnostics: mocks.readDiagnostics
}));

import { getDiagnosticsData } from './data';

beforeEach(() => {
	vi.resetAllMocks();
	mocks.getRequestEvent.mockReturnValue({
		request: new Request('http://localhost/admin/diagnostics')
	});
});

describe('admin diagnostics server query', () => {
	it.each([null, { user: { id: 'user', role: 'user' } }])(
		'refuses non-admin session %j before any report read',
		async (session) => {
			mocks.getSession.mockResolvedValue(session);
			await expect(getDiagnosticsData()).rejects.toMatchObject({ status: 303 });
			expect(mocks.readDiagnostics).not.toHaveBeenCalled();
		}
	);

	it.each(['authorization', 'x-api-key'])('refuses %s even with admin role', async (header) => {
		mocks.getRequestEvent.mockReturnValue({
			request: new Request('http://localhost/admin/diagnostics', {
				headers: { [header]: 'test' }
			})
		});
		mocks.getSession.mockResolvedValue({ user: { id: 'admin', role: 'admin' } });
		await expect(getDiagnosticsData()).rejects.toMatchObject({ status: 303 });
		expect(mocks.getSession).not.toHaveBeenCalled();
		expect(mocks.readDiagnostics).not.toHaveBeenCalled();
	});

	it('rejects requests without request context', async () => {
		mocks.getRequestEvent.mockReturnValue(undefined);
		await expect(getDiagnosticsData()).rejects.toMatchObject({ status: 303 });
		expect(mocks.readDiagnostics).not.toHaveBeenCalled();
	});

	it('allows a verified admin-session role', async () => {
		mocks.getSession.mockResolvedValue({ user: { id: 'admin', role: 'admin' } });
		const data = { groups: [], reports: [] };
		mocks.readDiagnostics.mockResolvedValue(data);
		await expect(getDiagnosticsData()).resolves.toEqual(data);
		expect(mocks.readDiagnostics).toHaveBeenCalledOnce();
	});
});
