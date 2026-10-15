import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSubset, subsetSchema, suffixSums, type SubsetInput } from './subsetInput';

const source = `function subsetSum(values: number[], target: number): boolean {
  const rest = suffixSums(values);                 // what is still available from i onwards
  function go(i: number, sum: number): boolean {
    if (sum === target) return true;               // done, whatever is left
    if (i === values.length || sum > target) return false;
    if (sum + rest[i] < target) return false;      // even taking everything falls short
    if (go(i + 1, sum + values[i])) return true;   // take values[i]
    return go(i + 1, sum);                         // or leave it
  }
  return go(0, 0);
}
`;

export const subsetSumBacktracking = defineAlgorithm({
  id: 'subset-sum-backtracking',
  name: 'Subset sum by backtracking',
  category: 'backtracking',
  structure: 'array',
  complexity: { time: { best: 'O(n)', average: 'O(2^n)', worst: 'O(2^n)' }, space: 'O(n)' },
  tags: ['backtracking', 'pruning', 'subset'],
  source: { ts: source },
  inputSchema: subsetSchema,
  generateInput: (seed) => generateSubset(seed),
  run(input: SubsetInput) {
    const values = input.values;
    const target = input.target;
    const t = ArrayTracer.fromValues(values);
    const rest = suffixSums(values);
    const chosen: number[] = [];
    let nodes = 0;
    // Calls that returned false without recursing — which is not the same as branches cut, since
    // an arrival at the end of the list is counted here too and had nothing below it to cut.
    // That is why the closing sentence and the panel row say the walk turned back rather than
    // that it cut anything.
    let pruned = 0;

    const show = (sum: number): void => {
      t.auxiliary('search', 'map', {
        target,
        'sum so far': sum,
        taken: chosen.length === 0 ? '—' : chosen.map((i) => String(values[i] ?? 0)).join(' + '),
        'turned back at': pruned,
      });
    };

    t.line(2)
      .say(
        `Every value is either in the subset or out of it, which is a binary tree of 2^${String(values.length)} ` +
          'choices. Walking it in full is hopeless for long lists, so the point is not the walk ' +
          'but the two tests that let whole branches be dropped unexamined.',
      )
      .note('start');
    show(0);

    const go = (i: number, sum: number): boolean => {
      nodes++;
      t.highlight(chosen, 'path');
      if (sum === target) {
        t.line(4)
          .say(`The chosen values add to ${String(target)}. Nothing left to decide.`)
          .highlight(chosen, 'found');
        show(sum);
        return true;
      }
      if (i === values.length) {
        pruned++;
        t.line(5)
          .say(`Out of values with ${String(sum)}, not ${String(target)}. Back out.`)
          .pointer('i', null);
        show(sum);
        return false;
      }
      t.line(5)
        .say(`At value ${String(values[i] ?? 0)}: the sum so far is ${String(sum)}.`)
        .pointer('i', i);
      show(sum);

      if (sum > target) {
        pruned++;
        t.line(5)
          .say(
            `${String(sum)} is already past ${String(target)} and every value is positive, so ` +
              'nothing below this point can help. Cut the whole branch.',
          )
          .highlight([i], 'error');
        show(sum);
        return false;
      }
      if (sum + (rest[i] ?? 0) < target) {
        pruned++;
        t.line(6)
          .say(
            `Taking every value from here adds only ${String(rest[i] ?? 0)}, reaching ` +
              `${String(sum + (rest[i] ?? 0))} — short of ${String(target)}. Cut the branch.`,
          )
          .highlight([i], 'error');
        show(sum);
        return false;
      }

      chosen.push(i);
      t.line(7)
        .say(`Take ${String(values[i] ?? 0)}.`)
        .highlight(chosen, 'path');
      show(sum + (values[i] ?? 0));
      if (go(i + 1, sum + (values[i] ?? 0))) return true;

      chosen.pop();
      t.line(8)
        .say(
          `Nothing worked with ${String(values[i] ?? 0)} taken, so put it back and try the ` +
            'branch that leaves it out.',
        )
        .highlight(chosen, 'path');
      show(sum);
      return go(i + 1, sum);
    };

    const found = go(0, 0);
    t.pointer('i', null);
    t.highlight([], 'error');

    if (found) {
      t.highlight(chosen, 'found');
      // The three reasons are why a call turns back, so they are named only when a call did. A
      // target met by taking values straight down the list turns back at none, and listing the
      // reasons beside that nought would be a claim about no call at all.
      t.line(4)
        .say(
          `Found: ${chosen.map((i) => String(values[i] ?? 0)).join(' + ')} = ${String(target)}. ` +
            `The walk looked at ${plural(nodes, 'partial subset')} and turned back at ` +
            `${String(pruned)} of them without looking any deeper` +
            (pruned > 0
              ? ': the sum had passed the target, the values left could not reach it, or the ' +
                'list had run out.'
              : '.') +
            ` A full walk would visit ${String(2 ** (values.length + 1) - 1)} partial subsets ` +
            `to reach the ${String(2 ** values.length)} complete ones.`,
        )
        .auxiliary('result', 'map', {
          found: true,
          subset: chosen.map((i) => String(values[i] ?? 0)).join(' + '),
          'partial subsets tried': nodes,
          'turned back at': pruned,
        });
      return t.finish();
    }

    t.line(10)
      .say(
        `No subset adds to ${String(target)}. That is a proof, not a failure to find one: every ` +
          `branch was either followed or shown to be hopeless. ${plural(nodes, 'partial subset')} ` +
          `looked at, turning back at ${String(pruned)} of them without looking any deeper, ` +
          `against the ${String(2 ** (values.length + 1) - 1)} a full walk would visit.`,
      )
      .auxiliary('result', 'map', {
        found: false,
        'partial subsets tried': nodes,
        'turned back at': pruned,
      });
    return t.finish();
  },
});
