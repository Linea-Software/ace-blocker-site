import { describe, it, expect, vi, beforeEach } from 'vitest';

// Router-level tests for the admin resistance endpoints: auth gating and
// upload validation (size/type/version) — no live DB or CDN needed.

const validZip = new File(
	[new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0])],
	'resistance-scripts.zip',
	{
		type: 'application/zip'
	}
);

vi.mock('$lib/server/auth', () => ({
	dodoPayments: {
		licenses: { validate: vi.fn() },
		subscriptions: { list: vi.fn(), update: vi.fn() }
	},
	auth: {
		handler: () => new Response('Not found', { status: 404 }),
		api: {
			getSession: vi.fn().mockResolvedValue(null),
			listSessions: vi.fn().mockResolvedValue([]),
			createApiKey: vi.fn().mockResolvedValue({ key: 'test-key' }),
			listApiKeys: vi.fn().mockResolvedValue({ apiKeys: [] }),
			deleteApiKey: vi.fn(),
			revokeSession: vi.fn()
		}
	}
}));

vi.mock('$lib/server/db', () => ({
	db: {
		query: {
			resistanceModeScripts: { findFirst: vi.fn() },
			user: { findFirst: vi.fn() },
			session: { findFirst: vi.fn() },
			backups: { findFirst: vi.fn() }
		},
		select: vi.fn(),
		insert: vi.fn(),
		update: vi.fn(),
		delete: vi.fn()
	}
}));

vi.mock('$lib/server/runtime-env', () => ({
	env: {
		R2_ACCOUNT_ID: 'test-account',
		R2_ACCESS_KEY_ID: 'test-access-key-id',
		R2_SECRET_ACCESS_KEY: 'test-secret-access-key',
		R2_BUCKET_NAME: 'test-bucket',
		R2_PUBLIC_BASE_URL: 'cdn.aceblocker.test'
	}
}));

const { uploadResistanceModeScript } = vi.hoisted(() => ({
	uploadResistanceModeScript: vi.fn()
}));

// pino-pretty spawns a transport worker with piped stdio in dev; stubbing the
// logger keeps the test process from hanging on open handles at teardown.
vi.mock('$lib/server/logger', () => ({
	createLogger: () => ({
		info: vi.fn(),
		warn: vi.fn(),
		error: vi.fn(),
		debug: vi.fn(),
		trace: vi.fn(),
		fatal: vi.fn(),
		child: () => ({
			info: vi.fn(),
			warn: vi.fn(),
			error: vi.fn(),
			debug: vi.fn(),
			trace: vi.fn(),
			fatal: vi.fn()
		})
	})
}));

vi.mock('$lib/server/cdn', async (importOriginal) => {
	const actual = await importOriginal<typeof import('$lib/server/cdn')>();
	return {
		...actual,
		uploadResistanceModeScript,
		deleteResistanceModeScript: vi.fn()
	};
});

// cache.ts touches the db at import; keep its real behavior (it only reads
// via db mocks above) but stub the invalidation helpers.
vi.mock('$lib/server/cache', async (importOriginal) => {
	const actual = await importOriginal<typeof import('$lib/server/cache')>();
	return {
		...actual,
		invalidateResistanceCache: vi.fn().mockResolvedValue(null)
	};
});

const { getBoredomEngineImportStatus, importBoredomEngineRelease } = vi.hoisted(() => ({
	getBoredomEngineImportStatus: vi.fn(),
	importBoredomEngineRelease: vi.fn()
}));

vi.mock('$lib/server/boredom-engine-release', () => ({
	getBoredomEngineImportStatus,
	importBoredomEngineRelease
}));

import { adminRouter } from './index';

function handle(path: string, init?: RequestInit) {
	// The adminRouter carries the /admin prefix itself.
	return adminRouter.handle(new Request(`http://localhost${path}`, init));
}

describe('admin resistance endpoints', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		getBoredomEngineImportStatus.mockReturnValue({
			running: false,
			lastStartedAt: null,
			lastCompletedAt: null,
			lastError: null,
			lastResult: null
		});
		importBoredomEngineRelease.mockResolvedValue({
			release: 'v1.2.3',
			version: '1.2.3',
			sha256: 'a'.repeat(64),
			imported: true
		});
	});

	it('requires admin access for GitHub import and status', async () => {
		const statusResponse = await handle('/admin/resistance/github-import-status');
		const importResponse = await handle('/admin/resistance/github-import', { method: 'POST' });
		expect(statusResponse.status).toBe(403);
		expect(importResponse.status).toBe(403);
		expect(importBoredomEngineRelease).not.toHaveBeenCalled();
	});

	it('starts a background GitHub import for an admin', async () => {
		await asAdmin();
		const statusResponse = await handle('/admin/resistance/github-import-status');
		expect(statusResponse.status).toBe(200);
		expect(await statusResponse.json()).toMatchObject({ running: false, lastResult: null });

		const response = await handle('/admin/resistance/github-import', { method: 'POST' });
		expect(response.status).toBe(202);
		expect(await response.json()).toEqual({ started: true });
		expect(importBoredomEngineRelease).toHaveBeenCalledOnce();
	});

	it('rejects concurrent GitHub imports', async () => {
		await asAdmin();
		getBoredomEngineImportStatus.mockReturnValue({
			running: true,
			lastStartedAt: '2026-11-03T13:00:00Z',
			lastCompletedAt: null,
			lastError: null,
			lastResult: null
		});
		const response = await handle('/admin/resistance/github-import', { method: 'POST' });
		expect(response.status).toBe(409);
		expect(importBoredomEngineRelease).not.toHaveBeenCalled();
	});

	it('rejects non-admin sessions with 403', async () => {
		const { auth } = await import('$lib/server/auth');
		vi.mocked(auth.api.getSession).mockResolvedValue(null);

		const res = await handle('/admin/resistance/upload', {
			method: 'POST',
			body: uploadBody(validZip, '1.0.0')
		});
		expect(res.status).toBe(403);
	});

	it('rejects a non-admin role with 403', async () => {
		const { auth } = await import('$lib/server/auth');
		vi.mocked(auth.api.getSession).mockResolvedValue({
			session: {} as never,
			user: { role: 'user' } as never
		});

		const res = await handle('/admin/resistance/upload', {
			method: 'POST',
			body: uploadBody(validZip, '1.0.0')
		});
		expect(res.status).toBe(403);
		expect(uploadResistanceModeScript).not.toHaveBeenCalled();
	});

	async function asAdmin() {
		const { auth } = await import('$lib/server/auth');
		vi.mocked(auth.api.getSession).mockResolvedValue({
			session: {} as never,
			user: { role: 'admin' } as never
		});
	}

	function uploadBody(file: File, version: string): FormData {
		const form = new FormData();
		form.append('file', file);
		form.append('version', version);
		return form;
	}

	it('rejects an unsafe version before any upload', async () => {
		await asAdmin();
		uploadResistanceModeScript.mockResolvedValue({
			ok: true,
			value: {}
		});

		for (const bad of ['../../evil', 'a/b', 'a\\b', '..', 'sp ace', '', 'x'.repeat(65)]) {
			const res = await handle('/admin/resistance/upload', {
				method: 'POST',
				body: uploadBody(validZip, bad)
			});
			expect(res.status, `version '${bad}' must be rejected`).toBe(400);
		}
		expect(uploadResistanceModeScript).not.toHaveBeenCalled();
	});

	it('rejects a non-zip file', async () => {
		await asAdmin();
		const textFile = new File(['hello world'], 'notes.txt', { type: 'text/plain' });

		const res = await handle('/admin/resistance/upload', {
			method: 'POST',
			body: uploadBody(textFile, '1.0.0')
		});
		expect(res.status).toBe(400);
		expect(uploadResistanceModeScript).not.toHaveBeenCalled();
	});

	it('rejects an empty file', async () => {
		await asAdmin();
		const empty = new File([], 'empty.zip', { type: 'application/zip' });

		const res = await handle('/admin/resistance/upload', {
			method: 'POST',
			body: uploadBody(empty, '1.0.0')
		});
		expect(res.status).toBe(400);
	});

	it('rejects an oversized upload', async () => {
		await asAdmin();
		const big = new File([new Uint8Array(101 * 1024 * 1024)], 'big.zip', {
			type: 'application/zip'
		});

		const res = await handle('/admin/resistance/upload', {
			method: 'POST',
			body: uploadBody(big, '1.0.0')
		});
		expect(res.status).toBe(400);
		expect(uploadResistanceModeScript).not.toHaveBeenCalled();
	});

	it('accepts a valid zip + version and creates metadata', async () => {
		await asAdmin();
		uploadResistanceModeScript.mockResolvedValue({
			ok: true,
			value: { downloadUrl: 'https://cdn/x.zip', hash: 'abc' }
		} as never);

		const res = await handle('/admin/resistance/upload', {
			method: 'POST',
			body: uploadBody(validZip, '2026-09-01')
		});
		expect(res.status).toBe(200);
		expect(uploadResistanceModeScript).toHaveBeenCalledOnce();
		// Uploads are staged: canBeDownloaded=false until an admin marks the
		// release downloadable (spec: artifacts gated by canBeDownloaded).
		expect(uploadResistanceModeScript).toHaveBeenCalledWith(
			expect.any(File),
			'2026-09-01',
			false
		);
	});

	it('maps an upload failure to 500 without leaking internals', async () => {
		await asAdmin();
		uploadResistanceModeScript.mockResolvedValue({
			ok: false,
			error: 4 // CDNErrorType.UploadFailed
		} as never);

		const res = await handle('/admin/resistance/upload', {
			method: 'POST',
			body: uploadBody(validZip, '1.0.0')
		});
		expect(res.status).toBe(500);
		const body = await res.json();
		expect(body.message).not.toContain('Cloudflare');
		expect(body.message).not.toContain('R2');
		expect(body.message).not.toContain('token');
	});

	it('set-downloadable withdraws and restores a release', async () => {
		await asAdmin();
		const { db } = await import('$lib/server/db');
		vi.mocked(db.query.resistanceModeScripts.findFirst).mockResolvedValue({
			id: 'release-1'
		} as never);
		vi.mocked(db.update).mockReturnValue({
			set: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) })
		} as never);

		const res = await handle('/admin/resistance/set-downloadable', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ id: 'release-1', canBeDownloaded: false })
		});
		expect(res.status).toBe(200);
		expect(db.update).toHaveBeenCalled();
	});

	it('set-downloadable 404s for an unknown release', async () => {
		await asAdmin();
		const { db } = await import('$lib/server/db');
		vi.mocked(db.query.resistanceModeScripts.findFirst).mockResolvedValue(null as never);

		const res = await handle('/admin/resistance/set-downloadable', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ id: 'nope', canBeDownloaded: false })
		});
		expect(res.status).toBe(404);
	});
});
