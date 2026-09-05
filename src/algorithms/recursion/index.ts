import { karatsuba } from './karatsuba';
import { nQueens } from './nQueens';
import { partitionEqualSubset } from './partition';
import { recursionTree } from './recursionTree';
import { strassen } from './strassen';
import { subsetSumBacktracking } from './subsetSum';

export const recursionAlgorithms = [
  recursionTree,
  subsetSumBacktracking,
  partitionEqualSubset,
  nQueens,
  karatsuba,
  strassen,
];
