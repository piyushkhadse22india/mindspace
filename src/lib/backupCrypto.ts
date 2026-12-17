/**
 * Passphrase encryption for backup files (ADR 0008): PBKDF2-HMAC-SHA-256 → AES-256-GCM,
 * using only the browser's Web Crypto API. The header is authenticated as additional data.
 */
export const BACKUP_FORMAT = 'mindspace-backup';
export const BACKUP_VERSION = 1;
export const DEFAULT_ITERATIONS = 600_000;
export const MIN_ITERATIONS = 100_000;
/**
 * Mindspace writes 600,000. The cap stops a crafted file from making a phone spend a minute on
 * key derivation (SEC-11) while leaving room to raise the default later.
 */
export const MAX_ITERATIONS = 2_000_000;
export const MIN_PASSPHRASE_LENGTH = 10;
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

export type BackupErrorCode = 'not-a-backup' | 'unsupported' | 'wrong-passphrase' | 'too-large';

export class BackupError extends Error {
  constructor(readonly code: BackupErrorCode) {
    super(`Backup error: ${code}`);
    this.name = 'BackupError';
  }
}

interface BackupHeader {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string };
  cipher: { name: 'AES-GCM'; iv: string };
}

interface BackupFile extends BackupHeader {
  data: string;
}

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(text)) throw new BackupError('not-a-backup');
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** The authenticated header: any change to these fields makes decryption fail. */
function additionalData(h: BackupHeader): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(
    JSON.stringify([
      h.format,
      h.version,
      h.kdf.name,
      h.kdf.hash,
      h.kdf.iterations,
      h.kdf.salt,
      h.cipher.name,
      h.cipher.iv,
    ]),
  );
}

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase.normalize('NFC')),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptBackup(
  plaintext: string,
  passphrase: string,
  iterations: number = DEFAULT_ITERATIONS,
): Promise<string> {
  if (passphrase.length < MIN_PASSPHRASE_LENGTH) throw new Error('Passphrase too short');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const header: BackupHeader = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations, salt: toBase64(salt) },
    cipher: { name: 'AES-GCM', iv: toBase64(iv) },
  };
  const key = await deriveKey(passphrase, salt, iterations);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: additionalData(header) },
    key,
    new TextEncoder().encode(plaintext),
  );
  const file: BackupFile = { ...header, data: toBase64(new Uint8Array(ciphertext)) };
  return JSON.stringify(file);
}

function parseHeader(text: string): BackupFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new BackupError('not-a-backup');
  }
  // Every field is unknown until checked.
  const f = parsed as {
    format?: unknown;
    version?: unknown;
    kdf?: { name?: unknown; hash?: unknown; iterations?: unknown; salt?: unknown };
    cipher?: { name?: unknown; iv?: unknown };
    data?: unknown;
  } | null;
  if (typeof f !== 'object' || f === null || f.format !== BACKUP_FORMAT) {
    throw new BackupError('not-a-backup');
  }
  if (
    f.version !== BACKUP_VERSION ||
    f.kdf?.name !== 'PBKDF2' ||
    f.kdf.hash !== 'SHA-256' ||
    f.cipher?.name !== 'AES-GCM' ||
    typeof f.kdf.iterations !== 'number' ||
    !Number.isInteger(f.kdf.iterations) ||
    f.kdf.iterations < MIN_ITERATIONS ||
    f.kdf.iterations > MAX_ITERATIONS
  ) {
    throw new BackupError('unsupported');
  }
  if (
    typeof f.kdf.salt !== 'string' ||
    typeof f.cipher.iv !== 'string' ||
    typeof f.data !== 'string'
  ) {
    throw new BackupError('not-a-backup');
  }
  return f as unknown as BackupFile;
}

/** Checked before reading a picked file, so a huge file is never loaded into memory (SEC-11). */
export function checkBackupFileSize(bytes: number): void {
  if (bytes > MAX_BACKUP_BYTES) throw new BackupError('too-large');
}

export async function decryptBackup(text: string, passphrase: string): Promise<string> {
  // UTF-8 never takes fewer bytes than UTF-16 code units, so this bound needs no re-encoding.
  // (A real backup is plain ASCII; anything else fails the format checks below.)
  checkBackupFileSize(text.length);
  const file = parseHeader(text);
  const salt = fromBase64(file.kdf.salt);
  const iv = fromBase64(file.cipher.iv);
  if (salt.length !== 16 || iv.length !== 12) throw new BackupError('not-a-backup');
  const key = await deriveKey(passphrase, salt, file.kdf.iterations);
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: additionalData(file) },
      key,
      fromBase64(file.data),
    );
    return new TextDecoder().decode(plain);
  } catch {
    // AES-GCM can't tell a wrong passphrase from tampering; both mean "this passphrase doesn't open it".
    throw new BackupError('wrong-passphrase');
  }
}
