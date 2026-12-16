import { isNightSetting, type NightSetting } from '../domain/night';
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
