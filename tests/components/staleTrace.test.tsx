import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';
import { useSessionStore } from '@/store/sessionStore';

/**
 * When an edited input throws, the page keeps the last trace that ran rather than emptying —
 * losing your place over a typo would be worse. The risk is that the drawing, the step counter
 * and the transport then all describe an input that is no longer in the box.
 */
describe('an input that fails to run', () => {
  it('says the drawing is the previous input rather than the one on screen', async () => {
    render(<App initialPath="/graph/union-find?seed=3" />);
    await screen.findByRole('heading', { name: /Union-find|Union find/i });
    const before = screen.getByTestId('step-counter').textContent;

    act(() => {
      useSessionStore.getState().setInput({ n: 9, ops: 'union 0 99' });
    });

    const error = await screen.findByText(/is not valid/i);
    expect(error).toBeInTheDocument();
    // The canvas is still drawing, and the counter still belongs to the old trace...
    expect(screen.getByTestId('canvas')).toBeInTheDocument();
    expect(screen.getByTestId('step-counter').textContent).toBe(before);
    // ...so the page has to admit whose input that is.
    expect(screen.getByText(/last input that ran/i)).toBeInTheDocument();
  });

  it('drops the notice once a valid input runs again', async () => {
    render(<App initialPath="/graph/union-find?seed=3" />);
    await screen.findByRole('heading', { name: /Union-find|Union find/i });
    act(() => {
      useSessionStore.getState().setInput({ n: 9, ops: 'union 0 99' });
    });
    await screen.findByText(/last input that ran/i);

    act(() => {
      useSessionStore.getState().setInput({ n: 9, ops: 'union 0 1' });
    });
    expect(screen.queryByText(/last input that ran/i)).toBeNull();
  });
});
