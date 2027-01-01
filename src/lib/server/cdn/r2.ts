import crypto from 'node:crypto';

export interface R2Credentials {
	accountId: string;
	bucketName: string;
	accessKeyId: string;
	secretAccessKey: string;
}

export type R2SigningCredentials = Pick<R2Credentials, 'accessKeyId' | 'secretAccessKey'>;

export const R2_REGION = 'auto';
export const R2_SERVICE = 's3';
export const AWS4_ALGORITHM = 'AWS4-HMAC-SHA256';
export const EMPTY_PAYLOAD_SHA256 =
	'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

/** RFC 3986 percent-encoding required by AWS Signature Version 4. */
export function encodeRfc3986(value: string): string {
	return encodeURIComponent(value).replace(
		/[!'()*]/g,
		(char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
	);
}

/** Encode an S3/R2 object key segment-by-segment without encoding path separators. */
export function encodeObjectKey(key: string): string {
	return key
		.replace(/^\/+/, '')
		.split('/')
		.map((segment) => encodeRfc3986(segment))
		.join('/');
}

/** Cloudflare R2 S3 API origin for a given Cloudflare account ID. */
export function r2EndpointOrigin(accountId: string): string {
	return `https://${accountId.trim()}.r2.cloudflarestorage.com`;
}

/** Path-style R2 S3 bucket URL (used for HeadBucket / bucket-level requests). */
export function r2BucketUrl(credentials: Pick<R2Credentials, 'accountId' | 'bucketName'>): URL {
	return new URL(
		`/${encodeRfc3986(credentials.bucketName.trim())}`,
		r2EndpointOrigin(credentials.accountId)
	);
}

/** Path-style R2 S3 object URL: `https://<accountId>.r2.cloudflarestorage.com/<bucket>/<key>`. */
export function r2ObjectUrl(
	credentials: Pick<R2Credentials, 'accountId' | 'bucketName'>,
	key: string
): URL {
	const encodedBucket = encodeRfc3986(credentials.bucketName.trim());
	const encodedKey = encodeObjectKey(key);
	const pathname = encodedKey ? `/${encodedBucket}/${encodedKey}` : `/${encodedBucket}`;
	return new URL(pathname, r2EndpointOrigin(credentials.accountId));
}

function sha256Hex(data: string | Uint8Array): string {
	return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: string | Buffer, data: string): Buffer {
	return crypto.createHmac('sha256', key).update(data).digest();
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
	const iso = date.toISOString();
	const amzDate = iso.replace(/[:-]|\.\d{3}/g, '');
	return { amzDate, dateStamp: amzDate.slice(0, 8) };
}

function deriveSigningKey(secretAccessKey: string, dateStamp: string): Buffer {
	const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
	const kRegion = hmacSha256(kDate, R2_REGION);
	const kService = hmacSha256(kRegion, R2_SERVICE);
	return hmacSha256(kService, 'aws4_request');
}

function canonicalizePathname(pathname: string): string {
	if (!pathname || pathname === '/') return '/';
	return pathname
		.split('/')
		.map((segment) => {
			if (!segment) return '';
			try {
				return encodeRfc3986(decodeURIComponent(segment));
			} catch {
				return encodeRfc3986(segment);
			}
		})
		.join('/');
}

function canonicalizeQueryString(searchParams: URLSearchParams): string {
	const pairs: [string, string][] = [];
	for (const [key, value] of searchParams.entries()) {
		pairs.push([encodeRfc3986(key), encodeRfc3986(value)]);
	}
	pairs.sort((a, b) => {
		if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
		if (a[1] !== b[1]) return a[1] < b[1] ? -1 : 1;
		return 0;
	});
	return pairs.map(([k, v]) => `${k}=${v}`).join('&');
}

function normalizeHeaderValue(value: string): string {
	return value.trim().replace(/\s+/g, ' ');
}

export interface SignR2RequestOptions {
	method: 'GET' | 'HEAD' | 'PUT' | 'DELETE';
	url: URL;
	credentials: R2SigningCredentials;
	/** Hex-encoded SHA-256 of the request body, or 'UNSIGNED-PAYLOAD'. Defaults to empty body SHA-256. */
	payloadHash?: string;
	/** Additional headers to include on the outgoing request (not all need to be signed). */
	headers?: Record<string, string>;
	now?: Date;
}

/**
 * Signs an S3-compatible HTTP request for Cloudflare R2 using AWS Signature Version 4.
 * Returns the complete header dictionary to pass to `fetch`. Never logs secrets.
 */
export function signR2Request(options: SignR2RequestOptions): Record<string, string> {
	const { method, url, credentials } = options;
	const payloadHash = options.payloadHash ?? EMPTY_PAYLOAD_SHA256;
	const { amzDate, dateStamp } = formatAmzDate(options.now ?? new Date());
	const credentialScope = `${dateStamp}/${R2_REGION}/${R2_SERVICE}/aws4_request`;

	const headersToSign: Record<string, string> = {
		host: url.host.toLowerCase(),
		'x-amz-content-sha256': payloadHash,
		'x-amz-date': amzDate
	};

	const outgoingHeaders: Record<string, string> = {
		...(options.headers ?? {}),
		'x-amz-date': amzDate,
		'x-amz-content-sha256': payloadHash
	};

	// Include any caller-supplied x-amz-* headers in the signature.
	for (const [name, value] of Object.entries(options.headers ?? {})) {
		const lower = name.toLowerCase();
		if (lower.startsWith('x-amz-')) {
			headersToSign[lower] = normalizeHeaderValue(value);
		}
	}

	const sortedHeaderNames = Object.keys(headersToSign).sort((a, b) =>
		a < b ? -1 : a > b ? 1 : 0
	);
	const canonicalHeaders = sortedHeaderNames
		.map((name) => `${name}:${headersToSign[name]}\n`)
		.join('');
	const signedHeaders = sortedHeaderNames.join(';');

	const canonicalRequest = [
		method,
		canonicalizePathname(url.pathname),
		canonicalizeQueryString(url.searchParams),
		canonicalHeaders,
		signedHeaders,
		payloadHash
	].join('\n');

	const stringToSign = [
		AWS4_ALGORITHM,
		amzDate,
		credentialScope,
		sha256Hex(canonicalRequest)
	].join('\n');

	const signingKey = deriveSigningKey(credentials.secretAccessKey, dateStamp);
	const signature = hmacSha256(signingKey, stringToSign).toString('hex');

	outgoingHeaders.Authorization = `${AWS4_ALGORITHM} Credential=${credentials.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
	return outgoingHeaders;
}

export interface PresignR2GetObjectOptions {
	credentials: R2Credentials;
	key: string;
	/** Expiration time in seconds (default 600 = 10 minutes). */
	expiresInSeconds?: number;
	now?: Date;
}

/**
 * Generates an AWS SigV4 presigned `GetObject` URL for Cloudflare R2.
 * Presigned URLs are sensitive bearer links — never log them.
 */
export function presignR2GetObjectUrl(options: PresignR2GetObjectOptions): URL {
	const expiresInSeconds = options.expiresInSeconds ?? 600;
	if (!Number.isInteger(expiresInSeconds) || expiresInSeconds < 1 || expiresInSeconds > 604800) {
		throw new Error('Presigned URL expiration must be an integer between 1 and 604800 seconds');
	}

	const url = r2ObjectUrl(options.credentials, options.key);
	const { amzDate, dateStamp } = formatAmzDate(options.now ?? new Date());
	const credentialScope = `${dateStamp}/${R2_REGION}/${R2_SERVICE}/aws4_request`;
	const credential = `${options.credentials.accessKeyId}/${credentialScope}`;

	const queryPairs: [string, string][] = [
		['X-Amz-Algorithm', AWS4_ALGORITHM],
		['X-Amz-Credential', credential],
		['X-Amz-Date', amzDate],
		['X-Amz-Expires', String(expiresInSeconds)],
		['X-Amz-SignedHeaders', 'host']
	];
	const canonicalQuery = queryPairs
		.map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
		.join('&');

	const canonicalHeaders = `host:${url.host.toLowerCase()}\n`;
	const canonicalRequest = [
		'GET',
		canonicalizePathname(url.pathname),
		canonicalQuery,
		canonicalHeaders,
		'host',
		'UNSIGNED-PAYLOAD'
	].join('\n');

	const stringToSign = [
		AWS4_ALGORITHM,
		amzDate,
		credentialScope,
		sha256Hex(canonicalRequest)
	].join('\n');

	const signingKey = deriveSigningKey(options.credentials.secretAccessKey, dateStamp);
	const signature = hmacSha256(signingKey, stringToSign).toString('hex');

	url.search = `?${canonicalQuery}&X-Amz-Signature=${signature}`;
	return url;
}
