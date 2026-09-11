import { readFileSync } from 'node:fs';
import path from 'node:path';
import { themes } from 'prism-react-renderer';
import { describe, expect, it } from 'vitest';
import { CODE_COMMENT_DARK } from '@/components/CodePanel';
import { STATE_TOKENS } from '@/theme/tokens';

// Vitest runs from the repository root, and the Tailwind plugin empties `?raw` CSS imports.
const css = readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');

/**
 * The palette lives in CSS, so this reads it back and checks the pairs that carry
 * text meet WCAG AA (4.5:1) in both schemes. Renderers draw `--color-state-X-ink`
 * on `--color-state-X`, and muted text sits on each of the three surfaces.
 */

/** `--name: light-dark(#aaa, #bbb);` → the two hex values. */
function pair(name: string): [string, string] {
  const match = new RegExp(
    `--${name}:\\s*light-dark\\((#[0-9a-f]{3,8}),\\s*(#[0-9a-f]{3,8})\\)`,
    'i',
  ).exec(css);
  if (!match?.[1] || !match[2]) throw new Error(`no light-dark pair for --${name}`);
  return [match[1], match[2]];
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? Array.from(h, (c) => c + c).join('') : h;
  const [r, g, b] = [0, 2, 4].map((i) => channel(parseInt(full.slice(i, i + 2), 16)));
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

/** `rgb(99, 119, 119)`, as the syntax themes write their colours, to `#637777`. */
function rgbHex(value: string): string {
  const match = /rgb\((\d+),\s*(\d+),\s*(\d+)\)/.exec(value);
  if (!match) return value;
  return `#${[1, 2, 3].map((i) => Number(match[i]).toString(16).padStart(2, '0')).join('')}`;
}

const AA = 4.5;

describe('colour tokens', () => {
  it('computes known contrast ratios', () => {
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrast('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    // Symmetric, and tolerant of the shorthand form.
    expect(contrast('#000', '#fff')).toBeCloseTo(21, 5);
  });

  it('reads text on every state colour in both schemes', () => {
    for (const token of STATE_TOKENS) {
      const [bgLight, bgDark] = pair(`color-state-${token}`);
      const [inkLight, inkDark] = pair(`color-state-${token}-ink`);
      expect(contrast(inkLight, bgLight), `${token} (light)`).toBeGreaterThanOrEqual(AA);
      expect(contrast(inkDark, bgDark), `${token} (dark)`).toBeGreaterThanOrEqual(AA);
    }
  });

  it('reads muted text on every surface in both schemes', () => {
    const [mutedLight, mutedDark] = pair('color-ink-muted');
    const [inkLight, inkDark] = pair('color-ink');
    for (const surface of ['color-surface', 'color-surface-raised', 'color-surface-alt']) {
      const [light, dark] = pair(surface);
      expect(contrast(mutedLight, light), `muted on ${surface} (light)`).toBeGreaterThanOrEqual(AA);
      expect(contrast(mutedDark, dark), `muted on ${surface} (dark)`).toBeGreaterThanOrEqual(AA);
      expect(contrast(inkLight, light), `ink on ${surface} (light)`).toBeGreaterThanOrEqual(AA);
      expect(contrast(inkDark, dark), `ink on ${surface} (dark)`).toBeGreaterThanOrEqual(AA);
    }
  });

  it('reads pointer labels, which are drawn as text on the surfaces', () => {
    const [pointerLight, pointerDark] = pair('color-state-pointer');
    for (const surface of ['color-surface', 'color-surface-raised', 'color-surface-alt']) {
      const [light, dark] = pair(surface);
      expect(contrast(pointerLight, light), `pointer on ${surface} (light)`).toBeGreaterThanOrEqual(
        AA,
      );
      expect(contrast(pointerDark, dark), `pointer on ${surface} (dark)`).toBeGreaterThanOrEqual(
        AA,
      );
    }
  });

  it('reads white on the accent, which every primary button uses', () => {
    const [accentLight, accentDark] = pair('color-accent');
    expect(contrast('#ffffff', accentLight)).toBeGreaterThanOrEqual(AA);
    expect(contrast('#ffffff', accentDark)).toBeGreaterThanOrEqual(AA);
  });

  /**
   * The syntax theme is a dependency's, so it is not in the CSS the rest of this file
   * reads. Night Owl's own comment colour is 3.69:1 on the panel, which is why CodePanel
   * overrides it; this holds the override at AA and would fail if it were dropped.
   */
  it('reads code comments on the panel they are drawn on', () => {
    const [, raisedDark] = pair('color-surface-raised');
    expect(contrast(CODE_COMMENT_DARK, raisedDark), 'the override').toBeGreaterThanOrEqual(AA);

    const shipped = themes.nightOwl.styles.find((entry) => entry.types.includes('comment'));
    const colour = rgbHex(shipped?.style.color ?? '');
    expect(contrast(colour, raisedDark), 'Night Owl unmodified').toBeLessThan(AA);
  });

  it('reads the light syntax theme, which needs no override', () => {
    const [raisedLight] = pair('color-surface-raised');
    const shipped = themes.vsLight.styles.find((entry) => entry.types.includes('comment'));
    expect(contrast(rgbHex(shipped?.style.color ?? ''), raisedLight)).toBeGreaterThanOrEqual(AA);
  });
});

/**
 * Perceptual distance in CIE L*a*b*, which is where "these two look alike" lives — contrast
 * ratio does not answer it, because two colours of the same lightness and different hue have a
 * ratio of about 1 and are perfectly easy to tell apart.
 */
function lab(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? Array.from(h, (c) => c + c).join('') : h;
  const [r, g, b] = [0, 2, 4].map((i) => channel(parseInt(full.slice(i, i + 2), 16)));
  const x = (0.4124 * (r ?? 0) + 0.3576 * (g ?? 0) + 0.1805 * (b ?? 0)) / 0.95047;
  const y = 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
  const z = (0.0193 * (r ?? 0) + 0.1192 * (g ?? 0) + 0.9505 * (b ?? 0)) / 1.08883;
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

function deltaE(a: string, b: string): number {
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/**
 * `pointer` is excluded: it is drawn as a triangle and a name in text on the surface, never as
 * a fill beside the others, and the test above already holds it readable there. Every other
 * token can end up on two shapes side by side.
 */
const FILL_TOKENS = STATE_TOKENS.filter((t) => t !== 'pointer');

/**
 * Far enough apart that two adjacent bars read as two states rather than as one state lit
 * differently. Set just under the closest pair the palette actually ships — `default` against
 * `muted`, two greys that deliberately sit near each other because both mean "nothing is
 * happening here" — so the bar is real but does not demand the palette be spread wider than
 * its meanings are.
 */
const MIN_DELTA_E = 18;

describe('state colours are tellable apart', () => {
  it('measures a known perceptual distance', () => {
    expect(deltaE('#ffffff', '#ffffff')).toBeCloseTo(0, 5);
    // Black to white is the full lightness range.
    expect(deltaE('#000000', '#ffffff')).toBeCloseTo(100, 0);
  });

  it('keeps every pair of fills apart, in both schemes', () => {
    // The defect this guards. Amber meant "a value is being written" long before the design
    // review asked for swaps in amber too; shipping both would have put one swatch against two
    // states in the same legend, which is worse than the red it replaced.
    for (const [scheme, index] of [
      ['light', 0],
      ['dark', 1],
    ] as const) {
      for (let i = 0; i < FILL_TOKENS.length; i++) {
        for (let j = i + 1; j < FILL_TOKENS.length; j++) {
          const one = FILL_TOKENS[i] ?? 'default';
          const two = FILL_TOKENS[j] ?? 'default';
          const a = pair(`color-state-${one}`)[index];
          const b = pair(`color-state-${two}`)[index];
          expect(deltaE(a, b), `${one} vs ${two} (${scheme})`).toBeGreaterThanOrEqual(MIN_DELTA_E);
        }
      }
    }
  });

  it('gives a swap its own colour, and leaves red to mean an error', () => {
    // Named rather than derived: this is the design review's decision, and a later edit that
    // quietly put swaps back on red should have to delete a test that says why.
    const [swapLight] = pair('color-state-swap');
    const [errorLight] = pair('color-state-error');
    expect(deltaE(swapLight, errorLight)).toBeGreaterThan(40);
    // Settled bars use the same green the sidebar and the eyebrows use.
    expect(pair('color-state-sorted')[0]).toBe(pair('color-sprout')[0]);
  });
});
