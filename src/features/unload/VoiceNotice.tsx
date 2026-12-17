interface Props {
  onAccept: () => void;
  onDecline: () => void;
}

/** Informed-consent notice shown before the first use of browser speech recognition. */
export function VoiceNotice({ onAccept, onDecline }: Props) {
  return (
    <section className="notice" aria-labelledby="voice-notice-title">
      <h2 id="voice-notice-title" tabIndex={-1}>
        Before you speak
      </h2>
      <p>
        Your browser turns your voice into text using its own online speech service (Google in
        Chrome, Apple in Safari). Mindspace never receives your audio, and the text is saved only on
        this device.
      </p>
      <p>You can always type instead, or use your keyboard&rsquo;s microphone.</p>
      <div className="row">
        <button type="button" className="btn primary" onClick={onAccept}>
          Use voice
        </button>
        <button type="button" className="btn" onClick={onDecline}>
          I&rsquo;ll type
        </button>
      </div>
    </section>
  );
}
