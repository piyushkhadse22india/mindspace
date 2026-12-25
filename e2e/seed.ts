import type { Page } from '@playwright/test';
import type { Thought } from '../src/data/db';

export interface SeedEntry {
  createdAt: Date;
  thoughts: readonly (Partial<Thought> & { text: string })[];
  text?: string;
  lighter?: boolean | null;
}

/** Local time in December 2026, the month every browser test lives in. */
export const at = (day: number, hour = 10, minute = 0) => new Date(2026, 11, day, hour, minute);

/**
 * Puts finished entries straight into the browser's storage, so a test about History or the week
 * doesn't sort a dozen thoughts by hand first. The app must have been opened once (app lock off).
 */
export async function seed(
  page: Page,
  entries: readonly SeedEntry[],
  settings: Readonly<Record<string, unknown>> = {},
): Promise<void> {
  const rows = entries.map(({ createdAt, thoughts, text, lighter }) => ({
    dump: {
      text: text ?? thoughts.map((t) => t.text).join('\n'),
      source: 'typed',
      status: thoughts.length > 0 ? 'sorted' : 'unsorted',
      createdAt: createdAt.getTime(),
      lighter: lighter ?? null,
    },
    thoughts: thoughts.map((t, position) => ({
      position,
      influence: null,
      timing: null,
      intensity: null,
      outcome: null,
      tookSuggestion: null,
      step: null,
      stepDone: null,
      plannedFor: null,
      feeling: null,
      breathed: null,
      respondedAt: createdAt.getTime(),
      createdAt: createdAt.getTime(),
      updatedAt: createdAt.getTime(),
      ...t,
    })),
  }));
  await page.evaluate(
    ({ rows, settings }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('mindspace');
        open.onerror = () => {
          reject(new Error('no storage'));
        };
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(['dumps', 'thoughts', 'settings'], 'readwrite');
          for (const { dump, thoughts } of rows) {
            const added = tx.objectStore('dumps').add(dump);
            added.onsuccess = () => {
              for (const t of thoughts) {
                tx.objectStore('thoughts').add({ ...t, dumpId: added.result });
              }
            };
          }
          for (const [key, value] of Object.entries(settings)) {
            tx.objectStore('settings').put({ key, value });
          }
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            reject(new Error('not saved'));
          };
        };
      }),
    { rows, settings },
  );
}

/** Opens the app for the first time, past the welcome. */
export async function begin(page: Page, now = at(16, 12)): Promise<void> {
  await page.clock.setFixedTime(now);
  await page.goto('./');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('textbox').waitFor();
}
