/**
 * App lock key hierarchy (ADR 0009), using only the browser's Web Crypto API.
 *
 *   passcode ──PBKDF2-HMAC-SHA-256 (600k, random salt)──▶ key-encryption key (KEK)
 *   KEK ──AES-GCM wrap──▶ data-encryption key (DEK, random AES-256-GCM)
 *   DEK ──AES-GCM, fresh IV, field name as additional data──▶ each private text field
 *
 * Only the salt and the wrapped DEK are stored. The unwrapped DEK is non-extractable and lives
 * in memory only while Mindspace is unlocked.
 */
export const LOCK_ITERATIONS = 600_000;
export const MIN_LOCK_ITERATIONS = 100_000;
export const MAX_LOCK_ITERATIONS = 10_000_000;
export const MIN_PASSCODE_LENGTH = 6;

/** Prefix that marks an encrypted field value: `enc1:<iv base64>:<ciphertext base64>`. */
export const SEALED_PREFIX = 'enc1:';

export interface AppLockRecord {
  version: 1;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string };
  wrap: { name: 'AES-GCM'; iv: string; key: string };
}

export class WrongPasscodeError extends Error {
  constructor() {
    super('Wrong passcode');
    this.name = 'WrongPasscodeError';
  }
}

export class SealedValueError extends Error {
  constructor(message = 'Encrypted value could not be opened') {
    super(message);
    this.name = 'SealedValueError';
  }
}

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(text)) throw new SealedValueError('Not base64');
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

const WRAP_CONTEXT = new TextEncoder().encode('mindspace-app-lock-v1');

async function deriveKek(passcode: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passcode.normalize('NFC')),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey'],
  );
}

async function wrapDek(
  dek: CryptoKey,
  passcode: string,
  iterations: number,
): Promise<{ record: AppLockRecord; kek: CryptoKey }> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const kek = await deriveKek(passcode, salt, iterations);
  const wrapped = await crypto.subtle.wrapKey('raw', dek, kek, {
    name: 'AES-GCM',
    iv,
    additionalData: WRAP_CONTEXT,
  });
  const record: AppLockRecord = {
    version: 1,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations, salt: toBase64(salt) },
    wrap: { name: 'AES-GCM', iv: toBase64(iv), key: toBase64(new Uint8Array(wrapped)) },
  };
  return { record, kek };
}

async function unwrapWithKek(
  record: AppLockRecord,
  kek: CryptoKey,
  extractable: boolean,
): Promise<CryptoKey> {
  try {
    return await crypto.subtle.unwrapKey(
      'raw',
      fromBase64(record.wrap.key),
      kek,
      { name: 'AES-GCM', iv: fromBase64(record.wrap.iv), additionalData: WRAP_CONTEXT },
      { name: 'AES-GCM', length: 256 },
      extractable,
      ['encrypt', 'decrypt'],
    );
  } catch {
    // AES-GCM authentication fails for a wrong passcode and for a tampered record alike.
    throw new WrongPasscodeError();
  }
}

async function unwrapDek(
  record: AppLockRecord,
  passcode: string,
  extractable: boolean,
): Promise<CryptoKey> {
  const kek = await deriveKek(passcode, fromBase64(record.kdf.salt), record.kdf.iterations);
  return unwrapWithKek(record, kek, extractable);
}

export function isAppLockRecord(value: unknown): value is AppLockRecord {
  // Every field is unknown until checked.
  const r = value as {
    version?: unknown;
    kdf?: { name?: unknown; hash?: unknown; iterations?: unknown; salt?: unknown };
    wrap?: { name?: unknown; iv?: unknown; key?: unknown };
  } | null;
  return (
    typeof r === 'object' &&
    r !== null &&
    r.version === 1 &&
    r.kdf?.name === 'PBKDF2' &&
    r.kdf.hash === 'SHA-256' &&
    typeof r.kdf.iterations === 'number' &&
    Number.isInteger(r.kdf.iterations) &&
    r.kdf.iterations >= MIN_LOCK_ITERATIONS &&
    r.kdf.iterations <= MAX_LOCK_ITERATIONS &&
    typeof r.kdf.salt === 'string' &&
    r.wrap?.name === 'AES-GCM' &&
    typeof r.wrap.iv === 'string' &&
    typeof r.wrap.key === 'string'
  );
}

/** Creates a new random DEK protected by the passcode. Returns the stored record and the in-memory key. */
export async function createAppLock(
  passcode: string,
  iterations: number = LOCK_ITERATIONS,
): Promise<{ record: AppLockRecord; key: CryptoKey }> {
  if (passcode.length < MIN_PASSCODE_LENGTH) throw new Error('Passcode too short');
  const extractable = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
    'decrypt',
  ]);
  const { record, kek } = await wrapDek(extractable, passcode, iterations);
  // Keep only a non-extractable copy in memory; the extractable one goes out of scope here.
  const key = await unwrapWithKek(record, kek, false);
  return { record, key };
}

/** Unlocks: returns the non-extractable DEK, or throws WrongPasscodeError. */
export async function openAppLock(record: AppLockRecord, passcode: string): Promise<CryptoKey> {
  return unwrapDek(record, passcode, false);
}

/** Re-wraps the same DEK under a new passcode (and a new salt). Data is not re-encrypted. */
export async function rewrapAppLock(
  record: AppLockRecord,
  oldPasscode: string,
  newPasscode: string,
  iterations: number = record.kdf.iterations,
): Promise<AppLockRecord> {
  if (newPasscode.length < MIN_PASSCODE_LENGTH) throw new Error('Passcode too short');
  const dek = await unwrapDek(record, oldPasscode, true);
  return (await wrapDek(dek, newPasscode, iterations)).record;
}

export function isSealed(value: string): boolean {
  return value.startsWith(SEALED_PREFIX);
}

/** The exact shape `sealText` produces: a 12-byte IV and at least a 16-byte GCM tag. */
const SEALED_FORMAT = /^enc1:[A-Za-z0-9+/]{16}:[A-Za-z0-9+/]{22,}={0,2}$/;

/**
 * Stricter than `isSealed`: true only for the exact format of a sealed value. Used by the write
 * guard, where text a person typed (even text starting with `enc1:`) must never look sealed.
 */
export function looksSealed(value: string): boolean {
  return SEALED_FORMAT.test(value);
}

/** Encrypts one field value. `field` is bound as additional data, so values can't be swapped between fields. */
export async function sealText(key: CryptoKey, field: string, plaintext: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(field) },
    key,
    new TextEncoder().encode(plaintext),
  );
  return `${SEALED_PREFIX}${toBase64(iv)}:${toBase64(new Uint8Array(ciphertext))}`;
}

export async function openText(key: CryptoKey, field: string, sealed: string): Promise<string> {
  if (!isSealed(sealed)) throw new SealedValueError('Not an encrypted value');
  const [ivText, dataText, extra] = sealed.slice(SEALED_PREFIX.length).split(':');
  if (ivText === undefined || dataText === undefined || extra !== undefined) {
    throw new SealedValueError();
  }
  const iv = fromBase64(ivText);
  if (iv.length !== 12) throw new SealedValueError();
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(field) },
      key,
      fromBase64(dataText),
    );
    return new TextDecoder().decode(plain);
  } catch {
    throw new SealedValueError();
  }
}
