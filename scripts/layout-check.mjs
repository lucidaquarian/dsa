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
 * Usage: node scripts/layout-check.mjs [--port 4319] [--no-build] [--only <route>] [--keep-server]
 */
import { appendFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { build, chromiumLaunchOptions, serve, stop } from './browser.mjs';

const args = process.argv.slice(2);
/**
 * @param {string} name
 * @param {string} fallback
 * @returns {string}
 */
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  // Read once and kept: `args[i + 1]` is `string | undefined`, and a flag given with nothing
  // after it — `--only` at the end of the line — has always meant the fallback, not an empty
  // route name that matches no route.
  const value = i >= 0 ? args[i + 1] : undefined;
  return value === undefined || value === '' ? fallback : value;
};
const port = Number(opt('port', '4319'));
const base = `http://127.0.0.1:${String(port)}`;

/**
 * A row of the table below: the viewport to measure at, and whether Chromium should emulate a
 * finger there, which decides both `isMobile` and whether the touch-target sizes are asked for.
 *
 * @typedef {object} Size
 * @property {string} name
 * @property {number} width
 * @property {number} height
 * @property {boolean} touch
 */

/**
 * The widths the layout was designed against: phone, tablet, laptop, desktop.
 *
 * @type {Size[]}
 */
const WIDTHS = [
  { name: 'phone', width: 390, height: 844, touch: true },
  { name: 'tablet', width: 768, height: 1024, touch: true },
  // The first width above `lg`, and the tightest the page ever is: the breakpoint turns the
  // 352px code pane on here, so what is left for the drawing and for the axis is narrower at
  // 1024 than at the 768 below it — 481px of axis track against 652px. Stepping from 768 to
  // 1280 skipped the worst case in both directions, which is how 7 pages came to write one
  // phase label over another above the breakpoint while this check passed.
  { name: 'small laptop', width: 1024, height: 768, touch: false },
  { name: 'laptop', width: 1280, height: 800, touch: false },
  { name: 'desktop', width: 1920, height: 1080, touch: false },
];

/** Where the breakpoint is in `index.css`: Tailwind's `lg`. */
const LG = 1024;

/**
 * Every route the app has, and one algorithm page per renderer.
 *
 * It used to read one route. The algorithm pages here are chosen by `structure` rather than by
 * name, because each renderer lays its drawing out differently: a tree that overflows its card
 * at 390px is invisible to a check that only ever loads an array page. `ready` is the selector
 * that says the route has drawn — waiting on the network instead would wait on requests that,
 * in a sandbox with egress refused, never settle.
 */
const ROUTES = [
  { name: 'home', path: '/', kind: 'shell' },
  { name: 'curriculum', path: '/curriculum', kind: 'shell' },
  { name: 'category', path: '/sorting', kind: 'shell' },
  { name: 'race', path: '/race', kind: 'shell', ready: '[data-testid="race-lanes"]' },
  { name: 'editor', path: '/graph-editor', kind: 'shell', ready: '[data-testid="editor-canvas"]' },
  { name: 'gallery', path: '/gallery', kind: 'shell', ready: '[data-testid="array-renderer"]' },
  // Comb sort, because its notes read as phases, so the axis has labels to measure.
  { name: 'array', path: '/sorting/comb-sort?seed=1', kind: 'algorithm', axis: true },
  { name: 'tree', path: '/tree/bst-insert?seed=1', kind: 'algorithm' },
  { name: 'graph', path: '/graph/dijkstra?seed=1', kind: 'algorithm' },
  { name: 'grid', path: '/array/matrix-transpose?seed=1', kind: 'algorithm' },
  { name: 'hash', path: '/hashing/hash-division?seed=1', kind: 'algorithm' },
  { name: 'linked', path: '/linked-list/linked-list-traverse?seed=1', kind: 'algorithm' },
  { name: 'composite', path: '/sorting/bucket-sort?seed=1', kind: 'algorithm' },
  // The sign-in screen, which every other route in this list has to be let through. It is the
  // one route measured signed *out*, so it clears the visitor first and the rest seed one.
  { name: 'door', path: '/sign-in', kind: 'door', ready: '[data-testid="sign-in-form"]' },
];

/** The smallest a control may be where a finger has to hit it. */
const TAP_MIN = 43.5;

/** Shorter than any window this script measures, and shorter than the sign-in card. */
const SHORT_WINDOW = 420;

/** The rail that replaced the 240px catalogue column, and the sheet that replaced its contents. */
const RAIL_MAX = 64;
const SHEET_MAX = 380;

/**
 * `1 routes` in a summary line reads as a bug in the script rather than as a count.
 *
 * @param {number} n
 * @param {string} noun
 */
const plural = (n, noun) => `${String(n)} ${noun}${n === 1 ? '' : 's'}`;

/** @type {string[]} */
const failures = [];
/** @type {string[]} */
const checks = [];
/**
 * @param {string} label
 * @param {boolean} ok
 * @param {string} detail
 */
function check(label, ok, detail) {
  checks.push(label);
  if (!ok) failures.push(`${label}: ${detail}`);
}

/** @param {import('playwright-core').Locator} locator */
const box = async (locator) => {
  const count = await locator.count();
  if (count === 0) return null;
  return await locator.first().boundingBox();
};
/** @param {import('playwright-core').Locator} locator */
const visible = async (locator) =>
  (await locator.count()) > 0 && (await locator.first().isVisible());

/** @param {import('playwright-core').Page} page */
const overflowOf = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/**
 * The sign-in screen, measured signed out.
 *
 * It is the only page in the product with no shell around it, which is why it has checks of its
 * own rather than going through `shell`. Three of these exist because the design review of the
 * candidate screens found exactly these faults in hand-written versions of this layout: a card
 * centred over the chart so that it covered the settled tail the picture is *about*, a root with
 * `overflow: hidden` and no scroll so the button under a short window could not be reached, and
 * a backdrop whose decorative text was announced to a screen reader.
 *
 * @param {import('playwright-core').Page} page
 * @param {{ name: string, width: number, height: number, touch: boolean }} size
 * @param {string} at
 */
async function door(page, size, at) {
  const m = await page.evaluate(() => {
    const form = document.querySelector('[data-testid="sign-in-form"]');
    const backdrop = document.querySelector('[data-testid="sign-in-backdrop"]');
    const submit = form?.querySelector('button[type="submit"]');
    const inputs = [...(form?.querySelectorAll('input') ?? [])];
    const card = form?.getBoundingClientRect() ?? null;
    const sprout = getComputedStyle(document.documentElement)
      .getPropertyValue('--color-sprout')
      .trim();
    // The settled tail, found by colour rather than by index: it is what the picture is for.
    const settled = [...(backdrop?.querySelectorAll('div[style*="background"]') ?? [])].filter(
      (b) => b instanceof HTMLElement && b.style.background.includes('--color-sprout'),
    );
    const covers = (/** @type {Element} */ b) => {
      const r = b.getBoundingClientRect();
      return card !== null && r.left < card.right && r.right > card.left;
    };
    const hidden = settled.filter(covers).length;
    // The tallest settled bar is the one the picture is about — the value that has travelled
    // the whole way to the end. Losing the two stubs at the near end of the tail costs nothing;
    // losing the tall end is the fault worth failing on.
    let tallest = null;
    let best = -1;
    for (const b of settled) {
      const h = b.getBoundingClientRect().height;
      if (h > best) {
        best = h;
        tallest = b;
      }
    }
    return {
      hasForm: form !== null,
      backdropHidden: backdrop?.getAttribute('aria-hidden') ?? null,
      buttons: form?.querySelectorAll('button').length ?? -1,
      inputTypes: inputs.map((i) => i.type),
      submitHeight: Math.round(submit?.getBoundingClientRect().height ?? 0),
      fieldHeights: inputs.map((i) => Math.round(i.getBoundingClientRect().height)),
      unlabelled: inputs.filter(
        (i) => i.id === '' || form?.querySelector(`label[for="${i.id}"]`) === null,
      ).length,
      settled: settled.length,
      settledHiddenByCard: hidden,
      tallestHidden: tallest === null ? false : covers(tallest),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      sproutDefined: sprout !== '',
    };
  });

  check(`${at}: the door is the door`, m.hasForm, 'no sign-in form on the page');
  check(
    `${at}: the picture behind it is hidden from a screen reader`,
    m.backdropHidden === 'true',
    `aria-hidden: ${String(m.backdropHidden)}`,
  );
  // The skip was removed on purpose; a second button is the shape it comes back in.
  check(`${at}: one way through`, m.buttons === 1, `${String(m.buttons)} buttons in the form`);
  check(
    `${at}: it asks for a name and an address, not a password`,
    m.inputTypes.length === 2 && m.inputTypes[0] === 'text' && m.inputTypes[1] === 'email',
    `inputs: ${m.inputTypes.join(', ')}`,
  );
  check(
    `${at}: the way in is big enough to hit`,
    m.submitHeight >= TAP_MIN,
    `${String(m.submitHeight)}px against ${String(TAP_MIN)}`,
  );
  check(
    `${at}: both fields are big enough to hit`,
    m.fieldHeights.length === 2 && m.fieldHeights.every((h) => h >= TAP_MIN),
    `field heights: ${m.fieldHeights.join(', ')} against ${String(TAP_MIN)}`,
  );
  check(
    `${at}: every field is labelled`,
    m.unlabelled === 0,
    `${String(m.unlabelled)} input(s) with no label`,
  );
  // Reachability cannot be decided at these viewports: every width this script measures is
  // 768px tall or more, the card fits in all of them, and a check that never sees a short
  // window cannot see the fault it is named for. Comparing a rect against `scrollHeight` did
  // not help either — that counts content the overflow has already clipped, so it was true for
  // any card in normal flow, clipped or not. So the window is made short on purpose, once, and
  // the question is asked the only way it can be answered: scroll to the end and look.
  const { width } = page.viewportSize() ?? { width: size.width };
  await page.setViewportSize({ width, height: SHORT_WINDOW });
  await page.waitForTimeout(120);
  const reach = await page.evaluate(() => {
    const form = document.querySelector('[data-testid="sign-in-form"]');
    if (form === null) return { ok: false, detail: 'no form' };

    /*
     * Asked of the stylesheet, not of `scrollIntoView`, and that distinction is the whole
     * point. `overflow: hidden` stops the *user* scrolling and does nothing to a script:
     * `scrollIntoView` and `scrollTop` both move a hidden container happily. So every
     * script-driven attempt to detect "the button cannot be reached" succeeds against the
     * exact regression it is hunting — which is how the first two versions of this check came
     * to pass on a deliberately clipped page.
     *
     * What a person can actually do is decided by `overflow-y`. If the card overflows the
     * window, something between it and the root has to be willing to scroll for a human.
     */
    const needs = form.getBoundingClientRect().height > innerHeight;
    if (!needs) return { ok: true, detail: 'card fits the short window' };

    /** @param {Element} el */
    const scrollable = (el) => {
      const o = getComputedStyle(el).overflowY;
      return (o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight + 1;
    };
    for (let el = form.parentElement; el !== null; el = el.parentElement) {
      if (scrollable(el)) return { ok: true, detail: `scrolls at ${el.className.slice(0, 40)}` };
    }
    /*
     * Then the document, which is a different question and was twice answered with the wrong
     * one. Measured on the real page: the `overflow-y: auto` wrapper grows to its content
     * (scrollHeight === clientHeight === 688), so it is not the scroller at all — the viewport
     * is, at 688 against 420, with `overflow-y: visible` on both `html` and `body`.
     *
     * So `visible` is exactly what a scrolling page looks like here, and demanding
     * `auto`/`scroll` of the root rejected the one arrangement that works. What disqualifies
     * the root is `hidden`, which is also what the clipped regression produces: the content is
     * clipped further down, the document never overflows, and the first clause below fails.
     */
    const docOf = (/** @type {Element} */ el) => getComputedStyle(el).overflowY;
    const doc = document.documentElement;
    const rootHidden = docOf(doc) === 'hidden' || docOf(document.body) === 'hidden';
    if (!rootHidden && doc.scrollHeight > doc.clientHeight + 1) {
      return {
        ok: true,
        detail: `the page scrolls, ${String(doc.scrollHeight)} in ${String(doc.clientHeight)}`,
      };
    }
    return { ok: false, detail: 'card overflows and nothing between it and the root can scroll' };
  });
  await page.setViewportSize({ width, height: size.height });
  await page.waitForTimeout(120);
  check(`${at}: the whole card can be reached on a short window`, reach.ok, reach.detail);
  check(`${at}: nothing scrolls sideways`, m.overflow <= 1, `${String(m.overflow)}px of overflow`);
  check(
    `${at}: the sort is actually drawn behind it`,
    m.settled > 0 && m.sproutDefined,
    `${String(m.settled)} settled bars found`,
  );
  // Only where there is room for the picture to sit beside the card at all. Below `lg` the card
  // is meant to cover it, and asking for a clear tail at 390px would be asking for a worse page.
  if (size.width >= 1024) {
    // Centred over the chart, the card's edges clip the one or two shortest bars at the near
    // end of the tail — measured, and no more than that. What may not happen is the card
    // sitting on the tall end, which is what the picture is for.
    check(
      `${at}: the tall end of the settled tail is showing`,
      !m.tallestHidden,
      'the tallest settled bar is behind the card',
    );
    check(
      `${at}: most of the settled tail is showing`,
      m.settled > 0 && m.settledHiddenByCard <= Math.floor(m.settled * 0.3),
      `${String(m.settledHiddenByCard)} of ${String(m.settled)} settled bars behind the card`,
    );
  }
}
/**
 * What every route owes, whatever it draws inside.
 *
 * These were checked on the algorithm page alone, which left the other six routes measured at no
 * width — and the catalogue column they all carried was the thing the shell change removed.
 *
 * @param {import('playwright-core').Page} page
 * @param {Size} size
 * @param {string} at
 */
async function shell(page, size, at) {
  const main = await box(page.getByRole('main'));
  check(`${at}: the main landmark is on screen`, main !== null, 'no main box');

  const overflow = await overflowOf(page);
  check(`${at}: nothing scrolls sideways`, overflow <= 1, `${String(overflow)}px of overflow`);

  // The catalogue is a sheet at every width now, so nothing of it stands beside the page unasked.
  check(
    `${at}: the catalogue is not a column`,
    (await page.getByRole('navigation', { name: 'Algorithms' }).count()) === 0,
    'the algorithm list is in the document with the sheet closed',
  );

  const rail = page.getByRole('navigation', { name: 'Sections' });
  if (size.width >= LG) {
    const railBox = await box(rail);
    check(`${at}: the section rail is drawn`, railBox !== null, 'no rail box');
    if (railBox && main) {
      check(
        `${at}: the rail is the width of its icons`,
        railBox.width <= RAIL_MAX,
        `${String(Math.round(railBox.width))}px against a ${String(RAIL_MAX)}px ceiling`,
      );
      check(
        `${at}: the page starts to the right of the rail`,
        main.x >= railBox.x + railBox.width - 2,
        `main x ${String(Math.round(main.x))} against rail right ${String(Math.round(railBox.x + railBox.width))}`,
      );
    }
  } else {
    check(
      `${at}: the rail is not drawn`,
      (await rail.count()) === 0 || !(await rail.first().isVisible()),
      'the section rail is visible at this width',
    );
  }

  if (size.touch) {
    const browse = await box(page.getByRole('button', { name: 'Browse' }));
    check(
      `${at}: "Browse" is at least 44px tall`,
      browse !== null && browse.height >= TAP_MIN,
      `height ${String(browse ? Math.round(browse.height) : 0)}`,
    );
  }
}

/**
 * The catalogue sheet, the one part of the layout no route draws until it is asked for.
 *
 * Opened once per width rather than on all thirteen routes: it is the same component wherever
 * it is opened from, and what is measured is the sheet, not the page behind it.
 *
 * @param {import('playwright-core').Page} page
 * @param {Size} size
 * @param {string} at
 */
async function sheet(page, size, at) {
  const inner = await page.evaluate(() => window.innerHeight);
  await page.getByRole('button', { name: 'Browse' }).click();
  const dialog = page.getByRole('dialog', { name: 'Browse' });
  const open = (await dialog.count()) > 0;
  check(`${at}: Browse opens the catalogue`, open, 'no dialog named Browse');
  if (!open) return;

  check(
    `${at}: the catalogue is in the document once opened`,
    (await page.getByRole('navigation', { name: 'Algorithms' }).count()) === 1,
    'the algorithm list is not there',
  );
  const sheetBox = await box(dialog);
  if (sheetBox) {
    check(
      `${at}: the sheet is against the left edge`,
      Math.abs(sheetBox.x) < 2,
      `x ${String(Math.round(sheetBox.x))}`,
    );
    check(
      `${at}: the sheet runs the height of the screen`,
      Math.abs(sheetBox.height - inner) < 4,
      `height ${String(Math.round(sheetBox.height))} against innerHeight ${String(inner)}`,
    );
    check(
      `${at}: the sheet leaves the page behind it visible`,
      sheetBox.width <= Math.min(SHEET_MAX, size.width * 0.88) + 1,
      `${String(Math.round(sheetBox.width))}px of a ${String(size.width)}px window`,
    );
  }
  const overflow = await overflowOf(page);
  check(
    `${at}: the open sheet scrolls nothing sideways`,
    overflow <= 1,
    `${String(overflow)}px of overflow`,
  );

  /*
   * The search field is the first thing a thumb reaches in the sheet, and the only
   * interactive control the coarse-pointer floor had been left off. touchTargets()
   * cannot see it: that runs on algorithm routes only, and after Escape has closed
   * the sheet again.
   */
  if (size.touch) {
    const search = await box(page.getByRole('searchbox', { name: 'Search algorithms' }));
    check(
      `${at}: the catalogue search box is at least 44px tall`,
      search !== null && search.height >= TAP_MIN,
      `height ${String(search ? Math.round(search.height) : 0)}`,
    );
  }

  await page.keyboard.press('Escape');
  check(
    `${at}: Escape closes the catalogue`,
    (await page.getByRole('dialog', { name: 'Browse' }).count()) === 0,
    'the sheet is still open',
  );
}

/**
 * The algorithm page at a given width: the card, the panes, the band, the transport.
 *
 * @param {import('playwright-core').Page} page
 * @param {Size} size
 * @param {string} at
 */
async function stepPage(page, size, at) {
  const canvas = await box(page.getByTestId('canvas'));
  const band = await box(page.getByTestId('step-band'));
  const listing = await box(page.getByTestId('code-panel'));
  const strip = page.getByTestId('code-line');
  const transport = await box(page.getByRole('group', { name: 'Playback controls' }));

  check(`${at}: the drawing is on screen`, canvas !== null, 'no canvas box');
  check(`${at}: the sentence is on screen`, band !== null, 'no step band box');
  /*
   * The transport was in the condition below without a check of its own, so a page that stopped
   * rendering it skipped every assertion after this line — the whole-screen rule, the code pane,
   * the phase axis, the tap targets — and the run still printed `all passed`. The two above it
   * were already guarded this way; this one was the gap, and it is the worst kind, because the
   * instrument reports success precisely when the thing it measures has gone.
   */
  check(`${at}: the transport is on screen`, transport !== null, 'no playback controls box');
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

    /*
     * The tabbed panel, and what the tab costs.
     *
     * Three surfaces became one here, and a tab is a choice: reading the explainer behind one is
     * what used to cost you the listing. The two things that pay for it are measurable, so they
     * are measured — the landing tab is the listing, and putting the panel away gives the width
     * to the drawing rather than to nothing.
     */
    const tabs = page.getByRole('tab');
    check(
      `${at}: the reference panel is tabbed`,
      (await tabs.count()) === 3,
      `${String(await tabs.count())} tabs`,
    );
    check(
      `${at}: it opens on the listing`,
      (await page.getByRole('tab', { name: 'Code' }).getAttribute('aria-selected')) === 'true',
      'Code is not the selected tab',
    );
    const hide = page.getByTestId('reference-hide');
    if (await visible(hide)) {
      await hide.click();
      await page.waitForTimeout(80);
      const widened = await box(page.getByTestId('canvas'));
      check(
        `${at}: putting the panel away gives the drawing the room`,
        widened !== null && widened.width > canvas.width + 200,
        `canvas ${String(Math.round(canvas.width))}px with the panel, ${String(widened ? Math.round(widened.width) : 0)}px without it`,
      );
      check(
        `${at}: the listing goes with it`,
        (await page.getByTestId('code-panel').count()) === 0,
        'the listing is still drawn with the panel hidden',
      );
      await page.getByTestId('reference-show').click();
      await page.waitForTimeout(80);
      check(
        `${at}: and it comes back`,
        (await page.getByTestId('reference-panel').count()) === 1,
        'the panel did not come back',
      );
    }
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
    // The transport's own footer, not the controls group inside it: below `lg` the scrubber has a
    // row of its own under the buttons, so the group's own bottom is well above the screen's.
    //
    // It stops at the site footer rather than at the screen, and the site footer is what reaches
    // the screen. Measuring both and holding them to each other is what makes this a check rather
    // than a magic number: lose the band and the first pair fails, lose the lift and the second
    // does, and neither can drift by a pixel without saying so.
    const feet = await page.evaluate(() => {
      const group = document.querySelector('[role="group"][aria-label="Playback controls"]');
      const transport = group?.parentElement;
      const band = document.querySelector('[data-testid="site-footer"]');
      return {
        transport:
          transport === null || transport === undefined
            ? 0
            : transport.getBoundingClientRect().bottom,
        bandTop: band === null ? 0 : band.getBoundingClientRect().top,
        bandBottom: band === null ? 0 : band.getBoundingClientRect().bottom,
      };
    });
    check(
      `${at}: the transport stops on top of the site footer`,
      Math.abs(feet.transport - feet.bandTop) < 4,
      `transport bottom ${String(Math.round(feet.transport))} against footer top ${String(Math.round(feet.bandTop))}`,
    );
    check(
      `${at}: the site footer is at the bottom of the screen`,
      Math.abs(feet.bandBottom - inner) < 4,
      `footer bottom ${String(Math.round(feet.bandBottom))} against innerHeight ${String(inner)}`,
    );
    // No horizontal scroll, which a fixed-width pane on a phone would cause.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    check(`${at}: nothing scrolls sideways`, overflow <= 1, `${String(overflow)}px of overflow`);
  }
}

/**
 * The sizes a finger has to hit, measured rather than read out of the stylesheet.
 *
 * @param {import('playwright-core').Page} page
 * @param {Size} _size
 * @param {string} at
 */
async function touchTargets(page, _size, at) {
  const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  check(`${at}: the browser reports a coarse pointer`, coarse, 'pointer: coarse did not match');
  const slider = await box(page.getByRole('slider', { name: 'Step' }));
  check(
    `${at}: the scrubber is at least 44px tall`,
    // `TAP_MIN`, not the number it currently happens to be: raising the floor would otherwise
    // leave the scrubber — the one control a thumb drags rather than taps — on the old one.
    slider !== null && slider.height >= TAP_MIN,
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

  /*
   * The buttons. The `.tap` sweep above came at this from the text links and the sliders and
   * never reached them, so the controls a reader actually presses while watching have gone
   * unmeasured: they are sized in Tailwind classes on the component, not by a class this sweep
   * can find. Named one by one, because there is no convention to sweep — which means a control
   * added to the transport is uncovered until someone adds it here.
   */
  for (const name of ['Play', 'Step forward', 'Step back', 'Restart', 'Finish']) {
    const target = await box(page.getByRole('button', { name }));
    check(
      `${at}: "${name}" is at least 44px tall`,
      target !== null && target.height >= TAP_MIN,
      `height ${String(target ? Math.round(target.height) : 0)}`,
    );
  }
  // The speed is changed while watching, so it is a target too.
  const speed = await box(page.getByRole('combobox', { name: 'Speed' }));
  check(
    `${at}: the speed picker is at least 44px tall`,
    speed !== null && speed.height >= TAP_MIN,
    `height ${String(speed ? Math.round(speed.height) : 0)}`,
  );
}

/**
 * The phase labels under the scrubber: inside the track, and never written over each other.
 *
 * @param {import('playwright-core').Page} page
 * @param {Size} _size
 * @param {string} at
 */
async function axisLabels(page, _size, at) {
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
  // Two or none. One label names a boundary without dividing anything, which is the same
  // reason `phaseTicks` refuses to draw a single phase — so exactly one is the failure to
  // look for, not zero.
  check(
    `${at}: the axis draws two labels or none`,
    boxes.length !== 1,
    `${String(boxes.length)} label drawn`,
  );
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
/** @param {string} what */
const step = (what) => {
  const line = `${String(Math.round((Date.now() - started) / 100) / 10).padStart(5)}s  ${what}\n`;
  // Written unbuffered: if this run hangs and is killed, a buffered line is a line lost, and
  // where it got to is the one thing worth knowing.
  appendFileSync(process.env.LAYOUT_LOG ?? '/dev/stdout', line);
};

async function main() {
  const only = opt('only', '');
  const routes = only === '' ? ROUTES : ROUTES.filter((r) => r.name === only);
  if (routes.length === 0) throw new Error(`--only ${only} matches no route`);

  step('building');
  await build(args.includes('--no-build'));
  step('starting the preview server');
  const server = await serve(port);
  step('server up');
  // Nothing here needs the network, and in a sandbox that refuses egress Chromium's own startup
  // calls — the component updater, the connectivity check to www.google.com — stall the launch
  // until something gives up. A layout check that depends on how a proxy refuses a connection is
  // not a layout check, so the browser is told not to make them and the resolver is blackholed.
  step('launching the browser');
  const browser = await chromium.launch(chromiumLaunchOptions());
  let axisSeen = false;
  try {
    for (const size of WIDTHS) {
      const ctx = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        hasTouch: size.touch,
        isMobile: size.touch,
      });
      // Without this the gate redirects every route to the sign-in screen and the whole pass
      // measures one page thirteen times — which would still have *passed* most of its checks,
      // since a card in a flex column scrolls and has a 44px button like everything else.
      // `addInitScript` runs on *every* navigation, so a route that wants to be signed out
      // cannot simply clear the key before loading the page — this would put it straight back.
      // It leaves a marker instead, and the seed respects it.
      await ctx.addInitScript(() => {
        try {
          localStorage.setItem('algogarden.coached', '1');
          if (sessionStorage.getItem('layout-check:signed-out') === null) {
            localStorage.setItem('algogarden.visitor', 'Ada');
          } else {
            localStorage.removeItem('algogarden.visitor');
          }
        } catch {
          /* storage may be unavailable; the run still measures what it can */
        }
      });
      step(`${size.name}: context open`);
      const page = await ctx.newPage();
      /** @type {string[]} */
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));

      for (const route of routes) {
        const at = `${size.name} ${String(size.width)}px ${route.path.split('?')[0] ?? route.path}`;
        let before = errors.length;
        // `domcontentloaded` and then the route's own readiness selector, rather than
        // `networkidle`: the signal that matters is the page having drawn, and waiting for the
        // network to go quiet means waiting for requests that never settle here.
        if (route.kind === 'door') {
          // The marker has to be written on the server's own origin, so this navigates first
          // and then reloads. Writing it before any navigation put it on Playwright's initial
          // `about:blank`, whose opaque origin throws SecurityError on `sessionStorage` — so
          // `--only door`, the one way to iterate on these checks without paying for all
          // fourteen routes at five widths, crashed before measuring anything. Even when the
          // door was not first and the write succeeded, it landed on a different origin from
          // the one the seeding script reads, and the door was measured signed *in*.
          await page.goto(`${base}${route.path}`, { waitUntil: 'domcontentloaded' });
          await page.evaluate(() => {
            sessionStorage.setItem('layout-check:signed-out', '1');
          });
          // That load is a different page — the door signed in, which redirects — so its
          // errors do not belong in the door's tally. They do belong somewhere, though:
          // re-snapshotting alone made them unreportable by the gate entirely, which is a
          // worse fault than mis-attributing them. Checked under their own name, then reset.
          check(
            `${at}: the signed-in redirect threw nothing`,
            errors.length === before,
            errors.slice(before, before + 2).join(' | '),
          );
          before = errors.length;
        }
        await page.goto(`${base}${route.path}`, { waitUntil: 'domcontentloaded' });
        const ready =
          route.ready ?? (route.kind === 'algorithm' ? '[data-testid="canvas"] *' : '#main *');
        await page.waitForSelector(ready, { timeout: 15000 });
        await page.waitForTimeout(200);

        if (route.kind === 'door') await door(page, size, at);
        else await shell(page, size, at);
        if (route.kind === 'algorithm') {
          await stepPage(page, size, at);
          if (await axisLabels(page, size, at)) axisSeen = true;
          if (size.touch) await touchTargets(page, size, at);
        }
        check(
          `${at}: the page threw nothing`,
          errors.length === before,
          errors.slice(before, before + 2).join(' | '),
        );
      }
      step(`${size.name}: ${plural(routes.length, 'route')} measured`);

      const first = routes[0];
      if (first) {
        await page.evaluate(() => {
          try {
            sessionStorage.removeItem('layout-check:signed-out');
          } catch {
            /* an origin that refuses storage has no marker to clear */
          }
        });
        await page.goto(`${base}${first.path}`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#main *', { timeout: 15000 });
        await sheet(page, size, `${size.name} ${String(size.width)}px sheet`);
      }
      await ctx.close();
    }
    // Vacuity guard: the axis checks are worthless if no width ever drew a label.
    // Vacuity guard: the axis checks are worthless if no width ever drew a label. Only asked
    // when the run actually includes the route whose notes read as phases.
    if (routes.some((r) => r.axis === true)) {
      check('the axis was measured somewhere', axisSeen, 'no width drew phase labels');
    }
  } finally {
    await browser.close();
    if (args.includes('--keep-server')) {
      console.log(`preview server left running on ${base}`);
    } else {
      stop(server);
    }
  }

  console.log(
    `${plural(checks.length, 'layout check')} over ${plural(routes.length, 'route')} at ${plural(WIDTHS.length, 'width')}`,
  );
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
