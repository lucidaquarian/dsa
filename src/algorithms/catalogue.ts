import { createCatalogue } from '@/engine/registry';
import { CATALOGUE } from './catalogue.generated';

/**
 * The catalogue: every page by name, place and shape, and nothing that runs.
 *
 * This is what the app imports. `./index` — the barrel that carries all 299 implementations — is
 * reachable now only from the tests and from this directory, which is the whole point: one import
 * of it from anything `src/main.tsx` can reach would put 1.2 MB back in the entry chunk.
 * `tests/engine/importGraph.test.ts` is what keeps that true.
 */
export const catalogue = createCatalogue(CATALOGUE);
