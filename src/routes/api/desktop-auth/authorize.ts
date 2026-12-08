import { auth } from '$lib/server/auth';
import { authorizeDesktop } from '$lib/server/desktop-auth';
import { parseDesktopAuth } from '$lib/utils/desktop-auth';
import { readBoundedJson } from '$lib/server/bounded-json';
const headers = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' };
export async function POST({ request }: { request: Request }) {
	if (
		request.headers.get('origin') !== new URL(request.url).origin ||
		request.headers.has('authorization') ||
		request.headers.has('x-api-key')
	)
		return new Response('Invalid origin or credentials', { status: 403, headers });
	const session = await auth.api.getSession({
		headers: new Headers({ cookie: request.headers.get('cookie') ?? '' })
	});
	if (!session?.user?.emailVerified)
		return new Response('Verified sign-in required', { status: 401, headers });
	const body = await readBoundedJson(request);
	if (body instanceof Response) return body;
	if (
		Object.keys(body).length !== 3 ||
		typeof body.state !== 'string' ||
		typeof body.challenge !== 'string' ||
		typeof body.port !== 'number'
	)
		return new Response('Invalid request', { status: 400, headers });
	const params = parseDesktopAuth(
		new URLSearchParams({
			state: body.state,
			challenge: body.challenge,
			port: String(body.port)
		})
	);
	if (!params) return new Response('Invalid request', { status: 400, headers });
	try {
		const callback = await authorizeDesktop(params, session.user.id);
		if (!callback) return new Response('Request already used', { status: 409, headers });
		return Response.json({ callback }, { headers });
	} catch {
		return new Response('Authorization failed', { status: 500, headers });
	}
}
