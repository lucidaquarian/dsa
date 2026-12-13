/**
 * gifenc ships no type declarations of its own, so under `checkJs` the entire GIF path in
 * `evidence.mjs` would be implicitly `any` — including the palette, which is exactly the kind of
 * value a redesign quietly changes the shape of.
 *
 * Only the three entry points that script uses are declared, read off the package's own `src/`.
 * The rest of the surface is deliberately left out so that reaching for it fails here instead of
 * resolving to an untyped value.
 */
declare module 'gifenc' {
  /** One `[r, g, b]` — or `[r, g, b, a]` for `rgba4444` — entry per colour table slot. */
  export type Palette = number[][];

  /** The packing that `quantize` and `applyPalette` have to agree on for a frame to decode. */
  export type PaletteFormat = 'rgb565' | 'rgb444' | 'rgba4444';

  export interface QuantizeOptions {
    format?: PaletteFormat;
    clearAlpha?: boolean;
    clearAlphaColor?: number;
    clearAlphaThreshold?: number;
    oneBitAlpha?: boolean | number;
    useSqrt?: boolean;
  }

  export interface WriteFrameOptions {
    palette?: Palette | null;
    delay?: number;
    transparent?: boolean;
    transparentIndex?: number;
    repeat?: number;
    colorDepth?: number;
    dispose?: number;
    first?: boolean;
  }

  export interface Gif {
    writeFrame(index: Uint8Array, width: number, height: number, opts?: WriteFrameOptions): void;
    writeHeader(): void;
    finish(): void;
    reset(): void;
    bytes(): Uint8Array;
    bytesView(): Uint8Array;
  }

  export function GIFEncoder(opt?: { initialCapacity?: number; auto?: boolean }): Gif;

  export function quantize(
    rgba: Uint8Array | Uint8ClampedArray,
    maxColors: number,
    opts?: QuantizeOptions,
  ): Palette;

  export function applyPalette(
    rgba: Uint8Array | Uint8ClampedArray,
    palette: Palette,
    format?: PaletteFormat,
  ): Uint8Array;

  const gifenc: {
    GIFEncoder: typeof GIFEncoder;
    quantize: typeof quantize;
    applyPalette: typeof applyPalette;
  };

  export default gifenc;
}
