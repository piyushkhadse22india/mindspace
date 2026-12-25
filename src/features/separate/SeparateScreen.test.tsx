import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { saveDump } from '../../data/dumps';
import { getThoughts, saveThoughts } from '../../data/thoughts';
import { MAX_THOUGHTS } from '../../domain/split';
import { SeparateScreen } from './SeparateScreen';

async function open(text: string, thoughts?: string[]) {
  const dumpId = await saveDump(text, 'typed');
  if (thoughts) await saveThoughts(dumpId, thoughts);
  const onSeparated = vi.fn();
  render(
    <SeparateScreen dumpId={dumpId} onSeparated={onSeparated} onSaveWithoutSorting={vi.fn()} />,
  );
  await screen.findByRole('list');
  return { user: userEvent.setup(), dumpId, onSeparated };
}
const button = (name: string) => screen.getByRole('button', { name });

describe('Separate: thoughts to read, one at a time to edit (U7)', () => {
  it('shows text with one Edit each, and opens one row in place', async () => {
    const { user } = await open('Rent is due soon. Sleep is bad.');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: /^(Split|Remove|Join)/ })).toBeNull();

    await user.click(button('Edit thought 1'));
    const field = screen.getByRole('textbox', { name: 'Thought 1' });
    expect(field).toHaveFocus();
    await user.type(field, ' Really.');
    await user.click(button('Edit thought 2'));
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(screen.getByText('Rent is due soon. Really.')).toBeInTheDocument();

    await user.click(button('Done with thought 2'));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(button('Edit thought 2')).toHaveFocus();
  });

  it('says so when there is nowhere to split, and keeps focus in the field', async () => {
    const { user } = await open('Rent.');
    await user.click(button('Edit thought 1'));
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();
    await user.click(button('Split thought 1'));
    expect(status).toHaveTextContent('Put the cursor where the next thought starts');
    expect(screen.getByRole('textbox')).toHaveFocus();
    await user.type(screen.getByRole('textbox'), ' ');
    expect(status).toBeEmptyDOMElement();
  });

  it('explains an empty row, which can’t be confirmed', async () => {
    const { user, dumpId, onSeparated } = await open('Rent is due soon. Sleep is bad.');
    await user.click(button('Edit thought 2'));
    await user.clear(screen.getByRole('textbox'));
    await user.click(button('Done with thought 2'));
    expect(screen.getByText('Empty. Add a few words, or remove it.')).toBeInTheDocument();
    expect(button('Looks right')).toBeDisabled();

    await user.click(button('Edit thought 2'));
    await user.click(button('Remove thought 2'));
    await user.click(button('Looks right'));
    await waitFor(() => {
      expect(onSeparated).toHaveBeenCalledWith(false);
    });
    expect((await getThoughts(dumpId)).map((t) => t.text)).toEqual(['Rent is due soon.']);
  });

  it('still asks the safety question for words typed here', async () => {
    const { user, onSeparated } = await open('Rent is due soon.');
    await user.click(button('Edit thought 1'));
    await user.type(screen.getByRole('textbox'), ' I want to die.');
    await user.click(button('Looks right'));
    await waitFor(() => {
      expect(onSeparated).toHaveBeenCalledWith(true);
    });
  });

  it('keeps the limit on thoughts', async () => {
    const { user } = await open(
      'Many',
      Array.from({ length: MAX_THOUGHTS }, (_, i) => `Thought about ${String(i)}. And more.`),
    );
    await user.click(button('Edit thought 1'));
    expect(button('Split thought 1')).toBeDisabled();
    expect(button('Join with next: thought 1')).toBeEnabled();
  });
});
