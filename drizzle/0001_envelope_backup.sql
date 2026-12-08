-- Legacy password-encrypted backups cannot be decrypted server-side.
LOCK TABLE "backups" IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "backups") THEN
    RAISE EXCEPTION 'Existing user backups require explicit recovery before envelope migration';
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "backups" DROP COLUMN "salt",
  ADD COLUMN "encrypted_dek" text NOT NULL,
  ADD COLUMN "dek_nonce" text NOT NULL,
  ADD COLUMN "key_version" integer NOT NULL;
