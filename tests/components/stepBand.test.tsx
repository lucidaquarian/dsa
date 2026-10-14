import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';
import { useSessionStore } from '@/store/sessionStore';

/**
 * The band under the drawing and the listing.
 *
 * The sentence used to be a card in the right rail, under the complexity grid and beside the
 * code, so the three parts of a step — what moved, which line moved it, and why — were in three
 * boxes and the one that explains the other two was the narrowest. What this file pins is not the
 * position but the rule that comes with it: three things can want the band and only one can have
 * it, and the step's own identity survives whichever wins.
 */

async function bubbleSort(): Promise<void> {
  render(<App initialPath="/sorting/bubble-sort?seed=2" />);
  await screen.findByRole('heading', { name: 'Bubble sort' });
}

describe('the step band', () => {
  it('holds the sentence, the step number and the line that ran', async () => {
    await bubbleSort();
    const band = screen.getByTestId('step-band');
    expect(within(band).getByTestId('step-counter')).toHaveTextContent(/^Step 0 of \d+$/);
    fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));
    expect(within(band).getByTestId('step-counter')).toHaveTextContent(/^Step 1 of \d+$/);
    expect(within(band).getByTestId('step-line')).toHaveTextContent(/^line \d+$/);
    // The sentence is the band's own text, not the canvas's or the listing's.
    expect(band.textContent).toMatch(/[a-z]{4}/);
  });

  it('gives the band to an error, and keeps the step number while it does', async () => {
    render(<App initialPath="/graph/union-find?seed=3" />);
    await screen.findByRole('heading', { name: /Union-find|Union find/i });
    const before = screen.getByTestId('step-counter').textContent;
    act(() => {
      useSessionStore.getState().setInput({ n: 9, ops: 'union 0 99' });
    });
    const band = screen.getByTestId('step-band');
    // The error is in the band rather than wherever the canvas happened to end...
    expect(within(band).getByTestId('band-error')).toHaveTextContent(/is not valid/i);
    expect(within(band).getByTestId('band-error')).toHaveTextContent(/last input that ran/i);
    // ...and the step it is covering for is still named, because a reader who has just been told
    // "Step 4 of 20" should not lose the count because the input went bad.
    expect(within(band).getByTestId('step-counter').textContent).toBe(before);
  });

  it('gives the band to a question, and the question back to the sentence', async () => {
    await bubbleSort();
    const sentence = screen.getByTestId('step-band').textContent ?? '';
    fireEvent.click(screen.getByRole('button', { name: 'Quiz' }));
    // Enabled but idle: the quiz says how it is going, and the sentence is still readable.
    const band = screen.getByTestId('step-band');
    expect(within(band).getByTestId('quiz-panel')).toBeInTheDocument();
    expect(within(band).queryByTestId('quiz-question')).toBeNull();
    expect(band.textContent).toContain(sentence.slice(0, 20));

    // Played up to the question, the question has the band and the sentence stands down.
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(within(band).getByTestId('quiz-question')).toBeInTheDocument();
    expect(within(band).getByRole('group', { name: 'Choices' })).toBeInTheDocument();
    expect(within(band).getByTestId('step-counter')).toBeInTheDocument();

    // Answered and released, the sentence comes back.
    const [first] = within(within(band).getByRole('group', { name: 'Choices' })).getAllByRole(
      'button',
    );
    expect(first).toBeDefined();
    if (!first) return;
    fireEvent.click(first);
    fireEvent.click(screen.getByRole('button', { name: /^(Next question|Finish quiz)$/ }));
    expect(screen.queryByTestId('quiz-question')).toBeNull();
    expect(screen.getByTestId('step-band').textContent).toMatch(/[a-z]{4}/);
  });

  it('announces the step from the band, once playback has stopped', async () => {
    await bubbleSort();
    const band = screen.getByTestId('step-band');
    const region = within(band).getByTestId('step-announcement');
    expect(region).toHaveTextContent('Step 0 of');
    fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));
    expect(region).toHaveTextContent(/^Step 1 of \d+\. /);
  });
});
