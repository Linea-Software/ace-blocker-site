import { count, desc, gte, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$lib/server/db';
import { diagnosticReports } from '$lib/server/db/schema';
import { createLogger } from '$lib/server/logger';

const log = createLogger('diagnostics');
export const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
export const MAX_REPORTS = 10000;
export const diagnosticsSchema = z.strictObject({
	schemaVersion: z.literal(1),
	appVersion: z
		.string()
		.max(32)
		.regex(/^(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})$/),
	platform: z.enum(['windows', 'linux', 'macos', 'other']),
	arch: z.enum(['x86_64', 'aarch64', 'other']),
	connection: z.enum(['starting', 'reconnecting', 'unavailable', 'connected']),
	lastCheck: z.enum(['pending', 'connection_failed', 'status_failed', 'ok']),
	checkedAt: z.iso
		.datetime({ offset: true })
		.max(40)
		.refine((value) => Number.isFinite(Date.parse(value)))
		.nullable()
});
export type DiagnosticReport = z.infer<typeof diagnosticsSchema>;

export function retentionCutoff(now = Date.now()) {
	return new Date(now - RETENTION_MS);
}

export async function storeDiagnostic(report: DiagnosticReport): Promise<string | null> {
	return db.transaction(async (tx) => {
		// Serialize admissions across processes; reject at capacity rather than evict
		// unexpired reports. The lock is dedicated to this table.
		await tx.execute(sql`select pg_advisory_xact_lock(913724605)`);
		await tx
			.delete(diagnosticReports)
			.where(lt(diagnosticReports.receivedAt, retentionCutoff()));
		const [total] = await tx.select({ value: count() }).from(diagnosticReports);
		if (total.value >= MAX_REPORTS) return null;
		const id = crypto.randomUUID();
		await tx.insert(diagnosticReports).values({
			...report,
			id,
			checkedAt: report.checkedAt === null ? null : new Date(report.checkedAt)
		});
		return id;
	});
}

export async function purgeDiagnostics(now = Date.now()) {
	await db
		.delete(diagnosticReports)
		.where(lt(diagnosticReports.receivedAt, retentionCutoff(now)));
}

let cleanupTimer: ReturnType<typeof setInterval> | undefined;
export function startDiagnosticsRetention() {
	if (cleanupTimer) return;
	let running = false;
	const sweep = async () => {
		if (running) return;
		running = true;
		try {
			await purgeDiagnostics();
		} catch {
			// Do not log request content or SQL values.
			log.warn('Diagnostics retention sweep failed');
		} finally {
			running = false;
		}
	};
	void sweep();
	cleanupTimer = setInterval(() => void sweep(), 60 * 60 * 1000);
	cleanupTimer.unref?.();
}

export async function readDiagnostics() {
	const cutoff = retentionCutoff();
	const recent = gte(diagnosticReports.receivedAt, cutoff);
	const frequency = count();
	const [groups, reports] = await Promise.all([
		db
			.select({
				lastCheck: diagnosticReports.lastCheck,
				connection: diagnosticReports.connection,
				appVersion: diagnosticReports.appVersion,
				platform: diagnosticReports.platform,
				count: frequency
			})
			.from(diagnosticReports)
			.where(recent)
			.groupBy(
				diagnosticReports.lastCheck,
				diagnosticReports.connection,
				diagnosticReports.appVersion,
				diagnosticReports.platform
			)
			.orderBy(
				desc(frequency),
				diagnosticReports.lastCheck,
				diagnosticReports.connection,
				diagnosticReports.appVersion,
				diagnosticReports.platform
			)
			.limit(100),
		db
			.select()
			.from(diagnosticReports)
			.where(recent)
			.orderBy(desc(diagnosticReports.receivedAt), desc(diagnosticReports.id))
			.limit(100)
	]);
	return { groups, reports };
}
