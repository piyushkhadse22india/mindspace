/** Points down on a closed row and up on an open one (CSS turns it by the button's aria-expanded). */
export function Chevron() {
  return (
    <svg
      className="chevron"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3 5.5l5 5 5-5" />
    </svg>
  );
}
