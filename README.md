# AlgoGarden

Watch data structures and algorithms run, one step at a time, with the code
line and a plain explanation for every move. 76 algorithms across ten
categories, each with playback controls, an editable input, a written
explainer, and a quiz that pauses to ask what happens next.

![Quick sort part way through a run: bars, pointers, the highlighted code line, and the narration for the current step](docs/images/algorithm-light.png)

## What it does

- **Step through anything.** Play, pause, scrub, and step backwards. Every
  step highlights the line of code it is running and says in words what it
  did. Speed runs from ×0.25 to ×8.
- **Change the input.** Type your own values, resize the array, pick a graph
  shape, or take a new random one, from a popover on the Input button. A typed
  value waits for Run — a dot on the button says an edit has not run yet — while
  a slider or a graph shape, which cannot be wrong, takes effect at once.
- **Learn drawer.** A written explainer per algorithm: the intuition,
  pseudocode, where the complexity comes from, when to use it, and the
  mistakes people make.
- **Quiz mode.** Playback stops before a decisive step and asks what happens
  next — will this pair swap, which node is visited, what value goes in this
  cell — then marks the answer and explains it.
- **Sorting race.** Five sorts on the same input under one clock, with
  comparison, swap and write counters and a finishing order.
- **Curriculum.** All 76 pages in reading order, in thirteen stages from the
  first quadratic sort to Knuth-Morris-Pratt.
- **Shareable links.** The seed, any hand-edited input, and the step you are
  on travel in the URL.
- **Light and dark, keyboard and screen reader.** Every page passes axe-core
  with no violations; the canvas carries a text description of what it is
  drawing, and playback is fully keyboard driven.

<img src="docs/images/algorithm-dark.png" width="49%" alt="Dijkstra's algorithm in dark mode, with distances on the nodes and the priority queue below the graph"/> <img src="docs/images/race.png" width="49%" alt="Five sorting algorithms racing the same input, each lane with its own counters"/>

## Quick start

```sh
pnpm install
pnpm dev
```

Node 22 and pnpm 10. Then open the address Vite prints.

| Script | What it does |
|---|---|
| `pnpm dev` | Development server |
| `pnpm build` | Type-check and build to `dist/` |
| `pnpm test` | Run the test suite once (`pnpm test:watch` to watch) |
| `pnpm typecheck` | `tsc` with no emit |
| `pnpm lint` | ESLint over the repository |
| `pnpm format` | Prettier write (`pnpm format:check` to verify) |
| `pnpm evidence <category>/<id>` | Screenshots, a playback GIF, and check output for one algorithm page |
| `pnpm check:layout` | The layout measured in Chromium at 390, 768, 1024, 1280 and 1920 (needs a build first, and a browser: `pnpm exec playwright-core install chromium`) |
| `pnpm check:evidence` | Resolves every selector `evidence.mjs` drives against a real page, in about three seconds |
| `pnpm deploy:site` | Build and publish to Cloudflare (`deploy:site`, not `deploy`, which is a pnpm builtin) |
| `bash scripts/strip-trailers.sh` | Removes the tool trailers 58 old commits carry, verifies the rewrite touched only messages, and prints the push command without running it |

## Deploying

The app is a static bundle plus one small Worker. Every page, chunk and image is
still a file lookup that never invokes the Worker — `run_worker_first` in
`wrangler.jsonc` names `/api/*` and nothing else — which is what keeps the site's
own traffic free and unlimited, since that applies to static assets and not to
Worker invocations.

```sh
pnpm deploy:site
```

It publishes to **dsa.abineshsolairaj.com**, named in `wrangler.jsonc` rather
than attached through the Cloudflare dashboard, so the repository says where it
deploys. `wrangler deploy` creates the DNS record itself, since the zone is
already on Cloudflare — it refuses if a CNAME for `dsa` exists already, so
delete that first.

The other line that matters is `not_found_handling:
"single-page-application"`. Routing is client-side, so without it a hard refresh
or a shared link on any page but the root would 404 — the site would look
perfect until somebody sent someone else a link.

There is no `workers.dev` address: a second public copy of the same site is a
duplicate to be indexed, linked to and forgotten.

A subdomain serves from the root, which is already the default: `base` in
`vite.config.ts` falls back to `/`. Set `BASE_PATH` only when building for a
sub-path, as in `BASE_PATH=/dsa/ pnpm build`.

Deployment is a command somebody runs, not something that happens on a merge.
That is the same rule as the rest of the gate — see **No CI** in `CLAUDE.md`.

### The arrivals digest

The sign-in screen asks for a name and an email address, posts both to
`/api/arrival`, and the Worker writes a row. Once a day a cron fires, mails each
finished day that has not been mailed yet, and then **purges the rows it just
sent** — keeping only a date and a count, in a second table, for the trailing
figure. Nothing is ever sent to a visitor's address, and no IP address is
recorded; a two-letter country code is the most location kept.

Purging is what marks a day reported, which buys three things. A visitor's
address lives in the database for hours rather than a month. A morning where the
mail fails is not lost — the rows stay, so the next run finds them and tries
again. And the arrival endpoint writes nothing at all once a day is full, which
matters because it is public and D1's free write allowance is account-wide.

A day that keeps failing to send is not kept forever. After 30 days a backstop
drops it, counting it on the way out so the trailing total still knows about it:
the retention promise outranks the digest. A capped day is a floor rather than a
total — arrivals past the ceiling are refused without being counted, because
counting them would cost the write the ceiling exists to refuse. Every figure
drawn from one says "at least": the subject, the opening line, and the trailing
total of any later day whose 30-day window still contains it.

`tests/worker/sql.test.ts` runs every one of those statements against a real
SQLite database, using the schema in `migrations/` and the statements the Worker
itself imports from `worker/sql.ts`, and `tests/worker/handlers.test.ts` drives
`fetch` and `scheduled` themselves through fake bindings over one. Both need a
Node that ships `node:sqlite` unflagged, which is why `package.json` now
declares `engines.node >= 22.13`.

Every one of those statements has also been run against the live D1 database:
the numbered parameters land in the right columns, the guarded insert refuses a
full day for `rows_written: 0` rather than a cheaper write, and the upsert adds
to a day's count instead of replacing it. What is still only exercised in
production is the network between the Worker and D1 — timeouts, rate limits,
the real error taxonomy — and the cron schedule itself. `wrangler tail` on the
first deploy is the check for those.

Of what follows, only the destination address stays out of the repository,
because it is personal. The database id is committed: it names a resource rather
than opening one, and a deployment that cannot say which database it writes to
is a deployment nobody can reproduce.

**1. The database.** `algogarden` exists and `migrations/0001_arrivals.sql` has
been applied to it; its id is in `wrangler.jsonc`, so there is nothing to do
here. Recreating it from nothing is these two commands, and the new id replaces
the one in `wrangler.jsonc`:

```sh
npx wrangler d1 create algogarden
npx wrangler d1 execute algogarden --remote --file=./migrations/0001_arrivals.sql
```

**2. Turn on Email Routing and verify the destination.** In the Cloudflare
dashboard, under **Email Service → Email Routing**, enable it for
`abineshsolairaj.com` and add your own address as a destination, then click the
link Cloudflare mails you. Sending to a verified destination in your own account
is free on the Workers free plan; sending to arbitrary recipients is not, and
this never does.

**3. Tell the Worker where to send it.**

```sh
npx wrangler secret put DIGEST_TO
```

Paste your address when prompted. It lives on the Worker, not in git.

`DIGEST_FROM` is already set in `wrangler.jsonc` to an address on the domain. It
does not need a mailbox — nothing ever replies to it — but the domain has to be
one Email Service knows about.

**4. Deploy.** `pnpm deploy:site` as above. The cron is `37 2 * * *` (UTC), a
little after 08:00 in India, so yesterday's digest is there in the morning.

A day with no arrivals sends no mail at all. A daily message that says "nothing
happened" is one you stop opening, and then you stop opening the ones that say
something.

To check it without waiting a day:

```sh
npx wrangler tail                         # watch the Worker live
npx wrangler d1 execute algogarden --remote --command "SELECT * FROM arrivals"
```

## How it works

An algorithm is written once as ordinary instrumented code that emits an
event trace. Nothing in an algorithm file knows about animation.

```
input ──▶ algorithm (instrumented) ──▶ trace: events + one snapshot each
                                              │
                                    playback controller (a cursor)
                                              │
                    ┌─────────────────────────┼─────────────────────────┐
                    ▼                         ▼                         ▼
            structure renderer           code pane                 step band
      (array, tree, graph, grid, …)   (highlights the line)   (narration for the step)
```

The tracer owns the model: an algorithm reads values back through it
(`t.get(j)`) and emits events (`t.compare(i, j)`, `t.swap(i, j)`), and a
reducer folds each event into the next immutable snapshot. Playback is then
just a cursor over an array — stepping backwards is a subtraction, not an
inverse operation. Everything is deterministic given a seed, so a link
reproduces a run exactly.

```
src/
├── engine/         trace types, tracers, reducers, playback, quiz, race, curriculum
├── algorithms/     one file per algorithm, grouped by category
├── renderers/      array, linked, tree, graph, grid, hash, composite
├── components/     playback controls, panels, canvas
├── pages/          home, curriculum, algorithm, race, gallery
└── theme/          colour tokens shared by CSS and renderers
content/            one markdown explainer per algorithm
docs/               SPEC.md, PLAN_REVIEW.md, ADDING_AN_ALGORITHM.md
```

## The catalogue

| Category | Count | Algorithms |
|---|---:|---|
| Sorting | 6 | Bubble, insertion, selection, merge, quick (Lomuto), heap sort |
| Searching | 2 | Linear search, binary search |
| Linked lists | 5 | Traverse, search, insert, delete, reverse |
| Stacks and queues | 4 | Stack, queue, deque, balanced brackets |
| Trees | 5 | BST insert, search, delete, traversals, AVL insert with rotations |
| Heaps | 3 | Sift up, sift down, heapify |
| Graphs | 22 | BFS, DFS, components, cycles, bipartite check, topological sort, shortest paths (BFS, DAG, Dijkstra, 0-1 BFS, Bellman-Ford, A\*, Floyd-Warshall), union-find, Kruskal, Prim, Borůvka, flood fill, count islands |
| Dynamic programming | 16 | Fibonacci four ways, stairs, house robber, coin change, LIS, knapsacks, minimum cost path, LCS, edit distance |
| Hashing | 10 | Three hash functions, chaining, linear, quadratic and double probing, two-sum, anagram groups, word frequencies |
| Strings | 3 | Naive matching, Knuth-Morris-Pratt, Rabin-Karp |

## Adding an algorithm

Read [`docs/ADDING_AN_ALGORITHM.md`](docs/ADDING_AN_ALGORITHM.md). In short:
write the file under `src/algorithms/<category>/`, register it, add its
explainer in `content/`, place it in a curriculum stage, and add a test. A
new algorithm is usually about thirty lines of instrumented code and no
animation code at all.

[`docs/SPEC.md`](docs/SPEC.md) is the full specification and
[`docs/PLAN_REVIEW.md`](docs/PLAN_REVIEW.md) records the decisions that
supersede parts of it, along with the phased build order.

## Tests and conventions

`pnpm test` runs 2,485 tests in 174 files: reducers and the tracer per event
type, playback under a fake clock, property-based checks on every algorithm with
`fast-check`, snapshot invariants (a BST stays ordered, an AVL tree stays
balanced), the quiz and race engines, colour contrast computed from the palette,
smoke tests for the renderers, and — the largest group — the claims each page
makes about its own run, checked against the trace it emitted rather than against
its own wording.

There is no CI. `.github/workflows/ci.yml` is `workflow_dispatch` only, so
nothing runs on a push or a pull request: **the gate is the local run**, and
`pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` and `pnpm build`
all pass before a commit is made. `pnpm check:layout` is a sixth command for
changes to the layout, because the widths it measures need a browser.

Strict TypeScript with no `any`, algorithms deterministic given a seed,
snapshots never mutated after they are emitted, and every engine or
algorithm change ships with tests. Branches are `feature/`, `fix/`, `arch/`
or `chore/`, and commits follow conventional commits.
