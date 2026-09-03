import { aStar } from './aStar';
import { bellmanFord } from './bellmanFord';
import { bfs } from './bfs';
import { bfsShortestPath } from './bfsShortestPath';
import { dagShortestPath } from './dagShortestPath';
import { dijkstra } from './dijkstra';
import { floydWarshall } from './floydWarshall';
import { zeroOneBfs } from './zeroOneBfs';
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
  bfsShortestPath,
  dijkstra,
  bellmanFord,
  zeroOneBfs,
  dagShortestPath,
  aStar,
  floydWarshall,
];
