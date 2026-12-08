import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const BACKUP_FORMAT = 'envelope-v1';
export const MAX_BACKUP_BYTES = 2 * 1024 * 1024;
type Identity = { id: string; userId: string };
type Envelope = Identity & {
	data: string;
	nonce: string;
	encryptedDek: string;
	dekNonce: string;
	keyVersion: number;
	version: string;
};

function loadKek(): Buffer {
	const dir = process.env.CREDENTIALS_DIRECTORY;
	const path = dir
		? join(dir, 'backup-kek')
		: process.env.NODE_ENV !== 'production'
			? process.env.ACE_BACKUP_KEK_FILE
			: undefined;
	if (!path) throw new Error('Backup credential unavailable');
	const hex = readFileSync(path);
	try {
		if (hex.length !== 65 || !/^[0-9a-f]{64}\n$/.test(hex.toString('utf8')))
			throw new Error('Invalid backup credential');
		return Buffer.from(hex.subarray(0, 64).toString('utf8'), 'hex');
	} finally {
		hex.fill(0);
	}
}

function aad(identity: Identity, purpose: string, keyVersion?: number): Buffer {
	return Buffer.from(
		JSON.stringify([BACKUP_FORMAT, purpose, identity.userId, identity.id, keyVersion ?? null])
	);
}

function seal(key: Buffer, plaintext: Buffer, context: Buffer) {
	const nonce = randomBytes(12);
	const cipher = createCipheriv('aes-256-gcm', key, nonce, { authTagLength: 16 });
	cipher.setAAD(context);
	return {
		data: Buffer.concat([
			cipher.update(plaintext),
			cipher.final(),
			cipher.getAuthTag()
		]).toString('base64'),
		nonce: nonce.toString('base64')
	};
}

function decode(value: string, max: number): Buffer {
	if (value.length > Math.ceil(max / 3) * 4) throw new Error('Invalid backup ciphertext');
	const bytes = Buffer.from(value, 'base64');
	if (bytes.length > max || bytes.toString('base64') !== value)
		throw new Error('Invalid backup ciphertext');
	return bytes;
}

function open(key: Buffer, data: string, nonce: string, context: Buffer, max: number): Buffer {
	const bytes = decode(data, max);
	const iv = decode(nonce, 12);
	if (iv.length !== 12 || bytes.length < 16) throw new Error('Invalid backup ciphertext');
	const decipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
	decipher.setAAD(context);
	decipher.setAuthTag(bytes.subarray(-16));
	return Buffer.concat([decipher.update(bytes.subarray(0, -16)), decipher.final()]);
}

export function encryptUserBackup(identity: Identity, value: unknown): Envelope {
	const kek = loadKek();
	const dek = randomBytes(32);
	let plaintext: Buffer | undefined;
	try {
		plaintext = Buffer.from(JSON.stringify(value));
		if (plaintext.length > MAX_BACKUP_BYTES) throw new Error('Backup too large');
		const encrypted = seal(dek, plaintext, aad(identity, 'data'));
		const wrapped = seal(kek, dek, aad(identity, 'dek', 1));
		return {
			...identity,
			...encrypted,
			encryptedDek: wrapped.data,
			dekNonce: wrapped.nonce,
			keyVersion: 1,
			version: BACKUP_FORMAT
		};
	} finally {
		kek.fill(0);
		dek.fill(0);
		plaintext?.fill(0);
	}
}

export function decryptUserBackup(row: Envelope, userId: string): unknown {
	if (row.userId !== userId || row.version !== BACKUP_FORMAT || row.keyVersion !== 1)
		throw new Error('Unsupported or mismatched backup');
	const kek = loadKek();
	let dek: Buffer | undefined;
	let plaintext: Buffer | undefined;
	try {
		dek = open(kek, row.encryptedDek, row.dekNonce, aad(row, 'dek', row.keyVersion), 48);
		if (dek.length !== 32) throw new Error('Invalid backup key');
		plaintext = open(dek, row.data, row.nonce, aad(row, 'data'), MAX_BACKUP_BYTES + 16);
		return JSON.parse(plaintext.toString('utf8'));
	} finally {
		kek.fill(0);
		dek?.fill(0);
		plaintext?.fill(0);
	}
}
