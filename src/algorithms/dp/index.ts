import { convexHullTrick } from './convexHullTrick';
import { digitDp } from './digitDp';
import { eggDrop } from './eggDrop';
import { knuthOptimization } from './knuthOptimization';
import { treeDiameterDp } from './treeDiameterDp';
import { treeIndependentSet } from './treeIndependentSet';
import { matrixChain } from './matrixChain';
import { climbingStairs } from './climbingStairs';
import { editDistance } from './editDistance';
import { knapsack1d } from './knapsack1d';
import { knapsack2d } from './knapsack2d';
import { lcs } from './lcs';
import { longestCommonSubstring } from './longestCommonSubstring';
import { longestPalindromicSubsequence } from './longestPalindromicSubsequence';
import { minCostPath } from './minCostPath';
import { palindromePartition } from './palindromePartition';
import { rodCutting } from './rodCutting';
import { targetSum } from './targetSum';
import { trianglePath } from './trianglePath';
import { uniquePaths } from './uniquePaths';
import { shortestCommonSupersequence } from './shortestCommonSupersequence';
import { unboundedKnapsack } from './unboundedKnapsack';
import { wordBreak } from './wordBreak';
import { coinChangeMin } from './coinChangeMin';
import { coinChangeWays } from './coinChangeWays';
import { fibMemo } from './fibMemo';
import { fibRecursive } from './fibRecursive';
import { fibSpaceOptimized } from './fibSpaceOptimized';
import { fibTabulation } from './fibTabulation';
import { houseRobber } from './houseRobber';
import { lisPatience } from './lisPatience';
import { lisQuadratic } from './lisQuadratic';

export const dpAlgorithms = [
  fibRecursive,
  fibMemo,
  fibTabulation,
  fibSpaceOptimized,
  climbingStairs,
  houseRobber,
  coinChangeWays,
  coinChangeMin,
  lisQuadratic,
  lisPatience,
  minCostPath,
  uniquePaths,
  trianglePath,
  rodCutting,
  targetSum,
  knapsack2d,
  knapsack1d,
  unboundedKnapsack,
  lcs,
  longestCommonSubstring,
  shortestCommonSupersequence,
  longestPalindromicSubsequence,
  editDistance,
  matrixChain,
  eggDrop,
  wordBreak,
  palindromePartition,
  digitDp,
  treeIndependentSet,
  treeDiameterDp,
  knuthOptimization,
  convexHullTrick,
];
