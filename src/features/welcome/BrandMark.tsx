interface Props {
  className?: string;
}

/**
 * The Mindspace mark: four calm points, one for each way out (Act, Plan, Soothe, Release),
 * on a deep ink tile. Decorative: always hidden from assistive technology.
 * Fixed brand colours, not theme tokens, so the mark looks the same everywhere.
 */
export function BrandMark({ className }: Props) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="18" fill="#1c1f33" />
      <circle cx="23" cy="23" r="7.5" fill="#f3b05f" />
      <circle cx="41" cy="23" r="7.5" fill="#8496ff" />
      <circle cx="23" cy="41" r="7.5" fill="#4fc3b5" />
      <circle cx="41" cy="41" r="7.5" fill="#b9a7ff" />
    </svg>
  );
}
