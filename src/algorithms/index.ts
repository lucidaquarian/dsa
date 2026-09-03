import { createRegistry } from '@/engine/registry';
import { linkedListAlgorithms } from './linkedList';
import { searchingAlgorithms } from './searching';
import { sortingAlgorithms } from './sorting';
import { stackQueueAlgorithms } from './stackQueue';
import { treeAlgorithms } from './trees';
import { graphAlgorithms } from './graphs';
import { gridAlgorithms } from './grids';
import { dpAlgorithms } from './dp';
import { hashingAlgorithms } from './hashing';
import { stringAlgorithms } from './strings';
import { heapAlgorithms } from './heaps';
import { heapSort } from './heaps/heapSort';

export const registry = createRegistry([
  ...sortingAlgorithms,
  ...searchingAlgorithms,
  ...linkedListAlgorithms,
  ...stackQueueAlgorithms,
  ...treeAlgorithms,
  ...heapAlgorithms,
  heapSort,
  ...graphAlgorithms,
  ...gridAlgorithms,
  ...dpAlgorithms,
  ...hashingAlgorithms,
  ...stringAlgorithms,
]);
