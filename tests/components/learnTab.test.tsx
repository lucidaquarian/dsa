import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';
import { LearnPanel } from '@/components/LearnPanel';

/**
 * Learn used to be a tab that the code panel shared, so reading the explainer took the listing
 * off the screen — on a page whose whole claim is that the sentence, the drawing and the line
 * belong together. It is a drawer now, and the point of the drawer is that opening it costs
 * nothing above it.
 */
describe('the Learn drawer', () => {
  it('opens under the step without taking the listing away', async () => {
    render(<App initialPath="/sorting/bubble-sort?seed=2" />);
    await screen.findByRole('heading', { name: 'Bubble sort' });
    expect(screen.getByTestId('code-panel')).toBeInTheDocument();
    const learn = screen.getByRole('button', { name: 'Learn' });
    expect(learn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('learn-drawer')).toBeNull();

    fireEvent.click(learn);
    expect(learn).toHaveAttribute('aria-expanded', 'true');
    const panel = await screen.findByTestId('learn-panel');
    expect(panel).toHaveTextContent(/Intuition/);
    // Both at once: the listing is still there, and so is the sentence that explains the step.
    expect(screen.getByTestId('code-panel')).toBeInTheDocument();
    expect(screen.getByTestId('step-band')).toBeInTheDocument();

    fireEvent.click(learn);
    expect(screen.queryByTestId('learn-drawer')).toBeNull();
    expect(screen.getByTestId('code-panel')).toBeInTheDocument();
  });

  it('carries the complexity and the tags, which belong to the algorithm and not to the step', async () => {
    render(<App initialPath="/sorting/bubble-sort?seed=2" />);
    await screen.findByRole('heading', { name: 'Bubble sort' });
    fireEvent.click(screen.getByRole('button', { name: 'Learn' }));
    const drawer = await screen.findByTestId('learn-drawer');
    expect(drawer).toHaveTextContent('O(n²)');
    expect(drawer).toHaveTextContent('in-place');
  });
});

describe('Learn panel', () => {
  it('shows a note when an algorithm has no explainer', () => {
    render(<LearnPanel algorithmId="not-a-real-algorithm" />);
    expect(screen.getByTestId('learn-panel')).toHaveTextContent('No explainer');
  });
});
