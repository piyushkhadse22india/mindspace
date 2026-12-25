/** History's days: "Today", "Yesterday", then the date. All local time. */
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "Today", "Yesterday", "Monday 14 December", or "Tuesday 30 December 2025" in another year. */
export function dayLabel(time: number, now: Date, locale?: string): string {
  const when = new Date(time);
  // Rounded, because a day is 23 or 25 hours long when the clocks change.
  const days = Math.round((startOfDay(now) - startOfDay(when)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(when.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  }).format(when);
}

export interface Day<T> {
  label: string;
  items: T[];
}

/** Groups items into days, keeping their order: newest first in, newest day first out. */
export function groupByDay<T>(
  items: readonly T[],
  timeOf: (item: T) => number,
  now: Date,
  locale?: string,
): Day<T>[] {
  const days: Day<T>[] = [];
  for (const item of items) {
    const label = dayLabel(timeOf(item), now, locale);
    const last = days.at(-1);
    if (last?.label === label) last.items.push(item);
    else days.push({ label, items: [item] });
  }
  return days;
}
