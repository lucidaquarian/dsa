import { balancedBrackets } from './balancedBrackets';
import { dequeOperations } from './deque';
import { postfixEval } from './postfixEval';
import { queueOperations } from './queue';
import { shuntingYard } from './shuntingYard';
import { stackOperations } from './stack';

export const stackQueueAlgorithms = [
  stackOperations,
  queueOperations,
  dequeOperations,
  balancedBrackets,
  shuntingYard,
  postfixEval,
];
