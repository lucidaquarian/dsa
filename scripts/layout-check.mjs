#!/usr/bin/env node
/**
 * The layout claims jsdom cannot check, measured in a real browser.
 *
 * Every breakpoint assertion in the component tests reads the Tailwind class that decides the
 * rule — `hidden lg:flex`, `fixed lg:static` — because jsdom loads no stylesheet and evaluates no
 * media query. The same goes for the touch-target sizes, which `touchTargets.test.tsx` reads out
 * of `src/index.css` as text, and for the scrubber's phase labels, whose only check was that they
 * flip past 0.82 of the track. All three are recorded as deferred in `docs/TEST_BACKLOG.md`. This
 * script is the measurement they were deferred for: it builds the app, serves it, and reads boxes
 * out of Chromium at four widths.
 *
 * It asserts geometry, not pixels. There are no baseline images to go stale, and nothing here
 * fails because a colour moved by one step — a layout check that cries wolf gets switched off.
 *
 * Usage: node scripts/layout-check.mjs [--port 4319] [--keep-server]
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
  { name: 'tablet', width: 768, height: 1024, touch: true },
  { name: 'laptop', width: 1280, height: 800, touch: false },
  { name: 'desktop', width: 1920, height: 1080, touch: false },
];

/** Where the breakpoint is in `index.css`: Tailwind's `lg`. */
const LG = 1024;

const failures = [];
const checks = [];
function check(label, ok, detail) {
  checks.push(label);
  if (!ok) failures.push(`${label}: ${detail}`);
}

async function serve() {
  const server = spawn(
    'npx',
    ['vite', 'preview', '--port', String(port), '--host', '127.0.0.1', '--strictPort'],
    // Its own process group, so the whole tree goes when it is killed: `npx` forks the real
    // server, and killing the wrapper alone leaves that child holding the port and this
    // script's stdio pipes open — which is what kept the event loop alive after the last
    // check had already passed.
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
const visible = async (locator) =>
  (await locator.count()) > 0 && (await locator.first().isVisible());

/** The algorithm page at a given width: the card, the panes, the band, the transport. */
async function stepPage(page, size) {
  const canvas = await box(page.getByTestId('canvas'));
  const band = await box(page.getByTestId('step-band'));
  const listing = await box(page.getByTestId('code-panel'));
  const strip = page.getByTestId('code-line');
  const transport = await box(page.getByRole('group', { name: 'Playback controls' }));
  const at = `${size.name} ${String(size.width)}px`;

  check(`${at}: the drawing is on screen`, canvas !== null, 'no canvas box');
  check(`${at}: the sentence is on screen`, band !== null, 'no step band box');
  if (canvas === null || band === null || transport === null) return;

  // The one card that must never be scrolled apart: both inside the first screenful.
  check(
    `${at}: the drawing and the sentence fit one screen together`,
    canvas.y >= -1 && band.y + band.height <= size.height + 1,
    `canvas top ${String(Math.round(canvas.y))}, band bottom ${String(Math.round(band.y + band.height))}, viewport ${String(size.height)}`,
  );

  if (size.width >= LG) {
    // Beside, not under: the listing shares the card's row with the drawing.
    check(`${at}: the listing is beside the drawing`, listing !== null, 'no code panel');
    if (listing) {
      check(
        `${at}: the listing starts to the right of the drawing`,
        listing.x >= canvas.x + canvas.width - 2,
        `listing x ${String(Math.round(listing.x))} against canvas right ${String(Math.round(canvas.x + canvas.width))}`,
      );
      const overlap =
        Math.min(listing.y + listing.height, canvas.y + canvas.height) -
        Math.max(listing.y, canvas.y);
      check(
        `${at}: the listing and the drawing share a row`,
        overlap > Math.min(listing.height, canvas.height) * 0.5,
        `vertical overlap ${String(Math.round(overlap))}px`,
      );
    }
    check(`${at}: the phone strip is not drawn`, !(await visible(strip)), 'code-line is visible');
    // Static on a wide screen: the transport sits in the card, not over the page.
    check(
      `${at}: the transport is not pinned`,
      transport.y + transport.height <= size.height + 1 &&
        (await page.evaluate(() => {
          const group = document.querySelector('[role="group"][aria-label="Playback controls"]');
          const footer = group?.parentElement;
          return footer === null || footer === undefined ? '' : getComputedStyle(footer).position;
        })) !== 'fixed',
      'the footer is fixed at this width',
    );
  } else {
    check(`${at}: the listing pane is not drawn`, listing === null, 'code panel is present');
    check(`${at}: the live line is drawn`, await visible(strip), 'code-line is missing');
    const position = await page.evaluate(() => {
      const group = document.querySelector('[role="group"][aria-label="Playback controls"]');
      const footer = group?.parentElement;
      return footer === null || footer === undefined ? '' : getComputedStyle(footer).position;
    });
    // Against the viewport the page was given, not the one the context asked for: mobile
    // emulation hands the page a shorter visual viewport than the configured height.
    const inner = await page.evaluate(() => window.innerHeight);
    check(
      `${at}: the transport is pinned to the foot`,
      position === 'fixed',
      `position: ${position}`,
    );
    // The footer, not the controls group inside it: below `lg` the scrubber has a row of its own
    // under the buttons, so the group's own bottom is well above the screen's.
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
    // No horizontal scroll, which a fixed-width pane on a phone would cause.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    check(`${at}: nothing scrolls sideways`, overflow <= 1, `${String(overflow)}px of overflow`);
  }
}

/** The sizes a finger has to hit, measured rather than read out of the stylesheet. */
async function touchTargets(page, size) {
  const at = `${size.name} ${String(size.width)}px`;
  const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  check(`${at}: the browser reports a coarse pointer`, coarse, 'pointer: coarse did not match');
  const slider = await box(page.getByRole('slider', { name: 'Step' }));
  check(
    `${at}: the scrubber is at least 44px tall`,
    slider !== null && slider.height >= 43.5,
    `height ${String(slider ? Math.round(slider.height) : 0)}`,
  );
  const taps = page.locator('.tap');
  const short = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('.tap')) {
      const r = el.getBoundingClientRect();
      if (r.height > 0 && r.height < 23.5)
        out.push(`${el.textContent?.trim().slice(0, 20) ?? ''} ${String(Math.round(r.height))}px`);
    }
    return out;
  });
  check(
    `${at}: every .tap row is at least 24px tall`,
    short.length === 0,
    `${String(short.length)} short: ${short.slice(0, 4).join(', ')}`,
  );
  check(`${at}: there are .tap rows to measure`, (await taps.count()) > 0, 'none on the page');
}

/** The phase labels under the scrubber: inside the track, and never written over each other. */
async function axisLabels(page, size) {
  const at = `${size.name} ${String(size.width)}px`;
  const axis = page.getByTestId('step-axis');
  if ((await axis.count()) === 0) return false;
  const track = await box(page.getByRole('slider', { name: 'Step' }));
  const boxes = await page.evaluate(() => {
    const axisEl = document.querySelector('[data-testid="step-axis"]');
    if (axisEl === null) return [];
    return (
      [...axisEl.children]
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { text: el.textContent ?? '', x: r.x, right: r.x + r.width, width: r.width };
        })
        // A label the crowding rule hides below `lg` has no box, and cannot collide with anything.
        .filter((b) => b.width > 0)
    );
  });
  check(`${at}: the axis has labels`, boxes.length >= 2, `${String(boxes.length)} labels`);
  if (track) {
    for (const b of boxes) {
      check(
        `${at}: "${b.text}" stays inside the track`,
        b.x >= track.x - 2 && b.right <= track.x + track.width + 2,
        `label ${String(Math.round(b.x))}-${String(Math.round(b.right))} against track ${String(Math.round(track.x))}-${String(Math.round(track.x + track.width))}`,
      );
    }
  }
  const sorted = [...boxes].sort((a, b) => a.x - b.x);
  for (let i = 1; i < sorted.length; i++) {
    const left = sorted[i - 1];
    const right = sorted[i];
    if (!left || !right) continue;
    check(
      `${at}: "${left.text}" and "${right.text}" do not overlap`,
      right.x >= left.right - 1,
      `"${left.text}" ends at ${String(Math.round(left.right))}, "${right.text}" starts at ${String(Math.round(right.x))}`,
    );
  }
  return true;
}

const started = Date.now();
const step = (what) => {
  const line = `${String(Math.round((Date.now() - started) / 100) / 10).padStart(5)}s  ${what}\n`;
  // Written unbuffered: if this run hangs and is killed, a buffered line is a line lost, and
  // where it got to is the one thing worth knowing.
  appendFileSync(process.env.LAYOUT_LOG ?? '/dev/stdout', line);
};

async function main() {
  step('starting the preview server');
  const server = await serve();
  step('server up');
  // Nothing here needs the network, and in a sandbox that refuses egress Chromium's own startup
  // calls — the component updater, the connectivity check to www.google.com — stall the launch
  // until something gives up. A layout check that depends on how a proxy refuses a connection is
  // not a layout check, so the browser is told not to make them and the resolver is blackholed.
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
  let axisSeen = false;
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
      // Comb sort, because it is one of the pages whose notes read as phases, so the axis has
      // labels to measure. Bubble sort's axis is plain by design.
      // `domcontentloaded` and then the canvas, rather than `networkidle`: the readiness signal
      // that matters here is the drawing being on the page, and waiting for the network to go
      // quiet means waiting for requests that, in a sandbox with egress refused, never settle.
      await page.goto(`${base}/sorting/comb-sort?seed=1`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-testid="canvas"] *', { timeout: 15000 });
      await page.waitForTimeout(250);
      step(`${size.name}: page drawn`);
      await stepPage(page, size);
      if (await axisLabels(page, size)) axisSeen = true;
      if (size.touch) await touchTargets(page, size);
      check(
        `${size.name} ${String(size.width)}px: the page threw nothing`,
        errors.length === 0,
        errors.slice(0, 2).join(' | '),
      );
      await ctx.close();
    }
    // Vacuity guard: the axis checks are worthless if no width ever drew a label.
    check('the axis was measured somewhere', axisSeen, 'no width drew phase labels');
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
