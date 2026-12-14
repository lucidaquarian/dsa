import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';

/**
 * One step, in one card.
 *
 * The three parts of a step — what moved, which line moved it, and why — used to be in three
 * boxes: the drawing on the left, the listing behind a tab on the right, and the sentence in the
 * narrowest card of the three, under a complexity grid that belongs to the algorithm rather than
 * to this step. Reading the explainer took the listing away, because they shared the tabs.
 *
 * What this file pins is the arrangement that replaced it: the drawing and the listing are two
 * panes of one card, the sentence spans both, the transport is one row under them, and the line
 * the listing lights is the line the sentence is about. The pane is desktop-only and the live
 * line phone-only, which no test can see directly — jsdom has no viewport and Tailwind's
 * breakpoints are classes — so each is asserted by the class that decides it, which is the one
 * thing that would actually go wrong if the layout were rebuilt.
 */
async function bubbleSort(path = '/sorting/bubble-sort?seed=2'): Promise<HTMLElement> {
  render(<App initialPath={path} />);
  await screen.findByRole('heading', { level: 1 });
  return screen.getByRole('region', { name: 'Current step' });
}

describe('the step card', () => {
  it('holds the drawing, the listing, the sentence and the transport', async () => {
    const step = await bubbleSort();
    expect(within(step).getByTestId('canvas')).toBeInTheDocument();
    expect(within(step).getByTestId('canvas-legend')).toBeInTheDocument();
    expect(within(step).getByTestId('code-panel')).toBeInTheDocument();
    expect(within(step).getByTestId('step-band')).toBeInTheDocument();
    // One transport row, and all of it in the same card as the step it is driving.
    expect(within(step).getByRole('group', { name: 'Playback controls' })).toBeInTheDocument();
    expect(within(step).getByRole('slider', { name: 'Step' })).toBeInTheDocument();
    expect(within(step).getByRole('combobox', { name: 'Speed' })).toBeInTheDocument();
  });

  it('lights the line the sentence is about, and says which it is', async () => {
    const step = await bubbleSort();
    fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));
    const band = within(step).getByTestId('step-line').textContent ?? '';
    const line = /line (\d+)/.exec(band)?.[1];
    expect(line).toBeDefined();
    // The pane's own header names the same line...
    expect(step.textContent).toContain(`line ${String(line)}`);
    // ...and the listing has exactly that one lit, which is what the sentence is explaining.
    const lit = within(within(step).getByTestId('code-panel')).getAllByText(/\S/, {
      selector: '[data-active="true"] span',
    });
    expect(lit.length).toBeGreaterThan(0);
    const numbers = within(step)
      .getAllByText(line ?? '', { selector: '[data-active="true"] span' })
      .map((n) => n.textContent);
    expect(numbers).toEqual([line]);
  });

  it('keeps the drawing and the sentence together, and the listing beside them', async () => {
    const step = await bubbleSort();
    // The listing is a pane of this card on a wide screen and absent on a narrow one; the
    // drawing and the sentence are never either. Found by its testid rather than by walking up
    // from the listing: it is behind a tab now, so counting parents counts the tab's own
    // wrappers and says nothing about whether the pane is the thing that hides.
    const pane = within(step).getByTestId('reference-panel');
    expect(pane.className).toContain('hidden');
    expect(pane.className).toContain('lg:flex');
    expect(within(step).getByRole('region', { name: 'Source code' }).closest('.hidden')).toBe(pane);
    expect(within(step).getByTestId('canvas').closest('.hidden')).toBeNull();
    expect(within(step).getByTestId('step-band').closest('.hidden')).toBeNull();
  });

  it('opens the reference panel on the listing, not on the explainer', async () => {
    // The cost of collecting four cards into one tabbed panel is that a tab is a choice, and
    // this page's own history is that reading the explainer behind one cost you the listing.
    // What pays for it is which tab you land on: the listing is read every step and the
    // explainer is read once, so `Code` is selected and the markdown is not even loaded.
    const step = await bubbleSort();
    const panel = within(step).getByTestId('reference-panel');
    expect(within(panel).getByRole('tab', { name: 'Code' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    for (const name of ['Explainer', 'Input']) {
      expect(within(panel).getByRole('tab', { name })).toHaveAttribute('aria-selected', 'false');
    }
    expect(within(panel).getByRole('region', { name: 'Source code' })).toBeInTheDocument();
  });

  it('gives the drawing the whole card when the panel is put away', async () => {
    // The other half of what pays for the tab: the trade a reader makes is between reference and
    // the drawing, on a control that says so, rather than between two kinds of reference.
    const step = await bubbleSort();
    fireEvent.click(within(step).getByTestId('reference-hide'));
    expect(within(step).queryByTestId('reference-panel')).toBeNull();
    expect(within(step).queryByRole('region', { name: 'Source code' })).toBeNull();
    // The drawing never goes with it.
    expect(within(step).getByTestId('canvas')).toBeInTheDocument();

    fireEvent.click(within(step).getByTestId('reference-show'));
    expect(within(step).getByTestId('reference-panel')).toBeInTheDocument();
  });

  it('pins the transport to the foot of a phone screen, and not of a desktop one', async () => {
    // Inside the card it sat wherever the canvas happened to end — halfway up the screen on a
    // short trace, under the fold on a tall one — and play is the one control that has to be
    // under a thumb whatever the trace does.
    const step = await bubbleSort();
    const transport = within(step).getByRole('group', { name: 'Playback controls' }).parentElement;
    expect(transport?.className).toContain('fixed');
    // Not `bottom-0`: the site footer band owns those pixels, and the transport sits on top of
    // it rather than over it. `--footer-h` is the one number the two agree through.
    expect(transport?.className).toContain('bottom-[var(--footer-h)]');
    expect(transport?.className).toContain('lg:bottom-auto');
    expect(transport?.className).toContain('lg:static');
  });
});

describe('the listing on a phone', () => {
  it('shows the line that is running, with the rest a tap away', async () => {
    await bubbleSort();
    fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));
    const strip = screen.getByTestId('code-line');
    expect(strip).toHaveAttribute('aria-controls', 'code-sheet');
    expect(strip).toHaveAttribute('aria-expanded', 'false');
    // Closed, the strip is the one live line and nothing else; there is one listing on the page.
    expect(screen.getAllByTestId('code-panel')).toHaveLength(1);

    fireEvent.click(strip);
    expect(strip).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByTestId('code-panel')).toHaveLength(2);
    fireEvent.click(strip);
    expect(screen.getAllByTestId('code-panel')).toHaveLength(1);
  });

  it('names the line it is showing, so the number is not the only thing on screen', async () => {
    await bubbleSort();
    fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));
    const strip = screen.getByTestId('code-line');
    const number = within(strip).getAllByText(/^\d+$/)[0]?.textContent ?? '';
    expect(Number(number)).toBeGreaterThan(0);
    // The text beside it is that line of the source, not a label.
    expect(strip.textContent?.replace(number, '').trim().length ?? 0).toBeGreaterThan(2);
  });
});

describe('the scrubber', () => {
  it('labels the phases the page marks for itself', async () => {
    await bubbleSort('/sorting/comb-sort?seed=1');
    const axis = screen.getByTestId('step-axis');
    expect(within(axis).getByText('gap 7')).toBeInTheDocument();
    expect(within(axis).getByText('gap 1')).toBeInTheDocument();
  });

  it('stays plain on a page whose notes are not phases', async () => {
    await bubbleSort();
    expect(screen.queryByTestId('step-axis')).toBeNull();
  });
});
