import type { auth } from '$lib/server/auth';

type AuthResult = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;

/** Server-side page load contract, independent of SvelteKit. */
export type RouteLoadContext = {
    url: URL;
    request: Request;
    locals: {
        user: AuthResult['user'] | null;
        session: AuthResult['session'] | null;
    };
    params: Record<string, string>;
};

export type RouteLoader = (context: RouteLoadContext) => Promise<unknown>;

/** Controlled HTTP responses raised by page loaders. */
export class RouteRedirect extends Error {
    constructor(readonly status: 301 | 302 | 303 | 307 | 308, readonly location: string | URL) {
        super('Route redirect');
        this.name = 'RouteRedirect';
    }
}

export class RouteHttpError extends Error {
    constructor(readonly status: number, message: string) {
        super(message);
        this.name = 'RouteHttpError';
    }
}

export function redirect(status: 301 | 302 | 303 | 307 | 308, location: string | URL): never {
    throw new RouteRedirect(status, location);
}

export function error(status: number, message: string): never {
    throw new RouteHttpError(status, message);
}
