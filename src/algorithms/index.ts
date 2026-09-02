import { createRegistry } from '@/engine/registry';
import { linkedListAlgorithms } from './linkedList';
import { searchingAlgorithms } from './searching';
import { sortingAlgorithms } from './sorting';

export const registry = createRegistry([
  ...sortingAlgorithms,
  ...searchingAlgorithms,
  ...linkedListAlgorithms,
]);
