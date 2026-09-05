import { boyerMoore } from './boyerMoore';
import { kmp } from './kmp';
import { manacher } from './manacher';
import { naiveSearch } from './naiveSearch';
import { rabinKarp } from './rabinKarp';
import { zAlgorithm } from './zAlgorithm';

export const stringAlgorithms = [naiveSearch, kmp, rabinKarp, zAlgorithm, boyerMoore, manacher];
