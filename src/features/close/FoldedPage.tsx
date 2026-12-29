/**
 * The page they wrote on, folded, with the companion on top like a paperweight (PRD R32). Only a
 * picture: the words around it say what is true, that everything is saved here.
 */
export function FoldedPage() {
  return (
    <svg className="closed-page" viewBox="0 0 220 56" aria-hidden="true" focusable="false">
      <path className="page-under" d="M22 14h176l18 38H4z" />
      <g className="page-lines" fill="none" strokeWidth="2.5" strokeLinecap="round">
        <path d="M20 43h58M96 43h36" />
      </g>
      <path className="page-flap" d="M22 14h176l9 19H13z" />
      <path className="page-fold" d="M13 33h194" fill="none" strokeWidth="2" />
    </svg>
  );
}
