import { isSafetyPlan, type SafetyPlan } from '../domain/safetyPlan';
import { db, type MindspaceDB } from './db';

/**
 * The safety plan lives in the settings table, which the app lock leaves unencrypted, so the
 * plan can be read on the Help now screen without unlocking (hazard H-21).
 */
const KEY = 'safetyPlan';

export async function getSafetyPlan(database: MindspaceDB = db): Promise<SafetyPlan | null> {
  const row = await database.settings.get(KEY);
  return isSafetyPlan(row?.value) ? row.value : null;
}

export async function saveSafetyPlan(plan: SafetyPlan, database: MindspaceDB = db): Promise<void> {
  if (!isSafetyPlan(plan)) throw new Error('Invalid safety plan');
  await database.settings.put({ key: KEY, value: plan });
}

export async function removeSafetyPlan(database: MindspaceDB = db): Promise<void> {
  await database.settings.delete(KEY);
}
