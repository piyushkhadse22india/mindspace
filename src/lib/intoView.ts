/** Scrolls only as far as needed; the page's scroll margins keep it clear of the docked buttons. */
export function intoView(el: Element | null): void {
  // jsdom has no scrollIntoView; every browser does.
  if (el && 'scrollIntoView' in el) el.scrollIntoView({ block: 'nearest' });
}
