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
    const { unmount } = render(<App initialPath="/sorting/bubble-sort?seed=3" />);
    expect(
      await screen.findByText(/^Keyboard shortcuts: space plays or pauses.*new random input\.$/),
    ).toBeInTheDocument();
    unmount();
    render(<App initialPath="/race?seed=3&size=6" />);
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

  it('leaves the arrow keys to the theme switch, the tabs, and the code listing', async () => {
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

    // The Code, Explainer and Input tabs own their arrows as well.
    const code = screen.getByRole('tab', { name: 'Code' });
    code.focus();
    fireEvent.keyDown(code, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Explainer' })).toHaveAttribute('aria-selected', 'true');
    expect(controller.getState().cursor).toBe(5);

    // So does the speed group, which is a row of radios rather than a dropdown.
    const once = screen.getByRole('radio', { name: 'Speed 1 times' });
    once.focus();
    fireEvent.keyDown(once, { key: 'ArrowRight' });
    expect(controller.getState().speed).toBe(2);
    expect(controller.getState().cursor).toBe(5);
  });

  it('keeps focus on the size slider while it is being dragged with the keyboard', async () => {
    render(<App initialPath="/sorting/bubble-sort?seed=3" />);
    await screen.findByRole('heading', { name: 'Bubble sort' });
    // The input panel is a tab of the reference panel now, not a card of its own.
    fireEvent.click(screen.getByRole('tab', { name: 'Input' }));
    const slider = screen.getByRole('slider', { name: 'Values size' });
    slider.focus();
    fireEvent.change(slider, { target: { value: '10' } });
    expect(screen.getByRole('slider', { name: 'Values size' })).toBe(document.activeElement);
    expect(screen.getByRole('slider', { name: 'Values size' })).toHaveValue('10');
  });
});
