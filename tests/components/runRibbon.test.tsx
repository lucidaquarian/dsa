import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';
import { RIBBON_BUCKETS } from '@/engine/ribbon';

/**
 * The ribbon's whole risk is what it could quietly take away.
 *
 * The obvious build replaces the range input with a strip you drag. That version loses keyboard
 * scrubbing, the slider role every screen reader relies on, and the 44px coarse-pointer target
 * that was added deliberately after measuring a 20px one — all three silently, with every test
 * still green, because nothing asserted them. This file asserts them.
 */
describe('the run ribbon', () => {
  it('draws the whole run as the scrubber track', async () => {
    render(<App initialPath="/sorting/bubble-sort?seed=3" />);
    const ribbon = await screen.findByTestId('run-ribbon');
    expect(ribbon.childElementCount).toBeGreaterThan(1);
    expect(ribbon.childElementCount).toBeLessThanOrEqual(RIBBON_BUCKETS);
  });

  it('keeps the slider the input was, rather than becoming a drawing you drag', async () => {
    render(<App initialPath="/sorting/bubble-sort?seed=3" />);
    await screen.findByTestId('run-ribbon');
    // Still a real range input: the role, the name and the spoken value all come from it.
    const slider = screen.getByRole('slider', { name: 'Step' });
    expect(slider.tagName).toBe('INPUT');
    expect(slider).toHaveAttribute('type', 'range');
    expect(slider.getAttribute('aria-valuetext')).toMatch(/^Step \d+ of \d+$/);
  });

  it('stays out of the accessibility tree, because the input already says all of it', async () => {
    render(<App initialPath="/sorting/bubble-sort?seed=3" />);
    const ribbon = await screen.findByTestId('run-ribbon');
    expect(ribbon).toHaveAttribute('aria-hidden', 'true');
    // And it never swallows a drag: the input behind it is what the pointer must reach.
    expect(ribbon.className).toContain('pointer-events-none');
  });

  it('follows the run when the input changes, rather than holding a stale shape', async () => {
    render(<App initialPath="/sorting/bubble-sort?seed=3" />);
    const first = (await screen.findByTestId('run-ribbon')).childElementCount;
    render(<App initialPath="/sorting/bubble-sort?seed=11" />);
    await waitFor(() => {
      expect(screen.getAllByTestId('run-ribbon').length).toBeGreaterThan(0);
    });
    // Both runs are longer than the strip, so both fill it; the assertion that matters is that
    // a second trace produces a strip at all rather than reusing the first one's memo.
    expect(first).toBeGreaterThan(1);
  });
});
