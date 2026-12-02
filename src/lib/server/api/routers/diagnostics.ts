import { Elysia } from 'elysia';
import { diagnosticsSchema, storeDiagnostic } from '$lib/server/diagnostics';
import { createLogger } from '$lib/server/logger';

const log = createLogger('api:diagnostics');
export const MAX_DIAGNOSTIC_BYTES = 1024;
const MAX_IN_FLIGHT = 8;
const REQUEST_TIMEOUT_MS = 5000;
export const REQUESTS_PER_MINUTE = 60;

// A global, constant-memory quota. No IP, account, device identifier, or
// caller-controlled key (including forwarded headers) is used or retained.
export function createDiagnosticQuota() {
	let windowStart = -Infinity;
	let used = 0;
	return (now = Date.now()) => {
		if (now - windowStart >= 60000) {
			windowStart = now;
			used = 0;
		}
		if (used >= REQUESTS_PER_MINUTE) return false;
		used++;
		return true;
	};
}

function response(status: number, body: object, retryAfter?: string) {
	return Response.json(body, {
		status,
		headers: {
			'cache-control': 'no-store',
			...(retryAfter ? { 'retry-after': retryAfter } : {})
		}
	});
}

function reject(status: number, retryAfter?: string) {
	return response(status, { error: 'Diagnostics request rejected' }, retryAfter);
}

// Elysia's default JSON parser is deliberately disabled for this endpoint.
// Count the actual streamed bytes even if Content-Length is absent or false.
export async function readDiagnosticBody(request: Request): Promise<unknown | Response> {
	const type = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
	if (type !== 'application/json' || request.headers.has('content-encoding')) return reject(415);
	const length = request.headers.get('content-length');
	if (length !== null) {
		if (!/^[0-9]+$/.test(length)) return reject(400);
		if (Number(length) > MAX_DIAGNOSTIC_BYTES) return reject(413);
	}
	if (!request.body) return reject(400);
	const reader = request.body.getReader();
	const bytes = new Uint8Array(MAX_DIAGNOSTIC_BYTES);
	let size = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const deadline = new Promise<null>((resolve) => {
		timer = setTimeout(() => resolve(null), REQUEST_TIMEOUT_MS);
	});
	try {
		while (true) {
			const result = await Promise.race([reader.read(), deadline]);
			if (result === null) return reject(408);
			if (result.done) break;
			if (size + result.value.byteLength > MAX_DIAGNOSTIC_BYTES) return reject(413);
			bytes.set(result.value, size);
			size += result.value.byteLength;
		}
		return JSON.parse(
			new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size))
		);
	} catch {
		return reject(400);
	} finally {
		clearTimeout(timer);
		// A slow or oversized sender must not keep this request slot occupied.
		void reader.cancel().catch(() => {});
	}
}

export function createDiagnosticsRouter() {
	const takeQuota = createDiagnosticQuota();
	let active = 0;
	return new Elysia().post(
		'/diagnostics',
		async ({ request }) => {
			if (!takeQuota() || active >= MAX_IN_FLIGHT) return reject(429, '60');
			active++;
			try {
				const body = await readDiagnosticBody(request);
				if (body instanceof Response) return body;
				const report = diagnosticsSchema.safeParse(body);
				if (!report.success) return reject(400);
				const id = await storeDiagnostic(report.data);
				return id === null ? reject(503, '3600') : response(201, { id });
			} catch {
				log.warn('Diagnostics submission failed');
				return reject(503);
			} finally {
				active--;
			}
		},
		{
			parse: 'none',
			detail: {
				summary: 'Submit an anonymous desktop diagnostic report',
				security: [],
				requestBody: {
					required: true,
					content: {
						'application/json': {
							schema: {
								type: 'object',
								additionalProperties: false,
								required: [
									'schemaVersion',
									'appVersion',
									'platform',
									'arch',
									'connection',
									'lastCheck',
									'checkedAt'
								],
								properties: {
									schemaVersion: { type: 'integer', enum: [1] },
									appVersion: {
										type: 'string',
										maxLength: 32,
										pattern:
											'^(0|[1-9][0-9]{0,5})\\.(0|[1-9][0-9]{0,5})\\.(0|[1-9][0-9]{0,5})$'
									},
									platform: {
										type: 'string',
										enum: ['windows', 'linux', 'macos', 'other']
									},
									arch: { type: 'string', enum: ['x86_64', 'aarch64', 'other'] },
									connection: {
										type: 'string',
										enum: [
											'starting',
											'reconnecting',
											'unavailable',
											'connected'
										]
									},
									lastCheck: {
										type: 'string',
										enum: [
											'pending',
											'connection_failed',
											'status_failed',
											'ok'
										]
									},
									checkedAt: {
										type: 'string',
										format: 'date-time',
										nullable: true
									}
								}
							}
						}
					}
				},
				responses: {
					201: {
						description: 'Accepted',
						content: {
							'application/json': {
								schema: {
									type: 'object',
									required: ['id'],
									properties: { id: { type: 'string', format: 'uuid' } }
								}
							}
						}
					},
					400: { description: 'Invalid report' },
					408: { description: 'Body timeout' },
					413: { description: 'Body too large' },
					415: { description: 'Unsupported media type' },
					429: { description: 'Quota exceeded' },
					503: { description: 'Unavailable or capacity exceeded' }
				}
			}
		}
	);
}

export const diagnosticsRouter = createDiagnosticsRouter();
