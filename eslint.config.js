// @ts-check
import { defineConfig } from 'eslint/config';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default defineConfig(
  // `tests/tmp-*` is a scratch probe: a throwaway test written to read a trace back while
  // reviewing, deleted when done. It is ignored here and in .gitignore so one of them appearing
  // mid-review cannot fail the gate or read as a change to the repository.
  // `evidence` is output, not source. `scripts` used to be here too, which meant the five
  // browser and codegen scripts the gate leans on were read by neither lint nor typecheck —
  // `pnpm evidence` once drove a selector its own redesign had deleted and wrote three copies
  // of one screenshot while reporting success.
  { ignores: ['dist', 'coverage', 'node_modules', 'evidence', 'tests/tmp-*'] },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  reactHooks.configs.flat.recommended,
  {
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ['eslint.config.js'] },
        tsconfigRootDir: import.meta.dirname,
      },
      globals: { ...globals.browser, ...globals.es2022 },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unnecessary-condition': 'off',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    files: ['eslint.config.js', 'vite.config.ts', 'scripts/**/*.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    // The Worker is neither browser nor Node. It is type-checked against its own tsconfig —
    // the one that swaps the DOM lib for the Workers runtime types — so the type-aware rules
    // here have to be pointed at that project rather than at the app's.
    files: ['worker/**/*.ts', 'tests/worker/**/*.ts'],
    languageOptions: {
      parserOptions: {
        project: './tsconfig.worker.json',
        projectService: false,
        tsconfigRootDir: import.meta.dirname,
      },
      globals: {},
    },
  },
  {
    // These run in Node against a browser they drive, so the DOM types they use inside
    // `page.evaluate` are the browser's and the rest is Node's. They are checked JavaScript
    // rather than TypeScript: `node scripts/x.mjs` has to keep working without a build step.
    files: ['scripts/**/*.mjs'],
    rules: {
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
    },
  },
  prettier,
);
