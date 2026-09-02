import { describe, expect, it } from 'vitest';
import { bubbleSort } from '@/algorithms/sorting/bubbleSort';
import { registry } from '@/algorithms';
import { describeSortingAlgorithm } from './harness';

describeSortingAlgorithm(bubbleSort);

describe('bubble sort trace', () => {
  it('stops early on an already sorted input', () => {
    const trace = bubbleSort.run({ values: [1, 2, 3, 4] });
    expect(trace.events.filter((e) => e.type === 'swap')).toHaveLength(0);
    expect(trace.events.some((e) => e.line === 11)).toBe(true);
  });

  it('is registered', () => {
    expect(registry.byId('bubble-sort')).toBe(bubbleSort);
  });
});
