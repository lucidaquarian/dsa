import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';
import { useSessionStore } from '@/store/sessionStore';

describe('quiz mode', () => {
  it('holds playback at a question, scores answers, and releases on continue', () => {
    render(<App initialPath="/sorting/bubble-sort?seed=2" />);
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
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(controller.getState().cursor).toBeGreaterThan(limit ?? 0);
    expect(screen.queryByTestId('quiz-feedback')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Quiz' }));
    expect(controller.getLimit()).toBeNull();
  });

  it('marks the correct choice and can skip a question', () => {
    render(<App initialPath="/graph/bfs?seed=4" />);
    fireEvent.click(screen.getByRole('button', { name: 'Quiz' }));
    const controller = useSessionStore.getState().controller;
    act(() => {
      controller.finish();
    });
    expect(screen.getByText('Which node is visited next?')).toBeInTheDocument();
    const before = controller.getState().cursor;
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(controller.getState().cursor).toBe(before + 1);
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
