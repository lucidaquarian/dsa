import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registry } from '@/algorithms';
import { App } from '@/App';
import { encodeShare } from '@/engine/share';
import { useSessionStore } from '@/store/sessionStore';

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

  it('restores the seed and step from the query string', () => {
    render(<App initialPath="/sorting/bubble-sort?seed=7&step=3" />);
    const state = useSessionStore.getState();
    expect(state.seed).toBe(7);
    expect(state.input).toEqual(bubble().generateInput(7));
    expect(state.controller.getState().cursor).toBe(3);
    expect(screen.getByTestId('step-counter')).toHaveTextContent(/^Step 3 of \d+$/);
  });

  it('restores a hand-edited input, clamps the step, and ignores a bad seed', () => {
    const input = { values: [3, 1, 2] };
    render(
      <App initialPath={`/sorting/bubble-sort?${encodeShare({ seed: 9, input, step: 9999 })}`} />,
    );
    const state = useSessionStore.getState();
    expect(state.input).toEqual(input);
    expect(state.controller.getState().cursor).toBe(state.controller.getState().total);
    const { unmount } = render(<App initialPath="/sorting/bubble-sort?seed=oops" />);
    expect(useSessionStore.getState().seed).toBeGreaterThan(0);
    unmount();
  });

  it('copies a link carrying the seed and the current step', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<App initialPath="/sorting/bubble-sort?seed=5" />);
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
