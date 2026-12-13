import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registry } from '@/algorithms';
import { App } from '@/App';
import { encodeShare } from '@/engine/share';
import { useSessionStore } from '@/store/sessionStore';

/**
 * Render, and wait for the page to actually be there.
 *
 * A page's implementation is fetched now rather than sitting in the entry chunk, so the store is
 * still empty in the tick after `render`. Everything these tests assert is downstream of the trace,
 * so waiting for it is waiting for the page.
 */
const arrive = async (ui: React.ReactElement) => {
  render(ui);
  await waitFor(() => {
    expect(useSessionStore.getState().trace).not.toBeNull();
  });
};

const bubble = () => {
  const meta = registry.byId('bubble-sort');
  if (!meta) throw new Error('bubble sort missing');
  return meta;
};

describe('shareable URLs', () => {
  beforeEach(() => {
    useSessionStore.getState().controller.pause();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('restores the seed and step from the query string', async () => {
    await arrive(<App initialPath="/sorting/bubble-sort?seed=7&step=3" />);
    const state = useSessionStore.getState();
    expect(state.seed).toBe(7);
    expect(state.input).toEqual(bubble().generateInput(7));
    // The seek follows the restore it depends on, so it lands a tick after the trace does.
    await waitFor(() => {
      expect(state.controller.getState().cursor).toBe(3);
    });
    expect(screen.getByTestId('step-counter')).toHaveTextContent(/^Step 3 of \d+$/);
  });

  it('restores a hand-edited input, clamps the step, and ignores a bad seed', async () => {
    const input = { values: [3, 1, 2] };
    await arrive(
      <App initialPath={`/sorting/bubble-sort?${encodeShare({ seed: 9, input, step: 9999 })}`} />,
    );
    const state = useSessionStore.getState();
    expect(state.input).toEqual(input);
    await waitFor(() => {
      expect(state.controller.getState().cursor).toBe(state.controller.getState().total);
    });
    const { unmount } = render(<App initialPath="/sorting/bubble-sort?seed=oops" />);
    await waitFor(() => {
      expect(useSessionStore.getState().seed).toBeGreaterThan(0);
    });
    unmount();
  });

  it('completes a link that leaves a field out, rather than handing the page a hole', async () => {
    // Every link this app writes carries a whole input, but a hand-edited or stale one need not,
    // and `validateInput` has nothing to say about a field that simply is not there. Measured,
    // 322 of the 498 (page, field) pairs reached `run` and threw — `Cannot read properties of
    // undefined` where a sentence should be. The seed is in the link beside the input, so the
    // missing half comes from there.
    const meta = registry.byId('linear-search');
    if (!meta) throw new Error('linear search missing');
    const seeded = meta.generateInput(5) as { values: number[]; target: number };
    const target = seeded.values[2] ?? seeded.target;
    await arrive(
      <App
        initialPath={`/searching/linear-search?${encodeShare({ seed: 5, input: { target } })}`}
      />,
    );
    const state = useSessionStore.getState();
    expect(state.error).toBeNull();
    expect(state.trace).not.toBeNull();
    // The key the link gave, and the rest from its seed.
    expect(state.input).toEqual({ ...seeded, target });
    expect(screen.getByTestId('step-band').textContent ?? '').not.toMatch(
      /Cannot read properties|undefined/,
    );
  });

  it('copies a link carrying the seed and the current step', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    await arrive(<App initialPath="/sorting/bubble-sort?seed=5" />);
    fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));
    fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));
    fireEvent.click(screen.getByRole('button', { name: /Copy a link to step 2/ }));
    expect(writeText).toHaveBeenCalledTimes(1);
    const url = new URL(writeText.mock.calls[0]?.[0] as string);
    expect(url.searchParams.get('seed')).toBe('5');
    expect(url.searchParams.get('step')).toBe('2');
    expect(url.searchParams.get('input')).toBeNull();
    expect(await screen.findByText('Copied')).toBeInTheDocument();
  });

  it('shows the link in a field when the clipboard is unavailable', () => {
    Object.assign(navigator, { clipboard: undefined });
    render(<App initialPath="/sorting/bubble-sort?seed=5" />);
    fireEvent.click(screen.getByRole('button', { name: /Copy a link/ }));
    const box = screen.getByRole('textbox', { name: 'Share link' });
    expect((box as HTMLInputElement).value).toContain('seed=5');
  });
});
