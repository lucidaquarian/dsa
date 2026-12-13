#!/usr/bin/env node
/**
 * The layout claims jsdom cannot check, measured in a real browser.
 *
 * Every breakpoint assertion in the component tests reads the Tailwind class that decides the
 * rule — `hidden lg:flex`, `fixed lg:static` — because jsdom loads no stylesheet and evaluates
 * no media query. So does every claim about how much of the window each part of the algorithm
 * page gets, which is what the canvas-first layout is for: a regression that put the catalogue
 * back in a 240px column would pass every test in `tests/`. This script is the measurement those
 * were deferred for. It builds the app, serves it, and reads boxes out of Chromium at four
 * widths.
 *
 * It asserts geometry, not pixels. There are no baseline images to go stale, and nothing here
 * fails because a colour moved by one step — a layout check that cries wolf gets switched off.
 *
 * Usage: node scripts/layout-check.mjs [--port 4319] [--no-build] [--keep-server]
 */
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const port = Number(opt('port', '4319'));
const base = `http://127.0.0.1:${String(port)}`;

const browsersDir = process.env.PLAYWRIGHT_BROWSERS_PATH ?? '/opt/pw-browsers';
const executablePath =
  process.env.CHROMIUM_PATH ??
  (existsSync(path.join(browsersDir, 'chromium')) ? path.join(browsersDir, 'chromium') : undefined);

/** The widths the layout was designed against: phone, tablet, laptop, desktop. */
const WIDTHS = [
  { name: 'phone', width: 390, height: 844, touch: true },
  { name: 'tablet', width: 768, height: 1024, touch: false },
  { name: 'laptop', width: 1280, height: 800, touch: false },
  { name: 'desktop', width: 1920, height: 1080, touch: false },
];

/** Where the breakpoint is in `index.css`: Tailwind's `lg`. */
const LG = 1024;

/**
 * What the layout change claims, as numbers.
 *
 * The rail replaced a 240px column and the panel a 380px one; together those two spent 43% of a
 * 1280px window on things that are not the drawing. The floor below is the useful part: at
 * 1280px the old layout left the canvas 48% of the width and this one leaves it about 67%, so a
 * threshold between them fails if the columns ever come back, and passes whatever else moves.
 */
const RAIL_MAX = 64;
const PANEL_MAX = 344;
const CANVAS_MIN_SHARE = 0.55;

/** The smallest a control may be where a finger has to hit it. */
const TAP_MIN = 43.5;

const failures = [];
const checks = [];
function check(label, ok, detail) {
  checks.push(label);
  if (!ok) failures.push(`${label}: ${detail}`);
}

/**
 * Build, then serve.
 *
 * `vite preview` serves whatever is in `dist/`, which is gitignored — so without the build a
 * fresh clone fails at startup, and a stale `dist` is measured silently as if it were current.
 * `--no-build` is for a tight loop where the caller knows the build is fresh.
 */
async function build() {
  if (args.includes('--no-build')) return;
  await new Promise((resolve, reject) => {
    const proc = spawn('npx', ['vite', 'build'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (d) => (stderr += String(d)));
    proc.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`vite build exited with ${String(code)}\n${stderr.slice(-2000)}`));
    });
  });
}

async function serve() {
  const server = spawn(
    'npx',
    ['vite', 'preview', '--port', String(port), '--host', '127.0.0.1', '--strictPort'],
    // Its own process group, so the whole tree goes when it is killed: `npx` forks the real
    // server, and killing the wrapper alone leaves that child holding the port and this
    // script's stdio pipes open — which is what keeps the event loop alive after the last
    // check has already passed.
    { stdio: ['ignore', 'pipe', 'pipe'], detached: true },
  );
  const dead = new Promise((_, reject) => {
    server.on('exit', (code) => {
      reject(new Error(`preview server exited with ${String(code ?? 'signal')}`));
    });
  });
  const up = (async () => {
    for (let i = 0; i < 100; i++) {
      try {
        const res = await fetch(base, { signal: AbortSignal.timeout(500) });
        if (res.ok) return;
      } catch {
        /* not yet */
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error(`preview server did not answer on ${base}`);
  })();
  await Promise.race([up, dead]);
  return server;
}

const box = async (locator) => {
  const count = await locator.count();
  if (count === 0) return null;
  return await locator.first().boundingBox();
};

/** The position of the element that holds the transport, which decides pinned against static. */
const footerPosition = (page) =>
  page.evaluate(() => {
    const group = document.querySelector('[role="group"][aria-label="Playback controls"]');
    const footer = group?.parentElement;
    return footer === null || footer === undefined ? '' : getComputedStyle(footer).position;
  });

/** The algorithm page at a given width: the drawing, the band, the panel, the transport. */
async function stepPage(page, size) {
  const canvas = await box(page.getByTestId('canvas'));
  const band = await box(page.getByTestId('step-band'));
  const panel = await box(page.getByTestId('reference-panel'));
  const transport = await box(page.getByRole('group', { name: 'Playback controls' }));
  const at = `${size.name} ${String(size.width)}px`;

  check(`${at}: the drawing is on screen`, canvas !== null, 'no canvas box');
  check(`${at}: the sentence is on screen`, band !== null, 'no step band box');
  check(`${at}: the reference panel is on screen`, panel !== null, 'no panel box');
  if (canvas === null || band === null || panel === null || transport === null) return;

  // The move this layout is for: the sentence reads under the picture rather than a column away.
  check(
    `${at}: the sentence is under the drawing`,
    band.y >= canvas.y + canvas.height - 2,
    `band top ${String(Math.round(band.y))} against canvas bottom ${String(Math.round(canvas.y + canvas.height))}`,
  );
  check(
    `${at}: the sentence shares the drawing's column`,
    Math.abs(band.x - canvas.x) < 24,
    `band x ${String(Math.round(band.x))} against canvas x ${String(Math.round(canvas.x))}`,
  );
  // The one pair that must never be scrolled apart: both inside the first screenful.
  check(
    `${at}: the drawing and the sentence fit one screen together`,
    canvas.y >= -1 && band.y + band.height <= size.height + 1,
    `canvas top ${String(Math.round(canvas.y))}, band bottom ${String(Math.round(band.y + band.height))}, viewport ${String(size.height)}`,
  );

  // The catalogue is a sheet at every width, so nothing of it stands beside the page unasked.
  check(
    `${at}: the catalogue is not a column`,
    (await page.getByRole('navigation', { name: 'Algorithms' }).count()) === 0,
    'the algorithm list is in the document with the sheet closed',
  );

  if (size.width >= LG) {
    const rail = await box(page.getByRole('navigation', { name: 'Sections' }));
    check(`${at}: the section rail is drawn`, rail !== null, 'no rail box');
    if (rail) {
      check(
        `${at}: the rail is the width of its icons`,
        rail.width <= RAIL_MAX,
        `${String(Math.round(rail.width))}px against a ${String(RAIL_MAX)}px ceiling`,
      );
    }
    check(
      `${at}: the reference panel keeps to its column`,
      panel.width <= PANEL_MAX,
      `${String(Math.round(panel.width))}px against a ${String(PANEL_MAX)}px ceiling`,
    );
    // Beside, not under.
    check(
      `${at}: the panel starts to the right of the drawing`,
      panel.x >= canvas.x + canvas.width - 2,
      `panel x ${String(Math.round(panel.x))} against canvas right ${String(Math.round(canvas.x + canvas.width))}`,
    );
    // The headline claim, as a number. At 1280px the columns this replaced left 48%.
    const share = canvas.width / size.width;
    check(
      `${at}: the drawing gets most of the window`,
      share >= CANVAS_MIN_SHARE,
      `canvas is ${String(Math.round(share * 100))}% of the width, under the ${String(Math.round(CANVAS_MIN_SHARE * 100))}% floor`,
    );
    // Static on a wide screen: the transport sits in the column, not over the page.
    check(
      `${at}: the transport is not pinned`,
      transport.y + transport.height <= size.height + 1 && (await footerPosition(page)) !== 'fixed',
      'the footer is fixed at this width',
    );
  } else {
    // Under, not beside: the panel stacks below the drawing so neither is squeezed.
    check(
      `${at}: the panel stacks under the drawing`,
      panel.y >= canvas.y + canvas.height - 2,
      `panel top ${String(Math.round(panel.y))} against canvas bottom ${String(Math.round(canvas.y + canvas.height))}`,
    );
    check(
      `${at}: the rail is not drawn`,
      (await page.getByRole('navigation', { name: 'Sections' }).count()) === 0 ||
        !(await page.getByRole('navigation', { name: 'Sections' }).first().isVisible()),
      'the section rail is visible at this width',
    );
    const position = await footerPosition(page);
    // Against the viewport the page was given, not the one the context asked for: mobile
    // emulation hands the page a shorter visual viewport than the configured height.
    const inner = await page.evaluate(() => window.innerHeight);
    check(
      `${at}: the transport is pinned to the foot`,
      position === 'fixed',
      `position: ${position}`,
    );
    const footerBottom = await page.evaluate(() => {
      const group = document.querySelector('[role="group"][aria-label="Playback controls"]');
      const footer = group?.parentElement;
      return footer === null || footer === undefined ? 0 : footer.getBoundingClientRect().bottom;
    });
    check(
      `${at}: the transport is at the bottom of the screen`,
      Math.abs(footerBottom - inner) < 4,
      `footer bottom ${String(Math.round(footerBottom))} against innerHeight ${String(inner)}`,
    );
  }

  // No horizontal scroll, which a fixed-width pane on a phone would cause.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  check(`${at}: nothing scrolls sideways`, overflow <= 1, `${String(overflow)}px of overflow`);
}

/**
 * The sizes a finger has to hit, measured rather than read out of the stylesheet.
 *
 * Named one by one, because this branch has no `.tap` convention to sweep: these are the
 * controls a reader uses while watching, and the list is the point — a control added to the
 * transport is not covered until someone adds it here.
 */
async function touchTargets(page, size) {
  const at = `${size.name} ${String(size.width)}px`;
  const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  check(`${at}: the browser reports a coarse pointer`, coarse, 'pointer: coarse did not match');

  const slider = await box(page.getByRole('slider', { name: 'Step' }));
  check(
    `${at}: the scrubber is at least 44px tall`,
    slider !== null && slider.height >= TAP_MIN,
    `height ${String(slider ? Math.round(slider.height) : 0)}`,
  );

  for (const name of ['Play', 'Step forward', 'Step back', 'Browse']) {
    const target = await box(page.getByRole('button', { name }));
    check(
      `${at}: "${name}" is at least 44px tall`,
      target !== null && target.height >= TAP_MIN,
      `height ${String(target ? Math.round(target.height) : 0)}`,
    );
  }
  // The speed is changed while watching, so its pills are targets too.
  const speed = await box(page.getByRole('radio', { name: 'Speed 1 times' }));
  check(
    `${at}: the speed pills are at least 44px tall`,
    speed !== null && speed.height >= TAP_MIN,
    `height ${String(speed ? Math.round(speed.height) : 0)}`,
  );
}

const started = Date.now();
const step = (what) => {
  const line = `${String(Math.round((Date.now() - started) / 100) / 10).padStart(5)}s  ${what}\n`;
  // Written unbuffered: if this run hangs and is killed, a buffered line is a line lost, and
  // where it got to is the one thing worth knowing.
  appendFileSync(process.env.LAYOUT_LOG ?? '/dev/stdout', line);
};

async function main() {
  step('building');
  await build();
  step('starting the preview server');
  const server = await serve();
  step('server up');
  // Nothing here needs the network, and in a sandbox that refuses egress Chromium's own startup
  // calls — the component updater, the connectivity check to www.google.com — stall the launch
  // until something gives up. A layout check that depends on how a proxy refuses a connection is
  // not a layout check, so the browser is told not to make them.
  step('launching the browser');
  const browser = await chromium.launch({
    executablePath,
    args: [
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-domain-reliability',
      '--disable-sync',
      '--disable-default-apps',
      '--no-first-run',
      '--no-default-browser-check',
      '--no-proxy-server',
    ],
    // And the proxy out of its environment: the flags above are not enough on their own, because
    // Chromium inherits HTTPS_PROXY from this shell and its connectivity check then blocks inside
    // a proxy that refuses it. The page under test is served from 127.0.0.1 and needs none of it.
    env: {
      ...process.env,
      HTTP_PROXY: '',
      HTTPS_PROXY: '',
      ALL_PROXY: '',
      http_proxy: '',
      https_proxy: '',
      all_proxy: '',
      NO_PROXY: '127.0.0.1,localhost',
      no_proxy: '127.0.0.1,localhost',
    },
  });
  try {
    for (const size of WIDTHS) {
      const ctx = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        hasTouch: size.touch,
        isMobile: size.touch,
      });
      step(`${size.name}: context open`);
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      // `domcontentloaded` and then the canvas, rather than `networkidle`: the readiness signal
      // that matters here is the drawing being on the page, and waiting for the network to go
      // quiet means waiting for requests that, in a sandbox with egress refused, never settle.
      await page.goto(`${base}/sorting/bubble-sort?seed=1`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-testid="canvas"] *', { timeout: 15000 });
      await page.waitForTimeout(250);
      step(`${size.name}: page drawn`);
      await stepPage(page, size);
      if (size.touch) await touchTargets(page, size);
      check(
        `${size.name} ${String(size.width)}px: the page threw nothing`,
        errors.length === 0,
        errors.slice(0, 2).join(' | '),
      );
      await ctx.close();
    }
  } finally {
    await browser.close();
    if (args.includes('--keep-server')) {
      console.log(`preview server left running on ${base}`);
    } else if (server.pid !== undefined) {
      process.kill(-server.pid, 'SIGTERM');
    }
  }

  console.log(`${String(checks.length)} layout checks at ${String(WIDTHS.length)} widths`);
  if (failures.length > 0) {
    console.error(
      `\n${String(failures.length)} failed:\n${failures.map((f) => `  ✗ ${f}`).join('\n')}`,
    );
    process.exit(1);
  }
  console.log('all passed');
  // Said and done. The exit is explicit because a gate step that has printed its result
  // and then hangs looks exactly like one still working.
  process.exit(0);
}

await main();
