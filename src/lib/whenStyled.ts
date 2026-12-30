/**
 * Runs `start` once the page has its styles. They stand after the start-up message, so that it can be
 * drawn without them (src/pwa/boot.ts), and not every browser then makes a script wait for them:
 * Safari's would show the app bare. While they hang, that message stays, with somebody to call. Once
 * they have failed, the app starts without them: it works, Help now included.
 */
export function whenStyled(start: () => void): void {
  const waiting = [
    ...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]:not([data-failed])'),
  ].filter((link) => link.sheet === null);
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
  void Promise.all(settled).then(start);
}
