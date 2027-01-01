import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';

vi.mock('$lib/server/cdn/common', () => ({
	installersBasePath: new URL('https://cdn.example.test/ace-blocker-installer/'),
	installersUploadBase: new URL(
		'https://test-account.r2.cloudflarestorage.com/public-bucket/ace-blocker-installer/'
	)
}));
import { promoteDesktopObject, verifyStoredObject } from './desktop-update-storage';

const contents = Buffer.alloc(512);
Buffer.from('d0cf11e0a1b11ae1', 'hex').copy(contents);
contents.writeUInt16LE(0xfffe, 28);
contents.writeUInt16LE(9, 30);
const digest = createHash('sha256').update(contents).digest('hex');
const version = '1.10.0';
const previous = {
	R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
	R2_STAGING_BUCKET_NAME: process.env.R2_STAGING_BUCKET_NAME,
	R2_STAGING_ACCESS_KEY_ID: process.env.R2_STAGING_ACCESS_KEY_ID,
	R2_STAGING_SECRET_ACCESS_KEY: process.env.R2_STAGING_SECRET_ACCESS_KEY,
	R2_BUCKET_NAME: process.env.R2_BUCKET_NAME,
	R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
	R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
	R2_PUBLIC_BASE_URL: process.env.R2_PUBLIC_BASE_URL
};

describe('Cloudflare R2 desktop release object verification and promotion', () => {
	beforeEach(() => {
		process.env.R2_ACCOUNT_ID = 'test-account';
		process.env.R2_STAGING_BUCKET_NAME = 'private-bucket';
		process.env.R2_STAGING_ACCESS_KEY_ID = 'test-stage-key-id';
		process.env.R2_STAGING_SECRET_ACCESS_KEY = 'test-stage-secret';
		process.env.R2_BUCKET_NAME = 'public-bucket';
		process.env.R2_ACCESS_KEY_ID = 'test-public-key-id';
		process.env.R2_SECRET_ACCESS_KEY = 'test-public-secret';
		process.env.R2_PUBLIC_BASE_URL = 'cdn.example.test';
	});
	afterEach(() => {
		vi.unstubAllGlobals();
		for (const [name, value] of Object.entries(previous)) {
			if (value === undefined) delete process.env[name];
			else process.env[name] = value;
		}
	});

	it('streams and hashes private R2 staging storage with SigV4 and staging credentials', async () => {
		const get = vi.fn(async (url: URL, init: RequestInit) => {
			expect(url.origin).toBe('https://test-account.r2.cloudflarestorage.com');
			expect(url.pathname).toContain('/private-bucket/desktop-updates/1.10.0/');
			const headers = new Headers(init.headers);
			expect(headers.get('Authorization')).toContain('Credential=test-stage-key-id/');
			expect(headers.get('x-amz-date')).toMatch(/^\d{8}T\d{6}Z$/);
			return new Response(contents);
		});
		vi.stubGlobal('fetch', get);
		await verifyStoredObject('staging', version, digest, contents.length);
		expect(get).toHaveBeenCalledTimes(1);
	});

	it('rejects truncated, tampered, non-MSI, unavailable, and colliding bucket staging', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(Buffer.alloc(contents.length)))
		);
		await expect(
			verifyStoredObject('staging', version, digest, contents.length)
		).rejects.toThrow(/not an MSI/);
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(contents))
		);
		await expect(
			verifyStoredObject('staging', version, digest, contents.length + 1)
		).rejects.toThrow(/integrity/);
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(null, { status: 503 }))
		);
		await expect(
			verifyStoredObject('staging', version, digest, contents.length)
		).rejects.toThrow(/storage returned an error/i);
		process.env.R2_STAGING_BUCKET_NAME = 'public-bucket';
		await expect(
			verifyStoredObject('staging', version, digest, contents.length)
		).rejects.toThrow(/separate private/);
		delete process.env.R2_STAGING_SECRET_ACCESS_KEY;
		await expect(
			verifyStoredObject('staging', version, digest, contents.length)
		).rejects.toThrow(/not configured/);
	});

	it('copies private staging only once during approval and revalidates public bytes', async () => {
		const calls: string[] = [];
		vi.stubGlobal(
			'fetch',
			vi.fn(async (url: URL | string, init: RequestInit) => {
				const parsed = typeof url === 'string' ? new URL(url) : url;
				calls.push(init.method ?? 'GET');
				const pathname = parsed.pathname;
				if (init.method === 'HEAD') {
					if (parsed.hostname === 'test-account.r2.cloudflarestorage.com')
						return new Response(null, { status: 404 });
					expect(init.headers).toBeUndefined(); // Anonymous custom domain, no token.
					return new Response(null, {
						status: 200,
						headers: { 'content-length': String(contents.length) }
					});
				}
				if (init.method === 'PUT') {
					expect(pathname).toContain('/signed/windows/x64/1.10.0/');
					const headers = new Headers(init.headers);
					expect(headers.get('Authorization')).toContain(
						'Credential=test-public-key-id/'
					);
					expect(headers.get('x-amz-content-sha256')).toBe(digest);
					expect(headers.get('content-length')).toBe(String(contents.length));
					expect(init.body).toBeTruthy();
					return new Response(null, { status: 200 });
				}
				if (pathname.includes('/private-bucket/')) return new Response(contents);
				if (pathname.includes('/public-bucket/')) return new Response(contents);
				throw new Error('Unknown URL');
			})
		);
		await promoteDesktopObject(version, digest, contents.length);
		expect(calls).toEqual(['HEAD', 'GET', 'GET', 'PUT', 'GET', 'HEAD']);
	});

	it('rejects a public custom domain that requires authentication', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async (url: URL | string, init: RequestInit) => {
				const parsed = typeof url === 'string' ? new URL(url) : url;
				if (
					init.method === 'HEAD' &&
					parsed.hostname === 'test-account.r2.cloudflarestorage.com'
				)
					return new Response(null, { status: 404 });
				if (init.method === 'HEAD') return new Response(null, { status: 403 });
				if (init.method === 'PUT') return new Response(null, { status: 200 });
				return new Response(contents);
			})
		);
		await expect(promoteDesktopObject(version, digest, contents.length)).rejects.toThrow(
			/requires authentication/
		);
	});

	it('never overwrites an existing public object', async () => {
		const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
		vi.stubGlobal('fetch', fetchMock);
		await expect(promoteDesktopObject(version, digest, contents.length)).rejects.toThrow(
			/Destination already exists/
		);
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});
});
