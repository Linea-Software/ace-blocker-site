// Public authorization request parameters only. The PKCE verifier is native-only.
export const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export function parseDesktopAuth(params: URLSearchParams) {
	if (
		params.size !== 3 ||
		['state', 'challenge', 'port'].some((k) => params.getAll(k).length !== 1)
	)
		return null;
	const state = params.get('state') ?? '';
	const challenge = params.get('challenge') ?? '';
	const portText = params.get('port') ?? '';
	const port = Number(portText);
	if (
		!TOKEN.test(state) ||
		!TOKEN.test(challenge) ||
		!/^[1-9][0-9]{0,4}$/.test(portText) ||
		port < 1024 ||
		port > 65535
	)
		return null;
	return { state, challenge, port };
}
export function desktopCallback(port: number) {
	return 'http://127.0.0.1:' + port + '/auth/callback';
}
