import type { AlgorithmMeta } from '@/engine/registry';
import type { SortInput } from './types';
import { bogoSort } from './bogoSort';
import { bubbleSort } from './bubbleSort';
import { bucketSort } from './bucketSort';
import { cocktailSort } from './cocktailSort';
import { combSort } from './combSort';
import { countingSort } from './countingSort';
import { gnomeSort } from './gnomeSort';
import { insertionSort } from './insertionSort';
import { introSort } from './introSort';
import { countInversions } from './countInversions';
import { mergeSort } from './mergeSort';
import { quickSort } from './quickSort';
import { radixMsd } from './radixMsd';
import { radixSort } from './radixSort';
import { selectionSort } from './selectionSort';
import { shellSort } from './shellSort';
import { stabilityDemo } from './stabilityDemo';
import { timSort } from './timSort';

export const sortingAlgorithms = [
  bubbleSort,
  insertionSort,
  selectionSort,
  cocktailSort,
  gnomeSort,
  combSort,
  shellSort,
  mergeSort,
  countInversions,
  quickSort,
  timSort,
  introSort,
  countingSort,
  bucketSort,
  radixSort,
  radixMsd,
  bogoSort,
  stabilityDemo,
];

/**
 * The sorts that can appear in the side-by-side race. A lane draws one array of bars, so the
 * distribution sorts that build buckets alongside the values have a second panel with nowhere
 * to go. A sort tagged `unbounded` is left out for a different reason: the race waits for
 * every lane to finish, and one that may never finish would leave the field hanging.
 */
export const racingSorts: AlgorithmMeta<'array', SortInput>[] = sortingAlgorithms.filter(
  (a): a is AlgorithmMeta<'array', SortInput> =>
    a.structure === 'array' && !a.tags.includes('unbounded'),
);
