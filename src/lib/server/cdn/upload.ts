import { err, ok, type Result } from '$lib/result';
import crypto from 'node:crypto';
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
	sitePacksBasePath,
	resistanceModeScriptsUploadBase,
	resistanceModeScriptBasePath,
	resistanceModeScriptsFileName,
	installersUploadBase,
	installersBasePath,
	getArrayBufferChecksum,
	getPublicR2Credentials,
	isValidArtifactFile,
	isValidArtifactName,
	isValidArtifactVersion,
	MAX_ARTIFACT_SIZE,
	MAX_SITE_PACK_SIZE,
	isR2Configured
} from './common';
import { deleteFileFromR2 } from './delete';
import { signR2Request } from './r2';
import { createLogger } from '$lib/server/logger';
import { validateInstallerArtifact } from '$lib/server/installer-artifact-validation';
import { expectedInstallerFiles } from '$lib/installer-release-policy';

const log = createLogger('cdn:upload');

/**
 * Validates an uploaded artifact file (size cap + type check). Returns a
 * human-readable reason when invalid.
 */
async function validateArtifactFile(
	file: File,
	label: string,
	options: { zip: boolean; maxBytes?: number }
): Promise<string | null> {
	if (file.size <= 0) {
		return `The ${label} file is empty`;
	}
	const maxBytes = options.maxBytes ?? MAX_ARTIFACT_SIZE;
	if (file.size > maxBytes) {
		return `The ${label} file exceeds the ${maxBytes} byte upload limit`;
	}
	if (!(await isValidArtifactFile(file, options))) {
		return `The ${label} file is not a valid ${options.zip ? 'zip archive' : 'file type'}`;
	}
	return null;
}

/**
 * Validates a (file, version) pair before any CDN or DB write. Returns a
 * human-readable reason when invalid.
 */
async function validateArtifact(
	file: File,
	version: string,
	label: string,
	options: { zip: boolean; maxBytes?: number }
): Promise<string | null> {
	if (!isValidArtifactVersion(version)) {
		return `Invalid ${label} version '${version}': use 1-64 URL-safe characters ([A-Za-z0-9._-], no slashes or traversal)`;
	}
	return validateArtifactFile(file, label, options);
}

async function uploadFileToR2(
	file: File,
	endpointUrl: URL
): Promise<Result<{ hash: string }, CDNErrorType>> {
	if (!isR2Configured()) return err(CDNErrorType.ServiceUnavailable);
	const arrayBuffer = await file.arrayBuffer();
	const hash = getArrayBufferChecksum(arrayBuffer);

	try {
		log.info({ url: endpointUrl.toString() }, 'Uploading to Cloudflare R2');
		const headers = signR2Request({
			method: 'PUT',
			url: endpointUrl,
			credentials: getPublicR2Credentials(),
			payloadHash: hash,
			headers: {
				'Content-Type': 'application/octet-stream'
			}
		});
		const response = await fetch(endpointUrl, {
			method: 'PUT',
			headers,
			body: arrayBuffer
		});

		if (!response.ok) {
			log.error(
				{ status: response.status, url: endpointUrl.toString() },
				'Cloudflare R2 upload failed'
			);
			return err(CDNErrorType.UploadFailed);
		}

		return ok({ hash });
	} catch (error) {
		log.error(
			{ err: error, url: endpointUrl.toString() },
			'Network failure during Cloudflare R2 upload'
		);
		return err(CDNErrorType.NetworkFailure);
	}
}

export async function uploadSitePack(
	file: File,
	name: string,
	id: string,
	requiresProSubscription: boolean,
	canBeDownloaded: boolean = true,
	updatedAt: Date = new Date()
): Promise<Result<{ downloadUrl: string; hash: string }, CDNErrorType>> {
	// Site pack ids become CDN object names — same path-safety rules as
	// versions (the canonical catalog ids are URL-safe slugs such as
	// `pack-adult-free`; validate anyway).
	if (!isValidArtifactVersion(id)) {
		log.warn({ id }, `Rejected site pack upload: unsafe id`);
		return err(CDNErrorType.InvalidArtifact);
	}
	// The name is a human-readable display value (spaces and punctuation are
	// expected, e.g. "Adult Websites — Free"); it never becomes a CDN path
	// segment, so only a loose guard applies.
	if (!isValidArtifactName(name)) {
		log.warn({ id, name }, 'Rejected site pack upload: invalid name');
		return err(CDNErrorType.InvalidArtifact);
	}
	const validationError = await validateArtifactFile(file, 'site pack', {
		zip: true,
		maxBytes: MAX_SITE_PACK_SIZE
	});
	if (validationError) {
		log.warn({ id }, `Rejected site pack upload: ${validationError}`);
		return err(CDNErrorType.InvalidArtifact);
	}

	const listFileName = `${id}.zip`;
	const endpointUrl = new URL(`${listFileName}`, sitePacksUploadBase);

	const uploadResult = await uploadFileToR2(file, endpointUrl);
	if (!uploadResult.ok) {
		return err(uploadResult.error);
	}

	const { hash } = uploadResult.value;
	const downloadUrl = new URL(listFileName, sitePacksBasePath).toString();

	try {
		await db
			.insert(sitePack)
			.values({
				id: id,
				name: name,
				fileName: listFileName,
				downloadUrl: downloadUrl,
				sha256: hash,
				size: file.size,
				requiresProSubscription: requiresProSubscription,
				canBeDownloaded: canBeDownloaded,
				updatedAt,
				downloadCount: 0
			})
			.onConflictDoUpdate({
				target: sitePack.id,
				set: {
					name: name,
					fileName: listFileName,
					downloadUrl: downloadUrl,
					sha256: hash,
					size: file.size,
					requiresProSubscription: requiresProSubscription,
					updatedAt
				}
			});
	} catch (error) {
		log.error({ err: error, id }, 'DB write failed after CDN upload; cleaning up object');
		const cleanupResult = await deleteFileFromR2(endpointUrl);
		if (!cleanupResult.ok) {
			log.error(
				{ id, cleanupError: cleanupResult.error },
				'CDN cleanup failed after site pack DB error'
			);
		}
		return err(CDNErrorType.UploadFailed);
	}

	await invalidateSitePacksCache();

	return ok({ downloadUrl, hash });
}

export async function uploadResistanceModeScript(
	file: File,
	version: string,
	canBeDownloaded: boolean = true
): Promise<Result<{ downloadUrl: string; hash: string }, CDNErrorType>> {
	const validationError = await validateArtifact(file, version, 'resistance scripts', {
		zip: true
	});
	if (validationError) {
		log.warn({ version }, `Rejected resistance scripts upload: ${validationError}`);
		return err(CDNErrorType.InvalidArtifact);
	}

	const relativePath = `${version}/${resistanceModeScriptsFileName}`;
	const endpointUrl = new URL(relativePath, resistanceModeScriptsUploadBase);

	const uploadResult = await uploadFileToR2(file, endpointUrl);
	if (!uploadResult.ok) {
		return err(uploadResult.error);
	}

	const { hash } = uploadResult.value;
	const downloadUrl = new URL(relativePath, resistanceModeScriptBasePath).toString();

	try {
		await db.insert(resistanceModeScripts).values({
			id: crypto.randomUUID(),
			fileName: resistanceModeScriptsFileName,
			version,
			downloadUrl,
			sha256: hash,
			size: file.size,
			canBeDownloaded: canBeDownloaded,
			downloadCount: 0
		});
	} catch (error) {
		// The CDN object is already stored — remove it so a failed DB insert
		// never leaves an inconsistent database/CDN state behind.
		log.error({ err: error, version }, 'DB insert failed after CDN upload; cleaning up object');
		const cleanupResult = await deleteFileFromR2(endpointUrl);
		if (!cleanupResult.ok) {
			log.error(
				{ version, cleanupError: cleanupResult.error },
				'CDN cleanup failed after DB error'
			);
		}
		return err(CDNErrorType.UploadFailed);
	}

	await invalidateResistanceCache();

	return ok({ downloadUrl, hash });
}

export type InstallerProvenance = {
	sourceRepository?: string;
	sourceCommit?: string;
	sourceRunId?: string;
	sourceRunUrl?: string;
	engineCommit?: string;
	appCommit?: string;
};

export async function uploadInstaller(
	file: File,
	version: string,
	os: 'windows' | 'linux' | 'macos',
	architecture: 'x64' | 'arm64',
	canBeDownloaded: boolean = false,
	provenance?: InstallerProvenance
): Promise<Result<{ downloadUrl: string; hash: string }, CDNErrorType>> {
	const validationError = await validateInstallerArtifact(file, version, os, architecture);
	if (validationError) {
		log.warn({ version }, `Rejected installer upload: ${validationError}`);
		return err(CDNErrorType.InvalidArtifact);
	}

	// Preserve the validated package name: EXE bootstrapper and MSI must never overwrite each other.
	const installerFileName = file.name;
	if (!expectedInstallerFiles(os, version).includes(installerFileName))
		return err(CDNErrorType.InvalidArtifact);
	const relativePath = `${version}/${os}/${architecture}/${installerFileName}`;
	const endpointUrl = new URL(relativePath, installersUploadBase);

	const uploadResult = await uploadFileToR2(file, endpointUrl);
	if (!uploadResult.ok) {
		return err(uploadResult.error);
	}

	const { hash } = uploadResult.value;
	const downloadUrl = new URL(relativePath, installersBasePath).toString();

	try {
		await db.insert(aceBlockerInstaller).values({
			id: crypto.randomUUID(),
			fileName: installerFileName,
			version,
			os: os,
			architecture: architecture,
			downloadUrl,
			sha256: hash,
			sourceRepository: provenance?.sourceRepository,
			sourceCommit: provenance?.sourceCommit,
			sourceRunId: provenance?.sourceRunId,
			sourceRunUrl: provenance?.sourceRunUrl,
			engineCommit: provenance?.engineCommit,
			appCommit: provenance?.appCommit,
			size: file.size,
			artifactValidatedAt: new Date(),
			canBeDownloaded: canBeDownloaded,
			downloadCount: 0
		});
	} catch (error) {
		log.error({ err: error, version }, 'DB insert failed after CDN upload; cleaning up object');
		const cleanupResult = await deleteFileFromR2(endpointUrl);
		if (!cleanupResult.ok) {
			log.error(
				{ version, cleanupError: cleanupResult.error },
				'CDN cleanup failed after DB error'
			);
		}
		return err(CDNErrorType.UploadFailed);
	}

	await invalidateInstallerCache();

	return ok({ downloadUrl, hash });
}
