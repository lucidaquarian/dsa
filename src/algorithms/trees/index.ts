import { bstDelete } from './bstDelete';
import { bstInsert } from './bstInsert';
import { bstSearch } from './bstSearch';
import { bstTraversal } from './bstTraversal';
import { avlInsert } from './avlInsert';
import { expressionTree } from './expressionTree';
import { fenwickTree } from './fenwickTree';
import { huffmanTree } from './huffman';
import { segmentTree } from './segmentTree';
import { segmentTreeLazy } from './segmentTreeLazy';
import { treeMeasure } from './treeMeasure';
import { treeMirror } from './treeMirror';
import { treePathSum } from './treePathSum';
import { treeSerialise } from './treeSerialise';

export const treeAlgorithms = [
  bstInsert,
  bstSearch,
  bstDelete,
  bstTraversal,
  avlInsert,
  treeMeasure,
  treeMirror,
  treePathSum,
  treeSerialise,
  expressionTree,
  huffmanTree,
  segmentTree,
  segmentTreeLazy,
  fenwickTree,
];
