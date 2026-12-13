import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';
import { LearnPanel } from '@/components/LearnPanel';

describe('Explainer tab', () => {
  it('switches between the code panel and the explainer', async () => {
    render(<App initialPath="/sorting/bubble-sort?seed=2" />);
    expect(screen.getByRole('tab', { name: 'Code' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('code-panel')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Explainer' }));
    expect(screen.getByRole('tab', { name: 'Explainer' })).toHaveAttribute('aria-selected', 'true');
    const panel = await screen.findByTestId('learn-panel');
    expect(panel).toBeInTheDocument();
    expect(panel).toHaveTextContent(/Intuition/);
    expect(screen.queryByTestId('code-panel')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Code' }));
    expect(screen.getByTestId('code-panel')).toBeInTheDocument();
  });

  it('shows a note when an algorithm has no explainer', () => {
    render(<LearnPanel algorithmId="not-a-real-algorithm" />);
    expect(screen.getByTestId('learn-panel')).toHaveTextContent('No explainer');
  });
});
