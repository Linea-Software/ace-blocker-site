import { app } from '$lib/server/api/app';
import { createDeviceLink, pollDeviceLink, approveDeviceLink } from '$lib/server/device-link';
import { auth } from '$lib/server/auth';
import { getInstallerURL } from '$lib/server/cdn';
import { incrementInstallerDownloadCount } from '$lib/server/cache';
import { createLogger } from '$lib/server/logger';
import { isPublicDownloadEnabled } from '$lib/public-download-platforms';
import { alternateUrls, INDEXABLE_PATHS, localizedPath, localesForPath, SITE_URL } from '$lib/seo';

/**
 * Public HTTP endpoints keep their existing paths and wire contracts.
 * This dispatcher receives the original Request, including its untouched
 * multipart body, before the SSR page renderer or router can consume it.
 */
const log = createLogger('http-routes');

const privateHeaders = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' };
const forbiddenOrigin = () => Response.json({ message: 'Cross-origin link denied' }, { status: 403 });
const error = (status: number, message: string) => Response.json({ message }, { status });

async function readSmallJson(request: Request, limit = 1024): Promise<unknown> {
    const declaredLength = Number(request.headers.get('content-length') || 0);
    if (declaredLength > limit) return null;
    const raw = await request.text();
    if (raw.length > limit) return null;
    try {
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

async function deviceLink(request: Request, operation: string): Promise<Response> {
    if (request.method !== 'POST') return error(405, 'Method not allowed');
    const url = new URL(request.url);
    const origin = request.headers.get('origin');
    if (operation === 'approve') {
        if (origin !== url.origin) return forbiddenOrigin();
    } else if (origin && origin !== url.origin) {
        return forbiddenOrigin();
    }

    if (operation === 'start') {
        const challenge = await createDeviceLink();
        return Response.json(
            { ...challenge, verificationUri: `${url.origin}/connect` },
            { headers: privateHeaders }
        );
    }

    if (Number(request.headers.get('content-length') || 0) > 1024) {
        return error(413, 'Request too large');
    }
    const body = await readSmallJson(request);
    if (body === null) return error(400, 'Invalid request');

    if (operation === 'poll') {
        const deviceCode = (body as { deviceCode?: unknown }).deviceCode;
        if (typeof deviceCode !== 'string') return error(400, 'Invalid challenge');
        const result = await pollDeviceLink(deviceCode);
        if (result.state === 'pending') return Response.json(result, { status: 202, headers: privateHeaders });
        if (result.state === 'slow_down') return Response.json(result, {
            status: 429,
            headers: { ...privateHeaders, 'retry-after': String(result.retryAfter) }
        });
        if (result.state === 'expired' || result.state === 'consumed') return Response.json(result, {
            status: 410, headers: privateHeaders
        });
        return Response.json(result, { headers: privateHeaders });
    }

    if (operation === 'approve') {
        const session = await auth.api.getSession({ headers: request.headers });
        if (!session?.user || !session.user.emailVerified) return error(401, 'Verified sign-in required');
        const code = (body as { code?: unknown }).code;
        if (typeof code !== 'string') return error(400, 'Invalid code');
        if (!(await approveDeviceLink(code, session.user.id))) return error(400, 'Invalid, expired or used code');
        return Response.json({ approved: true }, { headers: { 'cache-control': 'no-store' } });
    }

    return error(404, 'Unknown device-link operation');
}

type DownloadTarget = { os: 'windows' | 'linux' | 'macos'; architecture: 'x64' | 'arm64' };
const downloadTargets: Record<string, DownloadTarget[]> = {
    windows_x64: [{ os: 'windows', architecture: 'x64' }],
    windows_arm64: [{ os: 'windows', architecture: 'arm64' }],
    linux_x64: [{ os: 'linux', architecture: 'x64' }],
    linux_arm64: [{ os: 'linux', architecture: 'arm64' }],
    macos_universal: [{ os: 'macos', architecture: 'x64' }, { os: 'macos', architecture: 'arm64' }]
};

async function redirectDownload(arch: string): Promise<Response> {
    const targets = downloadTargets[arch];
    if (!targets) return error(400, `Unsupported architecture: ${arch}`);
    if (targets.every((target) => !isPublicDownloadEnabled(target.os))) {
        return error(404, `No installer available for ${arch}`);
    }
    for (const target of targets) {
        const result = getInstallerURL(target.os, target.architecture);
        if (result.isErr()) continue;
        const { url, version } = result._unsafeUnwrap();
        await incrementInstallerDownloadCount(target.os, target.architecture);
        log.info({ arch, os: target.os, architecture: target.architecture, version, url: url.toString() },
            'Redirecting installer download to CDN');
        return Response.redirect(url, 302);
    }
    return error(404, `No installer available yet for ${arch}`);
}

function sitemap(): Response {
    const urls = INDEXABLE_PATHS.flatMap((pathname) =>
        localesForPath(pathname).map((locale) => `  <url>
    <loc>${SITE_URL}${localizedPath(pathname, locale)}</loc>
${alternateUrls(pathname).map((alternate) =>
    `    <xhtml:link rel="alternate" hreflang="${alternate.locale}" href="${alternate.url}" />`
).join('\n')}
    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_URL}${pathname}" />
  </url>`)
    ).join('\n');

    return new Response(
        `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>`,
        { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } }
    );
}

/** Return null for page routes and other requests owned by the Solid renderer. */
export async function handleHttpRoute(request: Request): Promise<Response | null> {
    const { pathname } = new URL(request.url);

    // Hand the raw Request to Elysia. In particular do not parse multipart first.
    if (pathname.startsWith('/api/') && !pathname.startsWith('/api/device-link/')) {
        return app.handle(request);
    }

    if (pathname.startsWith('/api/device-link/')) {
        return deviceLink(request, pathname.slice('/api/device-link/'.length));
    }

    if (pathname === '/sitemap.xml') {
        return request.method === 'GET' || request.method === 'HEAD'
            ? sitemap()
            : error(405, 'Method not allowed');
    }

    const match = /^\/download\/([^/]+)\/?$/.exec(pathname);
    if (match) {
        return request.method === 'GET' || request.method === 'HEAD'
            ? redirectDownload(match[1])
            : error(405, 'Method not allowed');
    }

    return null;
}
