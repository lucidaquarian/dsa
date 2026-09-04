# Static array: read, write, insert, delete

## Intuition

An array is a run of equally sized slots laid end to end in memory. That single fact explains everything else about it.

Because the slots are contiguous and the same size, the address of index *i* is the start plus *i* times the slot size. That is one multiply and one add, whatever *i* is and however long the array is — which is why reading and writing are constant time and stay that way as the array grows.

The same fact makes the middle expensive. There is no gap to insert into: to put a value at index *i*, every value from *i* onwards has to move up one slot first. Deleting leaves a hole that has to be closed the same way. Both cost one move per value after the index, so inserting at the front of a long array is as slow as reading it end to end.

The shifts also have a direction. Making room must copy from the back forwards, or each move overwrites the value it is about to need. Closing a gap must go from the front backwards, for the same reason mirrored.

## Pseudocode

```text
procedure READ(a, at)       return a[at]        // address = base + at × size
procedure WRITE(a, at, v)   a[at] ← v           // the same arithmetic

procedure INSERT(a, at, v)
  grow a by one slot
  for i ← length(a) − 1 down to at + 1          // from the back
    a[i] ← a[i − 1]
  a[at] ← v

procedure DELETE(a, at)
  for i ← at to length(a) − 2                   // from the front
    a[i] ← a[i + 1]
  shrink a by one slot
```

## Complexity

Read and write are O(1). Insert and delete at index *i* cost n − i moves: O(1) at the very end, O(n) at the front, O(n) in the average and worst cases. Space is O(1) beyond the array itself.

## When to use

Whenever access by position dominates and the shape rarely changes: lookup tables, image and audio buffers, matrices, the backing store of nearly every other structure. Contiguity also streams into cache well, which often matters more in practice than the operation counts do.

## Pitfalls

Shifting in the wrong direction quietly smears one value across the range. Inserting in a loop turns an O(n) job into O(n²). And an array cannot actually grow — the next page is about the structure that pretends otherwise.
