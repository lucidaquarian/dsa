import { buildHeap } from './buildHeap';
import { daryHeap } from './daryHeap';
import { heapExtract } from './heapExtract';
import { heapInsert } from './heapInsert';
import { indexedPq } from './indexedPq';
import { kWayMerge } from './kWayMerge';
import { medianStream } from './medianStream';
import { topK } from './topK';

export const heapAlgorithms = [
  heapInsert,
  heapExtract,
  buildHeap,
  topK,
  kWayMerge,
  medianStream,
  daryHeap,
  indexedPq,
];
