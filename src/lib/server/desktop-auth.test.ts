import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
const mock = vi.hoisted(() => ({
	insert: vi.fn(),
	update: vi.fn(),
	delete: vi.fn(),
	createApiKey: vi.fn(),
	getSession: vi.fn()
}));
vi.mock('$lib/server/db', () => ({
	db: { insert: mock.insert, update: mock.update, delete: mock.delete }
}));
vi.mock('$lib/server/auth', () => ({
	auth: { api: { createApiKey: mock.createApiKey, getSession: mock.getSession } }
}));
import { authorizeDesktop, exchangeDesktopCode, hashCode, pkceChallenge } from './desktop-auth';
import { parseDesktopAuth } from '$lib/utils/desktop-auth';
import { POST as authorize } from '../../routes/api/desktop-auth/authorize';
import { POST as exchange } from '../../routes/api/desktop-auth/exchange';

const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
const challenge = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';
const state = 'B'.repeat(43);
const port = 43210;
type Grant = {
	codeHash: string;
	challenge: string;
	port: number;
	userId: string;
	expiresAt: Date;
	consumedAt?: Date;
};
let grant: Grant | undefined;
const dialect = new PgDialect();
beforeEach(() => {
	vi.resetAllMocks();
	grant = undefined;
	mock.delete.mockReturnValue({ where: async () => [] });
	mock.insert.mockReturnValue({
		values: (value: Grant) => ({
			onConflictDoNothing: () => ({
				returning: async () => {
					if (grant?.challenge === value.challenge) return [];
					grant = value;
					return [{ codeHash: value.codeHash }];
				}
			})
		})
	});
	mock.update.mockReturnValue({
		set: (value: { consumedAt: Date }) => ({
			where: (where: Parameters<typeof dialect.sqlToQuery>[0]) => ({
				returning: async () => {
					const query = dialect.sqlToQuery(where);
					expect(query.sql).toContain('"consumed_at" is null');
					expect(query.sql).toContain('"expires_at" >');
					if (
						!grant ||
						grant.consumedAt ||
						grant.expiresAt <= value.consumedAt ||
						!query.params.includes(grant.codeHash) ||
						!query.params.includes(grant.challenge) ||
						!query.params.includes(grant.port)
					)
						return [];
					grant.consumedAt = value.consumedAt;
					return [{ userId: grant.userId }];
				}
			})
		})
	});
	mock.createApiKey.mockResolvedValue({ key: 'synthetic-key' });
	mock.getSession.mockResolvedValue({ user: { id: 'user-1', emailVerified: true } });
});
const params = { state, challenge, port };
function post(path: string, body: unknown, headers: Record<string, string> = {}) {
	return {
		request: new Request('https://aceblocker.com/api/desktop-auth/' + path, {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...headers },
			body: JSON.stringify(body)
		})
	};
}
describe('desktop authorization with PKCE', () => {
	it('matches the RFC 7636 S256 vector and rejects non-loopback redirect parameters', () => {
		expect(pkceChallenge(verifier)).toBe(challenge);
		expect(
			parseDesktopAuth(new URLSearchParams({ state, challenge, port: String(port) }))
		).toEqual(params);
		for (const bad of ['0', '65536', '443', '1e4', '127.0.0.1:1234', '01234']) {
			expect(
				parseDesktopAuth(new URLSearchParams({ state, challenge, port: bad }))
			).toBeNull();
		}
		expect(
			parseDesktopAuth(
				new URLSearchParams({
					state,
					challenge,
					port: String(port),
					redirect_uri: 'https://evil.test'
				})
			)
		).toBeNull();
	});
	it('issues one code only, stores its hash and binds exact port and PKCE', async () => {
		const url = new URL((await authorizeDesktop(params, 'user-1'))!);
		expect(url.origin + url.pathname).toBe('http://127.0.0.1:43210/auth/callback');
		expect(url.searchParams.get('state')).toBe(state);
		const code = url.searchParams.get('code')!;
		expect(grant?.codeHash).toBe(hashCode(code));
		expect(grant?.codeHash).not.toBe(code);
		expect(await authorizeDesktop(params, 'user-1')).toBeNull();
		expect(await exchangeDesktopCode(code, 'Z'.repeat(43), port)).toBeNull();
		expect(await exchangeDesktopCode(code, verifier, port + 1)).toBeNull();
		expect(grant?.consumedAt).toBeUndefined();
		const replies = await Promise.all([
			exchangeDesktopCode(code, verifier, port),
			exchangeDesktopCode(code, verifier, port)
		]);
		expect(replies.sort()).toEqual(['synthetic-key', null].sort());
		expect(mock.createApiKey).toHaveBeenCalledTimes(1);
	});
	it('rejects expired grants and never replays uncertain issuance', async () => {
		const code = new URL((await authorizeDesktop(params, 'user-1'))!).searchParams.get('code')!;
		grant!.expiresAt = new Date(0);
		expect(await exchangeDesktopCode(code, verifier, port)).toBeNull();
		grant!.expiresAt = new Date(Date.now() + 60_000);
		mock.createApiKey.mockRejectedValueOnce(new Error('uncertain'));
		await expect(exchangeDesktopCode(code, verifier, port)).rejects.toThrow();
		expect(await exchangeDesktopCode(code, verifier, port)).toBeNull();
		expect(mock.createApiKey).toHaveBeenCalledTimes(1);
	});
	it('requires same-origin verified cookie session and keeps credentials out of browser authorization', async () => {
		expect((await authorize(post('authorize', params))).status).toBe(403);
		expect(
			(await authorize(post('authorize', params, { origin: 'https://evil.test' }))).status
		).toBe(403);
		expect(
			(
				await authorize(
					post('authorize', params, {
						origin: 'https://aceblocker.com',
						'x-api-key': 'synthetic'
					})
				)
			).status
		).toBe(403);
		mock.getSession.mockResolvedValueOnce({ user: { id: 'user-1', emailVerified: false } });
		expect(
			(await authorize(post('authorize', params, { origin: 'https://aceblocker.com' })))
				.status
		).toBe(401);
		const res = await authorize(
			post('authorize', params, {
				origin: 'https://aceblocker.com',
				cookie: 'session=fixture'
			})
		);
		expect(res.status).toBe(200);
		expect(res.headers.get('cache-control')).toBe('no-store');
		const body = (await res.json()) as { callback: string };
		expect(Object.keys(body)).toEqual(['callback']);
		expect(mock.createApiKey).not.toHaveBeenCalled();
		const code = new URL(body.callback).searchParams.get('code');
		expect(
			(
				await exchange(
					post('exchange', { code, verifier, port }, { origin: 'https://aceblocker.com' })
				)
			).status
		).toBe(403);
		const redeemed = await exchange(post('exchange', { code, verifier, port }));
		expect(redeemed.status).toBe(200);
		expect(await redeemed.json()).toEqual({ apiKey: 'synthetic-key' });
		expect((await exchange(post('exchange', { code, verifier, port }))).status).toBe(400);
	});
});
