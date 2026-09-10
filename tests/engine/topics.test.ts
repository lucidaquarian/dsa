import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readProgress, recordProgress, resetProgress } from '@/engine/progress';
import { rankTopics } from '@/engine/topics';

const TOPICS = [
  { category: 'sorting', ids: ['s1', 's2'] },
  { category: 'graph', ids: ['g1', 'g2'] },
  { category: 'tree', ids: ['t1', 't2'] },
];

beforeEach(() => {
  localStorage.clear();
  resetProgress();
});

afterEach(() => {
  localStorage.clear();
  resetProgress();
});

const order = (): string[] => rankTopics(TOPICS, readProgress()).map((t) => t.category);

describe('which topics the grid leads with', () => {
  it('keeps the catalogue order on a first visit', () => {
    expect(order()).toEqual(['sorting', 'graph', 'tree']);
    expect(rankTopics(TOPICS, readProgress()).map((t) => t.state)).toEqual([
      'start',
      'start',
      'start',
    ]);
  });

  it('leads with a topic that has been started but not finished', () => {
    recordProgress('t1', 5, 40);
    expect(order()[0]).toBe('tree');
    expect(rankTopics(TOPICS, readProgress())[0]?.state).toBe('continue');
  });

  it('drops a finished topic to the back', () => {
    // A completed topic is the one card with nothing left to do on it, so leading with it would
    // spend the most prominent slot on the least useful destination.
    recordProgress('s1', 40, 40);
    recordProgress('s2', 40, 40);
    expect(order()).toEqual(['graph', 'tree', 'sorting']);
    expect(rankTopics(TOPICS, readProgress()).at(-1)?.state).toBe('complete');
  });

  it('counts what is done in each topic', () => {
    recordProgress('g1', 40, 40);
    recordProgress('g2', 3, 40);
    const graph = rankTopics(TOPICS, readProgress()).find((t) => t.category === 'graph');
    expect(graph?.done).toBe(1);
    expect(graph?.started).toBe(1);
    expect(graph?.state).toBe('continue');
  });
});
