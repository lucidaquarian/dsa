import { createRegistry } from '@/engine/registry';
import { sortingAlgorithms } from './sorting';

export const registry = createRegistry([...sortingAlgorithms]);
