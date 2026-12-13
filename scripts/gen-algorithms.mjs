/**
 * Writes the catalogue and the loaders, from the pages themselves.
 *
 * The barrel used to be the only way in, and importing it meant importing all 299 implementations:
 * `run` alone is 1.46 MB of the 2.47 MB under `src/algorithms`, and every visitor downloaded all of
 * it to watch one page. The catalogue — what the sidebar, the search, the topic grid and the
 * curriculum need — is 3% of that text, so it is emitted here as data, and the implementations are
 * emitted as 299 `() => import(...)` thunks that Vite turns into 299 chunks.
 *
 * Generated rather than hand-written because a 299-entry map is a liability: an id cannot be turned
 * into a path or an export name by convention — 78 file names and 43 export names differ from
 * camelCase(id) (`rat-in-a-maze` exports `ratInMaze`, `sudoku-solver` lives in backtracking/sudoku)
 * — so the mapping has to be read off the source, and read off it again whenever a page is added.
 *
 * `--check` fails when the output is stale, which is how the gate catches a page added without
 * regenerating. Written through prettier because `.prettierignore` does not cover `src/**` and
 * `pnpm format:check` is part of that gate.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'src/algorithms');
const CATALOGUE = path.join(SRC, 'catalogue.generated.ts');
const LOADERS = path.join(SRC, 'loaders.generated.ts');

/**
 * The one page whose implementation the first paint already needs.
 *
 * `HomePreview` draws the hero from a real trace, so bubble sort is statically imported there. A
 * thunk that dynamically imports what something else imports statically is the thing Rollup warns
 * about as INEFFECTIVE_DYNAMIC_IMPORT — and it would be a lie besides, since the chunk is in the
 * entry either way. So this one resolves from the static import instead.
 */
const EAGER = new Map([['bubble-sort', { path: './sorting/bubbleSort', export: 'bubbleSort' }]]);

/**
 * What one page's `defineAlgorithm` literal is worth to this script.
 *
 * @typedef {{ id: string; name: string; category: string; structure: string; export: string }} Page
 */

/**
 * A page once its file is known, so a loader can import it.
 *
 * @typedef {Page & { path: string }} PageEntry
 */

/**
 * Every .ts under src/algorithms, except what this script itself writes.
 *
 * @param {string} dir
 * @returns {string[]} The return type is spelled out because the recursive call cannot infer it.
 */
function sources(dir) {
  /** @type {string[]} */
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...sources(full));
    else if (name.endsWith('.ts') && !name.endsWith('.generated.ts')) out.push(full);
  }
  return out.sort();
}

/**
 * The literal a page passes to `defineAlgorithm`, and the name it is exported under.
 *
 * @param {string} file
 * @returns {Page | null}
 */
function read(file) {
  const text = readFileSync(file, 'utf8');
  if (!text.includes('defineAlgorithm(')) return null;
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, true);
  /** @type {Page | null} */
  let found = null;

  /**
   * @param {import('typescript').Node} node
   * @returns {import('typescript').ObjectLiteralExpression | null}
   */
  const literalOf = (node) => {
    // `defineAlgorithm({...})` and `defineAlgorithm<K, I>({...})` both land here.
    if (!ts.isCallExpression(node)) return null;
    if (!ts.isIdentifier(node.expression) || node.expression.text !== 'defineAlgorithm')
      return null;
    const arg = node.arguments[0];
    return arg && ts.isObjectLiteralExpression(arg) ? arg : null;
  };

  /**
   * @param {import('typescript').ObjectLiteralExpression} literal
   * @param {string} key
   * @returns {string | null}
   */
  const stringProp = (literal, key) => {
    for (const prop of literal.properties) {
      if (!ts.isPropertyAssignment(prop)) continue;
      const name = prop.name;
      const label = ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null;
      if (label !== key) continue;
      return ts.isStringLiteral(prop.initializer) ||
        ts.isNoSubstitutionTemplateLiteral(prop.initializer)
        ? prop.initializer.text
        : null;
    }
    return null;
  };

  /**
   * @param {import('typescript').Node} node
   * @returns {void}
   */
  const visit = (node) => {
    if (found) return;
    // Only `export const X = defineAlgorithm(...)`: a page defines exactly one, and anything
    // else — a helper that happens to call it, an unexported local — is not addressable.
    if (ts.isVariableStatement(node)) {
      const exported = node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) === true;
      for (const decl of node.declarationList.declarations) {
        if (!exported || !decl.initializer || !ts.isIdentifier(decl.name)) continue;
        const literal = literalOf(decl.initializer);
        if (!literal) continue;
        const id = stringProp(literal, 'id');
        const name = stringProp(literal, 'name');
        const category = stringProp(literal, 'category');
        const structure = stringProp(literal, 'structure');
        if (id === null || name === null || category === null || structure === null) {
          throw new Error(
            `${path.relative(ROOT, file)}: ${decl.name.text} is missing a literal id, name, category or structure`,
          );
        }
        found = { id, name, category, structure, export: decl.name.text };
        return;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return found;
}

/** @returns {PageEntry[]} */
function collect() {
  /** @type {PageEntry[]} */
  const pages = [];
  /** @type {Map<string, string>} */
  const seen = new Map();
  for (const file of sources(SRC)) {
    const page = read(file);
    if (!page) continue;
    const rel = './' + path.relative(SRC, file).replace(/\\/g, '/').replace(/\.ts$/, '');
    const was = seen.get(page.id);
    if (was) throw new Error(`duplicate id ${page.id} in ${rel} and ${was}`);
    seen.set(page.id, rel);
    pages.push({ ...page, path: rel });
  }
  // By id, so the output does not reorder when a file is renamed or a directory is added.
  pages.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return pages;
}

/** @param {string} script */
const HEADER = (script) =>
  `/* Generated by scripts/${script}. Do not edit; run \`pnpm gen:algorithms\`. */\n`;

/**
 * @param {readonly PageEntry[]} pages
 * @returns {string}
 */
function catalogueSource(pages) {
  const rows = pages
    .map(
      (p) =>
        `  { id: ${JSON.stringify(p.id)}, name: ${JSON.stringify(p.name)}, category: ${JSON.stringify(p.category)}, structure: ${JSON.stringify(p.structure)} },`,
    )
    .join('\n');
  return (
    HEADER('gen-algorithms.mjs') +
    `import type { CatalogueEntry } from '@/engine/registry';\n\n` +
    `/** Every page, as the sidebar, the search, the topic grid and the curriculum need it. */\n` +
    `export const CATALOGUE: readonly CatalogueEntry[] = [\n${rows}\n];\n`
  );
}

/**
 * @param {readonly PageEntry[]} pages
 * @returns {string}
 */
function loadersSource(pages) {
  const eagerImports = [...EAGER.values()]
    .map((e) => `import { ${e.export} } from '${e.path}';`)
    .join('\n');
  const rows = pages
    .map((p) => {
      const eager = EAGER.get(p.id);
      if (eager) return `  ${JSON.stringify(p.id)}: () => Promise.resolve(${eager.export}),`;
      return `  ${JSON.stringify(p.id)}: () => import('${p.path}').then((m) => m.${p.export}),`;
    })
    .join('\n');
  return (
    HEADER('gen-algorithms.mjs') +
    `import type { AlgorithmMeta } from '@/engine/registry';\n` +
    (eagerImports ? eagerImports + '\n' : '') +
    `\n/**\n` +
    ` * One chunk per page. The entry keeps only what the first paint already imports statically.\n` +
    ` */\n` +
    `export const LOADERS: Readonly<Record<string, () => Promise<AlgorithmMeta>>> = {\n${rows}\n};\n`
  );
}

/**
 * @param {string} text
 * @param {string} file
 * @returns {string}
 */
function formatted(text, file) {
  // Through the repo's own prettier, so the output is byte-identical to what `format:check` wants.
  return execFileSync('npx', ['prettier', '--stdin-filepath', file], {
    cwd: ROOT,
    input: text,
    encoding: 'utf8',
  });
}

function main() {
  const pages = collect();
  /** @type {readonly (readonly [string, string])[]} */
  const want = [
    [CATALOGUE, formatted(catalogueSource(pages), CATALOGUE)],
    [LOADERS, formatted(loadersSource(pages), LOADERS)],
  ];
  const check = process.argv.includes('--check');
  let stale = false;
  for (const [file, text] of want) {
    const rel = path.relative(ROOT, file);
    if (check) {
      let current = null;
      try {
        current = readFileSync(file, 'utf8');
      } catch {
        current = null;
      }
      if (current !== text) {
        console.error(`${rel} is out of date; run pnpm gen:algorithms`);
        stale = true;
      }
    } else {
      writeFileSync(file, text);
    }
  }
  if (check) {
    if (stale) process.exit(1);
    console.log(`catalogue and loaders are up to date: ${String(pages.length)} pages`);
  } else {
    console.log(`wrote the catalogue and the loaders: ${String(pages.length)} pages`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
