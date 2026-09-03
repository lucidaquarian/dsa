import { kmp } from './kmp';
import { naiveSearch } from './naiveSearch';
import { rabinKarp } from './rabinKarp';

export const stringAlgorithms = [naiveSearch, kmp, rabinKarp];
