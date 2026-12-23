import { getRequestEvent, redirect, respond } from '@solidjs/web';
import { basePath } from '$lib/seo';
import { RouteHttpError, RouteRedirect, type RouteLoadContext } from '$lib/server/route-load';

/**
 * The only bridge from Solid pages to the website's existing server-side
 * queries. Every branch runs on the server only (the client receives a Solid
 * server-function reference, never a database handle).
 *
 * Authorization is checked here too: callers may invoke this function via
 * the /_server endpoint without navigating through protected page middleware.
 */
export async function loadPageData(pathname: string, search = '') {
    'use server';

    const event = getRequestEvent();
    if (!event) throw new Error('Missing Solid server request context');
    const route = basePath(pathname);
    const user = event.locals.user as RouteLoadContext['locals']['user'];
    const session = event.locals.session as RouteLoadContext['locals']['session'];

    if (route === '/admin' || route.startsWith('/admin/')) {
        if (!user || user.role !== 'admin') throw redirect('/');
    }
    if (route === '/account' || route.startsWith('/account/') ||
        route === '/checkout' || route.startsWith('/checkout/')) {
        if (!user || !session) throw redirect('/signin');
    }

    // Use a known internal route, not arbitrary caller input. This constrains
    // dynamic imports and prevents access to other private server modules.
    let loader: ((context: RouteLoadContext) => Promise<unknown>) | undefined;
    switch (route) {
        case '/':
            loader = (await import('./routes/+page.server')).load;
            break;
        case '/account':
            loader = (await import('./routes/account/+page.server')).load;
            break;
        case '/admin/dashboard':
            loader = (await import('./routes/admin/dashboard/+page.server')).load;
            break;
        case '/admin/users':
            loader = (await import('./routes/admin/users/+page.server')).load;
            break;
        case '/admin/releases/installers':
            loader = (await import('./routes/admin/releases/installers/+page.server')).load;
            break;
        case '/admin/releases/resistance':
            loader = (await import('./routes/admin/releases/resistance/+page.server')).load;
            break;
        case '/admin/releases/site-packs':
            loader = (await import('./routes/admin/releases/site-packs/+page.server')).load;
            break;
        case '/checkout':
            loader = (await import('./routes/checkout/+page.server')).load;
            break;
        case '/checkout/completed':
            loader = (await import('./routes/checkout/completed/+page.server')).load;
            break;
        case '/get-pro':
            loader = (await import('./routes/get-pro/+page.server')).load;
            break;
        case '/download':
            loader = (await import('./routes/download/+page.server')).load;
            break;
        default:
            return null;
    }

    const url = new URL(event.request.url);
    url.pathname = pathname;
    url.search = search.startsWith('?') ? search : (search ? '?' + search : '');
    const context: RouteLoadContext = {
        request: event.request,
        url,
        locals: { user, session },
        params: {}
    };

    try {
        const result = await loader(context);
        // The former root +layout.server.ts supplied Pro status to every page.
        // Keep that contract in this shared server entry, not in client code.
        const { isUserPro } = await import('$lib/server/pro');
        const isPro = user ? await isUserPro(user.id) : false;
        return { ...(result && typeof result === 'object' ? result : {}), isPro };
    } catch (cause) {
        if (cause instanceof RouteRedirect) {
            throw redirect(new URL(cause.location, url).pathname);
        }
        if (cause instanceof RouteHttpError) {
            throw respond({ message: cause.message }, { status: cause.status });
        }
        throw cause;
    }
}
