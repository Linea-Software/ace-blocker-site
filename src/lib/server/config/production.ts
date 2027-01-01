import { z } from 'zod';
import { isProduction } from '../../env.ts';

const httpsUrl = z
	.string()
	.url()
	.refine((value) => new URL(value).protocol === 'https:', 'must use https:// in production');

const postgresUrl = z
	.string()
	.url()
	.refine(
		(value) => ['postgres:', 'postgresql:'].includes(new URL(value).protocol),
		'must use a postgres:// or postgresql:// URL'
	);

const betterAuthSecret = z
	.string()
	.min(32, 'must be at least 32 characters')
	.refine(
		(value) => !/^(change-me|changeme|secret|development|test)/i.test(value),
		'must not use a placeholder/default value'
	);

const r2AccountId = z
	.string()
	.regex(/^[A-Za-z0-9_-]{1,64}$/, 'must be a valid Cloudflare account ID');

const r2BucketName = z
	.string()
	.regex(/^[A-Za-z0-9_-]{1,80}$/, 'must be a valid Cloudflare R2 bucket name');

const r2PublicBaseUrl = z
	.string()
	.min(1)
	.refine((value) => !/^http:\/\//i.test(value.trim()), 'must not use insecure http://');

/** Production-only requirements. Tooling should use the permissive env schema instead. */
export const productionEnvSchema = z.object({
	NODE_ENV: z.literal('production'),
	DATABASE_URL: postgresUrl,
	BETTER_AUTH_SECRET: betterAuthSecret,
	BETTER_AUTH_URL: httpsUrl,
	ORIGIN: httpsUrl,
	PUBLIC_BETTER_AUTH_URL: httpsUrl,
	DODO_PAYMENTS_API_KEY: z.string().min(1),
	DODO_PAYMENTS_WEBHOOK_SECRET: z.string().min(1),
	ACE_ENTITLEMENT_SIGNING_KEY_BASE64: z.string().min(40),
	ACE_ENTITLEMENT_PUBLIC_KEY_BASE64: z.string().min(40),
	RESEND_API_KEY: z.string().min(1),
	R2_ACCOUNT_ID: r2AccountId,
	R2_ACCESS_KEY_ID: z.string().min(1),
	R2_SECRET_ACCESS_KEY: z.string().min(1),
	R2_BUCKET_NAME: r2BucketName,
	R2_PUBLIC_BASE_URL: r2PublicBaseUrl,
	// Optional private R2 staging bucket for signed desktop MSI releases.
	R2_STAGING_BUCKET_NAME: r2BucketName.optional(),
	R2_STAGING_ACCESS_KEY_ID: z.string().min(1).optional(),
	R2_STAGING_SECRET_ACCESS_KEY: z.string().min(1).optional(),
	// Optional rollout gate: when absent, the CI release-ingest endpoint returns 503.
	ACE_RELEASE_INGEST_TOKEN: z.string().min(32).optional()
});

export type ProductionEnvironment = z.infer<typeof productionEnvSchema>;

export function validateProductionEnvironment(
	environment: NodeJS.ProcessEnv = process.env
): ProductionEnvironment {
	return productionEnvSchema.parse(environment);
}

/**
 * A built production server must never silently run with development security
 * behavior because NODE_ENV was omitted or mistyped.
 */
export function assertProductionEnvironment(environment: NodeJS.ProcessEnv = process.env): void {
	if (!isProduction(environment)) {
		throw new Error('Production runtime requires NODE_ENV=production');
	}
	validateProductionEnvironment(environment);
}
