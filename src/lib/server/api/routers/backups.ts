import { Elysia, t } from 'elysia';
import { eq } from 'drizzle-orm';
import { auth } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { backups } from '$lib/server/db/schema';
import { isUserPro } from '$lib/server/pro';
import { randomUUIDv7 } from '$lib/server/uuid';
import {
	encryptUserBackup,
	decryptUserBackup,
	MAX_BACKUP_BYTES
} from '$lib/server/user-backup-encryption';

const NullableString = t.Union([t.String(), t.Null()]);
const Schedule = t.Object(
	{
		startTime: t.String(),
		endTime: t.String(),
		monday: t.Boolean(),
		tuesday: t.Boolean(),
		wednesday: t.Boolean(),
		thursday: t.Boolean(),
		friday: t.Boolean(),
		saturday: t.Boolean(),
		sunday: t.Boolean()
	},
	{ additionalProperties: false }
);
const SitePack = t.Object(
	{
		id: t.String(),
		remoteId: t.Optional(NullableString),
		requiresPro: t.Optional(t.Boolean()),
		version: t.Optional(NullableString),
		name: t.String(),
		description: NullableString,
		icon: NullableString,
		sources: t.Array(
			t.Object(
				{ source: t.String(), sourceType: t.String(), format: t.String() },
				{ additionalProperties: false }
			)
		)
	},
	{ additionalProperties: false }
);
const NetworkBlock = t.Object(
	{
		id: t.String({ format: 'uuid' }),
		name: t.String(),
		enabled: t.Boolean(),
		scheduleMode: t.Union([t.Literal('always'), t.Literal('scheduled')]),
		safeSearch: t.Boolean(),
		icon: NullableString,
		scheduleTimezone: t.String(),
		schedules: t.Array(Schedule),
		userRules: t.Array(
			t.Object(
				{
					rule: t.String(),
					ruleType: t.Union([t.Literal('domain'), t.Literal('regex')])
				},
				{ additionalProperties: false }
			)
		),
		connectedSitePacks: t.Array(t.String())
	},
	{ additionalProperties: false }
);

export const EngineBackupSchema = t.Object(
	{
		version: t.String(),
		customSitePacks: t.Array(SitePack),
		networkBlocks: t.Array(NetworkBlock),
		deactivatedResistanceScripts: t.Array(t.String()),
		activatedResistanceScripts: t.Array(t.String())
	},
	{ additionalProperties: false }
);

export const backupsRouter = new Elysia({ prefix: '/backups' })
	.onRequest(({ set }) => {
		set.headers['cache-control'] = 'no-store';
	})
	.derive(async ({ request }) => {
		const session = await auth.api.getSession({ headers: request.headers });
		return { user: session?.user ?? null };
	})
	.post(
		'/',
		async ({ user, request, body, status }) => {
			if (!user) return status(401, 'Unauthorized');
			if (!(await isUserPro(user.id))) return status(403, 'Pro license required');
			const size = Number(request.headers.get('content-length'));
			if (
				size > MAX_BACKUP_BYTES ||
				Buffer.byteLength(JSON.stringify(body)) > MAX_BACKUP_BYTES
			)
				return status(413, 'Backup size exceeds 2MB');

			try {
				// Refuse to overwrite a recoverable backup with an incorrect KEK.
				const [existing] = await db
					.select()
					.from(backups)
					.where(eq(backups.userId, user.id))
					.limit(1);
				if (existing) decryptUserBackup(existing, user.id);
				const id = randomUUIDv7();
				const encrypted = encryptUserBackup({ id, userId: user.id }, body);
				await db
					.insert(backups)
					.values(encrypted)
					.onConflictDoUpdate({
						target: backups.userId,
						set: { ...encrypted, createdAt: new Date() }
					});
				return { id };
			} catch {
				return status(500, 'Could not save backup');
			}
		},
		{
			body: EngineBackupSchema,
			detail: {
				operationId: 'createBackup',
				summary: 'Create a new engine backup',
				security: [{ APIKeyHeader: [] }]
			},
			response: {
				200: t.Object({ id: t.String({ format: 'uuid' }) }),
				400: t.String(),
				401: t.String(),
				403: t.String(),
				413: t.String(),
				500: t.String()
			}
		}
	)
	.get(
		'/',
		async ({ user, status }) => {
			if (!user) return status(401, 'Unauthorized');
			if (!(await isUserPro(user.id))) return status(403, 'Pro license required');
			try {
				const [row] = await db
					.select()
					.from(backups)
					.where(eq(backups.userId, user.id))
					.limit(1);
				if (!row) return status(404, 'No backup found');
				return decryptUserBackup(row, user.id) as typeof EngineBackupSchema.static;
			} catch {
				return status(500, 'Could not restore backup');
			}
		},
		{
			detail: {
				operationId: 'fetchBackup',
				summary: 'Fetch the latest engine backup',
				security: [{ APIKeyHeader: [] }]
			},
			response: {
				200: EngineBackupSchema,
				401: t.String(),
				403: t.String(),
				404: t.String(),
				500: t.String()
			}
		}
	);
