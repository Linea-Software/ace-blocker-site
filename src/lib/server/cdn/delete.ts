import { err, ok, type Result } from '$lib/result';
import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { sitePack, resistanceModeScripts, aceBlockerInstaller } from '$lib/server/db/schema';
import {
	invalidateSitePacksCache,
	invalidateResistanceCache,
	invalidateInstallerCache
} from '$lib/server/cache';
import {
	CDNErrorType,
	sitePacksUploadBase,
	resistanceModeScriptsUploadBase,
	installersUploadBase,
	getPublicR2Credentials,
	isR2Configured
} from './common';
import { signR2Request } from './r2';
import { createLogger } from '$lib/server/logger';

const log = createLogger('cdn:delete');

/**
 * Deletes a single object from Cloudflare R2 storage. Exported so the upload
 * path can clean up an orphaned object when its DB insert fails.
 */
export async function deleteFileFromR2(endpointUrl: URL): Promise<Result<void, CDNErrorType>> {
	if (!isR2Configured()) return err(CDNErrorType.ServiceUnavailable);
	try {
		const headers = signR2Request({
			method: 'DELETE',
			url: endpointUrl,
			credentials: getPublicR2Credentials()
		});
		const response = await fetch(endpointUrl, {
			method: 'DELETE',
			headers
		});

		if (!response.ok) {
			log.error(
				{ status: response.status, url: endpointUrl.toString() },
				'Cloudflare R2 delete failed'
			);
			return err(CDNErrorType.DeleteFailed);
		}

		return ok(undefined);
	} catch (error) {
		log.error(
			{ err: error, url: endpointUrl.toString() },
			'Network failure during Cloudflare R2 delete'
		);
		return err(CDNErrorType.NetworkFailure);
	}
}

export async function deleteSitePack(id: string): Promise<Result<void, CDNErrorType>> {
	const release = await db.query.sitePack.findFirst({
		where: eq(sitePack.id, id)
	});

	if (!release) {
		return err(CDNErrorType.DeleteFailed);
	}

	const endpointUrl = new URL(`${release.fileName}`, sitePacksUploadBase);

	const deleteResult = await deleteFileFromR2(endpointUrl);
	if (!deleteResult.ok) {
		return err(deleteResult.error);
	}

	await db.delete(sitePack).where(eq(sitePack.id, id));
	await invalidateSitePacksCache();

	return ok(undefined);
}

export async function deleteResistanceModeScript(id: string): Promise<Result<void, CDNErrorType>> {
	const release = await db.query.resistanceModeScripts.findFirst({
		where: eq(resistanceModeScripts.id, id)
	});

	if (!release) {
		return err(CDNErrorType.DeleteFailed);
	}

	const endpointUrl = new URL(
		`${release.version}/${release.fileName}`,
		resistanceModeScriptsUploadBase
	);

	const deleteResult = await deleteFileFromR2(endpointUrl);
	if (!deleteResult.ok) {
		return err(deleteResult.error);
	}

	await db.delete(resistanceModeScripts).where(eq(resistanceModeScripts.id, id));
	await invalidateResistanceCache();

	return ok(undefined);
}

export async function deleteInstaller(id: string): Promise<Result<void, CDNErrorType>> {
	const release = await db.query.aceBlockerInstaller.findFirst({
		where: eq(aceBlockerInstaller.id, id)
	});

	if (!release || (release.updateState && release.updateState !== 'legacy')) {
		// Preserve signed release history, withdrawal floor and audit trail.
		return err(CDNErrorType.DeleteFailed);
	}

	const endpointUrl = new URL(
		`${release.version}/${release.os}/${release.architecture}/${release.fileName}`,
		installersUploadBase
	);

	const deleteResult = await deleteFileFromR2(endpointUrl);
	if (!deleteResult.ok) {
		return err(deleteResult.error);
	}

	await db.delete(aceBlockerInstaller).where(eq(aceBlockerInstaller.id, id));
	await invalidateInstallerCache();

	return ok(undefined);
}
