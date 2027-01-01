import { z } from 'zod';

/**
 * Tooling-safe schema for environment variables the app may read. Required
 * production and development startup checks live in their server/config modules
 * so tests, migrations, generators, and setup scripts remain importable.
 */
export const envSchema = z.object({
	NODE_ENV: z.enum(['development', 'test', 'production']).optional(),
	DATABASE_URL: z.string().min(1).optional(),
	BETTER_AUTH_URL: z.string().min(1).optional(),
	ORIGIN: z.string().min(1).optional(),
	BETTER_AUTH_SECRET: z.string().min(1).optional(),
	DODO_PAYMENTS_API_KEY: z.string().min(1).optional(),
	DODO_PAYMENTS_WEBHOOK_SECRET: z.string().min(1).optional(),
	RESEND_API_KEY: z.string().min(1).optional(),
	R2_ACCOUNT_ID: z.string().min(1).optional(),
	R2_ACCESS_KEY_ID: z.string().min(1).optional(),
	R2_SECRET_ACCESS_KEY: z.string().min(1).optional(),
	R2_BUCKET_NAME: z.string().min(1).optional(),
	R2_PUBLIC_BASE_URL: z.string().min(1).optional(),
	R2_STAGING_BUCKET_NAME: z.string().min(1).optional(),
	R2_STAGING_ACCESS_KEY_ID: z.string().min(1).optional(),
	R2_STAGING_SECRET_ACCESS_KEY: z.string().min(1).optional(),
	PUBLIC_BETTER_AUTH_URL: z.string().min(1).optional()
});

/**
 * `NODE_ENV` is the single production-mode signal shared by the application,
 * Podman database, and VPS deployment tooling.
 */
export function isProduction(environment: NodeJS.ProcessEnv = process.env): boolean {
	return environment.NODE_ENV === 'production';
}

/** Convenience inverse of {@link isProduction}. */
export function isDev(environment: NodeJS.ProcessEnv = process.env): boolean {
	return !isProduction(environment);
}
