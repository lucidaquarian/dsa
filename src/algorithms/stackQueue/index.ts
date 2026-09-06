import { balancedBrackets } from './balancedBrackets';
import { lfuCache } from './lfuCache';
import { lruCache } from './lruCache';
import { minStack } from './minStack';
import { queueTwoStacks } from './queueTwoStacks';
import { stackTwoQueues } from './stackTwoQueues';
import { dequeOperations } from './deque';
import { postfixEval } from './postfixEval';
import { queueCircular } from './queueCircular';
import { queueOperations } from './queue';
import { shuntingYard } from './shuntingYard';
import { stackArray } from './stackArray';
import { stackOperations } from './stack';

export const stackQueueAlgorithms = [
  stackOperations,
  stackArray,
  queueOperations,
  queueCircular,
  dequeOperations,
  balancedBrackets,
  shuntingYard,
  postfixEval,
  minStack,
  queueTwoStacks,
  stackTwoQueues,
  lruCache,
  lfuCache,
];
