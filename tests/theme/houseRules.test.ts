// @vitest-environment node
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The chrome rules, enforced rather than written down.
 *
 * Every one of these was true of this codebase until the design review counted them: a
 * tracked-out uppercase label class stamped on fourteen panels, an eyebrow repeated on three
 * cards that said nothing different about any of them, and an arrow glued to five pieces of
 * link text. None of that is a bug a type checker or a renderer smoke test can see, and all of
 * it grows back one component at a time unless something fails when it does.
 *
 * These assertions read the source rather than the DOM on purpose. A rendered test only sees
 * the handful of components it mounted; the rule is about the whole tree.
 */

const SRC = path.join(process.cwd(), 'src');

/** Every `.ts`/`.tsx`/`.css` file under `src`, with its repository-relative path. */
function sources(): { file: string; text: string }[] {
  const out: { file: string; text: string }[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      if (!/\.(tsx?|css)$/.test(name)) continue;
      out.push({ file: path.relative(process.cwd(), full), text: readFileSync(full, 'utf8') });
    }
  };
  walk(SRC);
  return out;
}

/** A comment line never set anything; the rules are about declarations and markup. */
function withoutComments(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !/^\s*(\/\/|\*)/.test(line))
    .join('\n');
}

/** `file:line` for each line of `text` the pattern matches, so a failure names the site. */
function hits(file: string, text: string, pattern: RegExp): string[] {
  return withoutComments(text)
    .split('\n')
    .flatMap((line, i) => (pattern.test(line) ? [`${file}:${String(i + 1)} ${line.trim()}`] : []));
}

const FILES = sources();

describe('the chrome rules', () => {
  it('never shouts: no uppercase is set anywhere in the product', () => {
    // `text-transform: uppercase` in CSS, and Tailwind's `uppercase` utility in markup.
    const found = FILES.flatMap(({ file, text }) =>
      hits(file, text, /text-transform:\s*uppercase|\buppercase\b/),
    );
    expect(found).toEqual([]);
  });

  it('never tracks letters apart', () => {
    // Negative tracking tightens the three large steps and is wanted. Positive tracking is the
    // other half of the label recipe above, and there is no size here that asks for it.
    const found = FILES.flatMap(({ file, text }) =>
      hits(file, text, /tracking-\[0?\.\d+em\]|letter-spacing:\s*0?\.\d+em/),
    );
    expect(found).toEqual([]);
  });

  it('does not type capitals into the markup to get the same effect', () => {
    // The stylesheet was clean while `REFERENCE` and `STAGE 1` sat in the JSX as literals, which
    // is exactly how the first sweep missed them.
    const found = FILES.filter(({ file }) => file.endsWith('.tsx')).flatMap(({ file, text }) =>
      hits(file, text, />\s*[A-Z]{4,}(\s|\{|<)/),
    );
    expect(found).toEqual([]);
  });

  it('does not append an arrow to link or button text', () => {
    // `← →` names two keys in the shortcuts list and `→` is a link in a hash chain: both are
    // content. An arrow after a label is decoration, and it is the tell this removed.
    const found = FILES.filter(({ file }) => file.endsWith('.tsx')).flatMap(({ file, text }) =>
      hits(file, text, /[\w}'"]\s+→\s*$|[\w}'"]\s+→\s*['"<]/),
    );
    expect(found).toEqual([]);
  });

  it('sets type at six sizes and no others', () => {
    // Twenty-four sizes shipped before this, half of them within 2px of a neighbour, and 11px
    // alone appeared fifty-eight times. A scale only stays a scale if adding a twenty-fifth
    // size fails, because every one of those twenty-four was a reasonable local decision.
    const STEPS = new Set(['11px', '13px', '15px', '24px', '30px', '36px', '44px']);
    // A value label drawn inside a chart is sized to the drawing, not to the interface: forcing
    // a 9px axis label up to 13px would wreck a dense canvas. The exemption is narrow and named.
    const IN_CANVAS = new Set([...STEPS, '9px', '10px']);
    const found = FILES.filter(({ file }) => file.endsWith('.tsx')).flatMap(({ file, text }) => {
      const allowed = file.startsWith('src/renderers/') ? IN_CANVAS : STEPS;
      return [...withoutComments(text).matchAll(/text-\[([0-9.]+px)\]/g)]
        .filter((m) => !allowed.has(m[1] ?? ''))
        .map((m) => `${file} text-[${String(m[1])}]`);
    });
    expect([...new Set(found)].sort()).toEqual([]);
  });

  it('never reaches for a framework size name instead', () => {
    // `text-sm` is 14px, which is not a step; the point of spelling every size is that a size
    // off the scale is visible in the diff rather than hidden behind a word.
    const found = FILES.filter(({ file }) => file.endsWith('.tsx')).flatMap(({ file, text }) =>
      hits(file, text, /\btext-(xs|sm|base|lg|xl|[2-9]xl)\b/),
    );
    expect(found).toEqual([]);
  });

  it('joins nothing with a middle dot', () => {
    // "299 ALGORITHMS · 17 TOPICS" and "Bubble sort · 28 values" were both sentences wearing a
    // separator. A middle dot inside prose or a template string is the meta-string habit.
    const found = FILES.filter(({ file }) => file.endsWith('.tsx'))
      .flatMap(({ file, text }) => hits(file, text, /\}\s*·|·\s*\{/))
      // A browser tab title is not on-screen chrome, and "Sorting · AlgoGarden" is the
      // convention every tab uses to say which site it belongs to.
      .filter((hit) => !hit.includes('useDocumentTitle'));
    expect(found).toEqual([]);
  });
});
