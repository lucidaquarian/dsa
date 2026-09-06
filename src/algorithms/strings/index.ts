import { ahoCorasick } from './ahoCorasick';
import { radixTree } from './radixTree';
import { rope } from './rope';
import { trie } from './trie';
import { anagramCheck } from './anagramCheck';
import { boyerMoore } from './boyerMoore';
import { kasaiLcp } from './kasaiLcp';
import { kmp } from './kmp';
import { longestRepeatedSubstring } from './longestRepeated';
import { manacher } from './manacher';
import { naiveSearch } from './naiveSearch';
import { palindromeCheck } from './palindromeCheck';
import { rabinKarp } from './rabinKarp';
import { runLengthEncoding } from './runLength';
import { stringCompression } from './stringCompression';
import { suffixArray } from './suffixArray';
import { suffixAutomaton } from './suffixAutomaton';
import { suffixTree } from './suffixTree';
import { zAlgorithm } from './zAlgorithm';

export const stringAlgorithms = [
  naiveSearch,
  kmp,
  rabinKarp,
  zAlgorithm,
  boyerMoore,
  manacher,
  palindromeCheck,
  suffixArray,
  kasaiLcp,
  longestRepeatedSubstring,
  anagramCheck,
  runLengthEncoding,
  stringCompression,
  ahoCorasick,
  trie,
  radixTree,
  suffixTree,
  suffixAutomaton,
  rope,
];
