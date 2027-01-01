import { describe, expect, it } from 'vitest';
import { assertProductionEnvironment, validateProductionEnvironment } from './production';

function validEnv(): NodeJS.ProcessEnv {
	const placeholder = '[REDACTED_SECRET]';
	return {
		NODE_ENV: 'production',
		DATABASE_URL: 'postgresql://postgres@127.0.0.1:5432/aceblocker',
		BETTER_AUTH_SECRET: placeholder.repeat(3),
		BETTER_AUTH_URL: 'https://aceblocker.com',
		PUBLIC_BETTER_AUTH_URL: 'https://aceblocker.com',
		ORIGIN: 'https://aceblocker.com',
		DODO_PAYMENTS_API_KEY: placeholder,
		DODO_PAYMENTS_WEBHOOK_SECRET: placeholder,
		ACE_ENTITLEMENT_SIGNING_KEY_BASE64: placeholder.repeat(4),
		ACE_ENTITLEMENT_PUBLIC_KEY_BASE64: placeholder.repeat(4),
		RESEND_API_KEY: placeholder,
		R2_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
		R2_ACCESS_KEY_ID: placeholder,
		R2_SECRET_ACCESS_KEY: placeholder,
		R2_BUCKET_NAME: 'aceblocker-storage',
		R2_PUBLIC_BASE_URL: 'cdn.aceblocker.com'
	};
}

describe('production runtime configuration', () => {
	it('accepts a complete HTTPS production environment', () => {
		expect(validateProductionEnvironment(validEnv()).NODE_ENV).toBe('production');
	});

	it('fails closed when a production-critical secret is missing', () => {
		const env = validEnv();
		delete env.DODO_PAYMENTS_WEBHOOK_SECRET;
		expect(() => validateProductionEnvironment(env)).toThrow();
	});

	it('requires Resend and Cloudflare R2 credentials in production', () => {
		for (const key of [
			'RESEND_API_KEY',
			'R2_ACCOUNT_ID',
			'R2_ACCESS_KEY_ID',
			'R2_SECRET_ACCESS_KEY',
			'R2_BUCKET_NAME',
			'R2_PUBLIC_BASE_URL',
			'ACE_ENTITLEMENT_SIGNING_KEY_BASE64',
			'ACE_ENTITLEMENT_PUBLIC_KEY_BASE64'
		]) {
			const environment = validEnv();
			delete environment[key];
			expect(() => validateProductionEnvironment(environment)).toThrow();
		}
	});

	it('rejects weak Better Auth secrets', () => {
		const env = validEnv();
		env.BETTER_AUTH_SECRET = 'change-me';
		expect(() => validateProductionEnvironment(env)).toThrow();
	});

	it('rejects insecure production auth origins', () => {
		const env = validEnv();
		env.BETTER_AUTH_URL = 'http://aceblocker.com';
		expect(() => validateProductionEnvironment(env)).toThrow(/https/);
	});

	it('rejects a built production runtime that omitted NODE_ENV', () => {
		const env = validEnv();
		delete env.NODE_ENV;
		expect(() => assertProductionEnvironment(env)).toThrow(/NODE_ENV=production/);
	});
});
