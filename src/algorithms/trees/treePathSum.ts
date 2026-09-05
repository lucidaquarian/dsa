import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import { generatePathSumInput, pathSumSchema, type PathSumInput } from './shapeInput';

const source = `function pathSum(n: Node | null, left: number): boolean {
  if (n === null) return false;
  const rest = left - n.value;
  if (n.left === null && n.right === null) return rest === 0;
  return pathSum(n.left, rest) || pathSum(n.right, rest);
}
`;

export const treePathSum = defineAlgorithm({
  id: 'tree-path-sum',
  name: 'Root-to-leaf path sum',
  category: 'tree',
  structure: 'tree',
  complexity: { time: { best: 'O(1)', average: 'O(n)', worst: 'O(n)' }, space: 'O(h)' },
  tags: ['recursion', 'backtracking', 'short-circuit'],
  source: { ts: source },
  inputSchema: pathSumSchema,
  generateInput: (seed) => generatePathSumInput(seed),
  run(input: PathSumInput) {
    const t = TreeTracer.fromBst(input.values);
    const target = input.target;
    const path: string[] = [];
    let leaves = 0;

    const report = (rest: number) => {
      t.auxiliary('walk', 'map', { target, 'still to find': rest, 'leaves tried': leaves });
    };
    report(target);

    const walk = (id: string | null, left: number, side: string): boolean => {
      if (id === null) {
        t.line(2).say(`No ${side} child, so no path this way.`).note('empty');
        return false;
      }
      path.push(id);
      const rest = left - Number(t.value(id));
      t.line(3)
        .say(`Take ${t.value(id)} off what is left: ${left} − ${t.value(id)} = ${rest}.`)
        // Highlights replace the whole group for a style, so the running path is re-sent entire.
        .highlightNode(path.slice(), 'active');
      t.pointer('n', id);
      report(rest);

      const leaf = t.left(id) === null && t.right(id) === null;
      if (leaf) {
        leaves++;
        const hit = rest === 0;
        t.line(4)
          .say(
            hit
              ? `${t.value(id)} is a leaf and nothing is left to find: this path sums to ${target}.`
              : `${t.value(id)} is a leaf but ${rest} is still ${rest > 0 ? 'owed' : 'over'}; ` +
                  `back up and try another way down.`,
          )
          // Marked as visited rather than only highlighted: which leaves were reached is the
          // record of what the walk did, and it should survive to the end of the run.
          .visit(id);
        t.highlightNode(hit ? path.slice() : [], 'found');
        report(rest);
        if (!hit) {
          path.pop();
          t.highlightNode(path.slice(), 'active');
        }
        return hit;
      }

      t.line(5)
        .say(`Try the left of ${t.value(id)} first.`)
        .note('left');
      if (walk(t.left(id), rest, 'left')) return true;
      t.line(5)
        .say(`The left of ${t.value(id)} found nothing, so now the right.`)
        .pointer('n', id);
      if (walk(t.right(id), rest, 'right')) return true;

      path.pop();
      t.line(5)
        .say(`Neither way down from ${t.value(id)} works. Put its ${t.value(id)} back and return.`)
        .highlightNode(path.slice(), 'active');
      return false;
    };

    const found = walk(t.root, target, 'root');
    t.pointer('n', null);
    if (!found) t.highlightNode([], 'active');
    t.line(4)
      .say(
        found
          ? `Found it: ${path.map((id) => t.value(id)).join(' + ')} = ${target}. The walk stopped ` +
              `at the first path that worked, after ${plural(leaves, 'leaf', 'leaves')}.`
          : `No root-to-leaf path adds up to ${target}. Every one of the ` +
              `${plural(leaves, 'leaf', 'leaves')} was reached and none of them landed on zero.`,
      )
      .note('done');
    return t.finish();
  },
});
