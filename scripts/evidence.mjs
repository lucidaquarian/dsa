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
import { build, chromiumLaunchOptions, DRAWN, serve, stop } from './browser.mjs';
import gifenc from 'gifenc';
import { PNG } from 'pngjs';

const { GIFEncoder, quantize, applyPalette } = gifenc;

const args = process.argv.slice(2);
const SMOKE = args.includes('--smoke');
/**
 * Every selector this script drives, named once.
 *
 * They were literals scattered through `stills` and `recording`, which is exactly how
 * `select[aria-label="Speed"]` went on being driven after the control had become a radiogroup:
 * nothing named it, so nothing could check it, and the run reported success while writing three
 * copies of one picture. A selector a redesign has moved is not a type error and never will be —
 * the only thing that catches it is resolving it against a real page, which is what `--smoke`
 * does, fast enough to sit in the gate.
 */
const SELECTORS = {
  drawn: '[data-testid="canvas"] *',
  speed: 'select[aria-label="Speed"]',
  band: '[data-testid="step-band"]',
};
/**
 * The flags that swallow the word after them, so it is not mistaken for the route.
 *
 * `--out shots sorting/bubble-sort` used to take `shots` as the route and fetch `/shots`, because
 * the first non-flag argument wins and a flag's value does not start with `--`. The failure is
 * quiet: the run reports success against whatever that path renders.
 */
const VALUED = new Set(['--out', '--url', '--port']);
const route =
  args.find((a, i) => !a.startsWith('--') && !VALUED.has(args[i - 1] ?? '')) ??
  (SMOKE ? 'sorting/bubble-sort' : undefined);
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
// A smoke run writes nothing: it is asking whether the selectors still resolve, not capturing.
if (!SMOKE) mkdirSync(out, { recursive: true });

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
 * Second choice, used only when a page offers none of the above.
 *
 * Measured over the catalogue: 84 of the 299 pages reach no `KEY_TYPES` event carrying a line, so
 * `pnpm evidence` could not take a step screenshot on better than a quarter of the app. None of
 * them ran out of steps — not one was a near miss — so the budget was never the constraint; the
 * list was, and it had stopped keeping up with the event vocabulary. `highlightNode` was in it
 * while `highlightCell` and `highlightEdge` were not.
 *
 * Kept as a second tier rather than merged into the first, because merging moves the captured
 * frame on 78 pages that already worked, and moves it the wrong way: bubble sort would show a
 * pointer sliding at step 2 instead of the swap at step 4. These four are what a page has when it
 * has nothing better, not what any page should be shown doing.
 *
 * It rescues 45. The remaining 39 — `bucket-sort`, `radix-sort`, `skip-list` and the like — emit
 * only `note`, `panels` and `auxiliary` against a line, because their interesting moments really
 * are panel updates. What their step screenshot should show is a question about the capture, not
 * a missing word here, and `docs/TEST_BACKLOG.md` says so.
 */
const FALLBACK_TYPES = new Set(['pointer', 'highlightCell', 'highlightEdge', 'compare']);

/**
 * @param {import('playwright-core').Page} page
 * @returns {Promise<string | null>} the key event reached, or null if 400 steps reached none.
 */
async function stepToKeyEvent(page) {
  const typeNow = () =>
    page.evaluate(
      () => document.querySelector('[data-event-type]')?.getAttribute('data-event-type') ?? '',
    );
  /** The first second-choice moment seen, to come back to if nothing better turns up. */
  let fallback = null;
  for (let i = 0; i < 400; i++) {
    await page.keyboard.press('ArrowRight');
    const type = await typeNow();
    // A first-choice moment wins the instant it appears, so a page that has one is captured
    // exactly where it was captured before this fallback existed.
    if (KEY_TYPES.has(type)) return type;
    if (fallback === null && FALLBACK_TYPES.has(type)) fallback = { at: i, type };
  }
  if (fallback === null) return null;
  // Walked past it looking for something better and found none, so go back to it.
  await page.keyboard.press('Home');
  for (let i = 0; i <= fallback.at; i++) await page.keyboard.press('ArrowRight');
  return fallback.type;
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
      // Past the door as well. Without this every page this script drives is the sign-in
      // screen, and the failure it reports is "arrow keys reached no key event" rather than
      // "you are not looking at an algorithm page" — which is a long way from the cause.
      localStorage.setItem('algogarden.visitor', 'Ada');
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
  await page.waitForSelector(SELECTORS.drawn);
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
    /*
     * `fullPage` measures the document, and on a phone this layout scrolls an inner column
     * rather than the document — so the document is exactly one screenful and the flag quietly
     * hands back a viewport shot while promising the page. Measured: nothing is lost on bubble
     * sort at 420x900, which is why it went unnoticed, but `suffix-automaton` hides 35px there
     * and 194px at 390x667, and the picture looks complete either way.
     *
     * Grown in rounds rather than once, because the canvas is sized from the viewport: giving
     * the column the 35px it wanted made the drawing taller and pushed 14 more out of sight.
     * It converges quickly — 35, 14, 5, 2, 1, 0 on the worst page measured — so a handful of
     * rounds is enough, and the cap means a layout that will not settle costs a slightly short
     * picture rather than a script that never returns.
     */
    let height = 900;
    for (let round = 0; round < 6; round++) {
      const below = await page.evaluate(() =>
        [...document.querySelectorAll('*')].reduce((most, el) => {
          const style = getComputedStyle(el);
          if (!/auto|scroll/.test(style.overflowY)) return most;
          return Math.max(most, el.scrollHeight - el.clientHeight);
        }, 0),
      );
      if (below <= 0) break;
      height += below;
      await page.setViewportSize({ width: 420, height });
      await page.waitForTimeout(250);
    }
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
  await page.waitForSelector(SELECTORS.drawn);
  await page.selectOption(SELECTORS.speed, '4');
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

/**
 * Does this script still fit the app?
 *
 * The gate runs `check:layout`, which drives the app's own markup, and never ran this one, which
 * drives a *different* set of selectors — so `evidence.mjs` was the browser script nothing
 * checked, and it rotted. This stands the app up, resolves every selector in `SELECTORS` and
 * steps the page the way the capture does, in a few seconds and with nothing written to disk.
 *
 * It deliberately does not take screenshots or record video: those are the slow parts and they
 * are not where the rot was. What rots is the agreement between a selector here and the markup
 * over there.
 *
 * @returns {Promise<number>} the number of things that no longer fit.
 */
async function smoke() {
  const given = args.includes('--url');
  const port = Number(opt('port', '4318'));
  const server = given ? null : (await build(args.includes('--no-build')), await serve(port));
  const target = given ? url : `http://127.0.0.1:${String(port)}/${route}`;
  /** @type {string[]} */
  const wrong = [];
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const ctx = await freshContext(browser, { viewport: { width: 1400, height: 820 } });
    const page = await ctx.newPage();
    /** @type {string[]} */
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto(target, DRAWN);
    for (const [name, selector] of Object.entries(SELECTORS)) {
      const count = await page.locator(selector).count();
      if (count === 0) wrong.push(`${name}: nothing matches ${selector}`);
    }
    // Not a selector, but the same failure in a different coat: the page took the arrow keys
    // somewhere else, and the capture stepped 400 times into nothing and called it a success.
    const key = await stepToKeyEvent(page);
    if (key === null) wrong.push('arrow keys reached no key event in 400 steps');
    for (const e of errors) wrong.push(`console: ${e}`);
  } finally {
    await browser.close();
    if (server) stop(server);
  }
  for (const line of wrong) console.error(`  x ${line}`);
  console.log(
    wrong.length === 0
      ? `evidence fits the app: ${String(Object.keys(SELECTORS).length)} selectors and the step keys, on ${route}`
      : `${String(wrong.length)} thing(s) evidence.mjs drives no longer fit the app`,
  );
  return wrong.length;
}

if (SMOKE) {
  process.exit((await smoke()) === 0 ? 0 : 1);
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
