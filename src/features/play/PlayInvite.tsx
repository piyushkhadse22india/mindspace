/** Offered once the companion has been touched, in the place of a line of words (R28). */
export function PlayInvite({ onPlay }: { onPlay: () => void }) {
  return (
    <button type="button" className="btn link play-invite" onClick={onPlay}>
      Play with me for a bit
    </button>
  );
}
