# Set, clear, toggle and check a bit

## Intuition

A mask is a number built to name columns. The simplest one names a single column: `1 << p` walks a lone 1 leftwards from the rightmost place until it reaches position p, so `1 << 5` is 00100000. Everything else follows from combining that mask with a number, using an operator chosen for what it cannot do.

To set a bit, use OR. OR can only add 1s, so the named column becomes 1 and no other column can lose what it had. To clear one, invert the mask first: `~mask` is 1 everywhere except the named column, and AND can only remove 1s, so every column with a 1 in the mask passes through unchanged while the named one is forced to 0. To toggle, use XOR, which flips a column exactly where the mask has a 1 — and toggling twice returns the original number, because XOR undoes itself.

Checking is the same AND, read differently. `n & mask` wipes out every column but the named one, so the answer is whether anything survives. Testing against zero rather than against the mask is worth the habit: written that way it still works when the mask covers several columns and you want to know whether *any* is set.

The unifying idea is that each operation touches one column and leaves the other seven exactly as they were. That is what makes it safe to keep unrelated flags in the same number.

## Pseudocode

```text
procedure MASK-OPS(n, p)
  mask ← 1 shifted left p places      // a single 1 in column p
  SET     → n or mask                 // OR cannot remove a 1
  CLEAR   → n and (not mask)          // AND cannot add one
  TOGGLE  → n xor mask                // its own undo
  CHECK   → (n and mask) ≠ 0          // ≠ 0, not = mask
```

## Complexity

O(1) time and space: a shift and one operation, whatever the number.

## When to use

Permission and option flags, per-object boolean attributes, visited sets over small universes, and the state in a bitmask dynamic program.

## Pitfalls

Precedence bites first: `n & ~mask == 0` is not what it looks like, so bracket generously. Shifting by the width of the type or more is undefined in C and wraps in JavaScript. And `1 << 31` is negative in a signed 32-bit world — use an unsigned type, or the shift will surprise you at exactly one position.
