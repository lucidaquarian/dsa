import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { editDistance, normalize, similarity, suggestFor } from '@/engine/suggest';

describe('bounded edit distance', () => {
  it('measures the usual cases', () => {
    expect(editDistance('kitten', 'sitting', 10)).toBe(3);
    expect(editDistance('same', 'same', 10)).toBe(0);
    expect(editDistance('', 'abc', 10)).toBe(3);
  });

  it('gives up rather than filling a matrix for a word that is nowhere near', () => {
    // The bound is what makes this affordable against 299 names on every keystroke. All it has
    // to promise is that an over-limit answer is reported as over the limit.
    expect(editDistance('bubble sort', 'aho corasick', 2)).toBeGreaterThan(2);
    expect(editDistance('a', 'aaaaaaaaaaaa', 3)).toBeGreaterThan(3);
  });
});

describe('similarity', () => {
  it('treats a prefix as a perfect lead', () => {
    expect(similarity('dijk', "Dijkstra's algorithm")).toBe(1);
  });

  it('sees through punctuation and case', () => {
    expect(normalize("Dijkstra's algorithm")).toBe('dijkstra s algorithm');
    expect(similarity('DIJKSTRAS ALGORITHM', "dijkstra's algorithm")).toBeGreaterThan(0.9);
  });

  it('scores a typo in the first word of a long name highly', () => {
    // "dijkstar" against the whole of "dijkstra's algorithm" is mostly a length mismatch, so the
    // leading slice is the reading that catches it.
    expect(similarity('dijkstar', "Dijkstra's algorithm")).toBeGreaterThan(0.6);
  });

  it('scores an unrelated word low', () => {
    expect(similarity('elephant', 'Bubble sort')).toBeLessThan(0.4);
  });
});

describe('what the search offers when nothing matches', () => {
  it('leads with the nearest name and follows with its topic', () => {
    const found = suggestFor('dijkstar', registry.all);
    expect(found[0]?.id).toBe('dijkstra');
    expect(found).toHaveLength(3);
    // The neighbours are where the page you wanted almost always is.
    expect(new Set(found.map((a) => a.category)).size).toBe(1);
  });

  it('offers nothing at all rather than three unrelated names', () => {
    expect(suggestFor('qqqqzzzz', registry.all)).toEqual([]);
    expect(suggestFor('', registry.all)).toEqual([]);
  });

  it('never repeats the page it led with', () => {
    const found = suggestFor('bubble sortt', registry.all);
    expect(found[0]?.id).toBe('bubble-sort');
    expect(new Set(found.map((a) => a.id)).size).toBe(found.length);
  });
});
