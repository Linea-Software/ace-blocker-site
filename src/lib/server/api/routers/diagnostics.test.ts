import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Elysia } from 'elysia';
import { PgDialect } from 'drizzle-orm/pg-core';

const mocks = vi.hoisted(() => ({
	deleteWhere: vi.fn(),
	execute: vi.fn(),
	selectFrom: vi.fn(),
	insertValues: vi.fn(),
	transaction: vi.fn()
}));
vi.mock('$lib/server/db', () => ({
	db: {
		delete: () => ({ where: mocks.deleteWhere }),
		transaction: mocks.transaction
	}
}));
vi.mock('$lib/server/logger', () => ({
	createLogger: () => ({ warn: vi.fn() })
}));

import {
	createDiagnosticsRouter,
	createDiagnosticQuota,
	MAX_DIAGNOSTIC_BYTES,
	REQUESTS_PER_MINUTE
} from './diagnostics';
import {
	diagnosticsSchema,
	MAX_REPORTS,
	RETENTION_MS,
	purgeDiagnostics,
	retentionCutoff,
	startDiagnosticsRetention,
	storeDiagnostic
} from '$lib/server/diagnostics';

const report = {
	schemaVersion: 1,
	appVersion: '1.2.3',
	platform: 'linux',
	arch: 'x86_64',
	connection: 'unavailable',
	lastCheck: 'connection_failed',
	checkedAt: '2026-12-01T10:00:00Z'
} as const;

const endpoint = 'http://localhost/api/v1/diagnostics';
const request = (body: string, headers: HeadersInit = { 'content-type': 'application/json' }) =>
	new Request(endpoint, { method: 'POST', headers, body });
const router = () => new Elysia({ prefix: '/api/v1' }).use(createDiagnosticsRouter());

beforeEach(() => {
	vi.resetAllMocks();
	mocks.selectFrom.mockResolvedValue([{ value: 0 }]);
	mocks.transaction.mockImplementation(async (run) =>
		run({
			execute: mocks.execute,
			delete: () => ({ where: mocks.deleteWhere }),
			select: () => ({ from: mocks.selectFrom }),
			insert: () => ({ values: mocks.insertValues })
		})
	);
});

describe('anonymous diagnostics ingestion', () => {
	it('accepts a strict v1 report without authentication and stores only allowlisted fields', async () => {
		const response = await router().handle(request(JSON.stringify(report)));
		expect(response.status).toBe(201);
		const result = await response.json();
		expect(result).toEqual({ id: expect.any(String) });
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(mocks.insertValues).toHaveBeenCalledWith({
			...report,
			id: result.id,
			checkedAt: new Date(report.checkedAt)
		});
		expect(mocks.execute).toHaveBeenCalledOnce();
	});

	it('accepts null checkedAt', async () => {
		const response = await router().handle(
			request(JSON.stringify({ ...report, checkedAt: null }))
		);
		expect(response.status).toBe(201);
		expect(mocks.insertValues).toHaveBeenCalledWith(
			expect.objectContaining({ checkedAt: null })
		);
	});

	it.each([
		{ schemaVersion: 2 },
		{ schemaVersion: '1' },
		{ appVersion: '1.2.3 arbitrary text' },
		{ appVersion: '999999999.0.0' },
		{ platform: 'android' },
		{ arch: 'amd64' },
		{ connection: 'failure' },
		{ lastCheck: 'error' },
		{ checkedAt: 'not a date' },
		{ checkedAt: 123 },
		{ checkedAt: '2026-02-30T00:00:00Z' },
		{ logs: 'private' },
		{ ip: '127.0.0.1' },
		{ checkedAt: undefined }
	])('rejects invalid or additional field %j', async (invalid) => {
		const response = await router().handle(request(JSON.stringify({ ...report, ...invalid })));
		expect(response.status).toBe(400);
		expect(mocks.transaction).not.toHaveBeenCalled();
	});

	it('rejects malformed, oversized, and wrong-media bodies before storage', async () => {
		const app = router();
		expect((await app.handle(request('{'))).status).toBe(400);
		expect((await app.handle(request(' '.repeat(MAX_DIAGNOSTIC_BYTES + 1)))).status).toBe(413);
		expect(
			(
				await app.handle(
					request(' '.repeat(MAX_DIAGNOSTIC_BYTES + 1), {
						'content-type': 'application/json',
						'content-length': '1'
					})
				)
			).status
		).toBe(413);
		expect((await app.handle(request('{}', { 'content-type': 'text/plain' }))).status).toBe(
			415
		);
		expect(mocks.transaction).not.toHaveBeenCalled();
	});

	it('bounds request quota, including malformed requests, without identity headers', async () => {
		const app = router();
		for (let i = 0; i < REQUESTS_PER_MINUTE; i++) {
			expect(
				(
					await app.handle(
						request('{}', {
							'content-type': 'application/json',
							'x-forwarded-for': '192.0.2.' + i
						})
					)
				).status
			).toBe(400);
		}
		const response = await app.handle(request(JSON.stringify(report)));
		expect(response.status).toBe(429);
		expect(response.headers.get('retry-after')).toBe('60');
		expect(mocks.transaction).not.toHaveBeenCalled();
	});

	it('resets the fixed-window quota after one minute', () => {
		const take = createDiagnosticQuota();
		for (let i = 0; i < REQUESTS_PER_MINUTE; i++) expect(take(100)).toBe(true);
		expect(take(60099)).toBe(false);
		expect(take(60100)).toBe(true);
	});

	it('rejects at maximum storage instead of evicting current reports', async () => {
		mocks.selectFrom.mockResolvedValue([{ value: MAX_REPORTS }]);
		expect(await storeDiagnostic(diagnosticsSchema.parse(report))).toBeNull();
		expect(mocks.execute).toHaveBeenCalledOnce();
		expect(mocks.deleteWhere).toHaveBeenCalledOnce();
		expect(mocks.insertValues).not.toHaveBeenCalled();
	});
});

describe('diagnostic retention', () => {
	it('purges using receivedAt, not client time', async () => {
		const now = Date.parse('2026-12-02T00:00:00Z');
		await purgeDiagnostics(now);
		const query = new PgDialect().sqlToQuery(mocks.deleteWhere.mock.calls[0][0]);
		expect(query.sql).toContain('"diagnostic_reports"."received_at" <');
		expect(query.params).toEqual([new Date(now - RETENTION_MS).toISOString()]);
		expect(retentionCutoff(now).toISOString()).toBe('2026-11-02T00:00:00.000Z');
	});

	it('runs a startup sweep and hourly sweep even without submissions', async () => {
		vi.useFakeTimers();
		try {
			startDiagnosticsRetention();
			await vi.advanceTimersByTimeAsync(0);
			expect(mocks.deleteWhere).toHaveBeenCalledTimes(1);
			await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
			expect(mocks.deleteWhere).toHaveBeenCalledTimes(2);
		} finally {
			vi.clearAllTimers();
			vi.useRealTimers();
		}
	});
});
