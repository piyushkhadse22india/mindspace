import { useId, type CSSProperties } from 'react';
import { tap } from '../lib/haptics';

interface Option<T extends string> {
  value: T;
  label: string;
  /** A row of its own, for a choice with a longer label that comes first. */
  wide?: boolean;
}

interface Props<T extends string> {
  legend: string;
  options: readonly Option<T>[];
  value: T | null;
  onChange: (value: T) => void;
  /** Tiles per row. Defaults: up to 3 in one row; 4 as 2 × 2; more in rows of 3. */
  columns?: number;
}

export function defaultColumns(count: number): number {
  if (count <= 3) return Math.max(1, count);
  if (count === 4) return 2;
  return 3;
}

/** The tiles that share rows: a wide one has its own. */
const sharing = (options: readonly { wide?: boolean }[]) => options.filter((o) => !o.wide).length;

/**
 * A question answered with one tap: a native radio group drawn as chunky Direction D tiles.
 * Native radios keep keyboard and screen-reader behaviour exactly as before.
 */
export function ChoiceGroup<T extends string>({
  legend,
  options,
  value,
  onChange,
  columns,
}: Props<T>) {
  const name = useId();
  const style = {
    '--choice-columns': columns ?? defaultColumns(sharing(options)),
  } as CSSProperties;
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      <div className="choice-options" style={style}>
        {options.map((o) => (
          <label key={o.value} className={o.wide ? 'pill wide' : 'pill'}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => {
                tap();
                onChange(o.value);
              }}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
