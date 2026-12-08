-- Only ephemeral login attempts are removed; account API keys are unchanged.
CREATE TABLE "desktop_auth_grants" (
 "code_hash" text PRIMARY KEY NOT NULL,
 "challenge" text NOT NULL UNIQUE,
 "port" integer NOT NULL,
 "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
 "expires_at" timestamp with time zone NOT NULL,
 "consumed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "desktop_auth_expiry_idx" ON "desktop_auth_grants" ("expires_at");
--> statement-breakpoint
DROP TABLE "device_links";
