# Serialise and rebuild a tree

## Intuition

A tree lives in pointers, which do not survive being written to a file or sent down a socket. Serialising turns it into a flat sequence; deserialising must get the *same* tree back — not merely the same values.

The obvious attempt fails. Write the nodes in preorder and you get a list that a search tree can be rebuilt from, but only because its ordering rule tells you where each value belongs. For a tree with no such rule, preorder alone is ambiguous: several different shapes produce the same sequence, and nothing in it says where one subtree stops and the next begins.

The fix is to write the gaps down too. Every missing child gets a marker — `#` here. Now the sequence records the shape as well as the values, and rebuilding needs no cleverness at all: read one token; if it is a marker, this slot is empty; otherwise make the node, then fill its left child from what comes next, then its right. The recursion consumes tokens strictly left to right, and each call takes exactly the run of tokens belonging to its subtree.

That symmetry is the whole idea. The writer emits node-then-left-then-right; the reader consumes node-then-left-then-right. As long as both agree, the tokens divide themselves and no index arithmetic or delimiter counting is needed.

The page makes the claim testable by throwing the original tree away before rebuilding. What comes back was built from the string and nothing else.

The markers cost one per empty slot, and a tree of *n* nodes has exactly *n* + 1 of those, so the sequence is about twice the length of the values — the price of recording the shape.

## Pseudocode

```text
function SERIALISE(n, out)
  if n = null: out.append('#'); return
  out.append(n.value)
  SERIALISE(n.left, out); SERIALISE(n.right, out)

function DESERIALISE(tokens)
  t ← tokens.pop_front()
  if t = '#': return null
  n ← Node(t)
  n.left ← DESERIALISE(tokens); n.right ← DESERIALISE(tokens)
  return n
```

## Complexity

O(n) time both ways, one token per node and per gap. Space is O(n) for the sequence and O(h) for the recursion.

## When to use

Caching a tree, sending one between processes, or writing a test fixture that pins a shape rather than a set of values.

## Pitfalls

Omitting the markers and assuming a search tree. Using a value that could occur as data for the marker. And reversing either half of the reader's order, which quietly builds a mirror.
