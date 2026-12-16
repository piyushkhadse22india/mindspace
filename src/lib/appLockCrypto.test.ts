import { describe, expect, it } from 'vitest';
import {
  createAppLock,
  isAppLockRecord,
  isSealed,
  MIN_LOCK_ITERATIONS,
  openAppLock,
  openText,
  rewrapAppLock,
  sealText,
  SealedValueError,
  WrongPasscodeError,
} from './appLockCrypto';

const ITER = MIN_LOCK_ITERATIONS;

describe('app lock key hierarchy', () => {
  it('creates a record that opens with the passcode and gives a non-extractable key', async () => {
    const { record, key } = await createAppLock('correct horse', ITER);
    expect(isAppLockRecord(record)).toBe(true);
    expect(key.extractable).toBe(false);
    const reopened = await openAppLock(record, 'correct horse');
    expect(reopened.extractable).toBe(false);
    const sealed = await sealText(key, 'dumps.text', 'hello');
    expect(await openText(reopened, 'dumps.text', sealed)).toBe('hello');
  });

  it('refuses a wrong passcode and a tampered record', async () => {
    const { record } = await createAppLock('correct horse', ITER);
    await expect(openAppLock(record, 'wrong horse')).rejects.toBeInstanceOf(WrongPasscodeError);
    const key = record.wrap.key;
    const tampered = {
      ...record,
      wrap: { ...record.wrap, key: (key.startsWith('A') ? 'B' : 'A') + key.slice(1) },
    };
    await expect(openAppLock(tampered, 'correct horse')).rejects.toBeInstanceOf(WrongPasscodeError);
  });

  it('re-wraps the same data key under a new passcode and salt', async () => {
    const { record, key } = await createAppLock('old passcode', ITER);
    const sealed = await sealText(key, 'thoughts.text', 'kept');
    const next = await rewrapAppLock(record, 'old passcode', 'new passcode');
    expect(next.kdf.salt).not.toBe(record.kdf.salt);
    await expect(openAppLock(next, 'old passcode')).rejects.toBeInstanceOf(WrongPasscodeError);
    expect(await openText(await openAppLock(next, 'new passcode'), 'thoughts.text', sealed)).toBe(
      'kept',
    );
    await expect(rewrapAppLock(record, 'wrong', 'new passcode')).rejects.toBeInstanceOf(
      WrongPasscodeError,
    );
  });

  it('refuses short passcodes and invalid records', async () => {
    await expect(createAppLock('12345', ITER)).rejects.toThrow();
    expect(isAppLockRecord({ version: 1 })).toBe(false);
    const { record } = await createAppLock('long enough', ITER);
    expect(isAppLockRecord({ ...record, kdf: { ...record.kdf, iterations: 1000 } })).toBe(false);
  });
});

describe('field sealing', () => {
  it('uses a fresh IV, hides the text and round-trips unicode', async () => {
    const { key } = await createAppLock('passcode!', ITER);
    const a = await sealText(key, 'dumps.text', 'नींद नहीं आती');
    const b = await sealText(key, 'dumps.text', 'नींद नहीं आती');
    expect(a).not.toBe(b);
    expect(isSealed(a)).toBe(true);
    expect(a).not.toContain('नींद');
    expect(await openText(key, 'dumps.text', a)).toBe('नींद नहीं आती');
  });

  it('binds the field name, and detects tampering and malformed values', async () => {
    const { key } = await createAppLock('passcode!', ITER);
    const sealed = await sealText(key, 'dumps.text', 'secret');
    await expect(openText(key, 'thoughts.text', sealed)).rejects.toBeInstanceOf(SealedValueError);
    const flipped = sealed.slice(0, -2) + (sealed.endsWith('A=') ? 'B=' : 'A=');
    await expect(openText(key, 'dumps.text', flipped)).rejects.toBeInstanceOf(SealedValueError);
    await expect(openText(key, 'dumps.text', 'enc1:onlyone')).rejects.toBeInstanceOf(
      SealedValueError,
    );
    await expect(openText(key, 'dumps.text', 'plain')).rejects.toBeInstanceOf(SealedValueError);
  });
});
