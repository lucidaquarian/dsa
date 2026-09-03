import { createRegistry } from '@/engine/registry';
import { linkedListAlgorithms } from './linkedList';
import { searchingAlgorithms } from './searching';
import { sortingAlgorithms } from './sorting';
import { stackQueueAlgorithms } from './stackQueue';

export const registry = createRegistry([
  ...sortingAlgorithms,
  ...searchingAlgorithms,
  ...linkedListAlgorithms,
  ...stackQueueAlgorithms,
]);
