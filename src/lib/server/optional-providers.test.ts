import { describe, expect, it, vi } from 'vitest';

// Simulate provider module imports without credentials. The real development
// server now refuses to start in this state; test/build imports must remain safe.
vi.mock('$lib/server/runtime-env', () => ({ env: {} }));
const { sendTransport, fetchTransport } = vi.hoisted(() => ({
	sendTransport: vi.fn(),
	fetchTransport: vi.fn()
}));
vi.mock('resend', () => ({ Resend: sendTransport }));
vi.mock('$lib/server/db', () => ({ db: {} }));
vi.mock('$lib/server/logger', () => ({
	createLogger: () => ({
		info: vi.fn(),
		warn: vi.fn(),
		error: vi.fn(),
		debug: vi.fn()
	})
}));
vi.mock('$lib/server/cache', () => ({
	getLatestSitePacks: vi.fn(() => new Map()),
	getLatestResistanceScript: vi.fn(() => null),
	getInstallerFor: vi.fn(() => null)
}));
vi.stubGlobal('fetch', fetchTransport);

import { resend } from './email';
import { CDNErrorType, createPresignedR2DownloadUrl, isR2Configured } from './cdn/common';
import { getInstallerURL, getResistanceModeScriptsURL, getSitePackURL } from './cdn/get';
import { deleteFileFromR2 } from './cdn/delete';
import { uploadResistanceModeScript } from './cdn/upload';

describe('import-safe providers without configured credentials', () => {
	it('imports the email service without creating a real Resend client or sending emails', async () => {
		const result = await resend.emails.send({
			from: 'noreply@aceblocker.com',
			to: 'test@example.com',
			subject: 'Test',
			html: '<p>Test</p>'
		});
		expect(result.data).toBeNull();
		expect(result.error?.name).toBe('missing_api_key');
		expect(sendTransport).not.toHaveBeenCalled();
		expect(fetchTransport).not.toHaveBeenCalled();
	});

	it('does not generate fake CDN download links or presigned URLs', () => {
		expect(isR2Configured()).toBe(false);
		const sitePackResult = getSitePackURL('pack-1', true);
		expect(sitePackResult.ok ? null : sitePackResult.error).toBe(
			CDNErrorType.ServiceUnavailable
		);
		const installerResult = getInstallerURL('windows', 'x64');
		expect(installerResult.ok ? null : installerResult.error).toBe(
			CDNErrorType.ServiceUnavailable
		);
		const resistanceResult = getResistanceModeScriptsURL();
		expect(resistanceResult.ok ? null : resistanceResult.error).toBe(
			CDNErrorType.ServiceUnavailable
		);
		expect(() => createPresignedR2DownloadUrl('dev/example.zip', 600)).toThrow(
			/not configured/
		);
	});

	it('does not contact Cloudflare R2 storage for uploads or deletes', async () => {
		const file = new File([new Uint8Array([80, 75, 3, 4, 0])], 'resistance.zip', {
			type: 'application/zip'
		});
		const uploadResult = await uploadResistanceModeScript(file, '1.0');
		expect(uploadResult.ok ? null : uploadResult.error).toBe(CDNErrorType.ServiceUnavailable);
		const deleteResult = await deleteFileFromR2(
			new URL('https://test-account.r2.cloudflarestorage.com/test-bucket/example.zip')
		);
		expect(deleteResult.ok ? null : deleteResult.error).toBe(CDNErrorType.ServiceUnavailable);
		expect(fetchTransport).not.toHaveBeenCalled();
	});
});
