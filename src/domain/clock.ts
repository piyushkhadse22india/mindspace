/** "6:00 pm", the way the device writes times, and never split over two lines. */
export function formatClock(time: Date, locale?: string): string {
  return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' })
    .format(time)
    .replace(/ /g, '\u00a0');
}
