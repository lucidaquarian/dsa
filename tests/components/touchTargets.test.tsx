import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen, within } from '@testing-library/react';
import type React from 'react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';

/**
 * What a finger can hit.
 *
 * Measured in a browser at 390px with a coarse pointer, every route in the product had controls
 * under the 24px WCAG 2.2 asks for: the step scrubber at 20px tall with a 14px thumb, the
 * breadcrumb links at 17px, the race standings at 18px, the graph editor's edge handles at 20px.
 * axe passed all of them — the target-size rule ran and reported no violation — which is the
 * limit of what a rule can say about a small target that happens to be spaced far enough from its
 * neighbours. A finger still misses it.
 *
 * The remedy is a `@media (pointer: coarse)` block, so this reads the CSS and holds the sizes in
 * it at the minimum. It cannot check the rendered box: jsdom loads no stylesheet and evaluates no
 * media query, so what is asserted here is that the rule says 24 or more. The box itself is
 * measured by `pnpm check:layout`, which reads it out of Chromium under a coarse pointer at 390
 * and 768 — this file is still the one that fails fast when the rule is deleted.
 */

const css = readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');

const MIN = 24;

/** The body of the coarse-pointer block, brace-matched from its `@media` line. */
function coarseBlock(): string {
  const start = css.search(/@media \(pointer: coarse\)\s*\{/);
  if (start === -1) throw new Error('no `@media (pointer: coarse)` block in src/index.css');
  const from = css.indexOf('{', start);
  let depth = 0;
  for (let i = from; i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}') {
      depth--;
      if (depth === 0) return css.slice(from + 1, i);
    }
  }
  throw new Error('unbalanced braces in the coarse-pointer block');
}

/** `selector { … prop: 44px … }` → 44. */
function size(block: string, selector: string, prop: string): number {
  const rule = new RegExp(
    `${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`,
  ).exec(block);
  if (!rule?.[1]) throw new Error(`no rule for ${selector} under a coarse pointer`);
  const value = new RegExp(`(?:^|;|\\s)${prop}:\\s*(\\d+(?:\\.\\d+)?)px`).exec(rule[1]);
  if (!value?.[1]) throw new Error(`${selector} sets no ${prop} under a coarse pointer`);
  return Number(value[1]);
}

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

describe('a coarse pointer gets targets it can hit', () => {
  const block = coarseBlock();

  it('raises the sliders, whose thumb is the real target', () => {
    // The scrubber is the main control on the algorithm page, and on a phone it is the one a
    // thumb reaches for most.
    expect(size(block, '.range', 'height')).toBeGreaterThanOrEqual(44);
    expect(size(block, '.range::-webkit-slider-thumb', 'height')).toBeGreaterThanOrEqual(20);
    expect(size(block, '.range::-moz-range-thumb', 'height')).toBeGreaterThanOrEqual(20);
  });

  it('raises a row of text links to the minimum', () => {
    expect(size(block, '.tap', 'min-height')).toBeGreaterThanOrEqual(MIN);
  });

  it('raises the graph editor, whose edge controls are drawn from SVG attributes', () => {
    // The handle is a radius, so the box is twice it.
    expect(size(block, '.edge-handle', 'r') * 2).toBeGreaterThanOrEqual(MIN);
    expect(size(block, '.edge-hit', 'stroke-width')).toBeGreaterThanOrEqual(MIN);
  });

  it('leaves the pointer alone', () => {
    // The same values outside the block would make a clumsy control with a mouse, so the sizes
    // this file checks must live inside the media query and nowhere else.
    const outside = css.replace(block, '');
    expect(/\.tap\s*\{/.test(outside), '.tap is defined only for a coarse pointer').toBe(false);
    expect(/\.range\s*\{[^}]*height:\s*44px/.test(outside), '.range keeps its 20px').toBe(false);
  });
});

/**
 * The rule is only worth anything where it is applied, so this names the rows the measurement
 * found and checks each still opts in. It asserts a class rather than a box for the same reason
 * as above: jsdom has no stylesheet and no layout.
 */
describe('the rows a finger has to hit opt into the minimum', () => {
  it('marks the breadcrumb and the stage pill on an algorithm page', async () => {
    await arrive(<App initialPath="/sorting/bubble-sort?seed=2" />);
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    for (const link of within(crumbs).getAllByRole('link')) expect(link).toHaveClass('tap');
    expect(screen.getByRole('link', { name: /^Stage 1/ })).toHaveClass('tap');
  });

  it('marks the strip that is the only way to the code on a narrow screen', () => {
    // The listing is a pane beside the drawing on a wide screen and this one row on a phone, so
    // on a phone it is the whole target: a tap that misses it is a reader who cannot see the
    // code at all. 48 rather than 24 because it is a row of monospaced text, where the line box
    // is what the finger aims at.
    render(<App initialPath="/sorting/bubble-sort?seed=2" />);
    const strip = screen.getByTestId('code-line');
    expect(strip).toHaveClass('tap');
    expect(strip.className).toContain('min-h-[48px]');
  });

  it('marks the home page shortcuts', () => {
    render(<App initialPath="/" />);
    for (const name of [/Follow the curriculum/, /Race the sorters/, /Draw a graph/]) {
      expect(screen.getByRole('link', { name })).toHaveClass('tap');
    }
  });

  it('marks the way back out of a topic', () => {
    render(<App initialPath="/sorting" />);
    expect(screen.getByRole('link', { name: '← All categories' })).toHaveClass('tap');
  });

  it('marks every lane in the race standings', async () => {
    await arrive(
      <App initialPath="/race?seed=5&size=6&algos=bubble-sort,merge-sort" />,
      'race-lanes',
    );
    const standings = screen.getByTestId('race-standings');
    const links = within(standings).getAllByRole('link');
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toHaveClass('tap');
  });
});
