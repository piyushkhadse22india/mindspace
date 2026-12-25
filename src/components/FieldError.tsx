interface Props {
  /** Referenced by the field's aria-describedby while there is an error. */
  id: string;
  /** The error, or null when the field is fine. */
  message: string | null;
  /** Changes with each try, so the same error twice in a row is announced again. */
  attempt?: number;
}

/**
 * A field's error line. The live region is always on the page, so a screen reader announces
 * the error when it appears (WCAG 3.3.1 and 4.1.3); empty, it takes no space.
 */
export function FieldError({ id, message, attempt = 0 }: Props) {
  return (
    <p id={id} className="error live-slot" aria-live="polite">
      {message && <span key={attempt}>{message}</span>}
    </p>
  );
}

/** Props for the field an error belongs to: invalid and described by it only while it shows. */
export function describedByError(id: string, message: string | null) {
  return message ? { 'aria-invalid': true as const, 'aria-describedby': id } : {};
}
