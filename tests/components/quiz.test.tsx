import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type React from 'react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';
import { useSessionStore } from '@/store/sessionStore';

/**
 * Render, and wait for the page to actually be there.
 *
 * A page's implementation is fetched now rather than sitting in the entry chunk, so the step card
 * is still absent in the tick after `render`.
 */
const arrive = async (ui: React.ReactElement, ready = 'step-band') => {
  const result = render(ui);
  await screen.findByTestId(ready);
  return result;
};

describe('quiz mode', () => {
  it('holds playback at a question, scores answers, and releases on continue', async () => {
    await arrive(<App initialPath="/sorting/bubble-sort?seed=2" />);
    fireEvent.click(screen.getByRole('button', { name: 'Quiz' }));
    expect(screen.getByRole('button', { name: 'Quiz' })).toHaveAttribute('aria-pressed', 'true');
    const controller = useSessionStore.getState().controller;
    const limit = controller.getLimit();
    expect(limit).not.toBeNull();
    act(() => {
      controller.finish();
    });
    expect(controller.getState().cursor).toBe(limit);
    expect(screen.getByText(/were just compared/)).toBeInTheDocument();
    const choices = screen.getAllByRole('button', { name: /They/ });
    expect(choices).toHaveLength(2);
    // Step forward must not move past the gate while the question is pending.
    fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));
    expect(controller.getState().cursor).toBe(limit);
    const first = choices[0];
    if (!first) throw new Error('no choices');
    fireEvent.click(first);
    expect(screen.getByTestId('quiz-feedback')).toBeInTheDocument();
    expect(screen.getByTestId('quiz-score')).toHaveTextContent(/Score [01] \/ 1/);
    // The card names the way forward rather than saying "Continue": on the last question it is
    // "Finish quiz", and knowing which one you are on is the point of the counter above it.
    fireEvent.click(screen.getByRole('button', { name: /^(Next question|Finish quiz)$/ }));
    expect(controller.getState().cursor).toBeGreaterThan(limit ?? 0);
    expect(screen.queryByTestId('quiz-feedback')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Quiz' }));
    expect(controller.getLimit()).toBeNull();
  });

  it('marks the correct choice and can skip a question', async () => {
    await arrive(<App initialPath="/graph/bfs?seed=4" />);
    fireEvent.click(screen.getByRole('button', { name: 'Quiz' }));
    const controller = useSessionStore.getState().controller;
    act(() => {
      controller.finish();
    });
    expect(screen.getByText('Which node is visited next?')).toBeInTheDocument();
    const before = controller.getState().cursor;
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(controller.getState().cursor).toBeGreaterThan(before);
    act(() => {
      controller.finish();
    });
    const group = screen.getByRole('group', { name: 'Choices' });
    const buttons = Array.from(group.querySelectorAll('button'));
    const last = buttons[buttons.length - 1];
    if (!last) throw new Error('no choices');
    fireEvent.click(last);
    expect(group.querySelector('[data-correct="true"]')).not.toBeNull();
  });
});

describe('quiz rounds', () => {
  it('restarting asks the questions again, and toggling off and on keeps one answer per question', async () => {
    await arrive(<App initialPath="/sorting/bubble-sort?seed=2" />);
    fireEvent.click(screen.getByRole('button', { name: 'Quiz' }));
    const controller = useSessionStore.getState().controller;
    act(() => {
      controller.finish();
    });
    const choices = screen.getAllByRole('button', { name: /They/ });
    const first = choices[0];
    if (!first) throw new Error('no choices');
    fireEvent.click(first);
    expect(screen.getByTestId('quiz-score')).toHaveTextContent(/Score [01] \/ 1/);

    // Leaving quiz mode and returning must not let the same question be scored twice.
    fireEvent.click(screen.getByRole('button', { name: 'Quiz' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quiz' }));
    expect(screen.getByTestId('quiz-score')).toHaveTextContent(/Score [01] \/ 1/);
    expect(screen.getByTestId('quiz-feedback')).toBeInTheDocument();

    // Restarting begins a new round.
    act(() => {
      controller.restart();
    });
    expect(screen.getByTestId('quiz-score')).toHaveTextContent('Score 0 / 0');
    act(() => {
      controller.finish();
    });
    expect(screen.getByRole('group', { name: 'Choices' })).toBeInTheDocument();
  });

  it('scrubbing back to an answered question shows the answer again instead of re-asking', () => {
    render(<App initialPath="/sorting/bubble-sort?seed=2" />);
    fireEvent.click(screen.getByRole('button', { name: 'Quiz' }));
    const controller = useSessionStore.getState().controller;
    act(() => {
      controller.finish();
    });
    const at = controller.getState().cursor;
    const choices = screen.getAllByRole('button', { name: /They/ });
    const first = choices[0];
    if (!first) throw new Error('no choices');
    fireEvent.click(first);
    act(() => {
      controller.seek(Math.max(1, at - 2));
    });
    expect(screen.queryByTestId('quiz-feedback')).not.toBeInTheDocument();
    act(() => {
      controller.seek(at);
    });
    expect(screen.getByTestId('quiz-feedback')).toBeInTheDocument();
    expect(screen.getByTestId('quiz-score')).toHaveTextContent(/Score [01] \/ 1/);
  });
});

describe('the quiz card', () => {
  it('says which question this is, and how each one went', async () => {
    render(<App initialPath="/sorting/bubble-sort?seed=3" />);
    await screen.findByRole('heading', { name: 'Bubble sort' });
    fireEvent.click(screen.getByRole('button', { name: 'Quiz' }));
    const panel = screen.getByTestId('quiz-panel');
    // One dash per question, none of them answered yet, the first one current.
    const dashes = panel.querySelectorAll('[data-outcome]');
    expect(dashes.length).toBeGreaterThan(1);
    expect(dashes[0]?.getAttribute('data-outcome')).toBe('current');
    expect(screen.getByTestId('quiz-score')).toHaveTextContent(
      new RegExp(`^1 of ${String(dashes.length)} · Score 0 / 0$`),
    );
  });

  it('letters the choices rather than wrapping them into a ragged row', async () => {
    render(<App initialPath="/sorting/bubble-sort?seed=3" />);
    await screen.findByRole('heading', { name: 'Bubble sort' });
    fireEvent.click(screen.getByRole('button', { name: 'Quiz' }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    const choices = within(screen.getByRole('group', { name: 'Choices' })).getAllByRole('button');
    expect(choices.length).toBeGreaterThan(1);
    expect(choices[0]?.textContent?.startsWith('A')).toBe(true);
    expect(choices[1]?.textContent?.startsWith('B')).toBe(true);
  });
});

/**
 * The button was unconditional while two thirds of the catalogue generated no question at all,
 * so on those pages it turned on a panel that read "Score 0 / 0" and never asked anything. A
 * control that does nothing is worse than no control.
 */
describe('the Quiz button is only offered where there is something to ask', () => {
  it('offers it on a page with questions', async () => {
    render(<App initialPath="/sorting/bubble-sort?seed=3" />);
    await screen.findByRole('heading', { name: 'Bubble sort' });
    expect(screen.getByRole('button', { name: 'Quiz' })).toBeInTheDocument();
  });

  it('leaves it off a page with none', async () => {
    // Bucket sort used to stand here, as a composite page nothing reached inside. It has a quiz
    // now. Kadane's does not: it highlights a running window and never writes, marks or moves a
    // pointer anywhere a reader could be asked to predict — so there is genuinely nothing to ask.
    render(<App initialPath="/array/kadane?seed=3" />);
    await screen.findByRole('heading', { name: /Kadane/ });
    expect(screen.queryByRole('button', { name: 'Quiz' })).toBeNull();
  });
});
