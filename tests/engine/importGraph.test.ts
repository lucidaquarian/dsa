import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Whether anything has put the 299 implementations back in the entry chunk.
 *
 * The split is all-or-nothing on the last eager edge: `src/algorithms/index.ts` is the barrel that
 * imports every page, so one import of it from anywhere `src/main.tsx` can reach drags 1.2 MB back
 * in, and nothing else in the suite would notice. The entry went from 1,959,598 bytes to 802,368
 * by removing that edge; this is what keeps it removed.
 *
 * The barrel itself is not deleted — the catalogue-wide tests sweep it, and they should, since
 * running all 299 is exactly what they are for. It is simply no longer reachable from the app.
 */
const SRC = path.resolve(import.meta.dirname, '../../src');

/**
 * The pages the first paint already needs, each drawing a real trace rather than a picture of
 * one. Both reach for bubble sort, which is why the second is allowed to be static at all: that
 * module is in the entry for the hero already, so the import adds a reference and not a copy.
 * The screen itself is not free — it costs 8.96 kB raw, 2.15 kB gzip, measured — but none of
 * that is the algorithm. Wanting any other algorithm here would mean loading it lazily.
 */
const ALLOWED = new Set(['components/HomePreview.tsx', 'components/SignInBackdrop.tsx']);

function filesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...filesUnder(full));
    else if (/\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

describe('what the entry chunk can reach', () => {
  it('imports the barrel from nowhere the app can reach', () => {
    const offenders: string[] = [];
    for (const file of filesUnder(SRC)) {
      const rel = path.relative(SRC, file).replace(/\\/g, '/');
      // Inside src/algorithms the barrel is the point; outside it, it is the regression.
      if (rel.startsWith('algorithms/')) continue;
      const text = readFileSync(file, 'utf8');
      if (text.includes("from '@/algorithms'")) offenders.push(rel);
    }
    expect(offenders.sort()).toEqual([]);
  });

  it('pulls a whole page into the entry from one place only, and names it', () => {
    // A static import of a page is not wrong — the hero needs one — but it puts that page in the
    // entry and makes its loader an INEFFECTIVE_DYNAMIC_IMPORT, so each one is a deliberate
    // choice recorded here rather than something that accumulates.
    //
    // What counts is importing a module that *defines* a page, not anything under the directory:
    // `graphs/generate` and `sorting/input` are shared input helpers, and the editor, the gallery
    // and the race legitimately use them without dragging an implementation in behind them.
    const pages = new Set(
      filesUnder(path.join(SRC, 'algorithms'))
        .filter((f) => readFileSync(f, 'utf8').includes('defineAlgorithm('))
        .map(
          (f) =>
            'algorithms/' +
            path.relative(path.join(SRC, 'algorithms'), f).replace(/\\/g, '/').replace(/\.ts$/, ''),
        ),
    );
    const eager: string[] = [];
    for (const file of filesUnder(SRC)) {
      const rel = path.relative(SRC, file).replace(/\\/g, '/');
      if (rel.startsWith('algorithms/')) continue;
      const text = readFileSync(file, 'utf8');
      for (const spec of text.matchAll(/from '@\/(algorithms\/[^']+)'/g)) {
        if (pages.has(spec[1] ?? '')) eager.push(rel);
      }
    }
    expect([...new Set(eager)].sort()).toEqual([...ALLOWED].sort());
  });
});
