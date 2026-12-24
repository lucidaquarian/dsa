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
