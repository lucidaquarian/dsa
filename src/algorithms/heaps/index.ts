import { buildHeap } from './buildHeap';
import { heapExtract } from './heapExtract';
import { heapInsert } from './heapInsert';
import { kWayMerge } from './kWayMerge';
import { medianStream } from './medianStream';
import { topK } from './topK';

export const heapAlgorithms = [heapInsert, heapExtract, buildHeap, topK, kWayMerge, medianStream];
