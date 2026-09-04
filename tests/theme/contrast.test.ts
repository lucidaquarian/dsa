import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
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
});
