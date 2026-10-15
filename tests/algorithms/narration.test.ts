import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';

/**
 * Sentences the authors wrote that no reader ever saw.
 *
 * `line()` and `say()` arm the next event rather than emitting one, and arming twice used to
 * throw the first away in silence. The shape it took was almost always the same: a page opens
 * with a sentence saying what it is about, the first step of the first loop arms its own, and
 * the opening is gone. A sweep of the catalogue found 25 pages dropping 63 steps that way.
 *
 * The tracer refuses the overwrite now (`tests/engine/tracer.test.ts`), which turns the silent
 * loss into a thrown error — so the first test here is the whole catalogue, run. The second
 * names sentences that were being dropped and asserts they are on screen, because "it runs" is
 * satisfied by deleting the narration, and that is the wrong repair.
 */

/** Every message a page emits, over several seeds. */
function narration(id: string): string[] {
  const meta = registry.byId(id);
  if (!meta) throw new Error(`no algorithm ${id}`);
  const out: string[] = [];
  for (const seed of [1, 4, 9]) {
    for (const event of meta.run(meta.generateInput(seed)).events) {
      if (event.message !== undefined) out.push(event.message);
    }
  }
  return out;
}

/**
 * One recovered sentence per page, chosen as the one a reader loses most by never seeing. The
 * fix for a thrown step is to emit it, not to delete it, and only this tells the two apart.
 */
const RECOVERED: [string, string][] = [
  ['matrix-spiral', 'Four boundaries close in'],
  ['matrix-rotate', 'Turning the matrix a quarter turn clockwise'],
  ['cyclic-rotation', 'so the cycle is closed'],
  ['counting-sort', 'Working backwards is what keeps this stable'],
  ['tim-sort', 'Extend it to'],
  ['linked-list-circular', 'The last node points back at the first'],
  ['linked-list-doubly', 'holds a second reference'],
  ['linked-list-xor', 'XOR is its own inverse'],
  ['shunting-yard', 'unload the stack down to the matching opener'],
  ['queue-two-stacks', 'A stack reverses what goes through it'],
  ['stack-two-queues', 'A queue hands back its oldest value'],
  ['merge-sort-tree', 'Merge the sorted halves'],
  ['d-ary-heap', 'sift down every node that has children'],
  ['indexed-pq', 'cannot find a particular item'],
  ['pairing-heap', 'is the new root'],
  ['transitive-closure', 'plus becomes and'],
  ['graph-transpose', 'reverses every edge and changes nothing else'],
  ['word-break', 'The empty prefix can, trivially'],
  ['lcp-kasai', 'walking the suffixes in the order'],
  ['anagram-check', 'the same letters the same number of times'],
  ['run-length-encoding', 'the first thing to understand about it is when it fails'],
  ['aho-corasick', 'by building every pattern into one trie'],
  ['radix-tree', 'carried no decision'],
  ['suffix-tree', 'the arrow between them is a suffix'],
  ['rope', 'keeps the string in pieces at the leaves'],
];

describe('no page drops a step it armed', () => {
  it('runs every page at five seeds with the tracer refusing an overwritten step', () => {
    // Arming a line or a sentence twice throws, so a page that drops one fails here by name.
    const broken: string[] = [];
    for (const meta of registry.all) {
      for (const seed of [0, 1, 4, 9, 2 ** 32 - 1]) {
        try {
          meta.run(meta.generateInput(seed));
        } catch (e) {
          broken.push(`${meta.id} (seed ${String(seed)}): ${String(e).slice(0, 120)}`);
          break;
        }
      }
    }
    expect(broken.sort()).toEqual([]);
  });

  it('shows the openings that used to be discarded', () => {
    const missing = RECOVERED.filter(
      ([id, fragment]) => !narration(id).some((m) => m.includes(fragment)),
    ).map(([id, fragment]) => `${id}: "${fragment}"`);
    expect(missing).toEqual([]);
  });

  /**
   * Three sites the sweep could not see, because a generator does not make the input that
   * reaches them: a mask at position 0 (no shifts to carry the sentence), the XOR swap of two
   * equal numbers (whose middle step writes no cell), and a query that is not in the text. The
   * catalogue suite found all three the moment the tracer started refusing the overwrite.
   */
  it('shows the sentences that only a particular input reaches', () => {
    const cases: [string, Record<string, unknown>, string][] = [
      ['bit-mask-ops', { n: 12, position: 0, action: 'set' }, 'which is just 1'],
      ['bit-tricks', { trick: 'swap', values: [9, 9] }, 'Here no column changes: row b'],
      ['suffix-tree', { text: 'banana', query: 'zzz' }, 'is not a substring of'],
    ];
    for (const [id, input, fragment] of cases) {
      const meta = registry.byId(id);
      if (!meta) throw new Error(id);
      const said = meta
        .run({ ...(meta.generateInput(1) as object), ...input })
        .events.map((e) => e.message ?? '');
      expect(
        said.some((m) => m.includes(fragment)),
        `${id}: "${fragment}"`,
      ).toBe(true);
    }
  });

  it('covers every page the sweep found', () => {
    // The list is the sweep's own output: 25 pages dropped a step. If it shrinks, the guarantee
    // above shrinks with it, and the shrinking is what would go unnoticed.
    expect(RECOVERED.length).toBe(25);
    expect(new Set(RECOVERED.map(([id]) => id)).size).toBe(25);
    for (const [id] of RECOVERED) expect(registry.byId(id), id).toBeDefined();
  });
});
