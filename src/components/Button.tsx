import type { ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'primary' | 'accent' | 'quiet' | 'link';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary: light on night (the main action). accent: amber. quiet: raised night. link: text. */
  variant?: ButtonVariant;
  size?: 'md' | 'small';
}

/**
 * The Direction D button: chunky, with a ledge the press sinks into. Wraps the shared `.btn`
 * classes, so screens that still use `className="btn primary"` look identical.
 */
export function Button({ variant = 'quiet', size = 'md', className, type, ...rest }: Props) {
  const classes = [
    'btn',
    variant === 'quiet' ? '' : variant,
    size === 'small' ? 'small' : '',
    className ?? '',
  ];
  return <button type={type ?? 'button'} className={classes.filter(Boolean).join(' ')} {...rest} />;
}
