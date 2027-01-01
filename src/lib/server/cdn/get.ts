import { err, ok, type Result } from '$lib/result';
import { getLatestSitePacks, getLatestResistanceScript, getInstallerFor } from '$lib/server/cache';
import { expectedDesktopUrl } from '$lib/server/desktop-update-security';
import {
	CDNErrorType,
	CDNObjectPath,
	R2_PRESIGNED_URL_TTL_SECONDS,
	buildCdnObjectKey,
	createPresignedR2DownloadUrl,
	sitePacksBasePath,
	installersBasePath,
	isR2Configured
} from './common';

export function getSitePackURL(
	sitePackUuid: string,
	isUserPro: boolean
): Result<URL, CDNErrorType> {
	if (!isR2Configured()) return err(CDNErrorType.ServiceUnavailable);
	const cache = getLatestSitePacks();

	const latestRecord = cache.get(sitePackUuid);

	if (!latestRecord) {
		return err(CDNErrorType.SitePackNotFound);
	}

	if (latestRecord.requiresProSubscription) {
		if (!isUserPro) {
			return err(CDNErrorType.ProSubscriptionRequired);
		}

		const objectKey = buildCdnObjectKey(CDNObjectPath.SitePacks, latestRecord.fileName);
		return ok(createPresignedR2DownloadUrl(objectKey, R2_PRESIGNED_URL_TTL_SECONDS));
	}

	return ok(new URL(latestRecord.fileName, sitePacksBasePath));
}

export function getResistanceModeScriptsURL(): Result<
	{ url: URL; version: string; sha256: string },
	CDNErrorType
> {
	if (!isR2Configured()) return err(CDNErrorType.ServiceUnavailable);
	const latestRecord = getLatestResistanceScript();

	if (!latestRecord) {
		return err(CDNErrorType.NoReleaseAvailable);
	}

	const objectKey = buildCdnObjectKey(
		CDNObjectPath.ResistanceModeScripts,
		`${latestRecord.version}/${latestRecord.fileName}`
	);
	const presignedUrl = createPresignedR2DownloadUrl(objectKey, R2_PRESIGNED_URL_TTL_SECONDS);

	return ok({
		url: presignedUrl,
		version: latestRecord.version,
		sha256: latestRecord.sha256
	});
}

export function getInstallerURL(
	os: 'windows' | 'linux' | 'macos',
	architecture: 'x64' | 'arm64'
): Result<{ url: URL; version: string; sha256: string; size: number }, CDNErrorType> {
	if (!isR2Configured()) return err(CDNErrorType.ServiceUnavailable);
	const latestRecord = getInstallerFor(os, architecture);

	if (!latestRecord) {
		return err(CDNErrorType.NoReleaseAvailable);
	}

	// A published signed MSI uses its separate immutable, content-addressed CDN path.
	// Legacy installers keep the historical path on the public custom domain.
	const installerPath =
		latestRecord.updateState === 'published' && latestRecord.updateChannel === 'stable'
			? new URL(
					expectedDesktopUrl(
						latestRecord.version,
						latestRecord.sha256,
						installersBasePath
					)
				)
			: new URL(
					`${latestRecord.version}/${latestRecord.os}/${latestRecord.architecture}/${latestRecord.fileName}`,
					installersBasePath
				);

	// No auth token or presigned expiry on public installers.
	return ok({
		url: installerPath,
		version: latestRecord.version,
		sha256: latestRecord.sha256,
		size: latestRecord.size
	});
}
