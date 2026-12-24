import { readFileSync } from 'node:fs';
import path from 'node:path';
import { themes, type PrismTheme } from 'prism-react-renderer';
import { describe, expect, it } from 'vitest';
import {
  CODE_COMMENT_DARK,
  CODE_OVERRIDES_DARK,
  CODE_OVERRIDES_LIGHT,
} from '@/components/CodePanel';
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
   * `.btn-on` — the quieter "this toggle is on" that the race's algorithm chips and the graph
   * editor's view tabs wear. Its background is translucent, so what it composites to is decided
   * by whatever is underneath, and both of those sit on a card.
   */
  it('reads the accent ink on the tint a toggle wears when it is on', () => {
    const soft = rgbaPair('color-accent-soft');
    const [inkLight, inkDark] = pair('color-accent-ink');
    const [raisedLight, raisedDark] = pair('color-surface-raised');
    const [softLight, softDark] = soft;
    expect(
      contrast(inkLight, composite(softLight ?? [], raisedLight ?? '')),
      'light',
    ).toBeGreaterThanOrEqual(AA);
    expect(
      contrast(inkDark, composite(softDark ?? [], raisedDark ?? '')),
      'dark',
    ).toBeGreaterThanOrEqual(AA);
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

/**
 * Dichromacy simulation, after Viénot, Brettel & Mollon (1999): convert to LMS, flatten the
 * missing cone's axis onto the other two, convert back. The matrices are an approximation, so
 * the first test below pins them against behaviour everyone can check — red and green both
 * become olive for the red-green types, and blue survives all three.
 */
const RGB_TO_LMS = [
  [17.8824, 43.5161, 4.11935],
  [3.45565, 27.1554, 3.86714],
  [0.0299566, 0.184309, 1.46709],
];
const LMS_TO_RGB = [
  [0.080944, -0.130504, 0.116721],
  [-0.0102485, 0.0540194, -0.113615],
  [-0.000365294, -0.00412163, 0.693513],
];

const PROJECTIONS = {
  protanopia: [
    [0, 2.02344, -2.52581],
    [0, 1, 0],
    [0, 0, 1],
  ],
  deuteranopia: [
    [1, 0, 0],
    [0.494207, 0, 1.24827],
    [0, 0, 1],
  ],
  tritanopia: [
    [1, 0, 0],
    [0, 1, 0],
    [-0.395913, 0.801109, 0],
  ],
} as const;

type Vision = keyof typeof PROJECTIONS;

const VISIONS = Object.keys(PROJECTIONS) as Vision[];

function apply(matrix: readonly (readonly number[])[], v: number[]): number[] {
  return matrix.map((row) => row.reduce((sum, k, i) => sum + k * (v[i] ?? 0), 0));
}

/** Inverse of `channel`: linear light back to an 8-bit sRGB component. */
function encode(c: number): number {
  const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(v * 255)));
}

function simulate(hex: string, vision: Vision): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? Array.from(h, (c) => c + c).join('') : h;
  const rgb = [0, 2, 4].map((i) => channel(parseInt(full.slice(i, i + 2), 16)));
  const seen = apply(LMS_TO_RGB, apply(PROJECTIONS[vision], apply(RGB_TO_LMS, rgb)));
  return `#${seen.map((c) => encode(c).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Pairs that collapse for at least one kind of colour blindness, and are therefore NOT allowed
 * to rely on colour alone. This is not a list of defects to be recoloured away: ten states do
 * not fit in the roughly two dimensions dichromacy leaves, and every one of the 45 pairs shares
 * a legend on some page of the catalogue, so no assignment of ten hues clears them all.
 *
 * The list exists so that a *new* collapse has to be noticed and argued for. Anything added here
 * needs a second, non-colour channel wherever the two can appear together, and `HANDLED` below
 * records which ones have one. The two lists say different things and are kept apart on purpose:
 * this one is the measurement, and stays true whatever the renderers do about it.
 */
const COLLAPSES_UNDER_DICHROMACY: readonly string[] = [
  'active/error',
  'compare/visited',
  'sorted/swap',
  'compare/found',
  'found/path',
  'error/found',
  'active/found',
  'default/path',
];
// Eight, down from eleven. Re-mixing four fills off Tailwind's stock ramp — a deeper blue for
// `compare`, bronze for `active`, graphite for `default`, an oxide red for `error` — separated
// three pairs that used to collapse: `active/sorted`, `compare/path` and `default/sorted`. That
// was a side effect of moving the palette off the framework's defaults rather than the aim, and
// it is the argument for measuring the whole set on every change instead of spot-checking the
// pair you happened to touch. `swap` and `sorted` did not move: their delta-E and their collapse
// are both pinned below, and that pair is what a sorting page turns on.

/**
 * Collapses that are answered by a second channel the colour blindness cannot take away, rather
 * than left to colour. Each entry names where to look.
 *
 * Two of eight. The rest are real and unhandled — a page drawing both halves of one of those
 * pairs is telling a dichromat less than it is telling everyone else.
 */
const HANDLED: Readonly<Record<string, string>> = {
  // The settled cap, inside a bar at its free end. `ArrayRenderer`.
  'sorted/swap': 'ArrayRenderer draws a cap on a settled bar',
  // One mark per shape, across all seven structure kinds: a ring outside a node, a dash along an
  // edge, a hatch across a rectangle (bar, string cell, table cell, hash slot). What actually
  // draws it is checked by `tests/renderers/secondChannel.test.tsx`, which sweeps the catalogue —
  // this entry once said "GraphRenderer rings a visited node" while forty-eight pages in the
  // other six kinds drew the same purple with nothing on it.
  'compare/visited': 'a node is ringed, an edge dashed, a rectangle hatched',
};

describe('state colours under colour blindness', () => {
  /** Hue angle in L*a*b*, which is where "these are the same colour, differently lit" lives. */
  const hueOf = (hex: string): number => {
    const [, a, b] = lab(hex);
    return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  };

  it('simulates the three dichromacies the way they are known to behave', () => {
    // The matrices are an approximation, so pin them against behaviour anyone can check.
    for (const vision of ['protanopia', 'deuteranopia'] as const) {
      // Red and green land on one hue line — the red-green axis is gone outright. What is left
      // is lightness and chroma, which is why the two are still far apart overall, and why
      // separating a pair by lightness is the only recolouring that ever helps.
      const red = hueOf(simulate('#ff0000', vision));
      const green = hueOf(simulate('#00ff00', vision));
      expect(Math.abs(red - green), `${vision} folds red onto green`).toBeLessThan(2);
      // Blue is carried by a cone none of these two is missing, so it comes through untouched.
      expect(simulate('#0000ff', vision)).toBe('#0000ff');
    }
    // Tritanopia is the other axis: it leaves red and green as far apart as they started, which
    // is what proves these are three different simulations rather than one applied three times.
    expect(
      Math.abs(hueOf(simulate('#ff0000', 'tritanopia')) - hueOf(simulate('#00ff00', 'tritanopia'))),
    ).toBeGreaterThan(100);
    // A grey has no colour to lose, under any of them.
    for (const vision of VISIONS) {
      expect(deltaE(simulate('#808080', vision), '#808080'), vision).toBeLessThan(1);
    }
  });

  it('allows only the collapses already known about', () => {
    const found: string[] = [];
    for (const index of [0, 1] as const) {
      for (let i = 0; i < FILL_TOKENS.length; i++) {
        for (let j = i + 1; j < FILL_TOKENS.length; j++) {
          const one = FILL_TOKENS[i] ?? 'default';
          const two = FILL_TOKENS[j] ?? 'default';
          const a = pair(`color-state-${one}`)[index];
          const b = pair(`color-state-${two}`)[index];
          const worst = Math.min(...VISIONS.map((v) => deltaE(simulate(a, v), simulate(b, v))));
          if (worst < MIN_DELTA_E) found.push([one, two].sort().join('/'));
        }
      }
    }
    // Sorted and de-duplicated so the failure message is the diff and nothing else.
    expect([...new Set(found)].sort()).toEqual([...COLLAPSES_UNDER_DICHROMACY].sort());
  });

  it('only claims to have handled pairs that actually collapse', () => {
    // A handled entry for a pair that reads apart fine would be a second channel nobody needs,
    // and a sign the palette moved under it.
    for (const key of Object.keys(HANDLED)) {
      expect(COLLAPSES_UNDER_DICHROMACY, `${key} is a real collapse`).toContain(key);
    }
  });

  it('holds the pair a sorting page turns on, and says how it is held', () => {
    // Amber against lime is ΔE 46 apart for normal vision and about 6 for a red-green
    // dichromat: the clearest pair on the page becomes one of the closest. Colour cannot be
    // what separates them, so `ArrayRenderer` caps a settled bar and `CanvasLegend` caps the
    // swatch that explains it. If this pair ever does separate under simulation, the cap can be
    // reconsidered — and this assertion is what will say so.
    const [swapLight] = pair('color-state-swap');
    const [sortedLight] = pair('color-state-sorted');
    expect(deltaE(swapLight, sortedLight)).toBeGreaterThan(40);
    const worst = Math.min(
      ...VISIONS.map((v) => deltaE(simulate(swapLight, v), simulate(sortedLight, v))),
    );
    expect(worst).toBeLessThan(MIN_DELTA_E);
  });
});

/**
 * The active line is drawn with a tint over the panel, and until this was measured nobody had
 * checked what the syntax colours do on top of it. Two of them failed: Night Owl's keyword
 * purple at 4.08:1, and VS Light's number green at 3.90:1. axe found neither on its own — it
 * only sees the tokens that happen to be on the highlighted line of the page it is looking at.
 */

/** `--name: light-dark(rgba(r, g, b, a), rgba(...));` → the two colours, as [r,g,b,a]. */
function rgbaPair(name: string): [number[], number[]] {
  const re = new RegExp(
    `--${name}:\\s*light-dark\\(\\s*rgba\\(([^)]+)\\),\\s*rgba\\(([^)]+)\\)`,
    'i',
  );
  const match = re.exec(css);
  if (!match?.[1] || !match[2]) throw new Error(`no light-dark rgba pair for --${name}`);
  const parse = (raw: string): number[] => raw.split(',').map((p) => Number(p.trim()));
  return [parse(match[1]), parse(match[2])];
}

/** `over` composited under `tint`, which is what the browser paints for a highlighted line. */
function composite(tint: number[], over: string): string {
  const a = tint[3] ?? 1;
  const h = over.replace('#', '');
  const base = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return `#${base
    .map((c, i) => Math.round(c * (1 - a) + (tint[i] ?? 0) * a))
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('')}`;
}

describe('code on the line the playback is pointing at', () => {
  const schemes = [
    { name: 'light', index: 0, theme: themes.vsLight, overrides: CODE_OVERRIDES_LIGHT },
    { name: 'dark', index: 1, theme: themes.nightOwl, overrides: CODE_OVERRIDES_DARK },
  ] as const;

  /** What a token is actually painted as, after the app's replacements. */
  const painted = (
    entry: PrismTheme['styles'][number],
    overrides: Readonly<Record<string, string>>,
  ): string => {
    const hit = Object.keys(overrides).find((type) => entry.types.includes(type));
    return hit === undefined ? rgbHex(entry.style.color ?? '') : (overrides[hit] ?? '');
  };

  const backgrounds = (index: 0 | 1): { panel: string; highlight: string } => {
    const panel = pair('color-surface-raised')[index];
    return { panel, highlight: composite(rgbaPair('color-code-line')[index], panel) };
  };

  it('reads every token of both themes, on the panel and on the tinted line', () => {
    for (const { name, index, theme, overrides } of schemes) {
      const { panel, highlight } = backgrounds(index);
      for (const entry of theme.styles) {
        const colour = painted(entry, overrides);
        if (!/^#[0-9a-f]{6}$/i.test(colour)) continue;
        const where = `${name}: ${entry.types.join('/')} ${colour}`;
        expect(contrast(colour, panel), `${where} on the panel`).toBeGreaterThanOrEqual(AA);
        expect(contrast(colour, highlight), `${where} on the active line`).toBeGreaterThanOrEqual(
          AA,
        );
      }
    }
  });

  it('keeps no override that is not fixing a real failure', () => {
    // Otherwise a replacement outlives the problem it was for, and the theme drifts away from
    // what its author intended for no reason anyone can point at.
    for (const { name, index, theme, overrides } of schemes) {
      const { panel, highlight } = backgrounds(index);
      for (const [type, replacement] of Object.entries(overrides)) {
        const entry = theme.styles.find((e) => e.types.includes(type));
        expect(entry, `${name}: ${type} is a token the theme actually has`).toBeDefined();
        const shipped = rgbHex(entry?.style.color ?? '');
        const worstShipped = Math.min(contrast(shipped, panel), contrast(shipped, highlight));
        expect(
          worstShipped,
          `${name}: ${type} ships at ${shipped} and needs replacing`,
        ).toBeLessThan(AA);
        const worstNew = Math.min(contrast(replacement, panel), contrast(replacement, highlight));
        expect(worstNew, `${name}: ${type} replacement ${replacement}`).toBeGreaterThanOrEqual(AA);
      }
    }
  });

  it('still names the override that started all this', () => {
    // The oldest of them, kept under its own name; it was the half-fix that showed the tinted
    // line had never been measured at all.
    expect(CODE_COMMENT_DARK).toBe(CODE_OVERRIDES_DARK.comment);
  });
});
