# Native desktop browser authorization

## UX

From Desktop → Settings → License → Connect account, the unprivileged Tauri
process opens the system browser. Existing browser sessions need only one
explicit approval. Otherwise Better Auth handles sign-in and 2FA first.
The desktop imports the credential and refreshes the account and entitlement.
No manual code, password in Tauri, custom protocol launch, or network polling
is needed. The desktop attempts to regain focus; the OS may decline.

## Protocol

This is a product-specific authorization-code handoff using the loopback and
S256 PKCE techniques described in RFC 8252 and RFC 7636, not a general OAuth/OIDC
provider. The site continues to use its existing Better Auth session.

1. Bind a temporary TCP listener to 127.0.0.1:0 before opening the browser.
   Generate independent 32-byte random state and PKCE verifier. Keep the
   verifier in native memory; send only S256 challenge, state and actual port
   to the fixed site's /connect URL. Debug uses localhost:5173, release HTTPS.
2. The browser validates those three parameters; no arbitrary redirect URI
   is accepted. Sign-in preserves only validated same-site return paths.
   Display the signed-in account and require an explicit approval click.
3. POST /api/desktop-auth/authorize requires an email-verified cookie
   session, exact same-origin Origin and no API-key/Bearer credentials.
   Generate a random 256-bit authorization code, store its SHA-256 hash,
   PKCE challenge, exact port, owner and two-minute expiry. Unique challenge
   rejects repeated approval. No API key is minted here.
4. The browser navigates only to http://127.0.0.1:<port>/auth/callback
   with the short-lived code and state. No API key or verifier in any URL.
5. The native listener accepts one matching GET with exact Host, path,
   state and code; rejects malformed requests with bounded headers and
   read timeout. Drop the listener before redemption. Cancellation, failure
   or ten-minute timeout also drops it. Never add engine endpoints here.
6. POST /api/desktop-auth/exchange is native-only. Atomically claim the
   unconsumed, unexpired grant matching the code hash, S256 verifier and
   exact port, then issue one Better Auth API key. A wrong verifier cannot
   consume a grant; uncertain issuance is terminal. Do not retry issuance.
7. Only native Rust imports the key via capability-protected remoc setApiKey.
   The browser receives a static success/failure response only after import;
   the WebView receives only a completion status. Free account connection
   is independent of Pro entitlement.

## Security / deployment

- No local HTTP engine control endpoint. Do not bind LAN interfaces, follow
  exchange redirects, expose credentials to JavaScript, or log request bodies.
- Serve authorization responses no-store and no-referrer. Deploy the
  ace-infra sensitive proxy installer for endpoint-specific request limits,
  rate limits, no caching or disk buffering, and disabled endpoint access logs.
- Migration 0002 retires only ephemeral device_links rows and creates
  desktop_auth_grants. Existing account credentials and users are untouched.
  Old manual code clients need the new app build; the separate legacy
  aceblocker:// manual handoff remains transitional for older installers.
- Deploy site and proxy before publishing the matching desktop release.
  Verify login, 2FA, already-signed-in approval, cancellation, timeout,
  Free/Pro, account disconnect, and Windows/Linux actual system browsers.
  Disconnect uses the existing local logout contract, not remote key revocation.
- A leaked callback code cannot be redeemed without its native verifier.
  A malicious local process, compromised browser/OS or server is outside
  the protection promised by this flow.

## Tests

Run the desktop Rust desktop_auth tests, desktop unit tests/typecheck,
site desktop-auth and auth-return unit tests and connect browser fixtures,
plus the device-link Playwright suite on a configured isolated test site.
Verify the migration on a disposable PostgreSQL instance and Nginx config
before deploying.
