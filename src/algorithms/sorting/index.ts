import { bubbleSort } from './bubbleSort';
import { bucketSort } from './bucketSort';
import { cocktailSort } from './cocktailSort';
import { combSort } from './combSort';
import { countingSort } from './countingSort';
import { gnomeSort } from './gnomeSort';
import { insertionSort } from './insertionSort';
import { introSort } from './introSort';
import { mergeSort } from './mergeSort';
import { quickSort } from './quickSort';
import { radixMsd } from './radixMsd';
import { radixSort } from './radixSort';
import { selectionSort } from './selectionSort';
import { shellSort } from './shellSort';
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
  quickSort,
  timSort,
  introSort,
  countingSort,
  bucketSort,
  radixSort,
  radixMsd,
];

/**
 * The sorts that can appear in the side-by-side race. A lane draws one array of bars, so the
 * distribution sorts that build buckets alongside the values have a second panel with nowhere
 * to go, and are left to their own pages.
 */
export const racingSorts = sortingAlgorithms.filter((a) => a.structure === 'array');
