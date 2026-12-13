import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';

describe('App', () => {
  it('renders the home page, and the catalogue behind Browse', () => {
    render(<App initialPath="/" />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Watch algorithms/);
    // The catalogue is a sheet at every width now, so it opens over the page rather than
    // standing in a column beside it.
    fireEvent.click(screen.getByRole('button', { name: 'Browse' }));
    // Sections start closed, so the sidebar shows headings rather than all 299 pages; opening
    // one is what puts an algorithm within reach.
    const sorting = screen.getByRole('button', { name: /^Sorting/ });
    expect(sorting).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(sorting);
    expect(screen.getByRole('link', { name: 'Bubble sort' })).toBeInTheDocument();
  });

  it('renders the gallery with both renderers', () => {
    render(<App initialPath="/gallery" />);
    expect(screen.getAllByTestId('array-renderer')[0]).toBeInTheDocument();
    expect(screen.getByTestId('grid-renderer')).toBeInTheDocument();
    expect(screen.getByTestId('tree-renderer')).toBeInTheDocument();
    expect(screen.getByTestId('graph-renderer')).toBeInTheDocument();
  });

  it('renders an algorithm page with code, controls, and narration', async () => {
    render(<App initialPath="/sorting/bubble-sort" />);
    expect(await screen.findByRole('heading', { name: 'Bubble sort' })).toBeInTheDocument();
    expect(screen.getByTestId('code-panel')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
    expect(screen.getByTestId('step-counter')).toHaveTextContent(/^Step 0 of \d+$/);
  });
});
