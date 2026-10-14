import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';
import { asRecord } from '@/components/InputPanel';
import { useSessionStore } from '@/store/sessionStore';

/**
 * The input, behind its own button, with editing and running as two acts.
 *
 * The panel used to be the last card in the rail, and a value applied the moment its box lost
 * focus — so the only way to find out that an edit had not taken was a line of red under the
 * canvas, three cards from the box that caused it. Staged, the two states have names and a place
 * to be said: a dot on the button while something is typed and unrun, and the reason beside the
 * field it belongs to.
 *
 * Only the typed fields stage. A size slider, a graph kind and a select cannot produce an illegal
 * value and their whole point is the feedback, so they still act at once — which is also why the
 * tests below assert both halves of that distinction rather than one rule for everything.
 */

async function openInput(path = '/sorting/bubble-sort?seed=2'): Promise<HTMLElement> {
  render(<App initialPath={path} />);
  await screen.findByRole('heading', { level: 1 });
  fireEvent.click(screen.getByRole('button', { name: /^Input/ }));
  return screen.getByTestId('input-popover');
}

const values = (): number[] => {
  const raw = asRecord(useSessionStore.getState().input).values;
  return Array.isArray(raw) ? (raw as number[]) : [];
};

describe('the input popover', () => {
  it('opens on its button and closes on Escape, putting the focus back', async () => {
    const popover = await openInput();
    const button = screen.getByRole('button', { name: /^Input/ });
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveAttribute('aria-controls', popover.id);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('input-popover')).toBeNull();
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toBe(document.activeElement);
  });

  it('stages a typed edit, and runs nothing until Run', async () => {
    const popover = await openInput();
    const before = values();
    const trace = useSessionStore.getState().trace;
    const box = within(popover).getByRole('textbox', { name: 'Values' });

    fireEvent.change(box, { target: { value: '9, 4, 7, 1, 8, 2' } });
    fireEvent.blur(box);
    // Nothing has run: the drawing, the trace and the input behind it are all as they were.
    expect(values()).toEqual(before);
    expect(useSessionStore.getState().trace).toBe(trace);
    // And the page says so, at the control and on the button.
    expect(within(popover).getByTestId('input-pending-note')).toHaveTextContent(
      /the input that last ran/i,
    );
    expect(screen.getByTestId('input-pending-dot')).toBeInTheDocument();

    fireEvent.click(within(popover).getByRole('button', { name: 'Run' }));
    expect(values()).toEqual([9, 4, 7, 1, 8, 2]);
    expect(useSessionStore.getState().trace).not.toBe(trace);
    expect(screen.queryByTestId('input-pending-dot')).toBeNull();
    expect(within(popover).queryByTestId('input-pending-note')).toBeNull();
  });

  it('refuses to stage an illegal value, and says why beside the field', async () => {
    const popover = await openInput();
    const before = values();
    const box = within(popover).getByRole('textbox', { name: 'Values' });
    fireEvent.change(box, { target: { value: '9, 4, 700' } });
    fireEvent.blur(box);
    expect(within(popover).getByRole('alert')).toHaveTextContent(/outside/);
    // Nothing staged, so nothing to run: the dot would be a promise the Run button cannot keep.
    expect(screen.queryByTestId('input-pending-dot')).toBeNull();
    expect(within(popover).getByRole('button', { name: 'Run' })).toBeDisabled();
    expect(values()).toEqual(before);
  });

  it('keeps a staged edit when the popover is closed and opened again', async () => {
    const popover = await openInput();
    const box = within(popover).getByRole('textbox', { name: 'Values' });
    fireEvent.change(box, { target: { value: '5, 3, 9, 1, 7, 2' } });
    fireEvent.blur(box);
    const button = screen.getByRole('button', { name: /^Input/ });
    fireEvent.click(button);
    expect(screen.queryByTestId('input-popover')).toBeNull();
    // The dot is the point: with the popover shut, it is the only thing that could say an edit
    // is waiting.
    expect(screen.getByTestId('input-pending-dot')).toBeInTheDocument();
    fireEvent.click(button);
    expect(
      within(screen.getByTestId('input-popover')).getByRole('textbox', { name: 'Values' }),
    ).toHaveValue('5, 3, 9, 1, 7, 2');
  });

  it('lets the controls that cannot be wrong act at once', async () => {
    const popover = await openInput();
    const before = values();
    // A size slider cannot produce an illegal list, and watching it change is the point of it.
    fireEvent.change(within(popover).getByRole('slider', { name: 'Values size' }), {
      target: { value: '8' },
    });
    expect(values()).toHaveLength(8);
    expect(values()).not.toEqual(before);
    expect(screen.queryByTestId('input-pending-dot')).toBeNull();
  });

  it('drops a staged edit when something else puts a new input on screen', async () => {
    const popover = await openInput();
    const box = within(popover).getByRole('textbox', { name: 'Values' });
    fireEvent.change(box, { target: { value: '4, 4, 4, 4, 4, 4' } });
    fireEvent.blur(box);
    expect(screen.getByTestId('input-pending-dot')).toBeInTheDocument();
    // Randomise is a commit of its own: the staged text was about the list that was there.
    fireEvent.click(within(popover).getByRole('button', { name: 'Randomise' }));
    expect(screen.queryByTestId('input-pending-dot')).toBeNull();
    expect(values()).not.toEqual([4, 4, 4, 4, 4, 4]);
  });

  it('closes when the page behind it is clicked', async () => {
    await openInput();
    fireEvent.pointerDown(screen.getByRole('heading', { level: 1 }));
    expect(screen.queryByTestId('input-popover')).toBeNull();
  });
});
