import { useEffect, useRef, useState } from 'react';
import { ActionDock } from '../../components/ActionDock';
import { SpeechBubble } from '../../components/SpeechBubble';
import { TouchCompanion } from '../../components/TouchCompanion';
import {
  clearSeparateDraft,
  loadEditDrafts,
  loadSeparateDraft,
  saveSeparateDraft,
} from '../../data/drafts';
import { getDump, getThoughts, saveThoughts } from '../../data/thoughts';
import { joinThoughts, MAX_THOUGHTS, splitAt, splitIntoThoughts } from '../../domain/split';
import { needsSafetyCheck } from '../../domain/safety';
import { useScreenStart } from '../../lib/useScreenStart';
import '../../styles/separate.css';

interface Card {
  key: number;
  text: string;
}

interface Props {
  dumpId: number;
  /** `needsSafetyCheck`: a card now holds words that call for the safety question (SEC2-4). */
  onSeparated: (needsSafetyCheck: boolean) => void;
  onSaveWithoutSorting: (needsSafetyCheck: boolean) => void;
  /** The entry is no longer there (deleted in History): words written here could never be saved. */
  onGone: () => void;
}

let nextKey = 1;
const toCards = (texts: string[]): Card[] => texts.map((text) => ({ key: nextKey++, text }));

/**
 * Shows the dump as separate thoughts that the person can correct (spec M2). Each is a row to read;
 * its tools appear only when the row is opened with Edit, one row at a time (UI upgrade, U7).
 */
export function SeparateScreen({ dumpId, onSeparated, onSaveWithoutSorting, onGone }: Props) {
  const headingRef = useScreenStart();
  const [cards, setCards] = useState<Card[] | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fields = useRef(new Map<number, HTMLTextAreaElement>());
  const editButtons = useRef(new Map<number, HTMLButtonElement>());
  const focusKey = useRef<number | null>(null);
  // Said when Split has nowhere to split: before, the button simply did nothing.
  const [splitHint, setSplitHint] = useState('');

  const gone = useRef(onGone);
  useEffect(() => {
    gone.current = onGone;
  });
  useEffect(() => {
    const abort = new AbortController();
    void (async () => {
      try {
        const dump = await getDump(dumpId);
        if (!dump) {
          if (!abort.signal.aborted) gone.current();
          return;
        }
        // Cards being edited come back exactly as they were left (QA-4).
        const draft = await loadSeparateDraft(dumpId).catch(() => null);
        const existing = draft ? [] : await getThoughts(dumpId);
        // A correction left unfinished in History shows here, instead of the words it was for.
        const edits = draft ? [] : (await loadEditDrafts()).filter((e) => e.dumpId === dumpId);
        const corrected = (thoughtId: number | null, text: string) =>
          edits.find((e) => e.thoughtId === thoughtId && e.text.trim())?.text ?? text;
        const texts =
          draft ??
          (existing.length
            ? existing.map((t) => corrected(t.id ?? null, t.text))
            : splitIntoThoughts(corrected(null, dump.text)));
        if (abort.signal.aborted) return;
        const loaded = toCards(texts.length ? texts : ['']);
        setCards(loaded);
        // Nothing to read in a single empty row, so it opens ready to write in.
        const [only] = loaded;
        if (loaded.length === 1 && only && !only.text.trim()) setEditing(only.key);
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

  // Move focus into a row that opens (Edit, a split or a join), back to its Edit when it closes,
  // or next to a removed one, so keyboard and screen-reader users stay oriented (A11Y-2).
  useEffect(() => {
    const key = focusKey.current;
    if (key === null) return;
    focusKey.current = null;
    const field = fields.current.get(key);
    if (field) {
      field.focus();
      field.setSelectionRange(field.value.length, field.value.length);
      // Its tools too, not only the field: on a small phone they would open behind the dock.
      // (jsdom has no scrollIntoView; every browser does.)
      const row = field.closest('.card');
      if (row && 'scrollIntoView' in row) row.scrollIntoView({ block: 'nearest' });
    } else editButtons.current.get(key)?.focus();
  }, [cards, editing]);

  const header = (
    <div className="companion-row">
      <TouchCompanion mood="curious" size={72} />
      <SpeechBubble>
        <h1 id="separate-title" className="bubble-title" ref={headingRef} tabIndex={-1}>
          Here&rsquo;s what you put down
        </h1>
        <p className="hint bubble-hint">One thought per row. Edit to change, split or join them.</p>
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
    setSplitHint('');
    setCards(next);
  };
  const edit = (key: number) => {
    focusKey.current = key;
    setSplitHint('');
    setEditing(key);
  };
  const done = (key: number) => {
    focusKey.current = key;
    setSplitHint('');
    setEditing(null);
  };
  const update = (key: number, text: string) => {
    change(cards.map((c) => (c.key === key ? { ...c, text } : c)));
  };
  const remove = (index: number) => {
    const neighbour = cards[index - 1] ?? cards[index + 1];
    if (neighbour) focusKey.current = neighbour.key;
    setEditing(null);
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
    if (!parts) {
      fields.current.get(card.key)?.focus();
      setSplitHint('Put the cursor where the next thought starts, then tap Split.');
      return;
    }
    const [left, right] = parts;
    const [created] = toCards([right]);
    if (!created) return;
    focusKey.current = created.key;
    setEditing(created.key);
    change([...cards.slice(0, index), { ...card, text: left }, created, ...cards.slice(index + 1)]);
  };

  const allFilled = cards.every((c) => c.text.trim().length > 0);

  /**
   * The question was already asked if the entry itself held such words; ask again only for words
   * that were typed here (SEC2-4). When in doubt, ask.
   */
  const typedHereNeedsCheck = async () => {
    if (!cards.some((c) => needsSafetyCheck(c.text))) return false;
    const entry = await getDump(dumpId).catch(() => undefined);
    return !(entry && needsSafetyCheck(entry.text));
  };

  const justSave = async () => {
    setSaving(true);
    onSaveWithoutSorting(await typedHereNeedsCheck());
  };

  const confirm = async () => {
    setSaving(true);
    setError(null);
    try {
      await saveThoughts(
        dumpId,
        cards.map((c) => c.text),
      );
      await clearSeparateDraft(dumpId).catch(() => undefined);
      onSeparated(await typedHereNeedsCheck());
    } catch {
      setError('Couldn’t save these. Your cards are still here; please try again.');
      setSaving(false);
    }
  };

  return (
    <section className="screen separate" aria-labelledby="separate-title">
      {header}
      <ol className="cards">
        {cards.map((card, i) =>
          card.key === editing ? (
            <li key={card.key} className="card editing">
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
              {/* Mounted before it has anything to say, so the hint is announced (WCAG 4.1.3). */}
              <p className="fine live-slot" role="status">
                {splitHint}
              </p>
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
                <button
                  type="button"
                  className="btn small primary"
                  onClick={() => {
                    done(card.key);
                  }}
                  aria-label={`Done with thought ${i + 1}`}
                >
                  Done
                </button>
              </div>
            </li>
          ) : (
            <li key={card.key} className="card thought-card">
              {card.text.trim() ? (
                <p className="thought-card-text">{card.text}</p>
              ) : (
                <p className="thought-card-text empty">Empty. Add a few words, or remove it.</p>
              )}
              <button
                type="button"
                className="btn small"
                ref={(el) => {
                  if (el) editButtons.current.set(card.key, el);
                  else editButtons.current.delete(card.key);
                }}
                onClick={() => {
                  edit(card.key);
                }}
                aria-label={`Edit thought ${i + 1}`}
              >
                Edit
              </button>
            </li>
          ),
        )}
      </ol>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <ActionDock>
        <p id="separate-next" className="fine dock-note">
          Next: two quick questions about {cards.length > 1 ? 'each one' : 'it'}.
        </p>
        <button
          type="button"
          className="btn primary"
          aria-describedby="separate-next"
          disabled={!allFilled || saving}
          onClick={() => void confirm()}
        >
          {saving ? 'Saving…' : 'Looks right'}
        </button>
        <button
          type="button"
          className="btn link"
          disabled={saving}
          onClick={() => void justSave()}
        >
          Save without sorting
        </button>
      </ActionDock>
    </section>
  );
}
