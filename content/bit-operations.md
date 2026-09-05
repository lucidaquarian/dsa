# Binary representation and bitwise operators

## Intuition

A number written in binary is a row of columns, each worth twice the one to its right. The number is the sum of the columns holding a 1, so 180 is 10110100 because 128 + 32 + 16 + 4 comes to 180.

The bitwise operators work on those columns and nothing else. AND puts a 1 in a column only where both operands have one, so it can only take 1s away. OR puts a 1 where either has one, so it can only add them. XOR puts a 1 exactly where the two disagree, which makes it a record of the difference — and its own undo, since applying the same operand twice restores the original. NOT flips every column, which on a fixed width is the same as subtracting from the largest value that width can hold.

No column ever consults its neighbours. That is what separates these from addition, where a carry travels leftwards and each column depends on all those to its right.

Shifts are the exception, and they move whole rows rather than combining them. Sliding one column left doubles the number, because every 1 moves to a column worth twice as much; sliding right halves it. Both lose something at the edge: a left shift pushes the top bit off, and a right shift discards the remainder.

## Pseudocode

```text
procedure APPLY(op, a, b)
  for each column i from the top down            // no carries, so any order works
    if op = AND then out[i] ← a[i] and b[i]
    if op = OR  then out[i] ← a[i] or b[i]
    if op = XOR then out[i] ← a[i] ≠ b[i]
    if op = NOT then out[i] ← 1 − a[i]
  for a shift, out[i] ← a[i ± 1]                 // the edge column becomes 0
  return out
```

## Complexity

One machine instruction each, on operands the processor handles whole: O(1) time and space, whatever the values.

## When to use

Packing small fields into one number, flag sets, hashing, checksums, and anywhere the alternative is an array of booleans.

## Pitfalls

Width matters. A left shift that overflows the type silently drops the top bit, and in JavaScript the bitwise operators work on 32 bits regardless of the width you had in mind. Right shifts of negative numbers differ between the arithmetic and logical forms. And operator precedence is a trap: `a & b == c` parses as `a & (b == c)`.
