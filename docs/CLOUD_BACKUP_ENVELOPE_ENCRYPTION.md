# Cloud backup envelope encryption

The Pro-only backup API accepts and returns the complete EngineBackup JSON over
authenticated HTTPS. The website can decrypt backups: this is encryption at
rest, not end-to-end encryption. The desktop has no backup key or password.
Local JSON import/export and lock enforcement remain unchanged.

## Storage protocol (envelope-v1)

Each upload creates a fresh UUIDv7 backup ID, random 32-byte data encryption key
(DEK), and two independently random 12-byte AES-256-GCM nonces. The encrypted
JSON and encrypted DEK each include a 16-byte authentication tag appended to
the ciphertext; these and their nonces are stored in canonical base64.
PostgreSQL also stores user ID, backup ID, format version and keyVersion=1.
Both GCM operations authenticate an unambiguous JSON array containing format,
purpose (data or dek), account ID, backup ID and (for wrapping) KEK version.
A mismatched account, ID, version, tag or malformed envelope fails closed.
The upsert changes ID and ciphertext atomically; one backup per account.
The maximum serialized JSON payload is 2 MiB. Responses are no-store.
Never log backup payloads, DEKs or KEKs. Account data export decrypts the
owner's backup without requiring Pro.

## Key handling and recovery

Production accepts only the systemd credential `backup-kek` under
`CREDENTIALS_DIRECTORY`. The file contains 64 lowercase hex characters and
a newline (32 random bytes). See ace-infra for installation, root-only
storage, deployment and recovery copy. Development can set
`ACE_BACKUP_KEK_FILE` to an independent local file (same format, mode 0600,
outside the checkout); do not use production material. To initialize a new local development key explicitly, use:

```bash
install -d -m 700 ~/.config/ace-blocker
(umask 077; set -o noclobber; openssl rand -hex 32 > ~/.config/ace-blocker/backup-kek.key)
```

Set the absolute file path in the local ignored .env; never regenerate a key needed for existing backups. Missing/invalid keys
fail closed. Preserve the same key across updates. No automated rotation is
implemented: a future rotation requires rewrapping DEKs and retaining old
keys for database archive recovery.

## Rollout

The historical baseline remains unchanged to preserve migration history.
Migration 0001 adds wrapped-DEK columns and removes the old KDF column only
if the backup table is empty, under an exclusive lock. Old client-encrypted
backups cannot be converted without the original secret. If any exist, stop
and arrange explicit recovery/export with the owners before proceeding.
Do not reset or delete the database. Old desktop clients cannot upload or
restore against the new API. Coordinate deployment and desktop updates.
Historical DB dumps may contain old formats; their retention is independent.
The GPG-encrypted off-site database backup procedure remains unchanged.

## Verification

Run the site TypeScript check and backups endpoint tests. Verify ciphertext
and wrapped keys are unique, wrong/missing keys and tampering fail closed,
and restore works for the owner and not another account. Test migrations on
an isolated PostgreSQL database, and run a real two-device Pro backup restore
after coordinating the release. Test disaster recovery with an independent
KEK copy. Never print real backup content or keys in a test.
