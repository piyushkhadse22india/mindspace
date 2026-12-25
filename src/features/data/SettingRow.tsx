import { createContext, useContext, useEffect, useId, useState, type ReactNode } from 'react';
import { Chevron } from '../../components/Chevron';

const Working = createContext<(working: boolean) => void>(() => undefined);

/** Keeps the row open while something in it is running, so its result is always seen. */
export function useKeepRowOpen(working: boolean): void {
  const setWorking = useContext(Working);
  useEffect(() => {
    setWorking(working);
    return () => {
      setWorking(false);
    };
  }, [setWorking, working]);
}

interface Props {
  title: string;
  /** Where it stands now, readable without opening it ("Off", "Automatic"). */
  state?: string | undefined;
  danger?: boolean;
  /** What opens in place. A function gets `close`, which also returns focus to the row. */
  children: ReactNode | ((close: () => void) => ReactNode);
}

/**
 * One setting as a 56 px row that opens in place (UI upgrade, U10). Several can be open at once, so
 * opening one never moves another. A closed row's content is not in the page at all: no hidden
 * passcode fields for a browser to fill in, and anything half typed is forgotten.
 */
export function SettingRow({ title, state, danger = false, children }: Props) {
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const id = useId();
  const close = () => {
    document.getElementById(`${id}-row`)?.focus();
    setOpen(false);
  };

  return (
    <div className="setting">
      <h3>
        <button
          id={`${id}-row`}
          type="button"
          className={danger ? 'setting-toggle danger' : 'setting-toggle'}
          aria-expanded={open}
          aria-controls={open ? `${id}-panel` : undefined}
          aria-disabled={working || undefined}
          onClick={() => {
            if (!working) setOpen(!open);
          }}
        >
          <span id={`${id}-title`} className="setting-title">
            {title}
          </span>{' '}
          {state && <span className="setting-state">{state}</span>}
          <Chevron />
        </button>
      </h3>
      {open && (
        <div
          id={`${id}-panel`}
          className="setting-panel"
          role="group"
          aria-labelledby={`${id}-title`}
        >
          <Working value={setWorking}>
            {typeof children === 'function' ? children(close) : children}
          </Working>
        </div>
      )}
    </div>
  );
}
