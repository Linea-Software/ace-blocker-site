import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, lt, isNull } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { desktopAuthGrants } from '$lib/server/db/schema';
import { auth } from '$lib/server/auth';
import { TOKEN, desktopCallback } from '$lib/utils/desktop-auth';

export const hashCode = (code: string) => createHash('sha256').update(code).digest('hex');
export const pkceChallenge = (verifier: string) =>
	createHash('sha256').update(verifier).digest('base64url');

export async function authorizeDesktop(
	request: { state: string; challenge: string; port: number },
	userId: string
) {
	const now = new Date();
	// Keep consumed challenges long enough to reject retries.
	await db
		.delete(desktopAuthGrants)
		.where(lt(desktopAuthGrants.expiresAt, new Date(now.getTime() - 86_400_000)));
	const code = randomBytes(32).toString('base64url');
	const inserted = await db
		.insert(desktopAuthGrants)
		.values({
			codeHash: hashCode(code),
			challenge: request.challenge,
			port: request.port,
			userId,
			expiresAt: new Date(now.getTime() + 120_000)
		})
		.onConflictDoNothing()
		.returning({ codeHash: desktopAuthGrants.codeHash });
	if (inserted.length !== 1) return null;
	const target = new URL(desktopCallback(request.port));
	target.searchParams.set('code', code);
	target.searchParams.set('state', request.state);
	return target.toString();
}

export async function exchangeDesktopCode(code: string, verifier: string, port: number) {
	if (
		!TOKEN.test(code) ||
		!TOKEN.test(verifier) ||
		!Number.isInteger(port) ||
		port < 1024 ||
		port > 65535
	)
		return null;
	// PKCE and exact port are part of the atomic claim; a wrong verifier
	// cannot burn the real client's grant. An uncertain issuance is terminal.
	const now = new Date();
	const claimed = await db
		.update(desktopAuthGrants)
		.set({ consumedAt: now })
		.where(
			and(
				eq(desktopAuthGrants.codeHash, hashCode(code)),
				eq(desktopAuthGrants.challenge, pkceChallenge(verifier)),
				eq(desktopAuthGrants.port, port),
				isNull(desktopAuthGrants.consumedAt),
				gt(desktopAuthGrants.expiresAt, now)
			)
		)
		.returning({ userId: desktopAuthGrants.userId });
	if (claimed.length !== 1 || !claimed[0].userId) return null;
	const isDev = process.env.NODE_ENV === 'development';
	const issued = await auth.api.createApiKey({
		body: {
			name: 'Desktop (browser sign-in)',
			userId: claimed[0].userId,
			rateLimitEnabled: !isDev,
			rateLimitMax: 1000,
			rateLimitTimeWindow: 3600000
		}
	});
	return issued.key;
}
