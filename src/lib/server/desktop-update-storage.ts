import { createHash } from 'node:crypto';
import { hasValidMsiHeader } from './installer-artifact-validation';
import { installersBasePath, installersUploadBase } from '$lib/server/cdn/common';
import { r2ObjectUrl, signR2Request, type R2SigningCredentials } from '$lib/server/cdn/r2';
import {
	MAX_DESKTOP_MSI,
	DesktopReleaseError,
	expectedDesktopUrl
} from './desktop-update-security';

const OBJECT_TIMEOUT_MS = 10 * 60 * 1000;

function storageCredentials() {
	const accountId = process.env.R2_ACCOUNT_ID?.trim();
	const stagingBucket = process.env.R2_STAGING_BUCKET_NAME?.trim();
	const stagingAccessKeyId = process.env.R2_STAGING_ACCESS_KEY_ID?.trim();
	const stagingSecretAccessKey = process.env.R2_STAGING_SECRET_ACCESS_KEY?.trim();
	const publicBucket = process.env.R2_BUCKET_NAME?.trim();
	const publicAccessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
	const publicSecretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
	const publicBaseUrl = process.env.R2_PUBLIC_BASE_URL?.trim();

	if (
		!accountId ||
		!/^[A-Za-z0-9_-]{1,64}$/.test(accountId) ||
		!stagingBucket ||
		!/^[A-Za-z0-9_-]{1,80}$/.test(stagingBucket) ||
		!stagingAccessKeyId ||
		!stagingSecretAccessKey ||
		!publicBucket ||
		!/^[A-Za-z0-9_-]{1,80}$/.test(publicBucket) ||
		!publicAccessKeyId ||
		!publicSecretAccessKey ||
		!publicBaseUrl
	) {
		throw new DesktopReleaseError(
			'disabled',
			'Private staging and public R2 storage are not configured'
		);
	}
	if (stagingBucket === publicBucket) {
		throw new DesktopReleaseError('disabled', 'Staging must be a separate private R2 bucket');
	}
	return {
		accountId,
		stagingBucket,
		publicBucket,
		stagingCredentials: {
			accessKeyId: stagingAccessKeyId,
			secretAccessKey: stagingSecretAccessKey
		} satisfies R2SigningCredentials,
		publicCredentials: {
			accessKeyId: publicAccessKeyId,
			secretAccessKey: publicSecretAccessKey
		} satisfies R2SigningCredentials
	};
}

export function desktopStageKey(version: string, sha256: string): string {
	return `desktop-updates/${version}/${sha256}.msi`;
}

export function publishedObjectPath(version: string, sha256: string): string {
	return `signed/windows/x64/${version}/${sha256}.msi`;
}

export function publishedUrl(version: string, sha256: string): string {
	return expectedDesktopUrl(version, sha256, installersBasePath);
}

function stagedObjectUrl(config: { accountId: string; stagingBucket: string }, key: string): URL {
	return r2ObjectUrl({ accountId: config.accountId, bucketName: config.stagingBucket }, key);
}

function publicObjectUrl(version: string, sha256: string): URL {
	return new URL(publishedObjectPath(version, sha256), installersUploadBase);
}

async function fetchObject(
	url: URL,
	credentials: R2SigningCredentials,
	method: 'GET' | 'HEAD' = 'GET'
): Promise<Response> {
	let response: Response;
	try {
		const headers = signR2Request({ method, url, credentials });
		response = await fetch(url, {
			method,
			headers,
			redirect: 'error',
			signal: AbortSignal.timeout(OBJECT_TIMEOUT_MS)
		});
	} catch {
		throw new DesktopReleaseError('unavailable', 'R2 storage is unreachable');
	}
	if (!response.ok) throw new DesktopReleaseError('unavailable', 'R2 storage returned an error');
	return response;
}

export async function verifyStoredObject(
	location: 'staging' | 'public',
	version: string,
	sha256: string,
	expectedSize: number
): Promise<void> {
	const config = storageCredentials();
	const response =
		location === 'staging'
			? await fetchObject(
					stagedObjectUrl(config, desktopStageKey(version, sha256)),
					config.stagingCredentials
				)
			: await fetchObject(publicObjectUrl(version, sha256), config.publicCredentials);

	if (!response.body) throw new DesktopReleaseError('unavailable', 'Storage returned no body');
	const hasher = createHash('sha256');
	let firstBytes = Buffer.alloc(0);
	let size = 0;
	try {
		for await (const chunk of response.body) {
			size += chunk.byteLength;
			if (size > MAX_DESKTOP_MSI || size > expectedSize)
				throw new DesktopReleaseError('invalid', 'Stored MSI exceeds the declared size');
			if (firstBytes.length < 512)
				firstBytes = Buffer.concat([
					firstBytes,
					chunk.subarray(0, 512 - firstBytes.length)
				]);
			hasher.update(chunk);
		}
	} catch (error) {
		if (error instanceof DesktopReleaseError) throw error;
		throw new DesktopReleaseError('unavailable', 'Failed to read R2 storage object');
	}
	if (!hasValidMsiHeader(firstBytes))
		throw new DesktopReleaseError('invalid', 'Storage object is not an MSI compound file');
	if (size !== expectedSize || hasher.digest('hex') !== sha256)
		throw new DesktopReleaseError('invalid', 'Stored MSI integrity check failed');
}

/**
 * Copy through the VPS exactly once during admin publication, never for client downloads.
 * Both staging and public storage are verified before the feed can become visible.
 * No large ArrayBuffer allocations; Bun fetch uploads the source ReadableStream.
 */
export async function promoteDesktopObject(
	version: string,
	sha256: string,
	size: number
): Promise<void> {
	const config = storageCredentials();
	const url = publicObjectUrl(version, sha256);

	// Do not overwrite a historical content-addressed public asset.
	let head: Response;
	try {
		const headHeaders = signR2Request({
			method: 'HEAD',
			url,
			credentials: config.publicCredentials
		});
		head = await fetch(url, {
			method: 'HEAD',
			headers: headHeaders,
			redirect: 'error',
			signal: AbortSignal.timeout(OBJECT_TIMEOUT_MS)
		});
	} catch {
		throw new DesktopReleaseError('unavailable', 'Cannot check CDN destination');
	}
	if (head.status !== 404)
		throw new DesktopReleaseError(
			head.ok ? 'invalid' : 'unavailable',
			'Destination already exists or cannot be checked'
		);

	await verifyStoredObject('staging', version, sha256, size);
	const stage = await fetchObject(
		stagedObjectUrl(config, desktopStageKey(version, sha256)),
		config.stagingCredentials
	);
	if (!stage.body) throw new DesktopReleaseError('unavailable', 'Staging object has no body');
	let attemptedWrite = false;
	try {
		attemptedWrite = true; // the PUT may partially succeed even if fetch rejects
		const putHeaders = signR2Request({
			method: 'PUT',
			url,
			credentials: config.publicCredentials,
			payloadHash: sha256,
			headers: {
				'Content-Type': 'application/octet-stream',
				'Content-Length': String(size)
			}
		});
		const result = await fetch(url, {
			method: 'PUT',
			headers: putHeaders,
			body: stage.body,
			duplex: 'half',
			redirect: 'error',
			signal: AbortSignal.timeout(OBJECT_TIMEOUT_MS)
		} as RequestInit & { duplex: 'half' });
		if (!result.ok) throw new DesktopReleaseError('unavailable', 'R2 promotion failed');
		await verifyStoredObject('public', version, sha256, size);
		await verifyAnonymousDesktopDownload(version, sha256, size);
	} catch (error) {
		if (attemptedWrite) {
			try {
				const deleteHeaders = signR2Request({
					method: 'DELETE',
					url,
					credentials: config.publicCredentials
				});
				await fetch(url, {
					method: 'DELETE',
					headers: deleteHeaders,
					redirect: 'error',
					signal: AbortSignal.timeout(OBJECT_TIMEOUT_MS)
				});
			} catch {
				/* orphan retained outside the public feed; alert operator */
			}
		}
		if (error instanceof DesktopReleaseError) throw error;
		throw new DesktopReleaseError('unavailable', 'Failed to promote MSI to CDN');
	}
}

/** Cleanup after a failed DB commit. Only the exact content-addressed path is eligible. */
export async function removePublishedDesktopObject(version: string, sha256: string): Promise<void> {
	const config = storageCredentials();
	const url = publicObjectUrl(version, sha256);
	try {
		const headers = signR2Request({
			method: 'DELETE',
			url,
			credentials: config.publicCredentials
		});
		const response = await fetch(url, {
			method: 'DELETE',
			headers,
			redirect: 'error',
			signal: AbortSignal.timeout(OBJECT_TIMEOUT_MS)
		});
		if (!response.ok && response.status !== 404) throw new Error('CDN removal failed');
	} catch {
		throw new DesktopReleaseError('unavailable', 'Could not remove incompletely published MSI');
	}
}

/** The updater has no credentials: prove the final custom-domain URL is public before approval. */
export async function verifyAnonymousDesktopDownload(
	version: string,
	sha256: string,
	size: number
): Promise<void> {
	let response: Response;
	try {
		response = await fetch(publishedUrl(version, sha256), {
			method: 'HEAD',
			redirect: 'error',
			signal: AbortSignal.timeout(15000)
		});
	} catch {
		throw new DesktopReleaseError('unavailable', 'Public CDN is not reachable anonymously');
	}
	if (!response.ok)
		throw new DesktopReleaseError(
			'unavailable',
			'Public CDN requires authentication or is unavailable'
		);
	const length = response.headers.get('content-length');
	if (length && Number(length) !== size)
		throw new DesktopReleaseError(
			'invalid',
			'Anonymous CDN response length mismatches verified MSI'
		);
}
