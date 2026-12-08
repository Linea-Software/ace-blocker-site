import { exchangeDesktopCode } from '$lib/server/desktop-auth';
import { readBoundedJson } from '$lib/server/bounded-json';
const headers = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' };
export async function POST({ request }: { request: Request }) {
	// Native-only, not a browser CORS endpoint.
	if (request.headers.has('origin'))
		return new Response('Invalid origin', { status: 403, headers });
	const body = await readBoundedJson(request);
	if (body instanceof Response) return body;
	if (
		typeof body.code !== 'string' ||
		typeof body.verifier !== 'string' ||
		typeof body.port !== 'number'
	)
		return new Response('Invalid request', { status: 400, headers });
	try {
		const apiKey = await exchangeDesktopCode(body.code, body.verifier, body.port);
		if (!apiKey) return new Response('Invalid or expired grant', { status: 400, headers });
		return Response.json({ apiKey }, { headers });
	} catch {
		return new Response('Exchange failed', { status: 500, headers });
	}
}
