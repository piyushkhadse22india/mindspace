/** Night mode (spec M4): dim, capture-only between 22:00 and 06:00 local time. */
export type NightSetting = 'auto' | 'off';

export const NIGHT_STARTS_HOUR = 22;
export const NIGHT_ENDS_HOUR = 6;

export function isNightSetting(value: unknown): value is NightSetting {
  return value === 'auto' || value === 'off';
}

export function isNight(now: Date, setting: NightSetting): boolean {
  if (setting === 'off') return false;
  const h = now.getHours();
  return h >= NIGHT_STARTS_HOUR || h < NIGHT_ENDS_HOUR;
}
