import { createRegistry } from '@/engine/registry';
import { arrayAlgorithms } from './arrays';
import { matrixAlgorithms } from './matrix';
import { linkedListAlgorithms } from './linkedList';
import { searchingAlgorithms } from './searching';
import { sortingAlgorithms } from './sorting';
import { stackQueueAlgorithms } from './stackQueue';
import { treeAlgorithms } from './trees';
import { graphAlgorithms } from './graphs';
import { gridAlgorithms } from './grids';
import { backtrackingAlgorithms } from './backtracking';
import { recursionAlgorithms } from './recursion';
import { enumerationAlgorithms } from './enumeration';
import { greedyAlgorithms } from './greedy';
import { intervalAlgorithms } from './intervals';
import { numberAlgorithms } from './numbers';
import { sieveAlgorithms } from './sieves';
import { countingAlgorithms } from './counting';
import { complexityAlgorithms } from './complexity';
import { bitAlgorithms } from './bits';
import { geometryAlgorithms } from './geometry';
import { dpAlgorithms } from './dp';
import { hashingAlgorithms } from './hashing';
import { stringAlgorithms } from './strings';
import { heapAlgorithms } from './heaps';
import { heapSort } from './heaps/heapSort';

export const registry = createRegistry([
  ...sortingAlgorithms,
  ...searchingAlgorithms,
  ...arrayAlgorithms,
  ...matrixAlgorithms,
  ...linkedListAlgorithms,
  ...stackQueueAlgorithms,
  ...treeAlgorithms,
  ...heapAlgorithms,
  heapSort,
  ...graphAlgorithms,
  ...gridAlgorithms,
  ...recursionAlgorithms,
  ...enumerationAlgorithms,
  ...backtrackingAlgorithms,
  ...greedyAlgorithms,
  ...intervalAlgorithms,
  ...dpAlgorithms,
  ...hashingAlgorithms,
  ...stringAlgorithms,
  ...numberAlgorithms,
  ...sieveAlgorithms,
  ...countingAlgorithms,
  ...bitAlgorithms,
  ...geometryAlgorithms,
  ...complexityAlgorithms,
]);
