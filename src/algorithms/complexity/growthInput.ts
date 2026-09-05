import type { InputSchema } from '@/engine/registry';

/** The sizes the table runs across, chosen to span the range where the answers change character. */
export const SIZES = [10, 100, 1_000, 10_000, 100_000, 1_000_000] as const;

export interface GrowthFunction {
  /** Short enough for the grid's row label, which is about four characters wide. */
  label: string;
  /** How it is read aloud. */
  name: string;
  steps(n: number): number;
}

/**
 * Six growth rates, in order. `2^n` overflows a double past n = 1024, which is the point: the
 * cell says so rather than printing a number that has lost all meaning.
 */
export const GROWTH: GrowthFunction[] = [
  { label: 'lgn', name: 'log n', steps: (n) => Math.log2(n) },
  { label: 'n', name: 'n', steps: (n) => n },
  { label: 'nlgn', name: 'n log n', steps: (n) => n * Math.log2(n) },
  { label: 'n²', name: 'n²', steps: (n) => n * n },
  { label: 'n³', name: 'n³', steps: (n) => n * n * n },
  { label: '2^n', name: '2ⁿ', steps: (n) => 2 ** n },
];

export interface GrowthInput {
  /** Steps a machine gets through in a second. */
  rate: number;
}

export const RATES = [1_000_000, 1_000_000_000, 1_000_000_000_000] as const;

export const growthSchema: InputSchema = {
  fields: [
    {
      kind: 'select',
      key: 'rate',
      label: 'Steps per second',
      options: ['a million', 'a billion', 'a trillion'],
      default: 'a billion',
    },
  ],
};

export function rateOf(input: { rate?: string }): number {
  const named = input.rate ?? 'a billion';
  if (named === 'a million') return RATES[0];
  if (named === 'a trillion') return RATES[2];
  return RATES[1];
}

/**
 * A trillion steps a second is offered in the dropdown but never generated: at that rate most of
 * the table reads `<1µs` and the cliff the page exists to show disappears. A default view that
 * teaches nothing is worse than one that does not vary.
 */
export function generateGrowthInput(seed: number): { rate: string } {
  return { rate: seed % 2 === 0 ? 'a billion' : 'a million' };
}

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const YEAR = 365 * DAY;
/** Rounded, but the point of the number is its order of magnitude rather than its digits. */
const UNIVERSE = 13.8e9 * YEAR;

/**
 * How long `steps` take at `rate` per second, as something a person can picture. Anything past a
 * few thousand years is given in years to one significant figure, because at that scale the only
 * useful distinction is "no".
 */
/**
 * Two significant figures without the exponent notation `toPrecision` reaches for at 100: a grid
 * cell has room for about seven characters, and `1.0e+2µs` both overflows it and reads worse than
 * `100µs` does.
 */
function short(value: number): string {
  return String(Number(value.toPrecision(2)));
}

export function humanTime(steps: number, rate: number): string {
  if (!Number.isFinite(steps)) return 'forever';
  const seconds = steps / rate;
  if (seconds < 1e-6) return '<1µs';
  if (seconds < 1e-3) return `${short(seconds * 1e6)}µs`;
  if (seconds < 1) return `${short(seconds * 1e3)}ms`;
  if (seconds < MINUTE) return `${short(seconds)}s`;
  if (seconds < HOUR) return `${short(seconds / MINUTE)}min`;
  if (seconds < DAY) return `${short(seconds / HOUR)}h`;
  if (seconds < YEAR) return `${short(seconds / DAY)}d`;
  if (seconds > UNIVERSE) return 'forever';
  const years = seconds / YEAR;
  // Past a million years the digits stop meaning anything, so the exponent is the whole message.
  return years < 1e5 ? `${short(years)}yr` : `${years.toExponential(0).replace('e+', 'e')}yr`;
}

/** Whether a run of this many steps is something you would actually wait for. */
export function bearable(steps: number, rate: number): boolean {
  return Number.isFinite(steps) && steps / rate <= MINUTE;
}
