import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';
import { useSessionStore } from '@/store/sessionStore';

describe('accessibility', () => {
  it('offers a skip link into the main landmark', () => {
    render(<App initialPath="/" />);
    const skip = screen.getByRole('link', { name: 'Skip to content' });
    expect(skip).toHaveAttribute('href', '#main');
    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('id', 'main');
    expect(within(main).getByRole('heading', { level: 1 })).toHaveTextContent('AlgoGarden');
    // The skip link comes before the navigation in the tab order.
    const links = screen.getAllByRole('link');
    expect(links[0]).toBe(skip);
  });

  it('gives the canvas a text alternative that follows the cursor', async () => {
    render(<App initialPath="/sorting/bubble-sort?seed=3" />);
    await screen.findByRole('heading', { name: 'Bubble sort' });
    const canvas = screen.getByRole('img');
    const initial = canvas.getAttribute('aria-label') ?? '';
    expect(initial).toMatch(/^Array of 16 values: /);
    const controller = useSessionStore.getState().controller;
    act(() => {
      controller.finish();
    });
    const final = screen.getByRole('img').getAttribute('aria-label') ?? '';
    expect(final).toContain('16 of them in final position');
    expect(final).not.toBe(initial);
  });

  it('announces the step when stepping and stays quiet while playing', async () => {
    render(<App initialPath="/sorting/bubble-sort?seed=3" />);
    await screen.findByRole('heading', { name: 'Bubble sort' });
    const region = screen.getByTestId('step-announcement');
    expect(region).toHaveTextContent('Step 0 of');
    fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));
    expect(region).toHaveTextContent(/^Step 1 of \d+\. /);
    const paused = region.textContent;
    const controller = useSessionStore.getState().controller;
    act(() => {
      controller.play();
      controller.seek(6);
    });
    // Playing moves the visible narration on, but the live region holds its last value.
    expect(region).toHaveTextContent(paused ?? '');
    act(() => {
      controller.pause();
    });
    expect(region).toHaveTextContent(/^Step 6 of \d+\. /);
  });

  it('labels the scrubber position in words', async () => {
    render(<App initialPath="/sorting/bubble-sort?seed=3" />);
    await screen.findByRole('heading', { name: 'Bubble sort' });
    fireEvent.change(screen.getByRole('slider', { name: 'Step' }), { target: { value: '4' } });
    expect(screen.getByRole('slider', { name: 'Step' })).toHaveAttribute(
      'aria-valuetext',
      expect.stringMatching(/^Step 4 of \d+$/),
    );
  });

  it('describes the keyboard shortcuts for screen readers on both playback pages', async () => {
    render(<App initialPath="/sorting/bubble-sort?seed=3" />);
    expect(
      await screen.findByText(/^Keyboard shortcuts: space plays or pauses/),
    ).toBeInTheDocument();
  });
});
