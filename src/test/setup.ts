import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
import { resetLockState } from '../data/appLock';
import { db } from '../data/db';

// Slow or busy machines (CI with coverage) can take over a second for a flow of IndexedDB writes.
configure({ asyncUtilTimeout: 3000 });

beforeEach(async () => {
  resetLockState('unknown');
  await db.delete();
  await db.open();
  // Tests start past the first-run welcome; its own tests clear this flag.
  await db.settings.put({ key: 'welcomed', value: true });
});

afterEach(() => {
  cleanup();
  window.location.hash = '';
  sessionStorage.clear();
});
