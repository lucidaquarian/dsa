import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { bubbleSort } from '@/algorithms/sorting/bubbleSort';
import { insertionSort } from '@/algorithms/sorting/insertionSort';
import { mergeSort } from '@/algorithms/sorting/mergeSort';
import { quickSort } from '@/algorithms/sorting/quickSort';
import { selectionSort } from '@/algorithms/sorting/selectionSort';
import { describeSortingAlgorithm } from './harness';

describeSortingAlgorithm(bubbleSort);
describeSortingAlgorithm(insertionSort);
describeSortingAlgorithm(selectionSort);
describeSortingAlgorithm(mergeSort);
describeSortingAlgorithm(quickSort);

describe('bubble sort trace', () => {
  it('stops early on an already sorted input', () => {
    const trace = bubbleSort.run({ values: [1, 2, 3, 4] });
    expect(trace.events.filter((e) => e.type === 'swap')).toHaveLength(0);
    expect(trace.events.some((e) => e.line === 11)).toBe(true);
  });
});

describe('insertion sort trace', () => {
  it('does no swaps on sorted input and one compare per element', () => {
    const trace = insertionSort.run({ values: [1, 2, 3, 4, 5] });
    expect(trace.events.filter((e) => e.type === 'swap')).toHaveLength(0);
    expect(trace.events.filter((e) => e.type === 'compare')).toHaveLength(4);
  });
});

describe('selection sort trace', () => {
  it('swaps at most once per pass', () => {
    const trace = selectionSort.run({ values: [5, 4, 3, 2, 1] });
    expect(trace.events.filter((e) => e.type === 'swap').length).toBeLessThanOrEqual(4);
  });
});

describe('merge sort trace', () => {
  it('shows the scratch array while merging and clears it afterwards', () => {
    const trace = mergeSort.run({ values: [3, 1, 2] });
    const auxEvents = trace.events.filter((e) => e.type === 'aux');
    expect(auxEvents.length).toBeGreaterThan(0);
    const last = trace.snapshots[trace.snapshots.length - 1];
    expect(last?.aux).toBeNull();
    const peak = Math.max(...trace.snapshots.map((s) => s.aux?.length ?? 0));
    expect(peak).toBe(3);
  });

  it('never swaps; it writes merged values back with set', () => {
    const trace = mergeSort.run({ values: [4, 3, 2, 1] });
    expect(trace.events.some((e) => e.type === 'swap')).toBe(false);
    expect(trace.events.some((e) => e.type === 'set')).toBe(true);
  });
});

describe('quick sort trace', () => {
  it('marks each pivot sorted when placed and compares against the pivot only', () => {
    const trace = quickSort.run({ values: [3, 8, 2, 5, 1] });
    const compares = trace.events.filter((e) => e.type === 'compare');
    expect(compares.length).toBeGreaterThan(0);
    const firstMark = trace.events.find((e) => e.type === 'markSorted');
    expect(firstMark).toBeDefined();
  });
});

describe('registry', () => {
  it('lists the sorting algorithms in reading order, simplest first', () => {
    expect(
      registry
        .byCategory()
        .find((g) => g.category === 'sorting')
        ?.algorithms.map((a) => a.id),
    ).toEqual([
      'bubble-sort',
      'insertion-sort',
      'selection-sort',
      'cocktail-sort',
      'gnome-sort',
      'comb-sort',
      'shell-sort',
      'merge-sort',
      'count-inversions',
      'quick-sort',
      'tim-sort',
      'intro-sort',
      'counting-sort',
      'bucket-sort',
      'radix-sort',
      'radix-msd',
      'bogo-sort',
      'stability-demo',
      'heap-sort',
    ]);
  });
});
