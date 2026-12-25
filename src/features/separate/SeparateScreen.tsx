import { useEffect, useRef, useState } from 'react';
import { Companion } from '../../components/Companion';
import { SpeechBubble } from '../../components/SpeechBubble';
import '../../styles/flow.css';
import { clearSeparateDraft, loadSeparateDraft, saveSeparateDraft } from '../../data/drafts';
import { getDump, getThoughts, saveThoughts } from '../../data/thoughts';
import { joinThoughts, MAX_THOUGHTS, splitAt, splitIntoThoughts } from '../../domain/split';
import { needsSafetyCheck } from '../../domain/safety';
import { useFocusOnMount } from '../../lib/useFocusOnMount';

interface Card {
  key: number;
  text: string;
}

interface Props {
  dumpId: number;
  /** `needsSafetyCheck`: a card now holds words that call for the safety question (SEC2-4). */
  onSeparated: (needsSafetyCheck: boolean) => void;
  onSaveWithoutSorting: () => void;
}

let nextKey = 1;
const toCards = (texts: string[]): Card[] => texts.map((text) => ({ key: nextKey++, text }));

/** Shows the dump as separate thought cards that the person can correct (spec M2). */
export function SeparateScreen({ dumpId, onSeparated, onSaveWithoutSorting }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  const [cards, setCards] = useState<Card[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fields = useRef(new Map<number, HTMLTextAreaElement>());
  const focusKey = useRef<number | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    void (async () => {
      try {
        // Cards being edited come back exactly as they were left (QA-4).
        const draft = await loadSeparateDraft(dumpId).catch(() => null);
        const existing = draft ? [] : await getThoughts(dumpId);
        const dump = draft || existing.length ? null : await getDump(dumpId);
        const texts =
          draft ??
          (existing.length ? existing.map((t) => t.text) : splitIntoThoughts(dump?.text ?? ''));
        if (!abort.signal.aborted) setCards(toCards(texts.length ? texts : ['']));
      } catch {
        if (!abort.signal.aborted) setError('Couldn’t open what you put down. Please try again.');
      }
    })();
    return () => {
      abort.abort();
    };
  }, [dumpId]);

  // Keep every edit, split, join and removal as it happens, so leaving loses nothing (QA-4).
  const edited = useRef(false);
  useEffect(() => {
    if (!cards || !edited.current) return;
    saveSeparateDraft(
      dumpId,
      cards.map((c) => c.text),
    ).catch(() => undefined);
  }, [cards, dumpId]);

  // Move focus to a card created by a split or join, or next to a removed one, so keyboard and
  // screen-reader users stay oriented (A11Y-2).
  useEffect(() => {
    if (focusKey.current === null) return;
    fields.current.get(focusKey.current)?.focus();
    focusKey.current = null;
  }, [cards]);

  const header = (
    <div className="companion-row">
      <Companion mood="curious" size={72} animated />
      <SpeechBubble>
        <h1 id="separate-title" className="bubble-title" ref={headingRef} tabIndex={-1}>
          Here&rsquo;s what you put down
        </h1>
        <p className="hint bubble-hint">
          Edit any card, or split and join them until each one holds a single thought.
        </p>
      </SpeechBubble>
    </div>
  );

  if (!cards) {
    return (
      <section className="screen separate" aria-labelledby="separate-title" aria-busy="true">
        {header}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </section>
    );
  }

  const change = (next: Card[]) => {
    edited.current = true;
    setCards(next);
  };
  const update = (key: number, text: string) => {
    change(cards.map((c) => (c.key === key ? { ...c, text } : c)));
  };
  const remove = (index: number) => {
    const neighbour = cards[index - 1] ?? cards[index + 1];
    if (neighbour) focusKey.current = neighbour.key;
    change(cards.filter((_, i) => i !== index));
  };
  const joinNext = (index: number) => {
    const a = cards[index];
    const b = cards[index + 1];
    if (!a || !b) return;
    focusKey.current = a.key;
    change([
      ...cards.slice(0, index),
      { ...a, text: joinThoughts(a.text, b.text) },
      ...cards.slice(index + 2),
    ]);
  };
  const split = (index: number) => {
    const card = cards[index];
    if (!card) return;
    const caret = fields.current.get(card.key)?.selectionStart ?? card.text.length;
    // With no usable cursor (at the very start or end), split at the first sentence break.
    const [firstSentence, ...rest] = splitIntoThoughts(card.text);
    const parts =
      splitAt(card.text, caret) ??
      (firstSentence && rest.length ? ([firstSentence, rest.join(' ')] as const) : null);
    if (!parts) return;
    const [left, right] = parts;
    const [created] = toCards([right]);
    if (!created) return;
    focusKey.current = created.key;
    change([...cards.slice(0, index), { ...card, text: left }, created, ...cards.slice(index + 1)]);
  };

  const allFilled = cards.every((c) => c.text.trim().length > 0);

  const confirm = async () => {
    setSaving(true);
    setError(null);
    try {
      await saveThoughts(
        dumpId,
        cards.map((c) => c.text),
      );
      await clearSeparateDraft(dumpId).catch(() => undefined);
      // The question was already asked if the entry itself held such words; ask again only for
      // words that were typed here.
      const entry = await getDump(dumpId).catch(() => undefined);
      onSeparated(
        !(entry && needsSafetyCheck(entry.text)) && cards.some((c) => needsSafetyCheck(c.text)),
      );
    } catch {
      setError('Couldn’t save these. Your cards are still here; please try again.');
      setSaving(false);
    }
  };

  return (
    <section className="screen separate" aria-labelledby="separate-title">
      {header}
      <ol className="cards">
        {cards.map((card, i) => (
          <li key={card.key} className="card">
            <label htmlFor={`thought-${card.key}`} className="card-label">
              Thought {i + 1}
            </label>
            <textarea
              id={`thought-${card.key}`}
              ref={(el) => {
                if (el) fields.current.set(card.key, el);
                else fields.current.delete(card.key);
              }}
              value={card.text}
              rows={Math.min(6, Math.max(2, Math.ceil(card.text.length / 40)))}
              onChange={(e) => {
                update(card.key, e.target.value);
              }}
            />
            <div className="card-actions">
              <button
                type="button"
                className="btn small"
                disabled={cards.length >= MAX_THOUGHTS}
                onClick={() => {
                  split(i);
                }}
                aria-label={`Split thought ${i + 1}`}
              >
                Split
              </button>
              {i < cards.length - 1 && (
                <button
                  type="button"
                  className="btn small"
                  onClick={() => {
                    joinNext(i);
                  }}
                  aria-label={`Join with next: thought ${i + 1}`}
                >
                  Join with next
                </button>
              )}
              <button
                type="button"
                className="btn small"
                disabled={cards.length === 1}
                onClick={() => {
                  remove(i);
                }}
                aria-label={`Remove thought ${i + 1}`}
              >
                Remove
              </button>
            </div>
          </li>
        ))}
      </ol>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="actions separate-actions">
        <button type="button" className="btn" onClick={onSaveWithoutSorting}>
          Just save it
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={!allFilled || saving}
          onClick={() => void confirm()}
        >
          {saving ? 'Saving…' : 'Looks right'}
        </button>
      </div>
    </section>
  );
}
