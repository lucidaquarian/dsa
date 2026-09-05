# Treap (rotations by priority)

## Intuition

A treap holds two orderings at once: the keys obey the search-tree rule, and the priorities — drawn at random when a key arrives — obey the heap rule, so no child outranks its parent. For a given set of keys and priorities exactly one tree satisfies both: the highest priority has to be the root, that splits the keys in two, and the argument repeats on each side.

That uniqueness is the trick. The tree is the plain search tree you would have built by inserting the keys in decreasing priority order — a random order, because the priorities are random. So the shape is a random search tree whatever order the keys arrived in, and random search trees are shallow.

Insertion is therefore ordinary: descend by key, hang the new node on the slot the descent reaches, then rotate it up while its priority beats its parent's. A rotation lifts a node one level and leaves the key order untouched, which is how both rules hold at once.

## Pseudocode

```text
INSERT(root, key)
  give key a fresh random priority
  attach it at the empty slot an ordinary search-tree descent reaches
  while its parent has the smaller priority
    rotate the parent, lifting the node one level
```

## Complexity

- The shape is a random search tree. The chance that key i is an ancestor of key j is 1 over the number of keys between them inclusive; summing that harmonic series gives an expected depth near 2·ln n, about 1.39·log₂ n. Search, insert and delete are all O(log n) expected.
- An insert is one descent plus one rotation per level climbed, and the expected climb is constant, so rotations are not the cost.
- The worst case is still O(n), since an unlucky draw can order the priorities with the keys. Space is one number per node.

## When to use

- A balanced search tree you can write from memory: no colours, heights or case analysis.
- Splitting and joining by key, which makes ordered sets and ranked selection easy.
- Prefer red-black or AVL when the worst case must be guaranteed, not expected.

## Pitfalls

- Priorities must be independent of the keys, or an adversary can hand you a chain.
- Ties break uniqueness: two equal priorities leave a shape that depends on the arrival order.
- Dropping the priority test leaves a tree that is still sorted, so only a heap-order check notices.
