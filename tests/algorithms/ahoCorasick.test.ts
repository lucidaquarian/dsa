import { describe, expect, it } from 'vitest';
import { ahoCorasick, buildFailures, buildTrie } from '@/algorithms/strings/ahoCorasick';
import { allMatches, cleanPatterns, generateAhoInput } from '@/algorithms/strings/ahoInput';
import type { Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1);

const result = (value: unknown): Record<string, unknown> =>
  (value ?? {}) as Record<string, unknown>;

const lastAux = (trace: Trace, name: string): Record<string, unknown> => {
  const snapshot = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
  return result(snapshot.auxiliary[name]?.state);
};

/** What the page reports, as "pattern@start" pairs, sorted so order is not part of the claim. */
const reported = (text: string, patterns: string): string[] => {
  const value = String(lastAux(ahoCorasick.run({ text, patterns }), 'search').matches);
  return value === 'none' ? [] : value.split(' ').sort();
};

/** The same answer from matching each pattern separately — the method this one replaces. */
const expected = (text: string, patterns: string): string[] =>
  allMatches(text, cleanPatterns(patterns))
    .map((m) => `${m.pattern}@${String(m.end - m.pattern.length + 1)}`)
    .sort();

describe('Aho-Corasick', () => {
  it('finds every occurrence of every pattern, checked one pattern at a time', () => {
    for (const seed of SEEDS) {
      const input = generateAhoInput(seed);
      expect(reported(input.text, input.patterns), `seed ${String(seed)}`).toEqual(
        expected(input.text, input.patterns),
      );
    }
  });

  it('reports a pattern that ends inside another one', () => {
    // The textbook case, and the reason the output sets are inherited along failure links: "he"
    // ends inside "she", so a walk that only reported the node it landed on would miss it.
    expect(reported('ushers', 'he,she,his,hers')).toEqual(['he@2', 'hers@2', 'she@1']);
    // Overlapping occurrences of the same pattern, which a scan that restarted would also miss.
    expect(reported('aaaa', 'aa')).toEqual(['aa@0', 'aa@1', 'aa@2']);
    expect(reported('abcabcab', 'abc,bca,cab')).toEqual(expected('abcabcab', 'abc,bca,cab'));
  });

  it('marks the whole span of every match in the text, not just where it ends', () => {
    // The walk knows a match only by the position it ends at, so the span has to be worked back
    // from the pattern's length — and every earlier match has to stay marked as later ones arrive.
    const trace = ahoCorasick.run({ text: 'ushers', patterns: 'he,she,his,hers' });
    const snapshot = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
    const panel = snapshot.panels.find((one) => one.name === 'text');
    const marked = new Set(
      (panel?.kind === 'array' ? panel.state.highlights : [])
        .filter((h) => h.style === 'found')
        .flatMap((h) => h.indices),
    );
    // "she" at 1, "he" at 2, "hers" at 2 — the union covers everything but the leading "u".
    expect([...marked].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
  });

  it('agrees on inputs chosen to break a careless walk', () => {
    const cases: [string, string][] = [
      ['ushers', 'he,she,his,hers'],
      ['aaaaab', 'aa,aaa,ab'],
      ['mississippi', 'iss,sip,ppi'],
      ['thethenthe', 'the,then,hen'],
      ['abc', 'xyz'],
      ['a', 'a'],
      ['aaa', 'a'],
      ['banana', 'ana,nan'],
    ];
    for (const [text, patterns] of cases)
      expect(reported(text, patterns), `${text} / ${patterns}`).toEqual(expected(text, patterns));
  });

  it('reads the text once, however many patterns there are', () => {
    // The whole claim. Running a single-pattern search per pattern finds the same occurrences and
    // reads the text once per pattern, so only the count separates the two.
    for (const seed of SEEDS) {
      const input = generateAhoInput(seed);
      const stats = lastAux(ahoCorasick.run(input), 'search');
      expect(Number(stats['characters read']), `seed ${String(seed)}`).toBe(input.text.length);
      // Fallbacks never move the text pointer, and each one strictly shortens the current path,
      // so across the scan there cannot be more of them than characters read.
      expect(Number(stats['failure fallbacks'])).toBeLessThanOrEqual(input.text.length);
    }
  });

  it('builds one trie whose size is the patterns, not their sum', () => {
    // Shared prefixes are the reason the trie is worth building; "he" and "hers" share two nodes.
    const stats = lastAux(
      ahoCorasick.run({ text: 'ushers', patterns: 'he,she,his,hers' }),
      'search',
    );
    const total = 'he'.length + 'she'.length + 'his'.length + 'hers'.length;
    expect(Number(stats['trie nodes'])).toBeLessThan(total + 1);
    expect(buildTrie(['he', 'she', 'his', 'hers']).size).toBe(Number(stats['trie nodes']));
  });

  it('points each failure link at the longest suffix that is also a prefix', () => {
    // Checked against the definition rather than against the construction: for every node, walk
    // its own suffixes from longest to shortest and take the first that is a node in the trie.
    for (const seed of SEEDS) {
      const patterns = cleanPatterns(generateAhoInput(seed).patterns);
      const nodes = buildTrie(patterns);
      const { fail } = buildFailures(nodes);
      for (const path of nodes.keys()) {
        if (path === '') continue;
        let want = '';
        for (let start = 1; start < path.length; start++) {
          const suffix = path.slice(start);
          if (nodes.has(suffix)) {
            want = suffix;
            break;
          }
        }
        expect(fail.get(path), `seed ${String(seed)}: ${path}`).toBe(want);
      }
    }
  });

  it('gives each node the patterns ending at it and everything its failure target reports', () => {
    for (const seed of SEEDS) {
      const patterns = cleanPatterns(generateAhoInput(seed).patterns);
      const nodes = buildTrie(patterns);
      const { out } = buildFailures(nodes);
      for (const path of nodes.keys()) {
        if (path === '') continue;
        // Every pattern that is a suffix of this node's path should be reported here.
        const want = patterns.filter((p) => path.endsWith(p)).sort();
        expect([...(out.get(path) ?? [])].sort(), `seed ${String(seed)}: ${path}`).toEqual(want);
      }
    }
  });

  it('generates pattern sets where one pattern ends inside another', () => {
    // Without that, every failure link points at the root and the page shows nothing interesting.
    let withNested = 0;
    for (const seed of SEEDS) {
      const patterns = cleanPatterns(generateAhoInput(seed).patterns);
      const nodes = buildTrie(patterns);
      const { fail } = buildFailures(nodes);
      if ([...fail.values()].some((target) => target !== '')) withNested++;
    }
    expect(withNested).toBe(SEEDS.length);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = generateAhoInput(seed);
      const a = ahoCorasick.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(ahoCorasick.run(input).events));
      expectValidLineReferences(ahoCorasick, a);
    }
    for (const input of [
      { text: '', patterns: '' },
      { text: 'abc', patterns: '' },
      { text: '', patterns: 'ab' },
      { text: 'abc', patterns: 'xyz' },
      { text: 'aaaa', patterns: 'a,aa,aaa' },
    ])
      expectValidLineReferences(ahoCorasick, ahoCorasick.run(input));
  });
});
