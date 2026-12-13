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

describe('accessibility', () => {
  it('offers a skip link into the main landmark', () => {
    render(<App initialPath="/" />);
    const skip = screen.getByRole('link', { name: 'Skip to content' });
    expect(skip).toHaveAttribute('href', '#main');
    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('id', 'main');
    expect(within(main).getByRole('heading', { level: 1 })).toHaveTextContent(
      'Watch algorithms think, one step at a time.',
    );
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
    const { unmount } = await arrive(<App initialPath="/sorting/bubble-sort?seed=3" />);
    expect(
      await screen.findByText(/^Keyboard shortcuts: space plays or pauses.*new random input\.$/),
    ).toBeInTheDocument();
    unmount();
    await arrive(<App initialPath="/race?seed=3&size=6" />, 'race-lanes');
    expect(
      screen.getByText(/^Keyboard shortcuts: space plays or pauses.*new random values\.$/),
    ).toBeInTheDocument();
  });

  it('names each page in the document title', async () => {
    const { unmount } = render(<App initialPath="/curriculum" />);
    expect(document.title).toBe('Curriculum · AlgoGarden');
    unmount();
    render(<App initialPath="/sorting/merge-sort?seed=3" />);
    await screen.findByRole('heading', { name: 'Merge sort' });
    expect(document.title).toBe('Merge sort · AlgoGarden');
  });

  it('leaves the arrow keys to the theme switch, the listing, and the input', async () => {
    render(<App initialPath="/sorting/bubble-sort?seed=3" />);
    await screen.findByRole('heading', { name: 'Bubble sort' });
    const controller = useSessionStore.getState().controller;
    act(() => {
      controller.seek(5);
    });

    // The theme radios move between themselves, and the cursor stays where it was.
    const system = screen.getByRole('radio', { name: 'System theme' });
    expect(system).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('radio', { name: 'Dark theme' })).toHaveAttribute('tabindex', '-1');
    system.focus();
    fireEvent.keyDown(system, { key: 'ArrowRight' });
    expect(screen.getByRole('radio', { name: 'Light theme' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(controller.getState().cursor).toBe(5);

    // The code listing scrolls with the keyboard instead of stepping the animation.
    const listing = screen.getByTestId('code-panel');
    expect(listing).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(listing, { key: 'ArrowRight' });
    fireEvent.keyDown(listing, { key: 'End' });
    expect(controller.getState().cursor).toBe(5);

    // The Code and Learn tabs used to own their arrows too. They are gone: the listing is beside
    // the drawing and Learn is a drawer, so the control whose arrows now have to be its own is
    // the size slider in the input popover — holding an arrow key there resizes the list, and if
    // the page took the key as well it would scrub at the same time.
    fireEvent.click(screen.getByRole('button', { name: /^Input/ }));
    const size = screen.getByRole('slider', { name: 'Values size' });
    size.focus();
    fireEvent.keyDown(size, { key: 'ArrowRight' });
    expect(controller.getState().cursor).toBe(5);
  });

  it('keeps focus on the size slider while it is being dragged with the keyboard', async () => {
    render(<App initialPath="/sorting/bubble-sort?seed=3" />);
    await screen.findByRole('heading', { name: 'Bubble sort' });
    fireEvent.click(screen.getByRole('button', { name: /^Input/ }));
    const slider = screen.getByRole('slider', { name: 'Values size' });
    slider.focus();
    fireEvent.change(slider, { target: { value: '10' } });
    expect(screen.getByRole('slider', { name: 'Values size' })).toBe(document.activeElement);
    expect(screen.getByRole('slider', { name: 'Values size' })).toHaveValue('10');
  });
});
