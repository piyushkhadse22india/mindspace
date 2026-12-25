import { clearEditDrafts, loadEditDrafts, saveEditDraft, type EditDraft } from '../../data/drafts';

const keyOf = (dumpId: number, thoughtId: number | null) =>
  `${String(dumpId)}/${String(thoughtId)}`;

/**
 * The corrections being written on this screen, kept in step with the stored ones. A row reads its
 * own when it appears: when History opens, and when a search hides it and brings it back.
 */
export class UnfinishedEdits {
  private readonly texts: Map<string, string>;

  constructor(stored: readonly EditDraft[]) {
    this.texts = new Map(stored.map((e) => [keyOf(e.dumpId, e.thoughtId), e.text]));
  }

  static async load(): Promise<UnfinishedEdits> {
    return new UnfinishedEdits(await loadEditDrafts());
  }

  get(dumpId: number, thoughtId: number | null): string | null {
    return this.texts.get(keyOf(dumpId, thoughtId)) ?? null;
  }

  keep(edit: EditDraft): void {
    this.texts.set(keyOf(edit.dumpId, edit.thoughtId), edit.text);
    saveEditDraft(edit).catch(() => undefined);
  }

  /** Saved or cancelled. */
  drop(dumpId: number, thoughtId: number | null): void {
    this.texts.delete(keyOf(dumpId, thoughtId));
    clearEditDrafts(dumpId, thoughtId).catch(() => undefined);
  }
}
