import { useLayoutEffect, useRef, useState } from 'react';

/**
 * One thought in the person's own words. A long one is trimmed so what is asked about it stays on
 * screen, and opens in full with "Show all". Screen readers always get every word.
 */
export function ThoughtCard({ text }: { text: string }) {
  const words = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [trimmed, setTrimmed] = useState(false);

  // Whether it needs trimming depends on the width, the font and the text size, so it is measured.
  useLayoutEffect(() => {
    const el = words.current;
    if (!el || open) return;
    const measure = () => {
      // Against its height when open: an engine may drop the lines it trims altogether, and then
      // the trimmed text has nothing left to scroll to.
      const shown = el.clientHeight;
      el.classList.add('open');
      const whole = el.clientHeight;
      el.classList.remove('open');
      setTrimmed(whole > shown + 1);
    };
    measure();
    if (!('ResizeObserver' in window)) return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [text, open]);

  return (
    <div className="thought">
      <div className="thought-words">
        <blockquote>
          <p ref={words} className={open ? 'thought-text open' : 'thought-text'}>
            {text}
          </p>
        </blockquote>
        {trimmed && (
          <button
            type="button"
            className="btn link thought-more"
            aria-expanded={open}
            onClick={() => {
              setOpen(!open);
            }}
          >
            <span>{open ? 'Show less' : 'Show all'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
