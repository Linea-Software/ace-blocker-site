import { describe, it, expect, vi, beforeEach } from 'vitest';

// Unit tests for R2 download URL resolution: public custom-domain URLs for Free
// site packs and installers, and 10-minute S3 SigV4 presigned URLs for Pro site
// packs and Resistance Mode scripts.

vi.mock('$lib/server/runtime-env', () => ({
	env: {
		R2_ACCOUNT_ID: 'test-account',
		R2_ACCESS_KEY_ID: 'test-access-key-id',
		R2_SECRET_ACCESS_KEY: 'test-secret-access-key',
		R2_BUCKET_NAME: 'test-bucket',
		R2_PUBLIC_BASE_URL: 'cdn.aceblocker.test'
	}
}));

const latestResistance = vi.hoisted(() => vi.fn());
const installerFor = vi.hoisted(() => vi.fn());
const latestSitePacks = vi.hoisted(() => vi.fn());
vi.mock('$lib/server/cache', () => ({
	getLatestResistanceScript: latestResistance,
	getInstallerFor: installerFor,
	getLatestInstaller: vi.fn(),
	getLatestSitePacks: latestSitePacks
}));

import { getSitePackURL, getResistanceModeScriptsURL, getInstallerURL } from './get';
import { CDNErrorType } from './common';

describe('getSitePackURL', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('returns a public custom-domain URL for Free site packs without presigning', () => {
		latestSitePacks.mockReturnValue(
			new Map([
				[
					'pack-adult-free',
					{
						id: 'pack-adult-free',
						fileName: 'pack-adult-free.zip',
						requiresProSubscription: false
					}
				]
			])
		);

		const result = getSitePackURL('pack-adult-free', false);
		expect(result.ok).toBe(true);
		if (!result.ok) expect.unreachable('expected ok');
		expect(result.value.origin).toBe('https://cdn.aceblocker.test');
		expect(result.value.pathname).toBe('/dev/site-packs/pack-adult-free.zip');
		expect(result.value.search).toBe('');
	});

	it('returns an S3 presigned URL (TTL 600s) for Pro site packs when user is Pro', () => {
		latestSitePacks.mockReturnValue(
			new Map([
				[
					'pack-adult-pro',
					{
						id: 'pack-adult-pro',
						fileName: 'pack-adult-pro.zip',
						requiresProSubscription: true
					}
				]
			])
		);

		const result = getSitePackURL('pack-adult-pro', true);
		expect(result.ok).toBe(true);
		if (!result.ok) expect.unreachable('expected ok');
		const url = result.value;
		expect(url.origin).toBe('https://test-account.r2.cloudflarestorage.com');
		expect(url.pathname).toBe('/test-bucket/dev/site-packs/pack-adult-pro.zip');
		expect(url.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256');
		expect(url.searchParams.get('X-Amz-Expires')).toBe('600');
		expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe('host');
		expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
	});

	it('refuses Pro site packs to non-Pro users', () => {
		latestSitePacks.mockReturnValue(
			new Map([
				[
					'pack-adult-pro',
					{
						id: 'pack-adult-pro',
						fileName: 'pack-adult-pro.zip',
						requiresProSubscription: true
					}
				]
			])
		);

		const result = getSitePackURL('pack-adult-pro', false);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toBe(CDNErrorType.ProSubscriptionRequired);
	});
});

describe('getResistanceModeScriptsURL', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('returns an S3 presigned URL with version and sha256 for the current release', () => {
		latestResistance.mockReturnValue({
			id: 'r1',
			version: '2026-09-01',
			fileName: 'resistance-mode-scripts.zip',
			sha256: 'abc123',
			canBeDownloaded: true
		});

		const result = getResistanceModeScriptsURL();
		expect(result.ok).toBe(true);
		if (!result.ok) expect.unreachable('expected ok');
		const { url, version, sha256 } = result.value;

		expect(version).toBe('2026-09-01');
		expect(sha256).toBe('abc123');
		expect(url.origin).toBe('https://test-account.r2.cloudflarestorage.com');
		expect(url.pathname).toBe(
			'/test-bucket/dev/resistance-mode-scripts/2026-09-01/resistance-mode-scripts.zip'
		);
		expect(url.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256');
		expect(url.searchParams.get('X-Amz-Expires')).toBe('600');
		expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe('host');
		expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
	});

	it('returns NoReleaseAvailable when no release is published', () => {
		latestResistance.mockReturnValue(null as never);
		const result = getResistanceModeScriptsURL();
		if (!result.ok) {
			expect(result.error).toBe(CDNErrorType.NoReleaseAvailable);
		} else {
			expect.unreachable('expected NoReleaseAvailable');
		}
	});
});

describe('getInstallerURL', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('looks up the requested os/arch target, not the globally latest installer', () => {
		installerFor.mockReturnValue({
			id: 'w1',
			version: '1.0.0',
			fileName: 'Ace Blocker Installer.exe',
			os: 'windows',
			architecture: 'x64',
			sha256: 'abc123',
			size: 123456,
			canBeDownloaded: true
		});

		const result = getInstallerURL('windows', 'x64');
		expect(installerFor).toHaveBeenCalledWith('windows', 'x64');
		expect(result.ok).toBe(true);
		if (!result.ok) expect.unreachable('expected ok');

		const { url, version, sha256, size } = result.value;
		expect(version).toBe('1.0.0');
		expect(sha256).toBe('abc123');
		expect(size).toBe(123456);
		expect(url.origin).toBe('https://cdn.aceblocker.test');
		expect(url.pathname).toBe(
			'/dev/ace-blocker-installer/1.0.0/windows/x64/Ace%20Blocker%20Installer.exe'
		);
		// Installers are public — no presigned query params.
		expect(url.search).toBe('');
	});

	it('keeps the legacy manual download working after publishing a signed MSI', () => {
		const sha = 'a'.repeat(64);
		installerFor.mockReturnValue({
			id: 'signed',
			version: '1.10.0',
			os: 'windows',
			architecture: 'x64',
			fileName: `${sha}.msi`,
			sha256: sha,
			size: 100,
			updateChannel: 'stable',
			updateState: 'published',
			canBeDownloaded: true
		});
		const result = getInstallerURL('windows', 'x64');
		if (!result.ok) expect.unreachable('expected ok');
		const url = result.value.url;
		expect(url.origin).toBe('https://cdn.aceblocker.test');
		expect(url.pathname).toBe(
			`/dev/ace-blocker-installer/signed/windows/x64/1.10.0/${sha}.msi`
		);
		expect(url.search).toBe('');
	});

	it('does not fall through to another platform row when the target is missing', () => {
		installerFor.mockReturnValue(null as never);
		const result = getInstallerURL('linux', 'x64');
		if (!result.ok) {
			expect(result.error).toBe(CDNErrorType.NoReleaseAvailable);
		} else {
			expect.unreachable('expected NoReleaseAvailable');
		}
	});
});
