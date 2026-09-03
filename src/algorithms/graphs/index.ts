import { bfs } from './bfs';
import { bipartiteCheck } from './bipartiteCheck';
import { connectedComponents } from './components';
import { cycleDirected } from './cycleDirected';
import { cycleUndirected } from './cycleUndirected';
import { dfsRecursive } from './dfs';
import { dfsIterative } from './dfsIterative';
import { topoDfs } from './topoDfs';
import { topoKahn } from './topoKahn';

export const graphAlgorithms = [
  bfs,
  dfsRecursive,
  dfsIterative,
  connectedComponents,
  cycleUndirected,
  cycleDirected,
  bipartiteCheck,
  topoKahn,
  topoDfs,
];
