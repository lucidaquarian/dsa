# The design system

Written so it can be lifted into another project. Nothing here depends on AlgoGarden's code —
it is two typefaces, six type steps, three surfaces and a state palette, plus the rules that
keep them from drifting.

## Typefaces

Two, both self-hosted through `@fontsource` rather than fetched from a CDN, so a static deploy
has no third-party request on first paint.

| Role | Family | Package |
| --- | --- | --- |
| UI and display | **Instrument Sans Variable** | `@fontsource-variable/instrument-sans` |
| Code and runtime digits | **JetBrains Mono** 400/500 | `@fontsource/jetbrains-mono` |

```css
--font-sans: 'Instrument Sans Variable', ui-sans-serif, system-ui, -apple-system, sans-serif;
--font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
```

**Why Instrument Sans and not Inter.** It is narrower with a taller x-height, which gives back
real horizontal room in panels that are nothing but dense labels — the practical argument, and
the one that decided it. It also is not the face you land on when nobody chose one. If you want
something less of-the-moment, **Archivo** (`@fontsource-variable/archivo`) swaps in without
touching the scale.

**Mono has a stated job**: digits that change in place, and code. Not footers, not domain
strings, not small labels reaching for texture. Code sets `font-variant-ligatures: none`, so
`++` and `===` stay two glyphs and three. Live counters set `font-variant-numeric: tabular-nums`
so a changing number does not jitter its neighbours.

## Type scale

Six steps. There are no others anywhere — the product this replaced had twenty-four, half of
them within 2px of a neighbour, with `11px` used fifty-eight times.

| px | Weight | Tracking | Line height | Used for |
| --- | --- | --- | --- | --- |
| 44 | 600 | -0.02em | 1.1 | Display. The home headline only; 36px below 768px. |
| 30 | 400 | -0.01em | 1.3 | The readout — the one sentence a screen exists to say. |
| 24 | 600 | -0.01em | 1.2 | Page titles. |
| 15 | 400 | 0 | 1.55 | Body prose, capped at 70 characters. |
| 13 | 500 | 0 | 1.45 | Every control, tab, link and label. Section names at 600. |
| 11 | 500 mono | 0 | 1.5 | Ticks and live counters. Tabular figures. |

Two rules hold the scale together, and both are absolute:

- **Letter-spacing is never positive.** Negative on the three large steps, zero below.
- **`text-transform: uppercase` appears nowhere in the stylesheet.** A section name is sentence
  case, set apart by weight and full ink. Tracked-out capitals are the single commonest tell of
  a generated interface and they make a heading, a readout and a hint look like one thing.

A heading is never smaller or fainter than the paragraph it heads. Where the scale leaves no
room for a larger step — a heading inside a narrow side panel — weight, full ink and the space
above it carry the hierarchy instead of size.

## Colour

Every value is a `light-dark()` pair resolved by the root's `color-scheme`. Light is designed
first and dark is designed, not inverted.

### Surfaces — three tiers, rationed

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `--color-surface` | `#e7eae5` | `#13181a` | Chassis. The instrument's body. Nothing floats on it. |
| `--color-surface-raised` | `#fbfcf9` | `#1c2426` | The plate. **One per screen**, carrying the thing you came for. |
| `--color-surface-alt` | `#ffffff` | `#121a26` | Recessed. The lit window: code listings, fields. |
| `--color-border` | `#d3d8d1` | `#2a3336` | Hairline. |
| `--color-border-strong` | `#b9c0bb` | `#3b464a` | Hairline, on hover or when it has to be found. |

**Raised-ness is rationed to one object per screen.** This is the rule that makes a tier mean
something. Without it a three-surface system decays back into one card class applied forty-four
times, which is what it replaced. There are **no shadows at all** — depth is a border and a
fill, never a blur.

Two radii: **4px** on a plate, **3px** on a control. `999px` only for things that are genuinely
round — a play button, a thumb, a pill.

### Ink and the accent

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `--color-ink` | `#121614` | `#e9ede9` | Body ink. Near-black, deliberately *not* `#111827`. |
| `--color-ink-muted` | `#4f575a` | `#99a3a7` | Second rank, axis labels, structural annotation. |
| `--color-accent` | `#101a1d` | `#e9ede9` | The one interactive colour: primary button, playhead, focus ring. |

**The accent is ink, not a hue.** It was blue, which double-booked with the "comparing" state
sitting 200px away on the same screen. Making it ink frees blue to mean exactly one thing.

### State palette

These carry meaning, so the assignment matters more than the mixture. **Red means error and
nothing else** — a swap is the algorithm working, not the algorithm failing.

| Token | Light | Dark | Means |
| --- | --- | --- | --- |
| `--color-state-default` | `#7b8a93` | `#879399` | Untouched. A graphite that holds the paper. |
| `--color-state-compare` | `#1f57c9` | `#619cf0` | Being looked at. |
| `--color-state-swap` | `#f59e0b` | `#fbbf24` | Moving. **Frozen — see below.** |
| `--color-state-active` | `#8f5513` | `#b9762a` | Being written. Same family as swap, deeper. |
| `--color-state-sorted` | `#65a30d` | `#a3e635` | Settled. **Frozen — see below.** |
| `--color-state-error` | `#a81a16` | `#e64c42` | Error, and only error. |

Every fill carries a `-ink` pair for text drawn on top of it, and each clears 4.5:1 against its
own fill in both schemes.

### Two colours are frozen, and why

`--color-state-swap` and `--color-state-sorted` keep their original values and must not be
re-mixed casually. Amber against lime is ΔE 46 apart for normal vision and about 6 for a
red-green dichromat: the clearest pair on the screen becomes one of the closest. Colour cannot
be what separates them, so a second non-colour channel does it — a cap drawn on a settled bar,
and the same cap on the swatch that explains it.

If you lift this palette, lift that idea with it: **a pair that collapses under simulated
dichromacy needs a second channel, and you have to prove the channel exists rather than assert
it.** The test that guards this asserts the *exact set* of collapsing pairs with an equality
check, so moving any fill forces you to re-measure all of them, which is the point.

## Ready to paste

```css
@theme static {
  --font-sans: 'Instrument Sans Variable', ui-sans-serif, system-ui, -apple-system, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;

  --color-surface: light-dark(#e7eae5, #13181a);
  --color-surface-raised: light-dark(#fbfcf9, #1c2426);
  --color-surface-alt: light-dark(#ffffff, #121a26);
  --color-border: light-dark(#d3d8d1, #2a3336);
  --color-border-strong: light-dark(#b9c0bb, #3b464a);

  --color-ink: light-dark(#121614, #e9ede9);
  --color-ink-muted: light-dark(#4f575a, #99a3a7);
  --color-accent: light-dark(#101a1d, #e9ede9);

  --color-state-default: light-dark(#7b8a93, #879399);
  --color-state-compare: light-dark(#1f57c9, #619cf0);
  --color-state-swap: light-dark(#f59e0b, #fbbf24);
  --color-state-active: light-dark(#8f5513, #b9762a);
  --color-state-sorted: light-dark(#65a30d, #a3e635);
  --color-state-error: light-dark(#a81a16, #e64c42);

  --radius-plate: 4px;
  --radius-control: 3px;
}

:root { color-scheme: light dark; }
:root[data-theme='light'] { color-scheme: light; }
:root[data-theme='dark'] { color-scheme: dark; }
```

## House rules

These are the ones that get broken first, so they are written down.

- No tracked-out capitals, anywhere. Sentence case throughout.
- No eyebrow label above a heading. If the label would sit on every card, it signposts nothing.
- No `→` appended to link or button text, and no arrow icon standing in for one.
- No meta strings joined with middle dots. Write the sentence.
- Nothing is said twice on one screen. One step readout, one line number, one stage indicator.
- A label sits on the mark it names, not in a legend row beneath.
- Line length under 70 characters; a little more for a serif, which also wants more leading.
- Motion answers an action. Nothing fades or slides in on load — in this product the only thing
  that moves is the algorithm, which is the subject.
- `prefers-reduced-motion` is respected by the CSS *and* by anything driven from script.
- Touch targets reach 44px under `@media (pointer: coarse)`, even where the desktop control is
  deliberately smaller.
- Focus is always visible, and the rule lives outside any cascade layer so a utility class
  cannot outrank it.
