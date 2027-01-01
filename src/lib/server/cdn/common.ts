import { env } from '$lib/server/runtime-env';
import crypto from 'node:crypto';
import { getCdnEnvironmentPrefix } from './environment';
import { createLogger } from '$lib/server/logger';
import { isProduction } from '$lib/env';
import { encodeRfc3986, presignR2GetObjectUrl, r2EndpointOrigin, type R2Credentials } from './r2';

const log = createLogger('cdn');

export enum CDNObjectPath {
	Installer = 'ace-blocker-installer',
	ResistanceModeScripts = 'resistance-mode-scripts',
	SitePacks = 'site-packs'
}

export enum CDNErrorType {
	ProSubscriptionRequired,
	SitePackNotFound,
	NoReleaseAvailable,
	UploadFailed,
	NetworkFailure,
	DeleteFailed,
	InvalidArtifact,
	ServiceUnavailable
}

/** Maximum generic artifact upload size in bytes (100 MiB). */
export const MAX_ARTIFACT_SIZE = 100 * 1024 * 1024;
/** Site packs follow the GitHub release asset ceiling and may be much larger. */
export const MAX_SITE_PACK_SIZE = 2 * 1024 * 1024 * 1024;

/** Default TTL (seconds) for R2 S3 presigned download URLs (10 minutes). */
export const R2_PRESIGNED_URL_TTL_SECONDS = 600;

/**
 * Version identifiers become CDN object path segments and are stored in the
 * DB. Only conservative, URL-safe identifiers are accepted: no slashes, no
 * backslashes, no traversal, no spaces or control characters.
 */
export const VERSION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export function isValidArtifactVersion(version: string): boolean {
	return VERSION_PATTERN.test(version);
}

/**
 * Loose validation for human-readable artifact display names. Names never
 * become CDN path segments, so only a length cap and a control-character ban
 * apply — spaces, unicode, and punctuation are all fine.
 */
export function isValidArtifactName(name: string): boolean {
	return (
		typeof name === 'string' &&
		name.length > 0 &&
		name.length <= 200 &&
		!/[\u0000-\u001F\u007F]/.test(name)
	);
}

/** ZIP magic bytes: PK\x03\x04 (also matches empty zips — size is checked separately). */
const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04];

/**
 * Validates an uploaded artifact file: non-empty, within the size cap, and
 * (for zip uploads) carrying the ZIP magic bytes.
 */
export async function isValidArtifactFile(
	file: File,
	options: { zip: boolean; maxBytes?: number }
): Promise<boolean> {
	if (!file || file.size <= 0) return false;
	if (file.size > (options.maxBytes ?? MAX_ARTIFACT_SIZE)) return false;
	if (!options.zip) return true;

	// Read the first bytes without loading the whole file into memory.
	try {
		const head = await file.slice(0, 4).arrayBuffer();
		const bytes = new Uint8Array(head);
		return (
			bytes.length === ZIP_MAGIC.length &&
			ZIP_MAGIC.every((value, index) => bytes[index] === value)
		);
	} catch {
		return false;
	}
}

const requiredR2Settings = [
	'R2_ACCOUNT_ID',
	'R2_ACCESS_KEY_ID',
	'R2_SECRET_ACCESS_KEY',
	'R2_BUCKET_NAME',
	'R2_PUBLIC_BASE_URL'
] as const;

export function isR2Configured(): boolean {
	return requiredR2Settings.every((key) => Boolean(env[key]?.trim()));
}

const missingR2Settings = requiredR2Settings.filter((key) => !env[key]?.trim());
if (missingR2Settings.length && !isProduction()) {
	log.warn({ missing: missingR2Settings }, 'Cloudflare R2 is disabled in development');
}

export function getPublicR2Credentials(): R2Credentials {
	if (!isR2Configured()) {
		throw new Error('Cloudflare R2 is not configured');
	}
	return {
		accountId: env.R2_ACCOUNT_ID.trim(),
		bucketName: env.R2_BUCKET_NAME.trim(),
		accessKeyId: env.R2_ACCESS_KEY_ID.trim(),
		secretAccessKey: env.R2_SECRET_ACCESS_KEY.trim()
	};
}

function normalizePublicBaseHost(raw: string | undefined): string {
	const trimmed = raw?.trim();
	if (!trimmed) return 'unconfigured.invalid';
	return trimmed.replace(/^https:\/\//i, '').replace(/\/+$/, '');
}

// === Base paths/URLs declarations === //

// In production, files are served from the root. In dev, use /dev/ prefix.
// Trailing slash is required so that new URL(relative, base) appends rather than replaces the last segment.
const publicCdnBase = new URL(
	`https://${normalizePublicBaseHost(env.R2_PUBLIC_BASE_URL)}/${getCdnEnvironmentPrefix()}`
);

export const sitePacksBasePath = new URL(CDNObjectPath.SitePacks + '/', publicCdnBase);
export const resistanceModeScriptBasePath = new URL(
	CDNObjectPath.ResistanceModeScripts + '/',
	publicCdnBase
);
export const installersBasePath = new URL(CDNObjectPath.Installer + '/', publicCdnBase);

// === R2 S3 API upload base paths === //
const r2UploadBase = new URL(
	`/${encodeRfc3986(env.R2_BUCKET_NAME?.trim() || '_unconfigured')}/${getCdnEnvironmentPrefix()}`,
	r2EndpointOrigin(env.R2_ACCOUNT_ID?.trim() || '_unconfigured')
);

if (isR2Configured()) {
	log.info({ url: r2UploadBase.toString() }, 'Cloudflare R2 upload base URL configured');
}

export const sitePacksUploadBase = new URL(CDNObjectPath.SitePacks + '/', r2UploadBase);
export const resistanceModeScriptsUploadBase = new URL(
	CDNObjectPath.ResistanceModeScripts + '/',
	r2UploadBase
);
export const installersUploadBase = new URL(CDNObjectPath.Installer + '/', r2UploadBase);

export const resistanceModeScriptsFileName = 'resistance-mode-scripts.zip';

/** Builds the R2 object key for an artifact in the public bucket (includes `dev/` outside production). */
export function buildCdnObjectKey(section: CDNObjectPath, relativePath: string): string {
	const cleanRelative = relativePath.replace(/^\/+/, '');
	return `${getCdnEnvironmentPrefix()}${section}/${cleanRelative}`;
}

/**
 * Generates an S3 SigV4 presigned `GetObject` URL for a protected object in the
 * public R2 bucket (Pro site packs, Resistance Mode scripts).
 */
export function createPresignedR2DownloadUrl(
	objectKey: string,
	expiresInSeconds: number = R2_PRESIGNED_URL_TTL_SECONDS
): URL {
	if (!isR2Configured()) {
		throw new Error('Cloudflare R2 is not configured; cannot sign download URL');
	}
	return presignR2GetObjectUrl({
		credentials: getPublicR2Credentials(),
		key: objectKey,
		expiresInSeconds
	});
}

// === Utilities === //
export function getArrayBufferChecksum(arrayBuffer: ArrayBuffer): string {
	const buffer = Buffer.from(arrayBuffer);
	return crypto.createHash('sha256').update(buffer).digest('hex');
}
