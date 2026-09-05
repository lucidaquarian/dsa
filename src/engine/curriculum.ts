/**
 * Reading order for the whole catalogue: stages from the first sort to the
 * hardest string algorithm, each one a short list of pages to work through.
 * Every algorithm in the registry belongs to exactly one stage (enforced by
 * `tests/engine/curriculum.test.ts`), so a new algorithm has to be placed here.
 */

export type Level = 'beginner' | 'intermediate' | 'advanced';

export const LEVELS: readonly Level[] = ['beginner', 'intermediate', 'advanced'];

export const LEVEL_LABELS: Readonly<Record<Level, string>> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

export const LEVEL_BLURBS: Readonly<Record<Level, string>> = {
  beginner: 'Loops, pointers, and the two ways to store a sequence.',
  intermediate: 'Recursion, the classic containers, and traversal.',
  advanced: 'What holds a graph together, overlapping subproblems, and linear-time string search.',
};

export interface Stage {
  /** URL fragment and prerequisite key. */
  id: string;
  title: string;
  level: Level;
  /** One sentence on what the stage is for. */
  goal: string;
  /** Ids of stages that come first. */
  prerequisites: string[];
  /** Algorithm ids in the order they should be read. */
  algorithms: string[];
}

export const CURRICULUM: readonly Stage[] = [
  {
    id: 'first-sorts',
    title: 'Your first sorts',
    level: 'beginner',
    goal: 'Watch three quadratic sorts to see what a comparison and a swap cost.',
    prerequisites: [],
    algorithms: ['bubble-sort', 'insertion-sort', 'selection-sort'],
  },
  {
    id: 'searching',
    title: 'Searching',
    level: 'beginner',
    goal: 'Look at every value, then use order to throw half the range away each step.',
    prerequisites: ['first-sorts'],
    algorithms: ['linear-search', 'binary-search'],
  },
  {
    id: 'search-variants',
    title: 'Three ways to guess better',
    level: 'beginner',
    goal: 'Land somewhere smarter than the middle, by fixed steps, by estimate, or by doubling.',
    prerequisites: ['searching'],
    algorithms: ['jump-search', 'interpolation-search', 'exponential-search'],
  },
  {
    id: 'search-shapes',
    title: 'When the array is not the point',
    level: 'beginner',
    goal: 'Bisect a rotated array, a range of possible answers, and a shape with no order at all.',
    prerequisites: ['search-variants'],
    algorithms: ['rotated-search', 'binary-search-answer', 'ternary-search'],
  },
  {
    id: 'array-techniques',
    title: 'Array techniques',
    level: 'beginner',
    goal: 'Three ways to answer in one pass a question that looks like it needs every pair.',
    prerequisites: ['search-shapes'],
    algorithms: ['two-pointers', 'sliding-window', 'kadane'],
  },
  {
    id: 'precomputation',
    title: 'Paying once up front',
    level: 'beginner',
    goal: 'Spend one pass building a table so every later question is a single step.',
    prerequisites: ['array-techniques'],
    algorithms: ['prefix-sums', 'difference-array'],
  },
  {
    id: 'in-place',
    title: 'Working in place',
    level: 'beginner',
    goal: 'Rearrange and summarise an array with no second one to write into.',
    prerequisites: ['array-techniques'],
    algorithms: ['dutch-flag', 'array-rotation', 'cyclic-rotation', 'majority-vote'],
  },
  {
    id: 'array-storage',
    title: 'What an array costs',
    level: 'beginner',
    goal: 'Instant access bought with expensive middles, and how a growable array hides the price.',
    prerequisites: ['in-place'],
    algorithms: ['static-array', 'dynamic-array'],
  },
  {
    id: 'matrices',
    title: 'Two dimensions',
    level: 'beginner',
    goal: 'Move around a grid by index arithmetic and by boundaries that close in.',
    prerequisites: ['array-storage'],
    algorithms: ['matrix-transpose', 'matrix-rotate', 'matrix-spiral', 'matrix-search'],
  },
  {
    id: 'linked-lists',
    title: 'Linked lists',
    level: 'beginner',
    goal: 'Trade indexing for cheap insertion, and learn to rewire pointers without losing the tail.',
    prerequisites: ['matrices'],
    algorithms: [
      'linked-list-traverse',
      'linked-list-search',
      'linked-list-insert',
      'linked-list-delete',
      'linked-list-reverse',
    ],
  },
  {
    id: 'list-variants',
    title: 'Two variations on the shape',
    level: 'beginner',
    goal: 'Add a backward pointer, or join the ends, and see what each one changes.',
    prerequisites: ['linked-lists'],
    algorithms: ['linked-list-doubly', 'linked-list-circular', 'linked-list-xor'],
  },
  {
    id: 'list-pointers',
    title: 'Two pointers on a list',
    level: 'beginner',
    goal: 'Answer questions about a list you cannot index, in one pass and no extra memory.',
    prerequisites: ['list-variants'],
    algorithms: [
      'list-middle',
      'list-nth-from-end',
      'floyd-cycle',
      'list-merge-two',
      'list-merge-sort',
    ],
  },
  {
    id: 'list-problems',
    title: 'Classic list problems',
    level: 'beginner',
    goal: 'Three questions that each reuse a trick from the pages before them.',
    prerequisites: ['list-pointers'],
    algorithms: ['list-remove-duplicates', 'list-palindrome', 'list-intersection'],
  },
  {
    id: 'stacks-queues',
    title: 'Stacks and queues',
    level: 'beginner',
    goal: 'Restrict where you may add and remove, and useful behaviour falls out.',
    prerequisites: ['linked-lists'],
    algorithms: [
      'stack-operations',
      'stack-array',
      'queue-operations',
      'queue-circular',
      'deque-operations',
      'balanced-brackets',
      'shunting-yard',
      'postfix-eval',
    ],
  },
  {
    id: 'stack-simulations',
    title: 'Building one from another',
    level: 'beginner',
    goal: 'Augment a stack to answer a new question, then build each structure out of the other.',
    prerequisites: ['stacks-queues'],
    algorithms: ['min-stack', 'queue-two-stacks', 'stack-two-queues'],
  },
  {
    id: 'monotonic',
    title: 'Keeping only what can still win',
    level: 'beginner',
    goal: 'Throw away values that can never be the answer, and a quadratic scan becomes one pass.',
    prerequisites: ['stack-simulations', 'array-techniques'],
    algorithms: ['next-greater-element', 'largest-rectangle', 'sliding-window-max'],
  },
  {
    id: 'better-quadratics',
    title: 'Making the slow sorts less slow',
    level: 'intermediate',
    goal: 'Four small changes to bubble and insertion sort, and what each one actually buys.',
    prerequisites: ['first-sorts'],
    algorithms: ['cocktail-sort', 'gnome-sort', 'comb-sort', 'shell-sort'],
  },
  {
    id: 'divide-and-conquer',
    title: 'Divide and conquer',
    level: 'intermediate',
    goal: 'Split the array, solve the halves, and combine, in the two sorts built on that idea.',
    prerequisites: ['better-quadratics'],
    algorithms: ['merge-sort', 'quick-sort'],
  },
  {
    id: 'distribution-sorts',
    title: 'Sorting without comparing',
    level: 'intermediate',
    goal: 'Beat the n log n barrier by using the values as addresses instead of comparing them.',
    prerequisites: ['divide-and-conquer'],
    algorithms: ['counting-sort', 'bucket-sort', 'radix-sort', 'radix-msd'],
  },
  {
    id: 'hybrid-sorts',
    title: 'The sorts real libraries ship',
    level: 'intermediate',
    goal: 'Combine two or three sorts so the good case stays fast and the bad case cannot happen.',
    prerequisites: ['distribution-sorts'],
    algorithms: ['tim-sort', 'intro-sort'],
  },
  {
    id: 'sort-lessons',
    title: 'What sorting costs, and what it keeps',
    level: 'intermediate',
    goal: 'Two things the sorts above only imply: how bad exponential is, and what stability means.',
    prerequisites: ['hybrid-sorts'],
    algorithms: ['bogo-sort', 'stability-demo'],
  },
  {
    id: 'trees',
    title: 'Binary search trees',
    level: 'intermediate',
    goal: 'Keep an ordering invariant while inserting and deleting, then restore balance by rotating.',
    prerequisites: ['searching', 'linked-lists'],
    algorithms: ['bst-insert', 'bst-search', 'bst-traversal', 'bst-delete', 'avl-insert'],
  },
  {
    id: 'tree-questions',
    title: 'Questions a tree answers about itself',
    level: 'intermediate',
    goal: 'One walk down and back up, four different answers — the shape of the recursion is the same every time.',
    prerequisites: ['trees'],
    algorithms: ['tree-measure', 'tree-mirror', 'tree-path-sum', 'tree-serialise'],
  },
  {
    id: 'tree-builders',
    title: 'Trees built for a purpose',
    level: 'intermediate',
    goal: 'Two trees whose shape is the answer rather than a place to look things up.',
    prerequisites: ['trees', 'stacks-queues'],
    algorithms: ['expression-tree', 'huffman-tree'],
  },
  {
    id: 'heaps',
    title: 'Heaps and priority queues',
    level: 'intermediate',
    goal: 'Store a tree in an array, keep only the parent-child rule, and get the smallest item cheaply.',
    prerequisites: ['trees'],
    algorithms: ['heap-insert', 'heap-extract-min', 'build-heap', 'heap-sort'],
  },
  {
    id: 'heap-problems',
    title: 'What a heap is really for',
    level: 'intermediate',
    goal: 'Three questions where keeping only the extreme is cheaper than keeping order.',
    prerequisites: ['heaps'],
    algorithms: ['top-k', 'k-way-merge', 'median-stream'],
  },
  {
    id: 'heap-variants',
    title: 'Reshaping the heap',
    level: 'intermediate',
    goal: 'Change how many children a node has, or add an index, and see what each one buys.',
    prerequisites: ['heap-problems'],
    algorithms: ['d-ary-heap', 'indexed-pq'],
  },
  {
    id: 'hashing',
    title: 'Hash tables',
    level: 'intermediate',
    goal: 'Turn a key into a slot, then deal with the collisions that always follow.',
    prerequisites: ['linked-lists'],
    algorithms: [
      'hash-division',
      'hash-multiplication',
      'hash-polynomial',
      'hash-chaining',
      'hash-linear-probing',
      'hash-quadratic-probing',
      'hash-double-hashing',
      'two-sum',
      'anagram-groups',
      'frequency-count',
    ],
  },
  {
    id: 'graph-traversal',
    title: 'Graph traversal',
    level: 'intermediate',
    goal: 'Visit every reachable node with a queue or a stack, and read the structure off the order.',
    prerequisites: ['stacks-queues'],
    algorithms: [
      'bfs',
      'dfs-recursive',
      'dfs-iterative',
      'connected-components',
      'flood-fill',
      'count-islands',
      'cycle-detection-undirected',
      'cycle-detection-directed',
      'bipartite-check',
      'topological-sort-kahn',
      'topological-sort-dfs',
    ],
  },
  {
    id: 'graph-shape',
    title: 'Reading a graph\u2019s shape',
    level: 'intermediate',
    goal: 'Reverse every edge, count the degrees, and work out what reaches what.',
    prerequisites: ['graph-traversal'],
    algorithms: ['graph-transpose', 'transitive-closure'],
  },
  {
    id: 'recursion',
    title: 'Recursion, seen twice',
    level: 'intermediate',
    goal: 'Watch the calls pile up on the stack and spread out as a tree, and see what each one costs.',
    prerequisites: ['trees'],
    algorithms: [
      'recursion-tree',
      'subsets-enumeration',
      'permutations-enumeration',
      'combinations-enumeration',
    ],
  },
  {
    id: 'backtracking',
    title: 'Backtracking',
    level: 'intermediate',
    goal: 'Guess, carry on as though the guess were right, undo it the moment it fails — then price the same question as a table.',
    prerequisites: ['graph-traversal', 'recursion'],
    algorithms: [
      'rat-in-a-maze',
      'word-search',
      'sudoku-solver',
      'subset-sum-backtracking',
      'partition-equal-subset',
    ],
  },
  {
    id: 'greedy',
    title: 'Greedy choices',
    level: 'intermediate',
    goal: 'Take the best-looking option now, and learn to tell when that is provably right.',
    prerequisites: ['first-sorts', 'backtracking'],
    algorithms: [
      'fractional-knapsack',
      'coin-change-greedy',
      'job-sequencing',
      'interval-merging',
      'meeting-rooms',
      'gas-station',
      'jump-game',
    ],
  },
  {
    id: 'connectivity',
    title: 'Connectivity',
    level: 'advanced',
    goal: 'Number the nodes as you meet them, and the numbers tell you what holds a graph together.',
    prerequisites: ['graph-traversal'],
    algorithms: ['tarjan-scc', 'kosaraju-scc', 'articulation-points', 'bridges'],
  },
  {
    id: 'tours',
    title: 'Tours and walks',
    level: 'advanced',
    goal: 'Ask for a route that uses every edge, then every node, and watch one stay easy and one turn hard.',
    prerequisites: ['connectivity'],
    algorithms: ['eulerian-path', 'hamiltonian-path'],
  },
  {
    id: 'flows',
    title: 'Flows, cuts and matchings',
    level: 'advanced',
    goal: 'Push as much through a network as it will take, find the bottleneck that stops you, and pair things off.',
    prerequisites: ['graph-traversal', 'tours'],
    algorithms: [
      'ford-fulkerson',
      'edmonds-karp',
      'min-cut',
      'bipartite-matching',
      'hopcroft-karp',
      'konig-cover',
    ],
  },
  {
    id: 'trees-as-graphs',
    title: 'Trees as graphs',
    level: 'advanced',
    goal: 'Use the one property that makes a tree easy — exactly one path between any two nodes.',
    prerequisites: ['graph-traversal', 'trees'],
    algorithms: ['tree-diameter', 'lca-binary-lifting'],
  },
  {
    id: 'dynamic-programming',
    title: 'Dynamic programming',
    level: 'advanced',
    goal: 'Spot the subproblems you keep solving twice, cache them, and read the answer back out — even when a subproblem is a whole set.',
    prerequisites: ['divide-and-conquer', 'graph-traversal'],
    algorithms: [
      'fibonacci-recursive',
      'fibonacci-memoization',
      'fibonacci-tabulation',
      'fibonacci-space-optimized',
      'climbing-stairs',
      'house-robber',
      'coin-change-ways',
      'coin-change-min',
      'lis-quadratic',
      'lis-patience',
      'min-cost-path',
      'knapsack-01',
      'knapsack-01-1d',
      'knapsack-unbounded',
      'longest-common-subsequence',
      'edit-distance',
      'held-karp',
    ],
  },
  {
    id: 'shortest-paths',
    title: 'Shortest paths',
    level: 'advanced',
    goal: 'Add weights, and pick the algorithm that matches what the weights are allowed to be.',
    prerequisites: ['graph-traversal', 'heaps', 'dynamic-programming'],
    algorithms: [
      'bfs-shortest-path',
      'dag-shortest-path',
      'dijkstra',
      'zero-one-bfs',
      'bellman-ford',
      'a-star',
      'floyd-warshall',
    ],
  },
  {
    id: 'path-variants',
    title: 'Cheaper ways to the same path',
    level: 'advanced',
    goal: 'Try only the relaxations that can help, or search from both ends at once.',
    prerequisites: ['shortest-paths'],
    algorithms: ['spfa', 'bidirectional-bfs'],
  },
  {
    id: 'spanning-trees',
    title: 'Disjoint sets and spanning trees',
    level: 'advanced',
    goal: 'Track which nodes are already joined, then connect everything as cheaply as possible.',
    prerequisites: ['first-sorts', 'graph-traversal', 'heaps'],
    algorithms: ['union-find', 'kruskal', 'prim', 'boruvka'],
  },
  {
    id: 'number-theory',
    title: 'Numbers',
    level: 'advanced',
    goal: 'Arithmetic that halves, divides out, and runs backwards through its own divisions.',
    prerequisites: ['searching'],
    algorithms: [
      'gcd-euclid',
      'prime-factorisation',
      'trial-division',
      'sieve-eratosthenes',
      'segmented-sieve',
      'miller-rabin',
      'fast-exponentiation',
      'modular-inverse',
      'pascals-triangle',
      'catalan-numbers',
      'matrix-exponentiation',
    ],
  },
  {
    id: 'bits',
    title: 'One column at a time',
    level: 'advanced',
    goal: 'Read a number as eight columns, and let a mask decide which of them an operator touches.',
    prerequisites: ['number-theory'],
    algorithms: [
      'bit-operations',
      'bit-mask-ops',
      'count-set-bits',
      'bit-tricks',
      'bitmask-subsets',
      'bitset-operations',
    ],
  },
  {
    id: 'strings',
    title: 'Pattern matching',
    level: 'advanced',
    goal: 'Slide a pattern along a text, then avoid re-reading what you have already matched.',
    prerequisites: ['hashing'],
    algorithms: [
      'naive-pattern-matching',
      'rabin-karp',
      'kmp',
      'z-algorithm',
      'boyer-moore',
      'palindrome-check',
      'manacher',
      'suffix-array',
      'lcp-kasai',
      'longest-repeated-substring',
      'anagram-check',
      'run-length-encoding',
      'string-compression',
      'aho-corasick',
    ],
  },
];

/** Every algorithm id in reading order. */
export function curriculumOrder(): string[] {
  return CURRICULUM.flatMap((stage) => stage.algorithms);
}

/** The stage an algorithm belongs to, or undefined if it is not placed yet. */
export function stageOf(algorithmId: string): Stage | undefined {
  return CURRICULUM.find((stage) => stage.algorithms.includes(algorithmId));
}

/** The algorithm after `algorithmId` in reading order, or undefined at the end. */
export function nextInCurriculum(algorithmId: string): string | undefined {
  const order = curriculumOrder();
  const index = order.indexOf(algorithmId);
  return index === -1 ? undefined : order[index + 1];
}
