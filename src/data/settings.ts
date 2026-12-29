import { isCompanionName, validateCompanionName } from '../domain/companion';
import { isWears, type Wears } from '../domain/companionPlay';
import { isNightSetting, type NightSetting } from '../domain/night';
import { isWorryTime, movedToWorryTime } from '../domain/worryTime';
import { db, type MindspaceDB } from './db';

/**
 * Record of the person's informed consent to browser speech recognition.
 * Bump VOICE_NOTICE_VERSION whenever the notice text changes, so people see the new one.
 */
export const VOICE_NOTICE_VERSION = 1;

interface VoiceConsent {
  version: number;
  acceptedAt: number;
}

function isVoiceConsent(value: unknown): value is VoiceConsent {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as VoiceConsent).version === 'number' &&
    typeof (value as VoiceConsent).acceptedAt === 'number'
  );
}

export async function hasVoiceConsent(database: MindspaceDB = db): Promise<boolean> {
  const row = await database.settings.get('voiceConsent');
  return isVoiceConsent(row?.value) && row.value.version >= VOICE_NOTICE_VERSION;
}

export async function recordVoiceConsent(
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<void> {
  const value: VoiceConsent = { version: VOICE_NOTICE_VERSION, acceptedAt: now() };
  await database.settings.put({ key: 'voiceConsent', value });
}

export async function getNightSetting(database: MindspaceDB = db): Promise<NightSetting> {
  const row = await database.settings.get('nightMode');
  return isNightSetting(row?.value) ? row.value : 'auto';
}

export async function setNightSetting(
  setting: NightSetting,
  database: MindspaceDB = db,
): Promise<void> {
  await database.settings.put({ key: 'nightMode', value: setting });
}

/* ---------- Name your companion (roadmap F5) ---------- */

const COMPANION_NAME_KEY = 'companionName';

/** The companion's name, or null when it has none (or the stored value isn't a valid name). */
export async function getCompanionName(database: MindspaceDB = db): Promise<string | null> {
  const row = await database.settings.get(COMPANION_NAME_KEY);
  return isCompanionName(row?.value) ? row.value : null;
}

/** Saves a valid name (tidied) and returns it; throws on an invalid one. */
export async function setCompanionName(raw: string, database: MindspaceDB = db): Promise<string> {
  const result = validateCompanionName(raw);
  if (!result.ok) throw new Error(`Invalid companion name: ${result.reason}`);
  await database.settings.put({ key: COMPANION_NAME_KEY, value: result.name });
  return result.name;
}

export async function clearCompanionName(database: MindspaceDB = db): Promise<void> {
  await database.settings.delete(COMPANION_NAME_KEY);
}

/* ---------- Worry time (PRD R26) ---------- */

const WORRY_TIME_KEY = 'worryTime';

/** The set time in minutes after midnight, or null when there is none (or it isn't a valid one). */
export async function getWorryTime(database: MindspaceDB = db): Promise<number | null> {
  const row = await database.settings.get(WORRY_TIME_KEY);
  return isWorryTime(row?.value) ? row.value : null;
}

/**
 * Sets the time. What was left for worry time moves along, so a change (or switching it off and on
 * again) never strands a thought at an hour that isn't worry time any more. Plans the person set for
 * an hour themselves stay where they put them. Returns whether anything moved.
 */
export async function setWorryTime(
  minutes: number,
  database: MindspaceDB = db,
  now: () => number = Date.now,
): Promise<boolean> {
  if (!isWorryTime(minutes)) throw new Error('Invalid worry time');
  return database.transaction('rw', database.settings, database.thoughts, async () => {
    await database.settings.put({ key: WORRY_TIME_KEY, value: minutes });
    const t = now();
    let moved = false;
    await database.thoughts
      .where('plannedFor')
      .above(t)
      .filter((row) => row.forWorryTime === true && row.outcome === 'plan' && row.checkIn == null)
      .modify((row) => {
        const to = movedToWorryTime(row.plannedFor ?? 0, minutes, new Date(t));
        if (to === null) return;
        row.plannedFor = to;
        row.updatedAt = t;
        moved = true;
      });
    return moved;
  });
}

/** Plans already made for it stay as they are: plans at a time. */
export async function clearWorryTime(database: MindspaceDB = db): Promise<void> {
  await database.settings.delete(WORRY_TIME_KEY);
}

/* ---------- Touch the companion (R22, ADR 0014) ---------- */

const COMPANION_TOUCH_KEY = 'companionTouch';

/** Whether the companion answers to touch. On unless the person switched it off. */
export async function getCompanionTouch(database: MindspaceDB = db): Promise<boolean> {
  return (await database.settings.get(COMPANION_TOUCH_KEY))?.value !== false;
}

export async function setCompanionTouch(on: boolean, database: MindspaceDB = db): Promise<void> {
  await database.settings.put({ key: COMPANION_TOUCH_KEY, value: on });
}

/* ---------- What the companion wears (R28, ADR 0016) ---------- */

const COMPANION_WEARS_KEY = 'companionWears';

export async function getCompanionWears(database: MindspaceDB = db): Promise<Wears> {
  const value = (await database.settings.get(COMPANION_WEARS_KEY))?.value;
  return isWears(value) ? value : 'none';
}

export async function setCompanionWears(wears: Wears, database: MindspaceDB = db): Promise<void> {
  await database.settings.put({ key: COMPANION_WEARS_KEY, value: wears });
}
