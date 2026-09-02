import { createRegistry } from '@/engine/registry';
import { searchingAlgorithms } from './searching';
import { sortingAlgorithms } from './sorting';

export const registry = createRegistry([...sortingAlgorithms, ...searchingAlgorithms]);
