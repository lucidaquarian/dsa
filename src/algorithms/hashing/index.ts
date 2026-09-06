import { anagramGroups } from './anagramGroups';
import { bloomFilter } from './bloomFilter';
import { hashChaining } from './chaining';
import { consistentHashing } from './consistentHashing';
import { hashDivision } from './division';
import { cuckooHashing } from './cuckooHashing';
import { doubleHashing } from './doubleHashing';
import { frequencyCount } from './frequencyCount';
import { linearProbing } from './linearProbing';
import { hashMultiplication } from './multiplication';
import { hashPolynomial } from './polynomial';
import { quadraticProbing } from './quadraticProbing';
import { twoSum } from './twoSum';

export const hashingAlgorithms = [
  hashDivision,
  hashMultiplication,
  hashPolynomial,
  hashChaining,
  linearProbing,
  quadraticProbing,
  doubleHashing,
  twoSum,
  anagramGroups,
  frequencyCount,
  bloomFilter,
  consistentHashing,
  cuckooHashing,
];
