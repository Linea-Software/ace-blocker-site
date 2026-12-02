CREATE TYPE "public"."architecture" AS ENUM('x64', 'arm64');--> statement-breakpoint
CREATE TYPE "public"."os" AS ENUM('windows', 'linux', 'macos');--> statement-breakpoint
CREATE TABLE "backups" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"data" text NOT NULL,
	"salt" text NOT NULL,
	"nonce" text NOT NULL,
	"version" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "backups_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "device_links" (
	"device_code_hash" text PRIMARY KEY NOT NULL,
	"user_code_hash" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"approved_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_polled_at" timestamp with time zone,
	"consumed_at" timestamp with time zone,
	CONSTRAINT "device_links_user_code_hash_unique" UNIQUE("user_code_hash")
);
--> statement-breakpoint
CREATE TABLE "diagnostic_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"schema_version" integer NOT NULL,
	"app_version" varchar(32) NOT NULL,
	"platform" varchar(7) NOT NULL,
	"arch" varchar(7) NOT NULL,
	"connection" varchar(12) NOT NULL,
	"last_check" varchar(17) NOT NULL,
	"checked_at" timestamp with time zone,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dodo_webhook_events" (
	"id" text PRIMARY KEY NOT NULL,
	"event_key" text NOT NULL,
	"type" text NOT NULL,
	"subscription_id" text,
	"event_timestamp" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "dodo_webhook_events_event_key_unique" UNIQUE("event_key")
);
--> statement-breakpoint
CREATE TABLE "pro_status" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"cached_at" timestamp,
	"expiration" timestamp,
	CONSTRAINT "pro_status_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "site_visits" (
	"id" text PRIMARY KEY NOT NULL,
	"path" text NOT NULL,
	"referrer" text,
	"timestamp" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "apikey" (
	"id" text PRIMARY KEY NOT NULL,
	"config_id" text DEFAULT 'default' NOT NULL,
	"name" text,
	"start" text,
	"reference_id" text NOT NULL,
	"prefix" text,
	"key" text NOT NULL,
	"refill_interval" integer,
	"refill_amount" integer,
	"last_refill_at" timestamp,
	"enabled" boolean DEFAULT true,
	"rate_limit_enabled" boolean DEFAULT true,
	"rate_limit_time_window" integer DEFAULT 86400000,
	"rate_limit_max" integer DEFAULT 10,
	"request_count" integer DEFAULT 0,
	"remaining" integer,
	"last_request" timestamp,
	"expires_at" timestamp,
	"created_at" timestamp NOT NULL,
	"updated_at" timestamp NOT NULL,
	"permissions" text,
	"metadata" text
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	"impersonated_by" text,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "two_factor" (
	"id" text PRIMARY KEY NOT NULL,
	"secret" text NOT NULL,
	"backup_codes" text NOT NULL,
	"user_id" text NOT NULL,
	"verified" boolean DEFAULT true,
	"failed_verification_count" integer DEFAULT 0,
	"locked_until" timestamp
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"role" text,
	"banned" boolean DEFAULT false,
	"ban_reason" text,
	"ban_expires" timestamp,
	"two_factor_enabled" boolean DEFAULT false,
	"dodo_customer_id" text,
	"locale" text DEFAULT 'en',
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ace_blocker_installer" (
	"id" text PRIMARY KEY NOT NULL,
	"file_name" text NOT NULL,
	"version" text NOT NULL,
	"os" "os" NOT NULL,
	"architecture" "architecture" NOT NULL,
	"download_url" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"sha256" text NOT NULL,
	"artifact_validated_at" timestamp with time zone,
	"source_repository" text,
	"source_commit" text,
	"source_run_id" text,
	"source_run_url" text,
	"engine_commit" text,
	"app_commit" text,
	"size" integer NOT NULL,
	"can_be_downloaded" boolean DEFAULT true NOT NULL,
	"download_count" integer DEFAULT 0 NOT NULL,
	"update_channel" text,
	"update_state" text DEFAULT 'legacy' NOT NULL,
	"signed_envelope" text,
	"manifest_key_id" text,
	"staging_key" text,
	"published_at" timestamp with time zone,
	CONSTRAINT "desktop_release_signature_required" CHECK ("ace_blocker_installer"."update_state" = 'legacy' OR
		("ace_blocker_installer"."update_channel" = 'stable' AND "ace_blocker_installer"."signed_envelope" IS NOT NULL AND
		"ace_blocker_installer"."manifest_key_id" IS NOT NULL AND "ace_blocker_installer"."staging_key" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "desktop_release_audit" (
	"id" text PRIMARY KEY NOT NULL,
	"installer_id" text NOT NULL,
	"actor" text NOT NULL,
	"action" text NOT NULL,
	"result" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "resistance_mode_scripts" (
	"id" text PRIMARY KEY NOT NULL,
	"file_name" text NOT NULL,
	"version" text NOT NULL,
	"download_url" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"sha256" text NOT NULL,
	"size" integer NOT NULL,
	"can_be_downloaded" boolean DEFAULT true NOT NULL,
	"download_count" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_pack" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"file_name" text NOT NULL,
	"requires_pro_subscription" boolean DEFAULT true NOT NULL,
	"download_url" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"sha256" text NOT NULL,
	"size" integer NOT NULL,
	"can_be_downloaded" boolean DEFAULT true NOT NULL,
	"download_count" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "backups" ADD CONSTRAINT "backups_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_links" ADD CONSTRAINT "device_links_approved_user_id_user_id_fk" FOREIGN KEY ("approved_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pro_status" ADD CONSTRAINT "pro_status_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "two_factor" ADD CONSTRAINT "two_factor_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "backups_userId_idx" ON "backups" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "device_links_expiry_idx" ON "device_links" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "diagnostic_reports_received_at_idx" ON "diagnostic_reports" USING btree ("received_at");--> statement-breakpoint
CREATE INDEX "dodo_webhook_events_subscription_idx" ON "dodo_webhook_events" USING btree ("subscription_id");--> statement-breakpoint
CREATE INDEX "dodo_webhook_events_event_timestamp_idx" ON "dodo_webhook_events" USING btree ("event_timestamp");--> statement-breakpoint
CREATE INDEX "site_visits_timestamp_idx" ON "site_visits" USING btree ("timestamp");--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "apikey_configId_idx" ON "apikey" USING btree ("config_id");--> statement-breakpoint
CREATE INDEX "apikey_referenceId_idx" ON "apikey" USING btree ("reference_id");--> statement-breakpoint
CREATE INDEX "apikey_key_idx" ON "apikey" USING btree ("key");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "twoFactor_secret_idx" ON "two_factor" USING btree ("secret");--> statement-breakpoint
CREATE INDEX "twoFactor_userId_idx" ON "two_factor" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE UNIQUE INDEX "desktop_release_target_version_unique" ON "ace_blocker_installer" USING btree ("version","os","architecture","update_channel") WHERE "ace_blocker_installer"."update_state" <> 'legacy';--> statement-breakpoint
CREATE UNIQUE INDEX "desktop_release_single_publisher_unique" ON "ace_blocker_installer" USING btree ("os","architecture","update_channel") WHERE "ace_blocker_installer"."update_state" = 'publishing';--> statement-breakpoint
CREATE INDEX "desktop_release_feed_idx" ON "ace_blocker_installer" USING btree ("update_state","os","architecture","update_channel");