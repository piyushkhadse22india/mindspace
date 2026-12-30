/** After this, the app starts with or without its styles: nothing may keep it away for good. */
export const STYLES_WAIT_MS = 15_000;

/**
 * Runs `start` once the app's styles are here. They stand after the start-up message, so that it can
 * be drawn without them (src/pwa/boot.ts), and not every browser then makes a script wait for them:
 * Safari's would show the app bare. While they hang, that message stays, with somebody to call. Once
 * they have failed, the app starts without them: it works, Help now included. Stylesheets that aren't
 * the app's own, which an extension may add, are never waited for.
 */
export function whenStyled(start: () => void): void {
  const ours = new URL(import.meta.env.BASE_URL, location.origin).href;
  const waiting = [
    ...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]:not([data-failed])'),
  ].filter((link) => link.sheet === null && !link.disabled && link.href.startsWith(ours));
  if (waiting.length === 0) {
    start();
    return;
  }
  const settled = waiting.map(
    (link) =>
      new Promise((resolve) => {
        link.addEventListener('load', resolve);
        link.addEventListener('error', resolve);
      }),
  );
  const longEnough = new Promise((resolve) => setTimeout(resolve, STYLES_WAIT_MS));
  void Promise.race([Promise.all(settled), longEnough]).then(start);
}
