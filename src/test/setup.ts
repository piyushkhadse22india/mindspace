import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
import { db } from '../data/db';

beforeEach(async () => {
  await db.delete();
  await db.open();
  // Tests start past the first-run welcome; its own tests clear this flag.
  await db.settings.put({ key: 'welcomed', value: true });
});

afterEach(() => {
  cleanup();
  window.location.hash = '';
});
