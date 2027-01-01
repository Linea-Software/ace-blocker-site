import { describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import {
	AWS4_ALGORITHM,
	EMPTY_PAYLOAD_SHA256,
	encodeObjectKey,
	encodeRfc3986,
	presignR2GetObjectUrl,
	r2BucketUrl,
	r2ObjectUrl,
	signR2Request,
	type R2Credentials
} from './r2';

const credentials: R2Credentials = {
	accountId: '0123456789abcdef0123456789abcdef',
	bucketName: 'aceblocker-storage',
	accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
	secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY'
};

describe('Cloudflare R2 SigV4 helpers', () => {
	it("RFC-3986 encodes reserved characters including !'()*", () => {
		expect(encodeRfc3986("a b!c'd(e)f*g~h-i_j.k")).toBe('a%20b%21c%27d%28e%29f%2Ag~h-i_j.k');
		expect(encodeObjectKey('/dev/site-packs/Ace Blocker (v1).zip')).toBe(
			'dev/site-packs/Ace%20Blocker%20%28v1%29.zip'
		);
	});

	it('constructs path-style R2 bucket and object URLs', () => {
		expect(r2BucketUrl(credentials).toString()).toBe(
			'https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/aceblocker-storage'
		);
		expect(r2ObjectUrl(credentials, 'dev/site-packs/pack-1.zip').toString()).toBe(
			'https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/aceblocker-storage/dev/site-packs/pack-1.zip'
		);
	});

	it('produces deterministic AWS SigV4 Authorization headers without leaking the secret key', () => {
		const url = r2ObjectUrl(credentials, 'dev/site-packs/pack-1.zip');
		const payloadHash = crypto.createHash('sha256').update('hello-r2').digest('hex');
		const now = new Date('2026-09-01T12:00:00.000Z');

		const headers = signR2Request({
			method: 'PUT',
			url,
			credentials,
			payloadHash,
			headers: { 'Content-Type': 'application/octet-stream' },
			now
		});

		expect(headers['x-amz-date']).toBe('20260901T120000Z');
		expect(headers['x-amz-content-sha256']).toBe(payloadHash);
		expect(headers['Content-Type']).toBe('application/octet-stream');
		expect(headers.Authorization).toMatch(
			/^AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE\/20260901\/auto\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/
		);
		expect(headers.Authorization).not.toContain(credentials.secretAccessKey);

		// Identical inputs must produce identical signatures.
		const repeated = signR2Request({
			method: 'PUT',
			url,
			credentials,
			payloadHash,
			headers: { 'Content-Type': 'application/octet-stream' },
			now
		});
		expect(repeated.Authorization).toBe(headers.Authorization);
	});

	it('defaults payloadHash to the SHA-256 of an empty payload for GET/HEAD/DELETE', () => {
		const url = r2ObjectUrl(credentials, 'dev/site-packs/pack-1.zip');
		const headers = signR2Request({
			method: 'DELETE',
			url,
			credentials,
			now: new Date('2026-09-01T12:00:00.000Z')
		});
		expect(headers['x-amz-content-sha256']).toBe(EMPTY_PAYLOAD_SHA256);
	});

	it('generates a valid SigV4 presigned GetObject URL with the requested TTL', () => {
		const now = new Date('2026-09-01T12:00:00.000Z');
		const presigned = presignR2GetObjectUrl({
			credentials,
			key: 'dev/resistance-mode-scripts/2026-09-01/resistance-mode-scripts.zip',
			expiresInSeconds: 600,
			now
		});

		expect(presigned.origin).toBe(
			'https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com'
		);
		expect(presigned.pathname).toBe(
			'/aceblocker-storage/dev/resistance-mode-scripts/2026-09-01/resistance-mode-scripts.zip'
		);
		expect(presigned.searchParams.get('X-Amz-Algorithm')).toBe(AWS4_ALGORITHM);
		expect(presigned.searchParams.get('X-Amz-Credential')).toBe(
			'AKIAIOSFODNN7EXAMPLE/20260901/auto/s3/aws4_request'
		);
		expect(presigned.searchParams.get('X-Amz-Date')).toBe('20260901T120000Z');
		expect(presigned.searchParams.get('X-Amz-Expires')).toBe('600');
		expect(presigned.searchParams.get('X-Amz-SignedHeaders')).toBe('host');
		expect(presigned.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
		expect(presigned.toString()).not.toContain(credentials.secretAccessKey);
	});

	it('rejects out-of-range presigned URL expiration values', () => {
		for (const bad of [0, -10, 604801, 1.5]) {
			expect(() =>
				presignR2GetObjectUrl({
					credentials,
					key: 'dev/site-packs/pack-1.zip',
					expiresInSeconds: bad
				})
			).toThrow(/expiration/i);
		}
	});
});
