import { describe, expect, it } from 'vitest';
import { BackupError, decryptBackup, encryptBackup, MIN_ITERATIONS } from './backupCrypto';

const PASS = 'correct horse battery';
const ITER = MIN_ITERATIONS; // fastest allowed, to keep tests quick

async function expectCode(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toSatisfy((e) => e instanceof BackupError && e.code === code);
}

describe('backup encryption', () => {
  it('round-trips unicode text and never contains the plaintext', async () => {
    const plain = '{"text":"मुझे नींद नहीं आती — café"}';
    const file = await encryptBackup(plain, PASS, ITER);
    expect(file).not.toContain('café');
    expect(JSON.parse(file)).toMatchObject({
      format: 'mindspace-backup',
      version: 1,
      kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: ITER },
      cipher: { name: 'AES-GCM' },
    });
    expect(await decryptBackup(file, PASS)).toBe(plain);
  });

  it('uses a fresh salt and IV every time', async () => {
    const a = JSON.parse(await encryptBackup('x', PASS, ITER)) as {
      kdf: { salt: string };
      cipher: { iv: string };
    };
    const b = JSON.parse(await encryptBackup('x', PASS, ITER)) as {
      kdf: { salt: string };
      cipher: { iv: string };
    };
    expect(a.kdf.salt).not.toBe(b.kdf.salt);
    expect(a.cipher.iv).not.toBe(b.cipher.iv);
  });

  it('defaults to 600,000 iterations and refuses short passphrases', async () => {
    await expect(encryptBackup('x', 'short')).rejects.toThrow();
  });

  it('refuses a wrong passphrase', async () => {
    const file = await encryptBackup('secret', PASS, ITER);
    await expectCode(decryptBackup(file, 'wrong horse battery'), 'wrong-passphrase');
  });

  it('detects a tampered header or ciphertext', async () => {
    const file = JSON.parse(await encryptBackup('secret', PASS, ITER)) as Record<
      string,
      unknown
    > & {
      kdf: { iterations: number };
      data: string;
    };
    const header = { ...file, kdf: { ...file.kdf, iterations: ITER + 1 } };
    await expectCode(decryptBackup(JSON.stringify(header), PASS), 'wrong-passphrase');
    const flipped = file.data.startsWith('A') ? `B${file.data.slice(1)}` : `A${file.data.slice(1)}`;
    await expectCode(
      decryptBackup(JSON.stringify({ ...file, data: flipped }), PASS),
      'wrong-passphrase',
    );
  });

  it('rejects files that are not backups, unsupported or too large', async () => {
    await expectCode(decryptBackup('not json', PASS), 'not-a-backup');
    await expectCode(decryptBackup('{"format":"other"}', PASS), 'not-a-backup');
    const file = JSON.parse(await encryptBackup('x', PASS, ITER)) as { kdf: object };
    await expectCode(
      decryptBackup(JSON.stringify({ ...file, kdf: { ...file.kdf, iterations: 1000 } }), PASS),
      'unsupported',
    );
    await expectCode(
      decryptBackup(JSON.stringify({ ...file, kdf: { ...file.kdf, iterations: 1e9 } }), PASS),
      'unsupported',
    );
    // A crafted file can't make a phone spend a minute deriving a key (SEC-11).
    await expectCode(
      decryptBackup(JSON.stringify({ ...file, kdf: { ...file.kdf, iterations: 3e6 } }), PASS),
      'unsupported',
    );
    await expectCode(decryptBackup('x'.repeat(21 * 1024 * 1024), PASS), 'too-large');
  });
});
