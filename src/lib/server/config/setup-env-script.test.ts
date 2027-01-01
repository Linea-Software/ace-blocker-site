import { describe, expect, it, vi } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import { isProduction } from '../../env';
import { getAuthRateLimitConfig } from './auth-security';
import { getCdnEnvironmentPrefix } from '../cdn/environment';
import {
	configureProductionEnvironment,
	formatEnv,
	parseEnv,
	validateR2StorageCredentials,
	validateConfiguredProductionEnvironment,
	validateDodoApiKey,
	validateResendApiKey
} from '../../../../scripts/setup-env';

const { privateKey: testSigningKey, publicKey: testVerificationKey } =
	generateKeyPairSync('ed25519');

function configuredEnv() {
	return new Map<string, string>([
		['POSTGRES_USER', 'postgres'],
		['POSTGRES_PASSWORD', 'db-password'],
		['POSTGRES_DB', 'aceblocker'],
		[
			'ACE_ENTITLEMENT_SIGNING_KEY_BASE64',
			testSigningKey.export({ type: 'pkcs8', format: 'der' }).toString('base64')
		],
		[
			'ACE_ENTITLEMENT_PUBLIC_KEY_BASE64',
			testVerificationKey
				.export({ type: 'spki', format: 'der' })
				.subarray(-32)
				.toString('base64')
		],
		['DODO_PAYMENTS_API_KEY', 'dodo-test-key'],
		['DODO_PAYMENTS_WEBHOOK_SECRET', 'dodo-webhook-secret'],
		['RESEND_API_KEY', 'resend-test-key'],
		['R2_ACCOUNT_ID', '0123456789abcdef0123456789abcdef'],
		['R2_ACCESS_KEY_ID', 'r2-access-key-id'],
		['R2_SECRET_ACCESS_KEY', 'r2-secret-access-key'],
		['R2_BUCKET_NAME', 'aceblocker-storage'],
		['R2_PUBLIC_BASE_URL', 'cdn.aceblocker.com']
	]);
}

function fetchReturning(status: number) {
	return vi.fn(async () => new Response('', { status })) as unknown as typeof fetch;
}

describe('production environment generation', () => {
	it('activates production security and production CDN paths', () => {
		const map = configureProductionEnvironment(configuredEnv(), 'aceblocker.com');
		validateConfiguredProductionEnvironment(map);
		const generated = Object.fromEntries(map);

		expect(generated.NODE_ENV).toBe('production');
		expect(generated.BETTER_AUTH_URL).toBe('https://aceblocker.com');
		expect(generated.PUBLIC_BETTER_AUTH_URL).toBe('https://aceblocker.com');
		expect(generated.ORIGIN).toBe('https://aceblocker.com');
		expect(generated.BETTER_AUTH_SECRET).toHaveLength(64);
		expect(generated.ACE_RELEASE_INGEST_TOKEN).toHaveLength(64);
		expect(isProduction(generated)).toBe(true);
		expect(getAuthRateLimitConfig(generated).enabled).toBe(true);
		expect(getCdnEnvironmentPrefix(generated)).toBe('');
	});

	it('does not write bootstrap admin credentials into the application environment', () => {
		const output = formatEnv(configureProductionEnvironment(configuredEnv(), 'aceblocker.com'));
		expect(output).not.toContain('DEFAULT_ADMIN_PASSWORD');
		expect(output).not.toContain('BACKUP_PASSPHRASE');
	});

	it('round-trips generated production mode through the env parser', () => {
		const output = formatEnv(configureProductionEnvironment(configuredEnv(), 'aceblocker.com'));
		const parsed = Object.fromEntries(parseEnv(output));
		expect(isProduction(parsed)).toBe(true);
		expect(getCdnEnvironmentPrefix(parsed)).toBe('');
	});
});

describe('production credential probes', () => {
	it('accepts a Dodo key only when the read-only API request authenticates', async () => {
		const validFetch = fetchReturning(200);
		const invalidFetch = fetchReturning(401);

		expect(await validateDodoApiKey('good', validFetch)).toMatchObject({ status: 'valid' });
		expect(await validateDodoApiKey('bad', invalidFetch)).toMatchObject({ status: 'invalid' });
		expect(validFetch).toHaveBeenCalledWith(
			'https://test.dodopayments.com/payments',
			expect.objectContaining({
				headers: { Authorization: 'Bearer good' }
			})
		);
	});

	it('uses an intentionally invalid Resend send request so send-only keys can be verified safely', async () => {
		const acceptedFetch = fetchReturning(422);
		const rejectedFetch = fetchReturning(403);

		expect(await validateResendApiKey('good', acceptedFetch)).toMatchObject({
			status: 'valid'
		});
		expect(await validateResendApiKey('bad', rejectedFetch)).toMatchObject({
			status: 'invalid'
		});
		expect(acceptedFetch).toHaveBeenCalledWith(
			'https://api.resend.com/emails',
			expect.objectContaining({
				method: 'POST',
				headers: expect.objectContaining({ Authorization: 'Bearer good' }),
				body: '{}'
			})
		);
	});

	it('validates Cloudflare R2 account, bucket, and S3 credentials via signed HeadBucket', async () => {
		const validFetch = fetchReturning(200);
		const invalidFetch = fetchReturning(403);

		expect(
			await validateR2StorageCredentials(
				'0123456789abcdef0123456789abcdef',
				'aceblocker-storage',
				'good-key-id',
				'good-secret',
				validFetch
			)
		).toMatchObject({ status: 'valid' });
		expect(
			await validateR2StorageCredentials(
				'0123456789abcdef0123456789abcdef',
				'wrong-bucket',
				'bad-key-id',
				'bad-secret',
				invalidFetch
			)
		).toMatchObject({ status: 'invalid' });
		expect(validFetch).toHaveBeenCalledWith(
			'https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/aceblocker-storage',
			expect.objectContaining({
				method: 'HEAD',
				headers: expect.objectContaining({
					Authorization: expect.stringMatching(
						/^AWS4-HMAC-SHA256 Credential=good-key-id\//
					)
				})
			})
		);
	});

	it('does not blame credentials when a provider cannot be reached', async () => {
		const offlineFetch = vi.fn(async () => {
			throw new Error('network down');
		}) as unknown as typeof fetch;

		expect(await validateDodoApiKey('maybe-good', offlineFetch)).toMatchObject({
			status: 'unavailable'
		});
	});
});
