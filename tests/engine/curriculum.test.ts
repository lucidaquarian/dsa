import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import {
  CURRICULUM,
  LEVELS,
  LEVEL_BLURBS,
  LEVEL_LABELS,
  curriculumOrder,
  nextInCurriculum,
  stageOf,
} from '@/engine/curriculum';

describe('curriculum', () => {
  it('places every algorithm exactly once', () => {
    const order = curriculumOrder();
    expect(new Set(order).size).toBe(order.length);
    expect([...order].sort()).toEqual(registry.all.map((a) => a.id).sort());
  });

  it('has a unique id, a goal, and at least one algorithm per stage', () => {
    const ids = CURRICULUM.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const stage of CURRICULUM) {
      expect(stage.id).toMatch(/^[a-z0-9-]+$/);
      expect(stage.title.length).toBeGreaterThan(0);
      expect(stage.goal.endsWith('.')).toBe(true);
      expect(stage.algorithms.length).toBeGreaterThan(0);
    }
  });

  it('only depends on earlier stages', () => {
    const seen = new Set<string>();
    for (const stage of CURRICULUM) {
      for (const prerequisite of stage.prerequisites) {
        expect(seen).toContain(prerequisite);
      }
      seen.add(stage.id);
    }
  });

  it('runs from beginner to advanced without going back', () => {
    const rank = CURRICULUM.map((s) => LEVELS.indexOf(s.level));
    expect(rank).toEqual([...rank].sort((a, b) => a - b));
    expect(rank[0]).toBe(0);
    expect(rank.at(-1)).toBe(LEVELS.length - 1);
    for (const level of LEVELS) {
      expect(LEVEL_LABELS[level].length).toBeGreaterThan(0);
      expect(LEVEL_BLURBS[level].length).toBeGreaterThan(0);
      expect(CURRICULUM.some((s) => s.level === level)).toBe(true);
    }
  });

  it('starts with a quadratic sort and ends with linear-time pattern matching', () => {
    const order = curriculumOrder();
    expect(order[0]).toBe('bubble-sort');
    // The last page moved from KMP to Manacher when the linear-time string pages were added.
    // Both ends of the pin still say the same thing: a quadratic sort first, and a pattern
    // algorithm that reuses what it has already matched last.
    expect(order.at(-1)).toBe('manacher');
    // Binary search only makes sense once sorting has been seen.
    expect(order.indexOf('binary-search')).toBeGreaterThan(order.indexOf('bubble-sort'));
    // Dijkstra needs a priority queue, and Rabin-Karp needs hashing.
    expect(order.indexOf('dijkstra')).toBeGreaterThan(order.indexOf('heap-extract-min'));
    expect(order.indexOf('rabin-karp')).toBeGreaterThan(order.indexOf('hash-polynomial'));
  });

  it('looks up the stage and the next page for any algorithm', () => {
    expect(stageOf('bubble-sort')?.id).toBe('first-sorts');
    expect(stageOf('nope')).toBeUndefined();
    expect(nextInCurriculum('bubble-sort')).toBe('insertion-sort');
    // The last page of a stage points at the first page of the next one.
    expect(nextInCurriculum('selection-sort')).toBe('linear-search');
    expect(nextInCurriculum('kmp')).toBe('z-algorithm');
    expect(nextInCurriculum('manacher')).toBeUndefined();
    expect(nextInCurriculum('nope')).toBeUndefined();
  });
});
