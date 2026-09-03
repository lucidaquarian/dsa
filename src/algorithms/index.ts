import { createRegistry } from '@/engine/registry';
import { linkedListAlgorithms } from './linkedList';
import { searchingAlgorithms } from './searching';
import { sortingAlgorithms } from './sorting';
import { stackQueueAlgorithms } from './stackQueue';
import { treeAlgorithms } from './trees';

export const registry = createRegistry([
  ...sortingAlgorithms,
  ...searchingAlgorithms,
  ...linkedListAlgorithms,
  ...stackQueueAlgorithms,
  ...treeAlgorithms,
]);
