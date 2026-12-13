#!/usr/bin/env node
/**
 * Captures PR evidence for one algorithm page: light and dark screenshots of
 * the initial, key (first swap/set), and finished states, a mobile screenshot,
 * a playback GIF, and the check output.
 *
 * Usage: node scripts/evidence.mjs <category>/<algorithm-id> [--out dir] [--url base]
 * Requires a running dev server (default http://localhost:5173).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { chromiumLaunchOptions, DRAWN } from './browser.mjs';
import gifenc from 'gifenc';
import { PNG } from 'pngjs';

const { GIFEncoder, quantize, applyPalette } = gifenc;

const args = process.argv.slice(2);
const route = args.find((a) => !a.startsWith('--'));
if (!route) {
  console.error(
    'usage: node scripts/evidence.mjs <category>/<algorithm-id> [--out dir] [--url base]',
  );
  process.exit(1);
}
/**
 * @param {string} name
 * @param {string} fallback
 * @returns {string}
 */
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  const value = args[i + 1];
  return i >= 0 && value ? value : fallback;
};
const base = opt('url', 'http://localhost:5173');
const id = route.split('/').pop() ?? route;
const out = opt('out', path.join('evidence', id));
const url = `${base.replace(/\/$/, '')}/${route}`;
mkdirSync(out, { recursive: true });

const browsersDir = process.env.PLAYWRIGHT_BROWSERS_PATH ?? '/opt/pw-browsers';
const ffmpegDir = existsSync(browsersDir)
  ? readdirSync(browsersDir).find((d) => d.startsWith('ffmpeg'))
  : undefined;
const ffmpeg = ffmpegDir ? path.join(browsersDir, ffmpegDir, 'ffmpeg-linux') : 'ffmpeg';

const KEY_TYPES = new Set([
  'insert',
  'remove',
  'probe',
  'swap',
  'set',
  'found',
  'highlight',
  'link',
  'deleteNode',
  'highlightNode',
  'setCell',
  'pathCell',
  'rotate',
]);

/**
 * @param {import('playwright-core').Page} page
 * @returns {Promise<string | null>} the key event reached, or null if 400 steps reached none.
 */
async function stepToKeyEvent(page) {
  for (let i = 0; i < 400; i++) {
    await page.keyboard.press('ArrowRight');
    const type = await page.evaluate(
      () => document.querySelector('[data-event-type]')?.getAttribute('data-event-type') ?? '',
    );
    if (KEY_TYPES.has(type)) return type;
  }
  return null;
}

/**
 * A context that has already seen the coach marks.
 *
 * Every run gets a fresh profile, so the first-visit coach marks were up in every shot — and
 * `CoachMarks` focuses its own Next button so the keyboard reaches it, which swallows the arrow
 * keys this script steps with. `01-initial` and `02-step` came out byte-identical as a result,
 * and the run reported success. Seeding the dismissal is how a returning reader sees the page,
 * which is what evidence is for.
 *
 * @param {import('playwright-core').Browser} browser
 * @param {import('playwright-core').BrowserContextOptions} options
 * @returns {Promise<import('playwright-core').BrowserContext>}
 */
async function freshContext(browser, options) {
  const ctx = await browser.newContext(options);
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('algogarden.coached', '1');
    } catch {
      /* a profile that refuses storage still gets the marks; nothing here depends on it */
    }
  });
  return ctx;
}

/**
 * @param {'light' | 'dark'} colorScheme
 * @returns {Promise<string[]>} every page error and console error the run saw.
 */
async function stills(colorScheme) {
  const suffix = colorScheme === 'dark' ? '-dark' : '';
  const browser = await chromium.launch(chromiumLaunchOptions());
  const ctx = await freshContext(browser, {
    viewport: { width: 1400, height: 820 },
    colorScheme,
  });
  const page = await ctx.newPage();
  /** @type {string[]} */
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto(url, DRAWN);
  await page.waitForSelector('[data-testid="canvas"] *');
  await page.screenshot({ path: `${out}/01-initial${suffix}.png` });
  const key = await stepToKeyEvent(page);
  // A run that steps 400 times and reaches nothing wrote three copies of one picture and said
  // it had succeeded. Fail loudly instead.
  if (key === null) {
    throw new Error(
      'stepped 400 times and reached no key event: is the page taking the arrow keys?',
    );
  }
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/02-${key ?? 'step'}-step${suffix}.png` });
  await page.keyboard.press('End');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/03-finished${suffix}.png` });
  if (colorScheme === 'light') {
    await page.setViewportSize({ width: 420, height: 900 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/04-mobile.png`, fullPage: true });
  }
  await browser.close();
  return errors;
}

async function recording() {
  const tmp = path.join(out, 'tmp');
  const browser = await chromium.launch(chromiumLaunchOptions());
  const ctx = await freshContext(browser, {
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: tmp, size: { width: 1280, height: 720 } },
  });
  const page = await ctx.newPage();
  await page.goto(url, DRAWN);
  await page.waitForSelector('[data-testid="canvas"] *');
  await page.selectOption('select[aria-label="Speed"]', '4');
  await page.waitForTimeout(500);
  await page.keyboard.press('Space');
  await page.waitForTimeout(9000);
  await page.keyboard.press('Space');
  await page.waitForTimeout(500);
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(500);
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(500);
  await page.keyboard.press('End');
  await page.waitForTimeout(1200);
  await ctx.close();
  await browser.close();
  const webm = readdirSync(tmp).find((f) => f.endsWith('.webm'));
  // Playwright writes the video on context close, so a missing file means the recording never
  // started — a wrong `recordVideo` dir, or a context that died before the page loaded. Without
  // this the run dies several lines later inside `path.join`, which reads as a bug in this script.
  if (webm === undefined) {
    throw new Error(`no .webm was recorded in ${tmp}: did the browser context record at all?`);
  }
  const frames = path.join(tmp, 'frames');
  mkdirSync(frames, { recursive: true });
  execFileSync(ffmpeg, [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-i',
    path.join(tmp, webm),
    '-r',
    '10',
    '-s',
    '960x540',
    path.join(frames, 'f%04d.png'),
  ]);
  const files = readdirSync(frames)
    .filter((f) => f.endsWith('.png'))
    .sort();
  const gif = GIFEncoder();
  /** @type {import('gifenc').Palette | null} */
  let palette = null;
  files.forEach((f, i) => {
    const png = PNG.sync.read(readFileSync(path.join(frames, f)));
    const rgba = new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.length);
    if (i % 20 === 0 || !palette) palette = quantize(rgba, 128, { format: 'rgb444' });
    gif.writeFrame(applyPalette(rgba, palette, 'rgb444'), png.width, png.height, {
      palette,
      delay: 100,
    });
  });
  gif.finish();
  writeFileSync(path.join(out, 'playback.gif'), gif.bytes());
  rmSync(tmp, { recursive: true, force: true });
  return files.length;
}

function checks() {
  /** @type {[string, string[]][]} */
  const commands = [
    ['pnpm', ['lint']],
    ['pnpm', ['format:check']],
    ['pnpm', ['typecheck']],
    ['pnpm', ['vitest', 'run', '--reporter=verbose']],
  ];
  const results = commands.map(([cmd, argv]) => {
    const r = spawnSync(cmd, argv, { encoding: 'utf8' });
    const status = r.status === 0 ? 'exit 0' : `exit ${r.status ?? 'signal'}`;
    return {
      ok: r.status === 0,
      text: `$ ${cmd} ${argv.join(' ')}  (${status})\n${r.stdout}${r.stderr}`.trim(),
    };
  });
  const text = results.map((r) => r.text).join('\n\n');
  writeFileSync(path.join(out, 'checks.txt'), text.replace(/\n{3,}/g, '\n\n') + '\n');
  return results.every((r) => r.ok) ? 'ok' : 'FAILED';
}

const lightErrors = await stills('light');
const darkErrors = await stills('dark');
const frames = await recording();
const status = args.includes('--no-checks') ? 'skipped' : checks();
console.log(
  JSON.stringify(
    { out, frames, console_errors: [...lightErrors, ...darkErrors], checks: status },
    null,
    2,
  ),
);
