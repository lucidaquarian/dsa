import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { sortingAlgorithms } from '@/algorithms/sorting';
import { generateSortInput } from '@/algorithms/sorting/input';
import { TransportControls } from '@/components/PlaybackControls';
import { SpeedSelect } from '@/components/SpeedSlider';
import { decodeRaceConfig, encodeRaceConfig, RACE_SIZE } from '@/engine/race';
import type { LaneState, RaceConfig, RaceController, RaceEntry } from '@/engine/race';
import { randomSeed } from '@/engine/random';
import { encodeShare, sameJson } from '@/engine/share';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useElementSize } from '@/hooks/useElementSize';
import { ignoresShortcut } from '@/hooks/useKeyboardShortcuts';
import { useRaceController, useRaceState } from '@/hooks/useRace';
import { ArrayRenderer } from '@/renderers';

const RACERS = sortingAlgorithms;
const RACER_IDS = RACERS.map((a) => a.id);
const LANE_HEIGHT = 200;
/** Keyboard step of the race-time scrubber: a quarter of a base playback step. */
const SCRUB_STEP_MS = 150;
const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th'];

const KEYS: [string, string][] = [
  ['Space', 'play'],
  ['← →', 'step'],
  ['Home / End', 'jump'],
  ['R', 'new input'],
];

export function ordinal(n: number): string {
  return ORDINALS[n - 1] ?? `${n}th`;
}

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

interface LaneCardProps {
  lane: LaneState;
  index: number;
  controller: RaceController;
}

const LaneCard = memo(function LaneCard({ lane, index, controller }: LaneCardProps) {
  const { ref, width } = useElementSize<HTMLDivElement>();
  const snapshot = controller.laneSnapshot(index);
  const event = controller.laneEvent(index);
  const progress = lane.total === 0 ? 1 : lane.cursor / lane.total;
  const stats: [string, number][] = [
    ['compares', lane.stats.compares],
    ['swaps', lane.stats.swaps],
    ['writes', lane.stats.writes],
  ];
  return (
    <section
      className="card flex flex-col overflow-hidden"
      aria-label={lane.name}
      data-testid="race-lane"
      data-place={lane.place ?? undefined}
    >
      <header className="border-border flex items-center justify-between gap-2 border-b px-3 py-2">
        <h2 className="text-[13px] font-semibold tracking-tight">{lane.name}</h2>
        {lane.place !== null ? (
          <span
            data-testid="lane-place"
            className={
              'rounded-full px-2 py-0.5 text-[11px] font-semibold ' +
              (lane.place === 1 ? 'bg-accent text-white' : 'bg-surface-alt text-ink')
            }
          >
            {ordinal(lane.place)}
          </span>
        ) : (
          <span className="text-ink-muted text-[11px] tabular-nums">
            {Math.floor(progress * 100)}%
          </span>
        )}
      </header>
      <div className="px-3 pt-2" style={{ height: LANE_HEIGHT }}>
        <div ref={ref} className="h-full w-full">
          {snapshot && width > 0 && (
            <ArrayRenderer
              snapshot={snapshot}
              event={event}
              width={width}
              height={LANE_HEIGHT - 8}
            />
          )}
        </div>
      </div>
      <div
        className="mx-3 mt-1 h-1 overflow-hidden rounded-full"
        style={{ background: 'var(--color-border-strong)' }}
        role="progressbar"
        aria-label={`${lane.name} progress`}
        aria-valuemin={0}
        aria-valuemax={lane.total}
        aria-valuenow={lane.cursor}
      >
        <div
          className="h-full rounded-full transition-[width] duration-150"
          style={{
            width: `${progress * 100}%`,
            background: lane.place !== null ? 'var(--color-state-sorted)' : 'var(--color-accent)',
          }}
        />
      </div>
      <dl className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-3 py-2 text-[11px]">
        {stats.map(([label, value]) => (
          <div key={label} className="flex items-baseline gap-1">
            <dt className="text-ink-muted">{label}</dt>
            <dd className="font-mono font-medium tabular-nums">{value}</dd>
          </div>
        ))}
        <div className="ml-auto flex items-baseline gap-1">
          <dt className="text-ink-muted">step</dt>
          <dd className="font-mono tabular-nums" data-testid="lane-step">
            {lane.cursor} / {lane.total}
          </dd>
        </div>
      </dl>
    </section>
  );
});

export function RacePage() {
  useDocumentTitle('Sorting race · AlgoGarden');
  const [params, setParams] = useSearchParams();
  const [fallbackSeed] = useState(randomSeed);
  const config = useMemo(() => decodeRaceConfig(params.toString(), RACER_IDS), [params]);
  const seed = config.seed ?? fallbackSeed;
  const controller = useRaceController();
  const state = useRaceState(controller);

  // Primitive keys so that rewriting the URL with the same values does not rebuild the traces.
  const algosKey = config.algorithms.join(',');
  const selected = useMemo(() => {
    const ids = algosKey.split(',');
    return RACERS.filter((a) => ids.includes(a.id));
  }, [algosKey]);
  const input = useMemo(() => generateSortInput(seed, config.size), [seed, config.size]);
  const entries = useMemo<RaceEntry[]>(
    () => selected.map((a) => ({ id: a.id, name: a.name, trace: a.run(input) })),
    [input, selected],
  );
  // Lane pages generate their own input from the seed; a different size travels as an explicit input.
  const laneQuery = encodeShare({
    seed,
    input: sameJson(input, generateSortInput(seed)) ? undefined : input,
  });

  useEffect(() => {
    controller.load(entries);
  }, [controller, entries]);

  const update = useCallback(
    (patch: Partial<RaceConfig>) => {
      setParams(encodeRaceConfig({ ...config, seed, ...patch }, RACER_IDS), { replace: true });
    },
    [config, seed, setParams],
  );

  // Keep the seed in the bar so a reload or a copied link reproduces the same race.
  useEffect(() => {
    if (config.seed === null) update({});
  }, [config.seed, update]);

  const randomize = useCallback(() => {
    update({ seed: randomSeed() });
  }, [update]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (ignoresShortcut(e)) return;
      switch (e.key) {
        case ' ':
          e.preventDefault();
          controller.toggle();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          controller.stepBack();
          break;
        case 'ArrowRight':
          e.preventDefault();
          controller.stepForward();
          break;
        case 'Home':
          e.preventDefault();
          controller.restart();
          break;
        case 'End':
          e.preventDefault();
          controller.finish();
          break;
        case 'r':
        case 'R':
          randomize();
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [controller, randomize]);

  const finished = state.lanes.filter((l) => l.place !== null);
  const latest = finished.reduce<LaneState | null>(
    (best, lane) => (best === null || (lane.place ?? 0) > (best.place ?? 0) ? lane : best),
    null,
  );
  const over = state.duration > 0 && state.time >= state.duration;
  const standings = [...finished].sort((a, b) => (a.place ?? 0) - (b.place ?? 0));
  const announcement = over
    ? `Race over. ${standings.map((l) => `${ordinal(l.place ?? 0)} ${l.name}`).join(', ')}.`
    : latest
      ? `${latest.name} finished ${ordinal(latest.place ?? 0)}.`
      : '';
  const columns =
    selected.length <= 1
      ? 'grid-cols-1'
      : selected.length === 2 || selected.length === 4
        ? 'sm:grid-cols-2'
        : 'sm:grid-cols-2 xl:grid-cols-3';

  return (
    <div className="scroll-thin flex h-full flex-col gap-3 overflow-y-auto p-3 lg:p-4">
      <section className="card flex flex-col gap-3 px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-2xl">
            <h1 className="text-[15px] font-semibold tracking-tight">Sorting race</h1>
            <p className="text-ink-muted mt-1 text-[13px] leading-relaxed">
              Every lane sorts the same {config.size} values under one clock. Each kind of step
              costs the same time in every lane, so the order they finish in shows how much work
              each algorithm does. Open a lane's page to see it with narration.
            </p>
          </div>
          <p className="sr-only">
            Keyboard shortcuts: space plays or pauses, left and right arrows step, Home and End jump
            to the start or the end, and R starts a race on new random values.
          </p>
          <div
            className="text-ink-muted hidden items-center gap-3 text-[11px] xl:flex"
            aria-hidden="true"
          >
            {KEYS.map(([key, what]) => (
              <span key={key} className="flex items-center gap-1">
                <kbd className="border-border bg-surface-alt rounded border px-1 py-px font-mono text-[10px]">
                  {key}
                </kbd>
                {what}
              </span>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div role="group" aria-label="Algorithms" className="flex flex-wrap gap-1.5">
            {RACERS.map((a) => {
              const on = config.algorithms.includes(a.id);
              const last = on && config.algorithms.length === 1;
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={on}
                  aria-disabled={last || undefined}
                  title={last ? 'At least one algorithm has to race' : undefined}
                  className={on ? 'btn btn-primary' : 'btn'}
                  onClick={() => {
                    if (last) return;
                    update({
                      algorithms: on
                        ? config.algorithms.filter((id) => id !== a.id)
                        : [...config.algorithms, a.id],
                    });
                  }}
                >
                  {a.name}
                </button>
              );
            })}
          </div>
          <label className="flex items-center gap-2 text-xs">
            <span className="text-ink-muted">Size</span>
            <input
              type="range"
              aria-label="Size"
              min={RACE_SIZE.min}
              max={RACE_SIZE.max}
              value={config.size}
              onChange={(e) => {
                update({ size: Number(e.target.value) });
              }}
              className="range w-32"
            />
            <span className="w-6 text-right tabular-nums">{config.size}</span>
          </label>
          <button type="button" className="btn" onClick={randomize} title="New random values (R)">
            New input
          </button>
        </div>
        <div className="border-border flex flex-wrap items-center gap-3 border-t pt-3">
          <TransportControls
            atStart={state.time <= 0}
            atEnd={over}
            playing={state.playing}
            onRestart={() => {
              controller.restart();
            }}
            onStepBack={() => {
              controller.stepBack();
            }}
            onToggle={() => {
              controller.toggle();
            }}
            onStepForward={() => {
              controller.stepForward();
            }}
            onFinish={() => {
              controller.finish();
            }}
          />
          <label className="flex flex-1 items-center gap-3 text-xs">
            <input
              type="range"
              aria-label="Race time"
              min={0}
              max={Math.max(1, Math.round(state.duration))}
              step={SCRUB_STEP_MS}
              value={Math.round(state.time)}
              aria-valuetext={`${seconds(state.time)} of ${seconds(state.duration)}`}
              onChange={(e) => {
                controller.pause();
                controller.seek(Number(e.target.value));
              }}
              className="range flex-1"
            />
            <span className="text-ink-muted w-28 text-right font-mono text-[11px] whitespace-nowrap tabular-nums">
              {seconds(state.time)} / {seconds(state.duration)}
            </span>
          </label>
          <SpeedSelect
            speed={state.speed}
            onChange={(s) => {
              controller.setSpeed(s);
            }}
          />
        </div>
      </section>
      <div className={`grid gap-3 ${columns}`} data-testid="race-lanes">
        {state.lanes.map((lane, i) => (
          <LaneCard key={lane.id} lane={lane} index={i} controller={controller} />
        ))}
      </div>
      {over && finished.length > 0 && (
        <section className="card px-4 py-3 text-[13px]" data-testid="race-results">
          <span className="panel-title mr-3">Results</span>
          {standings.map((lane, i) => (
            <span key={lane.id} className="mr-3 inline-flex items-baseline gap-1">
              <span className="text-ink-muted tabular-nums">{ordinal(i + 1)}</span>
              <Link
                to={{ pathname: `/sorting/${lane.id}`, search: laneQuery }}
                className="font-medium underline-offset-2 hover:underline"
              >
                {lane.name}
              </Link>
              <span className="text-ink-muted font-mono text-[11px] tabular-nums">
                {seconds(lane.finishTime)}
              </span>
            </span>
          ))}
        </section>
      )}
      <span role="status" aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}
