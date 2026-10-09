# AlgoGarden (repo: dsa)

Animated data structures and algorithms visualizer. Read `docs/SPEC.md` (the
full spec) and `docs/PLAN_REVIEW.md` (decisions that supersede parts of the
spec, plus the phased build order) before writing code. Follow
`docs/ADDING_AN_ALGORITHM.md` when adding an algorithm.

## Git conventions

- One branch per pull request, cut from `master` and named for the work it
  does: `feature/bubble-sort`, `fix/scrubber-drift`, `arch/trace-engine`,
  `chore/ci`. The prefix is a hint at what kind of change it is, not a
  taxonomy to be argued over — pick the one that reads best and move on.
- A branch is finished when its pull request merges. The next piece of work
  starts on a new branch, never on the merged one: a branch that is reused
  across half a dozen PRs reads afterwards as one undifferentiated line of
  history, and its name stops describing what is on it by the second PR.
- Commits are authored as `lucidaquarian` using the repo-local git identity.
  Do not add co-author, session, or tool trailers, and do not mention AI tools
  in commit messages, PR titles, PR bodies, or code comments.
  The `commit-msg` hook in `.husky/` enforces both halves of that, because a
  fresh checkout that has lost its local identity has broken it before: it
  refuses a message carrying such a trailer and a commit a tool would sign.
- Commit messages follow conventional commits: `feat(sorting): add heap sort`,
  `fix(playback): clamp seek`, `docs: ...`, `chore: ...`, `test: ...`.
- Do not create pull requests unless asked.

## Code conventions

See `docs/SPEC.md` §10. In short: strict TypeScript with no `any`, algorithms
are deterministic given a seed, snapshots are never mutated after emit,
renderers get smoke tests only.

## No CI

There is no continuous integration on this repository. `.github/workflows/ci.yml`
is `workflow_dispatch` only, so nothing runs on a push or a pull request, and
nothing should be added that does. **The gate is the local run** — `pnpm lint`,
`pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm build` — and every one
of them passes before a commit is made, not after.

## Testing

Engine changes ship with full tests. An algorithm ships with **basic tests**:
correctness against an independent reference on about five seeds, determinism,
and valid line references — the catalogue-wide invariants cover the rest
automatically. Deeper coverage (property sweeps, edge-case batteries,
cross-algorithm agreement, component tests) is deferred and recorded per PR in
`docs/TEST_BACKLOG.md`; add a row there for anything a new PR leaves out.
