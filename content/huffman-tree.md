# Huffman coding tree

## Intuition

A fixed-length code spends the same number of bits on every symbol, however rare. If some symbols are far commoner than others — and in real text they always are — that is waste: the common ones could be shorter if the rare ones were allowed to be longer.

Variable-length codes work only if the decoder can tell where one symbol ends, which a *prefix code* guarantees: no symbol's code is a prefix of another's. Any binary tree whose leaves are the symbols gives one for free: read left as 0 and right as 1 down to a leaf, and since leaves have no descendants, no code lies on the path to another.

So the question is which tree. A symbol's cost is its frequency times its depth, and pushing a subtree one level deeper adds one bit for every occurrence beneath it. The cheapest pair to push down is therefore the two lightest, and Huffman's method is exactly that, repeated: take the two smallest weights, join them under a node carrying their sum, put it back among the candidates, and stop when one tree is left.

The greedy choice is provably optimal: no other prefix code over the same frequencies uses fewer bits. The tree itself is not unique, since equal weights can be joined in either order.

## Pseudocode

```text
procedure HUFFMAN(freq)
  heap ← min-heap of Leaf(s, freq[s]) for each symbol s
  while heap.size > 1
    a ← heap.pop()                    // the two rarest remaining
    b ← heap.pop()
    heap.push(Node(a.weight + b.weight, left = a, right = b))
  return heap.pop()

procedure CODES(node, prefix)
  if node is a leaf
    emit(node.symbol, prefix)
  else
    CODES(node.left, prefix + "0")
    CODES(node.right, prefix + "1")
```

## Complexity

O(n log n) for n distinct symbols: n − 1 merges, each two pops and a push on a heap. Counting frequencies first is O(m) in the length of the text. O(n) space for the tree.

## When to use

As the entropy-coding stage of a compressor: DEFLATE and JPEG both end in Huffman codes.

## Pitfalls

The decoder needs the tree, so a small alphabet or a short message can cost more than it saves once the table is shipped. One distinct symbol is a real edge case: a code of length zero cannot be read, so it needs one bit. And the gain depends entirely on skew — over a flat distribution Huffman returns something no better than fixed-length.
