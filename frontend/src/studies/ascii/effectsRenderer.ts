import { pickClosestRgbIndex, quantizeRgbPalette, type DitherMethod } from '../../shared/lab/dither';
import { ASCII_CHARSET_PRESETS, ASCII_RETRO_PALETTES } from './asciiPresets';

export type AsciiColorMode =
  | 'matrix_green'
  | 'amber_crt'
  | 'cyber_cyan'
  | 'synthwave'
  | 'monochrome'
  | 'true_color';

export type AsciiRevealMode =
  | 'rain_lock'
  | 'scanline'
  | 'sweep_bt'
  | 'sweep_lr'
  | 'sweep_rl'
  | 'pixel_wave'
  | 'diag_tr'
  | 'decrypt'
  | 'radial_iris'
  | 'ripple_in'
  | 'spiral_lock'
  | 'shimmer';

export interface AsciiRenderParams {
  effect: string;
  colorMode: AsciiColorMode;
  revealMode: AsciiRevealMode;
  cols: number;
  strength: number;
  contrast: number;
  saturation: number;
  brightness: number;
  invert: boolean;
  ditherMethod: DitherMethod;
  fxScanlines: number;
  fxRgbSplit: number;
  fxBloom: number;
  fxGrain: number;
  fxGlitch: number;
  fxVignette: number;
  fxCurvature: boolean;
  directFrame?: boolean;
  charSet?: string;
  customChars?: string;
  retroPalette?: string;
  bgOverrideHex?: string;
}

export interface PaletteSpec {
  bg: string;
  glow: string;
  base: [number, number, number];
  head: string;
  secondary: [number, number, number];
}

export const ASCII_PALETTES: Record<AsciiColorMode, PaletteSpec> = {
  matrix_green: { bg: '#030a05', glow: '#22c55e', base: [34, 215, 98], head: '#dcfce7', secondary: [16, 120, 62] },
  amber_crt: { bg: '#0c0802', glow: '#f59e0b', base: [245, 165, 32], head: '#fef3c7', secondary: [180, 72, 12] },
  cyber_cyan: { bg: '#02090e', glow: '#06b6d4', base: [34, 211, 238], head: '#cffafe', secondary: [14, 116, 144] },
  synthwave: { bg: '#0b0416', glow: '#ec4899', base: [236, 72, 153], head: '#fdf2f8', secondary: [56, 189, 248] },
  monochrome: { bg: '#07080a', glow: '#e2e8f0', base: [226, 232, 240], head: '#ffffff', secondary: [100, 116, 139] },
  true_color: { bg: '#05070b', glow: '#38bdf8', base: [255, 255, 255], head: '#ffffff', secondary: [99, 102, 241] },
};

const CHARSETS: Record<string, string> = {
  characters: ' .`:-=+*#%@',
  ascii_studio: ' .,:;ox%#@',
  keycap_ascii: ' .:-=+*#%@',
  katakana: ' .:-=アイウエオカキクケコサシスセソ',
  block: ' ░▒▓█',
  binary: ' 01',
  mixed: ' .·:+xX#╬█',
};

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function luma(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function thermalRamp(t: number): [number, number, number] {
  const x = clamp01(t);
  if (x < 0.25) {
    const k = x / 0.25;
    return [12 + k * 56, 10 + k * 20, 68 + k * 116];
  }
  if (x < 0.5) {
    const k = (x - 0.25) / 0.25;
    return [68 + k * 145, 30 + k * 12, 184 - k * 90];
  }
  if (x < 0.78) {
    const k = (x - 0.5) / 0.28;
    return [213 + k * 42, 42 + k * 165, 94 - k * 76];
  }
  const k = (x - 0.78) / 0.22;
  return [255, 207 + k * 48, 18 + k * 210];
}

function iridRamp(t: number): [number, number, number] {
  const a = t * Math.PI * 2;
  return [
    clamp255(128 + 124 * Math.cos(a)),
    clamp255(128 + 124 * Math.cos(a + 2.094)),
    clamp255(128 + 124 * Math.cos(a + 4.188)),
  ];
}

function getBoxSobel(lumBuf: Float32Array, w: number, h: number): { gx: Float32Array; gy: Float32Array; mag: Float32Array } {
  const N = w * h;
  const gx = new Float32Array(N);
  const gy = new Float32Array(N);
  const mag = new Float32Array(N);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const dx =
        -lumBuf[i - w - 1] + lumBuf[i - w + 1] +
        -2 * lumBuf[i - 1] + 2 * lumBuf[i + 1] +
        -lumBuf[i + w - 1] + lumBuf[i + w + 1];
      const dy =
        -lumBuf[i - w - 1] - 2 * lumBuf[i - w] - lumBuf[i - w + 1] +
        lumBuf[i + w - 1] + 2 * lumBuf[i + w] + lumBuf[i + w + 1];
      gx[i] = dx;
      gy[i] = dy;
      mag[i] = Math.min(1, Math.hypot(dx, dy));
    }
  }
  return { gx, gy, mag };
}

function sampleClamped(src: Uint8ClampedArray, w: number, h: number, x: number, y: number): [number, number, number] {
  const ix = x < 0 ? 0 : x >= w ? w - 1 : x | 0;
  const iy = y < 0 ? 0 : y >= h ? h - 1 : y | 0;
  const o = (iy * w + ix) * 4;
  return [src[o], src[o + 1], src[o + 2]];
}

function applyTone(
  r: number,
  g: number,
  b: number,
  p: AsciiRenderParams,
): [number, number, number] {
  let nr = (r / 255 - 0.5) * p.contrast + 0.5 + p.brightness;
  let ng = (g / 255 - 0.5) * p.contrast + 0.5 + p.brightness;
  let nb = (b / 255 - 0.5) * p.contrast + 0.5 + p.brightness;
  const lum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
  nr = lum + (nr - lum) * p.saturation;
  ng = lum + (ng - lum) * p.saturation;
  nb = lum + (nb - lum) * p.saturation;
  if (p.invert) {
    nr = 1 - nr;
    ng = 1 - ng;
    nb = 1 - nb;
  }
  if (p.colorMode !== 'true_color') {
    const pal = ASCII_PALETTES[p.colorMode];
    const t = clamp01(0.299 * nr + 0.587 * ng + 0.114 * nb);
    if (p.colorMode === 'synthwave') {
      return [
        clamp255(pal.secondary[0] * (1 - t) * 0.6 + pal.base[0] * t * 1.15),
        clamp255(pal.secondary[1] * (1 - t) * 0.5 + pal.base[1] * t * 1.05),
        clamp255(pal.secondary[2] * (1 - t) * 0.9 + pal.base[2] * t * 1.05),
      ];
    }
    if (p.colorMode === 'monochrome') {
      const m = clamp255(t * 255);
      return [m, m, m];
    }
    return [
      clamp255(pal.base[0] * (0.08 + t * 0.98)),
      clamp255(pal.base[1] * (0.08 + t * 0.98)),
      clamp255(pal.base[2] * (0.08 + t * 0.98)),
    ];
  }
  return [clamp255(nr * 255), clamp255(ng * 255), clamp255(nb * 255)];
}

/**
 * Generates an offscreen processed surface representing the chosen effect fully rendered.
 * This lets every single one of the 105 styles work seamlessly with all 12 reveal animations
 * and the full stackable CRT / RGB Split / Bloom / Grain / Glitch / Curvature Post-FX pipeline!
 */
export class AsciiEffectProcessor {
  private srcCanvas: HTMLCanvasElement;
  private srcCtx: CanvasRenderingContext2D;
  private workCanvas: HTMLCanvasElement;
  private workCtx: CanvasRenderingContext2D;
  private bloomCanvas: HTMLCanvasElement;
  private bloomCtx: CanvasRenderingContext2D;
  private fxCanvas: HTMLCanvasElement;
  private fxCtx: CanvasRenderingContext2D;
  private rgbCanvas: HTMLCanvasElement | null = null;
  private rgbCtx: CanvasRenderingContext2D | null = null;
  private rgbDstImg: ImageData | null = null;
  private bakedEffectCanvas: HTMLCanvasElement;
  private bakedKey = '';
  private gridKey = '';

  private srcW = 320;
  private srcH = 320;
  private srcPixels: Uint8ClampedArray = new Uint8ClampedArray(0);
  private srcLum: Float32Array = new Float32Array(0);
  private bakedRgb: Uint8Array = new Uint8Array(0);
  private cellLum: Float32Array = new Float32Array(0);
  private cellRand: Float32Array = new Float32Array(0);
  private colDelay: Float32Array = new Float32Array(0);
  private cols = 80;
  private rows = 60;

  constructor() {
    this.srcCanvas = document.createElement('canvas');
    this.srcCtx = this.srcCanvas.getContext('2d', { willReadFrequently: true })!;
    this.workCanvas = document.createElement('canvas');
    this.workCtx = this.workCanvas.getContext('2d', { willReadFrequently: true })!;
    this.bloomCanvas = document.createElement('canvas');
    this.bloomCtx = this.bloomCanvas.getContext('2d')!;
    this.fxCanvas = document.createElement('canvas');
    this.fxCtx = this.fxCanvas.getContext('2d', { willReadFrequently: true })!;
    this.bakedEffectCanvas = document.createElement('canvas');
  }

  public getGridInfo(): { cols: number; rows: number } {
    return { cols: this.cols, rows: this.rows };
  }

  public getSourceAspect(): number {
    return this.srcW / Math.max(1, this.srcH);
  }

  public getTextGrid(): { cols: number; rows: number; cellLum: Float32Array; cellRgb: Uint8Array } {
    return {
      cols: this.cols,
      rows: this.rows,
      cellLum: this.cellLum,
      cellRgb: this.bakedRgb,
    };
  }

  private getGridToneKey(p: AsciiRenderParams): string {
    return `${p.contrast.toFixed(2)}|${p.brightness.toFixed(2)}|${p.saturation.toFixed(2)}|${p.invert ? 1 : 0}|${p.colorMode}|${p.cols}|${p.effect}|${p.retroPalette || 'auto'}|${p.ditherMethod}|${this.cols}x${this.rows}|${this.srcW}x${this.srcH}`;
  }

  private computeTonedSource(p: AsciiRenderParams): { tonedPixels: Uint8ClampedArray; tonedLum: Float32Array } {
    const tonedPixels = new Uint8ClampedArray(this.srcPixels.length);
    const tonedLum = new Float32Array(this.srcW * this.srcH);
    for (let i = 0; i < this.srcW * this.srcH; i++) {
      const o = i * 4;
      const [r, g, b] = applyTone(this.srcPixels[o], this.srcPixels[o + 1], this.srcPixels[o + 2], p);
      tonedPixels[o] = r;
      tonedPixels[o + 1] = g;
      tonedPixels[o + 2] = b;
      tonedPixels[o + 3] = 255;
      tonedLum[i] = luma(r, g, b) / 255;
    }

    // Update quick cell lookup for reveal animations & text/HTML/SVG exports
    const gN = this.cols * this.rows;
    this.cellLum = new Float32Array(gN);
    this.bakedRgb = new Uint8Array(gN * 3);
    for (let r = 0; r < this.rows; r++) {
      const sy = Math.min(this.srcH - 1, Math.floor((r + 0.5) * this.srcH / this.rows));
      for (let c = 0; c < this.cols; c++) {
        const sx = Math.min(this.srcW - 1, Math.floor((c + 0.5) * this.srcW / this.cols));
        const si = (sy * this.srcW + sx) * 4;
        const ci = r * this.cols + c;
        this.bakedRgb[ci * 3] = tonedPixels[si];
        this.bakedRgb[ci * 3 + 1] = tonedPixels[si + 1];
        this.bakedRgb[ci * 3 + 2] = tonedPixels[si + 2];
        this.cellLum[ci] = tonedLum[sy * this.srcW + sx];
      }
    }
    this.gridKey = this.getGridToneKey(p);
    return { tonedPixels, tonedLum };
  }

  public ensureExportGrid(p: AsciiRenderParams): { cols: number; rows: number; cellLum: Float32Array; cellRgb: Uint8Array } {
    if (this.srcPixels.length > 0 && (this.cellLum.length === 0 || this.gridKey !== this.getGridToneKey(p))) {
      this.computeTonedSource(p);
    }
    return this.getTextGrid();
  }

  public loadSource(preparedCanvas: HTMLCanvasElement, params: AsciiRenderParams): void {
    const aspect = preparedCanvas.width / Math.max(1, preparedCanvas.height);
    const maxDim = 360;
    if (aspect >= 1) {
      this.srcW = maxDim;
      this.srcH = Math.max(140, Math.round(maxDim / aspect));
    } else {
      this.srcH = maxDim;
      this.srcW = Math.max(140, Math.round(maxDim * aspect));
    }
    this.srcCanvas.width = this.srcW;
    this.srcCanvas.height = this.srcH;
    this.srcCtx.drawImage(preparedCanvas, 0, 0, this.srcW, this.srcH);
    const raw = this.srcCtx.getImageData(0, 0, this.srcW, this.srcH).data;
    this.srcPixels = new Uint8ClampedArray(raw);

    const N = this.srcW * this.srcH;
    this.srcLum = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      this.srcLum[i] = luma(raw[o], raw[o + 1], raw[o + 2]) / 255;
    }

    this.cols = Math.max(28, Math.min(132, Math.round(params.cols)));
    this.rows = Math.max(18, Math.min(120, Math.round(this.cols / Math.max(0.45, Math.min(2.2, aspect)))));
    const gN = this.cols * this.rows;
    this.cellRand = new Float32Array(gN);
    for (let i = 0; i < gN; i++) {
      // SplitMix-style 32-bit avalanche mix (avoids diagonal banding on power-of-2 grid widths)
      let x = (i + 0x9e3779b9) >>> 0;
      x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
      x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
      x = (x ^ (x >>> 16)) >>> 0;
      this.cellRand[i] = x / 4294967296;
    }
    this.colDelay = new Float32Array(this.cols);
    for (let c = 0; c < this.cols; c++) {
      let x = (c * 2654435761 + 0x6d2b79f5) >>> 0;
      x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) >>> 0;
      x = (x ^ (x >>> 12)) >>> 0;
      this.colDelay[c] = (x / 4294967296) * 0.28;
    }
    this.bakedKey = '';
    this.gridKey = '';
  }

  private getParamKey(p: AsciiRenderParams): string {
    return `${p.effect}|${p.colorMode}|${p.cols}|${p.strength.toFixed(2)}|${p.contrast.toFixed(2)}|${p.saturation.toFixed(2)}|${p.brightness.toFixed(2)}|${p.invert ? 1 : 0}|${p.ditherMethod}|${p.charSet || 'auto'}|${p.customChars || ''}|${p.retroPalette || 'auto'}|${p.bgOverrideHex || 'auto'}`;
  }

  private ensureBaked(p: AsciiRenderParams, targetW: number, targetH: number): void {
    const key = `${this.getParamKey(p)}|${targetW}x${targetH}`;
    if (this.bakedKey === key) return;

    this.bakedEffectCanvas.width = targetW;
    this.bakedEffectCanvas.height = targetH;
    const ctx = this.bakedEffectCanvas.getContext('2d')!;
    const pal = ASCII_PALETTES[p.colorMode];
    const hasBgOverride = Boolean(p.bgOverrideHex && p.bgOverrideHex !== 'auto');
    ctx.fillStyle = hasBgOverride ? p.bgOverrideHex! : pal.bg;
    ctx.fillRect(0, 0, targetW, targetH);

    const eff = p.effect;
    const strength = Math.max(0.2, Math.min(1.6, p.strength));

    // Pre-build tone-adjusted source copy at srcW x srcH & refresh export grid
    const { tonedPixels, tonedLum } = this.computeTonedSource(p);

    // Group 1: Vector / Glyph effects drawn razor-sharp at full targetW x targetH
    if (
      eff in CHARSETS ||
      eff === 'dots' || eff === 'braille' || eff === 'keycap_ascii' ||
      eff === 'pixel_art' || eff === 'mosaic' || eff === 'lego' || eff === 'voxel' ||
      eff === 'hex_mosaic' || eff === 'led_matrix' ||
      eff === 'stippling' || eff === 'halftone' || eff === 'cmyk_drops' ||
      eff === 'honeycomb_screen' || eff === 'pointillize' || eff === 'crosshatch' ||
      eff === 'engraving' || eff === 'cross' || eff === 'diamond' ||
      eff === 'lines' || eff === 'diagonal' || eff === 'low_poly' ||
      eff === 'truchet' || eff === 'iso_extrude' || eff === 'flow_field' ||
      eff === 'lattice' || eff === 'schematic' || eff === 'disco' || eff === 'topography'
    ) {
      this.renderVectorStyle(ctx, targetW, targetH, eff, p, tonedPixels, tonedLum, strength);
    } else if (
      // Group 2: Multi-panel / composite effects (Warhol, Droste, Kaleidoscope, Blueprint, Neon Grid, Beacon)
      eff === 'warhol' || eff === 'droste' || eff === 'blueprint' ||
      eff === 'neon_grid' || eff === 'beacon' || eff === 'dreamdust' || eff === 'light_wind'
    ) {
      this.renderCompositeStyle(ctx, targetW, targetH, eff, p, tonedPixels, tonedLum, strength);
    } else {
      // Group 3: Per-pixel image processing effects (Distort, Blur, Glitch, Print, Glass, Material, Color)
      this.workCanvas.width = this.srcW;
      this.workCanvas.height = this.srcH;
      const outImg = this.workCtx.createImageData(this.srcW, this.srcH);
      this.renderPixelStyle(outImg.data, this.srcW, this.srcH, eff, p, tonedPixels, tonedLum, strength);
      this.workCtx.putImageData(outImg, 0, 0);
      ctx.imageSmoothingEnabled = eff !== 'digital_distortion' && eff !== 'glass_pixel';
      if (ctx.imageSmoothingEnabled) ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.workCanvas, 0, 0, targetW, targetH);
    }
    this.bakedKey = key;
  }

  private renderVectorStyle(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    eff: string,
    p: AsciiRenderParams,
    tonedPixels: Uint8ClampedArray,
    tonedLum: Float32Array,
    strength: number,
  ): void {
    const pal = ASCII_PALETTES[p.colorMode];
    const cols = this.cols;
    const rows = this.rows;
    const cellW = w / cols;
    const cellH = h / rows;

    const activeRetro =
      p.retroPalette && p.retroPalette !== 'auto'
        ? ASCII_RETRO_PALETTES.find((rp) => rp.id === p.retroPalette)?.colors ?? null
        : null;

    const mapRetro = (rr: number, gg: number, bb: number): [number, number, number] => {
      if (activeRetro && activeRetro.length >= 2) {
        const pi = pickClosestRgbIndex(rr, gg, bb, activeRetro);
        return [activeRetro[pi][0], activeRetro[pi][1], activeRetro[pi][2]];
      }
      return [rr, gg, bb];
    };

    const sampleCell = (c: number, r: number): { r: number; g: number; b: number; l: number } => {
      const sx = Math.min(this.srcW - 1, Math.max(0, Math.floor(((c + 0.5) / cols) * this.srcW)));
      const sy = Math.min(this.srcH - 1, Math.max(0, Math.floor(((r + 0.5) / rows) * this.srcH)));
      const o = (sy * this.srcW + sx) * 4;
      const [rr, gg, bb] = mapRetro(tonedPixels[o], tonedPixels[o + 1], tonedPixels[o + 2]);
      return { r: rr, g: gg, b: bb, l: luma(rr, gg, bb) / 255 };
    };

    if (eff === 'braille') {
      // Real 2x4 Unicode Braille dots (U+2800..U+28FF) with percentile normalization + Bayer 4x4 dithering
      // so dark portraits preserve eyes, sunglasses, and textures instead of collapsing into silhouettes!
      const bCols = Math.max(28, Math.min(92, Math.round(cols * 0.72)));
      const bRows = Math.max(18, Math.min(82, Math.round(rows * 0.5)));
      const bw = w / bCols;
      const bh = h / bRows;
      const subW = bCols * 2;
      const subH = bRows * 4;
      const subLum = new Float32Array(subW * subH);
      for (let sy = 0; sy < subH; sy++) {
        const iy = Math.min(this.srcH - 1, Math.floor(((sy + 0.5) / subH) * this.srcH));
        for (let sx = 0; sx < subW; sx++) {
          const ix = Math.min(this.srcW - 1, Math.floor(((sx + 0.5) / subW) * this.srcW));
          subLum[sy * subW + sx] = tonedLum[iy * this.srcW + ix];
        }
      }
      const sorted = Array.from(subLum).sort((a, b) => a - b);
      const lo = sorted[Math.floor(sorted.length * 0.04)] ?? 0;
      const hi = sorted[Math.floor(sorted.length * 0.96)] ?? 1;
      const span = Math.max(0.1, hi - lo);
      const bayer4 = [
        [0.06, 0.56, 0.19, 0.69],
        [0.81, 0.31, 0.94, 0.44],
        [0.25, 0.75, 0.13, 0.63],
        [1.00, 0.50, 0.88, 0.38],
      ];

      const fontSize = Math.max(7, Math.min(34, bh * 1.1));
      ctx.font = `600 ${fontSize.toFixed(1)}px "Menlo", "DejaVu Sans Mono", ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const dotBits = [
        [0x01, 0x08],
        [0x02, 0x10],
        [0x04, 0x20],
        [0x40, 0x80],
      ];
      const darkBoost = (strength - 1) * 0.18;
      for (let br = 0; br < bRows; br++) {
        for (let bc = 0; bc < bCols; bc++) {
          let code = 0;
          let ar = 0, ag = 0, ab = 0;
          for (let dy = 0; dy < 4; dy++) {
            for (let dx = 0; dx < 2; dx++) {
              const bx = bc * 2 + dx;
              const by = br * 4 + dy;
              const ix = Math.min(this.srcW - 1, Math.floor(((bx + 0.5) / subW) * this.srcW));
              const iy = Math.min(this.srcH - 1, Math.floor(((by + 0.5) / subH) * this.srcH));
              const o = (iy * this.srcW + ix) * 4;
              ar += tonedPixels[o];
              ag += tonedPixels[o + 1];
              ab += tonedPixels[o + 2];
              const normLum = clamp01((subLum[by * subW + bx] - lo) / span + darkBoost);
              // Ordered dot threshold preserves midtone facial shading cleanly
              const thresh = bayer4[by & 3][bx & 3] * 0.88 + 0.06;
              if (normLum > thresh) code |= dotBits[dy][dx];
            }
          }
          if (code === 0) continue;
          ctx.fillStyle = `rgb(${(ar / 8) | 0},${(ag / 8) | 0},${(ab / 8) | 0})`;
          ctx.fillText(String.fromCharCode(0x2800 + code), (bc + 0.5) * bw, (br + 0.5) * bh);
        }
      }
      return;
    }

    if (eff in CHARSETS) {
      const rawCustom = p.customChars || '';
      const preset = p.charSet && p.charSet !== 'auto'
        ? ASCII_CHARSET_PRESETS.find((cs) => cs.id === p.charSet)
        : null;
      const glyphSource = rawCustom.trim().length >= 2
        ? rawCustom
        : (preset && preset.chars.length >= 2 ? preset.chars : CHARSETS[eff]);
      const glyphs = Array.from(glyphSource);
      const fontSize = Math.max(7, Math.min(28, Math.min(cellW * 1.45, cellH * 1.08)));
      ctx.font = `700 ${fontSize.toFixed(1)}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      let lastFillStyle = '';
      for (let r = 0; r < rows; r++) {
        const cy = (r + 0.5) * cellH;
        for (let c = 0; c < cols; c++) {
          const { r: rr, g: gg, b: bb, l } = sampleCell(c, r);
          const cx = (c + 0.5) * cellW;
          if (eff === 'keycap_ascii') {
            ctx.fillStyle = `rgba(${rr},${gg},${bb},0.16)`;
            ctx.beginPath();
            ctx.roundRect(c * cellW + 1, r * cellH + 1, Math.max(2, cellW - 2), Math.max(2, cellH - 2), 2.5);
            ctx.fill();
            ctx.strokeStyle = `rgba(${rr},${gg},${bb},0.42)`;
            ctx.lineWidth = 0.8;
            ctx.stroke();
            lastFillStyle = '';
          } else if (eff === 'ascii_studio') {
            ctx.fillStyle = `rgba(${rr},${gg},${bb},${(l * 0.24).toFixed(2)})`;
            ctx.fillRect(c * cellW, r * cellH, cellW, cellH);
            lastFillStyle = '';
          }
          const gi = Math.max(0, Math.min(glyphs.length - 1, Math.round(l * (glyphs.length - 1))));
          const ch = glyphs[gi];
          if (ch === ' ') continue;
          const nextFill = `rgb(${rr},${gg},${bb})`;
          if (nextFill !== lastFillStyle) {
            ctx.fillStyle = nextFill;
            lastFillStyle = nextFill;
          }
          ctx.fillText(ch, cx, cy);
        }
      }
      return;
    }

    if (eff === 'dots' || eff === 'halftone' || eff === 'stippling' || eff === 'pointillize') {
      const hasBgOverride = Boolean(p.bgOverrideHex && p.bgOverrideHex !== 'auto');
      ctx.fillStyle = hasBgOverride
        ? p.bgOverrideHex!
        : eff === 'halftone' || eff === 'stippling'
          ? '#f5f2eb'
          : pal.bg;
      ctx.fillRect(0, 0, w, h);
      const countScale = eff === 'stippling' ? 1.15 : 1.0;
      const maxR = Math.min(cellW, cellH) * 0.56 * Math.min(1.25, strength);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const { r: rr, g: gg, b: bb, l } = sampleCell(c, r);
          const jitterX = eff === 'stippling' || eff === 'pointillize' ? (hash2(c, r) - 0.5) * cellW * 0.55 : 0;
          const jitterY = eff === 'stippling' || eff === 'pointillize' ? (hash2(r + 17, c + 9) - 0.5) * cellH * 0.55 : 0;
          const cx = (c + 0.5) * cellW + jitterX;
          const cy = (r + 0.5) * cellH + jitterY;
          if (eff === 'halftone' || eff === 'stippling') {
            const rad = maxR * Math.pow(1 - l, 0.72) * countScale;
            if (rad < 0.6) continue;
            ctx.fillStyle = p.colorMode === 'true_color' ? `rgb(${rr},${gg},${bb})` : '#14171d';
            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const rad = maxR * Math.pow(l, 0.72);
            if (rad < 0.6) continue;
            ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      return;
    }

    if (eff === 'pixel_art' || eff === 'mosaic' || eff === 'disco') {
      const gap = eff === 'pixel_art' ? 0 : Math.max(1, cellW * 0.1);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const { r: rr, g: gg, b: bb, l } = sampleCell(c, r);
          ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
          if (eff === 'mosaic') {
            ctx.beginPath();
            ctx.roundRect(c * cellW + gap, r * cellH + gap, Math.max(1, cellW - gap * 2), Math.max(1, cellH - gap * 2), Math.min(3, cellW * 0.18));
            ctx.fill();
          } else {
            ctx.fillRect(c * cellW + gap * 0.5, r * cellH + gap * 0.5, Math.ceil(cellW - gap), Math.ceil(cellH - gap));
            if (eff === 'disco' && l > 0.55) {
              const g = ctx.createLinearGradient(c * cellW, r * cellH, (c + 1) * cellW, (r + 1) * cellH);
              g.addColorStop(0, 'rgba(255,255,255,0.48)');
              g.addColorStop(0.5, 'rgba(255,255,255,0.0)');
              g.addColorStop(1, 'rgba(0,0,0,0.22)');
              ctx.fillStyle = g;
              ctx.fillRect(c * cellW, r * cellH, cellW, cellH);
            }
          }
        }
      }
      return;
    }

    if (eff === 'lego') {
      // Real brick baseplate + raised circular studs + specular highlight & shadow rim!
      const sCols = Math.max(20, Math.min(72, Math.round(cols * 0.72)));
      const sRows = Math.max(16, Math.min(72, Math.round(sCols * (h / w))));
      const sw = w / sCols;
      const sh = h / sRows;
      for (let r = 0; r < sRows; r++) {
        for (let c = 0; c < sCols; c++) {
          const sx = Math.min(this.srcW - 1, Math.floor(((c + 0.5) / sCols) * this.srcW));
          const sy = Math.min(this.srcH - 1, Math.floor(((r + 0.5) / sRows) * this.srcH));
          const o = (sy * this.srcW + sx) * 4;
          const [rr, gg, bb] = mapRetro(tonedPixels[o], tonedPixels[o + 1], tonedPixels[o + 2]);
          const x = c * sw;
          const y = r * sh;
          ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
          ctx.fillRect(x, y, sw + 0.5, sh + 0.5);
          ctx.strokeStyle = 'rgba(0,0,0,0.28)';
          ctx.lineWidth = Math.max(0.6, sw * 0.04);
          ctx.strokeRect(x, y, sw, sh);

          const cx = x + sw * 0.5;
          const cy = y + sh * 0.5;
          const rad = Math.min(sw, sh) * 0.3;
          ctx.fillStyle = 'rgba(0,0,0,0.26)';
          ctx.beginPath();
          ctx.arc(cx + rad * 0.16, cy + rad * 0.2, rad * 1.02, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgb(${clamp255(rr + 10)},${clamp255(gg + 10)},${clamp255(bb + 10)})`;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(255,255,255,0.34)';
          ctx.lineWidth = Math.max(0.5, rad * 0.18);
          ctx.beginPath();
          ctx.arc(cx, cy, rad * 0.88, Math.PI * 1.05, Math.PI * 1.85);
          ctx.stroke();
        }
      }
      return;
    }

    if (eff === 'voxel' || eff === 'iso_extrude') {
      const vCols = Math.max(18, Math.min(64, Math.round(cols * 0.56)));
      const vRows = Math.max(14, Math.min(64, Math.round(vCols * (h / w))));
      const cw = w / vCols;
      const ch = h / vRows;
      ctx.fillStyle = '#080b12';
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < vRows; r++) {
        for (let c = 0; c < vCols; c++) {
          const sx = Math.min(this.srcW - 1, Math.floor(((c + 0.5) / vCols) * this.srcW));
          const sy = Math.min(this.srcH - 1, Math.floor(((r + 0.5) / vRows) * this.srcH));
          const o = (sy * this.srcW + sx) * 4;
          const [rr, gg, bb] = mapRetro(tonedPixels[o], tonedPixels[o + 1], tonedPixels[o + 2]);
          const lum = tonedLum[sy * this.srcW + sx];
          const lift = lum * ch * (eff === 'iso_extrude' ? 1.35 : 0.72) * strength;
          const x = c * cw;
          const y = r * ch - lift;
          // Top face
          ctx.fillStyle = `rgb(${clamp255(rr * 1.1)},${clamp255(gg * 1.1)},${clamp255(bb * 1.1)})`;
          ctx.fillRect(x, y, cw + 0.5, ch * 0.82);
          // Front extruded shadow wall
          ctx.fillStyle = `rgb(${(rr * 0.58) | 0},${(gg * 0.58) | 0},${(bb * 0.58) | 0})`;
          ctx.fillRect(x, y + ch * 0.82, cw + 0.5, lift + ch * 0.25);
          // Subtle right side shading
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.fillRect(x + cw * 0.86, y, cw * 0.14 + 0.4, lift + ch);
        }
      }
      return;
    }

    if (eff === 'hex_mosaic' || eff === 'honeycomb_screen') {
      const hCols = Math.max(18, Math.min(72, Math.round(cols * 0.7)));
      const rad = w / (hCols * 1.52);
      const dx = rad * 1.5;
      const dy = rad * Math.sqrt(3);
      const drawHex = (cx: number, cy: number, r: number) => {
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = (Math.PI / 3) * k;
          const px = cx + Math.cos(ang) * r;
          const py = cy + Math.sin(ang) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      };
      for (let col = 0; col <= Math.ceil(w / dx) + 1; col++) {
        for (let row = 0; row <= Math.ceil(h / dy) + 1; row++) {
          const cx = col * dx;
          const cy = row * dy + (col % 2 === 1 ? dy * 0.5 : 0);
          const sx = Math.min(this.srcW - 1, Math.max(0, Math.floor((cx / w) * this.srcW)));
          const sy = Math.min(this.srcH - 1, Math.max(0, Math.floor((cy / h) * this.srcH)));
          const o = (sy * this.srcW + sx) * 4;
          const [rr, gg, bb] = mapRetro(tonedPixels[o], tonedPixels[o + 1], tonedPixels[o + 2]);
          const lum = tonedLum[sy * this.srcW + sx];
          drawHex(cx, cy, eff === 'honeycomb_screen' ? Math.max(1, rad * (0.28 + lum * 0.72)) : rad * 0.96);
          ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
          ctx.fill();
          if (eff === 'hex_mosaic') {
            ctx.strokeStyle = 'rgba(0,0,0,0.38)';
            ctx.lineWidth = Math.max(0.6, rad * 0.08);
            ctx.stroke();
          }
        }
      }
      return;
    }

    if (eff === 'led_matrix') {
      ctx.fillStyle = '#040507';
      ctx.fillRect(0, 0, w, h);
      const rad = Math.min(cellW, cellH) * 0.36;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const { r: rr, g: gg, b: bb, l } = sampleCell(c, r);
          const cx = (c + 0.5) * cellW;
          const cy = (r + 0.5) * cellH;
          ctx.fillStyle = `rgba(${rr},${gg},${bb},0.14)`;
          ctx.fillRect(c * cellW + 0.5, r * cellH + 0.5, cellW - 1, cellH - 1);
          ctx.fillStyle = `rgba(${rr},${gg},${bb},${(0.2 + l * 0.8).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();
          if (l > 0.55) {
            ctx.fillStyle = `rgba(255,255,255,${((l - 0.55) * 1.1).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(cx - rad * 0.25, cy - rad * 0.25, rad * 0.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      return;
    }

    if (eff === 'cmyk_drops') {
      ctx.fillStyle = '#fbf9f4';
      ctx.fillRect(0, 0, w, h);
      const step = Math.max(7, w / Math.max(30, cols * 0.65));
      const screens: Array<{ angle: number; color: string; pick: (r: number, g: number, b: number) => number }> = [
        { angle: 0.26, color: 'rgba(0,174,239,0.78)', pick: (r, g, b) => 1 - r / Math.max(1, Math.max(r, g, b)) },
        { angle: 1.31, color: 'rgba(236,0,140,0.74)', pick: (r, g, b) => 1 - g / Math.max(1, Math.max(r, g, b)) },
        { angle: 0.0, color: 'rgba(255,242,0,0.72)', pick: (r, g, b) => 1 - b / Math.max(1, Math.max(r, g, b)) },
        { angle: 0.79, color: 'rgba(20,22,28,0.82)', pick: (r, g, b) => 1 - Math.max(r, g, b) / 255 },
      ];
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      for (const sc of screens) {
        const ca = Math.cos(sc.angle);
        const sa = Math.sin(sc.angle);
        ctx.fillStyle = sc.color;
        // Tight bounding box in rotated screen space around canvas corners
        const corners: Array<[number, number]> = [
          [-w * 0.5, -h * 0.5],
          [w * 0.5, -h * 0.5],
          [w * 0.5, h * 0.5],
          [-w * 0.5, h * 0.5],
        ];
        let minGx = Infinity, maxGx = -Infinity, minGy = Infinity, maxGy = -Infinity;
        for (const [cx, cy] of corners) {
          const rx = cx * ca + cy * sa;
          const ry = -cx * sa + cy * ca;
          if (rx < minGx) minGx = rx;
          if (rx > maxGx) maxGx = rx;
          if (ry < minGy) minGy = ry;
          if (ry > maxGy) maxGy = ry;
        }
        const gxStart = Math.floor((minGx - step) / step) * step;
        const gyStart = Math.floor((minGy - step) / step) * step;
        for (let gy = gyStart; gy <= maxGy + step; gy += step) {
          for (let gx = gxStart; gx <= maxGx + step; gx += step) {
            const px = gx * ca - gy * sa + w * 0.5;
            const py = gx * sa + gy * ca + h * 0.5;
            if (px < -step || px > w + step || py < -step || py > h + step) continue;
            const sx = Math.min(this.srcW - 1, Math.max(0, Math.floor((px / w) * this.srcW)));
            const sy = Math.min(this.srcH - 1, Math.max(0, Math.floor((py / h) * this.srcH)));
            const o = (sy * this.srcW + sx) * 4;
            const ink = clamp01(sc.pick(tonedPixels[o], tonedPixels[o + 1], tonedPixels[o + 2]));
            const rad = step * 0.56 * Math.sqrt(ink) * Math.min(1.2, strength);
            if (rad < 0.7) continue;
            ctx.beginPath();
            ctx.arc(px, py, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
      return;
    }

    if (eff === 'engraving' || eff === 'lines') {
      const darkBg = eff === 'lines';
      const hasBgOverride = Boolean(p.bgOverrideHex && p.bgOverrideHex !== 'auto');
      ctx.fillStyle = hasBgOverride ? p.bgOverrideHex! : darkBg ? pal.bg : '#f4efe4';
      ctx.fillRect(0, 0, w, h);
      const lineCount = Math.max(36, Math.min(120, Math.round(rows * 0.95)));
      const lh = h / lineCount;
      ctx.strokeStyle = darkBg ? pal.head : '#15181d';
      for (let r = 0; r < lineCount; r++) {
        const y0 = (r + 0.5) * lh;
        ctx.beginPath();
        let phase = 0;
        for (let x = 0; x <= w; x += Math.max(2, w / 220)) {
          const sx = Math.min(this.srcW - 1, Math.floor((x / w) * this.srcW));
          const sy = Math.min(this.srcH - 1, Math.floor((y0 / h) * this.srcH));
          const lum = tonedLum[sy * this.srcW + sx];
          const amp = (darkBg ? lum : 1 - lum) * lh * 0.44 * strength;
          phase += eff === 'engraving' ? 0.35 + (1 - lum) * 0.4 : 0.22;
          const yy = y0 + Math.sin(phase) * amp;
          if (x === 0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.lineWidth = Math.max(0.8, lh * 0.24);
        ctx.stroke();
      }
      return;
    }

    if (eff === 'crosshatch') {
      ctx.fillStyle = '#f5f0e4';
      ctx.fillRect(0, 0, w, h);
      const step = Math.max(6, Math.min(16, cellW * 0.95));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const { r: rr, g: gg, b: bb, l } = sampleCell(c, r);
          const ink = 1 - l;
          const x = c * cellW;
          const y = r * cellH;
          ctx.strokeStyle = p.colorMode === 'true_color' ? `rgba(${rr},${gg},${bb},0.85)` : '#18181b';
          ctx.lineWidth = Math.max(0.7, step * 0.14);
          if (ink > 0.18) {
            ctx.beginPath();
            ctx.moveTo(x, y + cellH);
            ctx.lineTo(x + cellW, y);
            ctx.stroke();
          }
          if (ink > 0.42) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + cellW, y + cellH);
            ctx.stroke();
          }
          if (ink > 0.68) {
            ctx.beginPath();
            ctx.moveTo(x, y + cellH * 0.5);
            ctx.lineTo(x + cellW, y + cellH * 0.5);
            ctx.stroke();
          }
          if (ink > 0.85) {
            ctx.beginPath();
            ctx.moveTo(x + cellW * 0.5, y);
            ctx.lineTo(x + cellW * 0.5, y + cellH);
            ctx.stroke();
          }
        }
      }
      return;
    }

    if (eff === 'cross' || eff === 'diamond' || eff === 'diagonal' || eff === 'lattice') {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const { r: rr, g: gg, b: bb, l } = sampleCell(c, r);
          const cx = (c + 0.5) * cellW;
          const cy = (r + 0.5) * cellH;
          const s = Math.max(0.15, l) * Math.min(cellW, cellH) * 0.52 * strength;
          ctx.strokeStyle = `rgb(${rr},${gg},${bb})`;
          ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
          ctx.lineWidth = Math.max(1.2, Math.min(cellW, cellH) * 0.22);
          if (eff === 'cross') {
            ctx.beginPath();
            ctx.moveTo(cx - s, cy);
            ctx.lineTo(cx + s, cy);
            ctx.moveTo(cx, cy - s);
            ctx.lineTo(cx, cy + s);
            ctx.stroke();
          } else if (eff === 'diamond') {
            ctx.beginPath();
            ctx.moveTo(cx, cy - s);
            ctx.lineTo(cx + s, cy);
            ctx.lineTo(cx, cy + s);
            ctx.lineTo(cx - s, cy);
            ctx.closePath();
            ctx.fill();
          } else if (eff === 'diagonal') {
            ctx.beginPath();
            ctx.moveTo(cx - s, cy + s);
            ctx.lineTo(cx + s, cy - s);
            ctx.stroke();
          } else {
            ctx.strokeRect(c * cellW + 1, r * cellH + 1, cellW - 2, cellH - 2);
            ctx.fillRect(cx - s * 0.5, cy - s * 0.5, s, s);
          }
        }
      }
      return;
    }

    if (eff === 'truchet') {
      const tCols = Math.max(16, Math.min(54, Math.round(cols * 0.52)));
      const tRows = Math.max(12, Math.min(54, Math.round(tCols * (h / w))));
      const tw = w / tCols;
      const th = h / tRows;
      for (let r = 0; r < tRows; r++) {
        for (let c = 0; c < tCols; c++) {
          const sx = Math.min(this.srcW - 1, Math.floor(((c + 0.5) / tCols) * this.srcW));
          const sy = Math.min(this.srcH - 1, Math.floor(((r + 0.5) / tRows) * this.srcH));
          const o = (sy * this.srcW + sx) * 4;
          const rr = tonedPixels[o];
          const gg = tonedPixels[o + 1];
          const bb = tonedPixels[o + 2];
          const lum = tonedLum[sy * this.srcW + sx];
          const x = c * tw;
          const y = r * th;
          ctx.strokeStyle = `rgb(${rr},${gg},${bb})`;
          ctx.lineWidth = Math.max(1.5, Math.min(tw, th) * (0.14 + lum * 0.34));
          const flip = hash2(c, r) > 0.5;
          ctx.beginPath();
          if (flip) {
            ctx.arc(x, y, tw * 0.5, 0, Math.PI * 0.5);
            ctx.moveTo(x + tw, y + th * 0.5);
            ctx.arc(x + tw, y + th, tw * 0.5, Math.PI, Math.PI * 1.5);
          } else {
            ctx.arc(x + tw, y, tw * 0.5, Math.PI * 0.5, Math.PI);
            ctx.moveTo(x + tw * 0.5, y + th);
            ctx.arc(x, y + th, tw * 0.5, Math.PI * 1.5, Math.PI * 2);
          }
          ctx.stroke();
        }
      }
      return;
    }

    if (eff === 'low_poly') {
      const gxN = Math.max(12, Math.min(34, Math.round(cols * 0.34)));
      const gyN = Math.max(12, Math.min(34, Math.round(gxN * (h / w))));
      const pts: Array<Array<[number, number]>> = [];
      for (let r = 0; r <= gyN; r++) {
        const row: Array<[number, number]> = [];
        for (let c = 0; c <= gxN; c++) {
          const edge = r === 0 || r === gyN || c === 0 || c === gxN;
          const jx = edge ? 0 : (hash2(c * 13, r * 7) - 0.5) * (w / gxN) * 0.7;
          const jy = edge ? 0 : (hash2(r * 19, c * 11) - 0.5) * (h / gyN) * 0.7;
          row.push([(c / gxN) * w + jx, (r / gyN) * h + jy]);
        }
        pts.push(row);
      }
      const fillTri = (a: [number, number], b: [number, number], c: [number, number]) => {
        const mx = (a[0] + b[0] + c[0]) / 3;
        const my = (a[1] + b[1] + c[1]) / 3;
        const sx = Math.min(this.srcW - 1, Math.max(0, Math.floor((mx / w) * this.srcW)));
        const sy = Math.min(this.srcH - 1, Math.max(0, Math.floor((my / h) * this.srcH)));
        const o = (sy * this.srcW + sx) * 4;
        ctx.fillStyle = `rgb(${tonedPixels[o]},${tonedPixels[o + 1]},${tonedPixels[o + 2]})`;
        ctx.strokeStyle = `rgba(${tonedPixels[o]},${tonedPixels[o + 1]},${tonedPixels[o + 2]},0.9)`;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.lineTo(c[0], c[1]);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      };
      for (let r = 0; r < gyN; r++) {
        for (let c = 0; c < gxN; c++) {
          const p00 = pts[r][c];
          const p10 = pts[r][c + 1];
          const p01 = pts[r + 1][c];
          const p11 = pts[r + 1][c + 1];
          if ((r + c) % 2 === 0) {
            fillTri(p00, p10, p11);
            fillTri(p00, p11, p01);
          } else {
            fillTri(p00, p10, p01);
            fillTri(p10, p11, p01);
          }
        }
      }
      return;
    }

    if (eff === 'flow_field') {
      const { gx, gy } = getBoxSobel(tonedLum, this.srcW, this.srcH);
      const count = 1600;
      ctx.lineWidth = Math.max(0.9, w / 480);
      for (let i = 0; i < count; i++) {
        let px = hash2(i, 3.1) * this.srcW;
        let py = hash2(i, 9.7) * this.srcH;
        const o0 = (Math.min(this.srcH - 1, py | 0) * this.srcW + Math.min(this.srcW - 1, px | 0)) * 4;
        ctx.strokeStyle = `rgba(${tonedPixels[o0]},${tonedPixels[o0 + 1]},${tonedPixels[o0 + 2]},0.82)`;
        ctx.beginPath();
        ctx.moveTo((px / this.srcW) * w, (py / this.srcH) * h);
        for (let s = 0; s < 16; s++) {
          const ix = Math.max(1, Math.min(this.srcW - 2, px | 0));
          const iy = Math.max(1, Math.min(this.srcH - 2, py | 0));
          const idx = iy * this.srcW + ix;
          const dx = -gy[idx];
          const dy = gx[idx];
          const len = Math.hypot(dx, dy);
          if (len > 0.02) {
            px += (dx / len) * 2.5;
            py += (dy / len) * 2.5;
          } else {
            const ang = tonedLum[idx] * Math.PI * 2;
            px += Math.cos(ang) * 2.5;
            py += Math.sin(ang) * 2.5;
          }
          ctx.lineTo((px / this.srcW) * w, (py / this.srcH) * h);
        }
        ctx.stroke();
      }
      return;
    }

    if (eff === 'schematic') {
      const { mag } = getBoxSobel(tonedLum, this.srcW, this.srcH);
      ctx.fillStyle = '#06111c';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(56,189,248,0.12)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 28) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y < h; y += 28) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      const nodes: Array<[number, number, string]> = [];
      for (let r = 1; r < rows - 1; r += 2) {
        for (let c = 1; c < cols - 1; c += 2) {
          const sx = Math.floor(((c + 0.5) / cols) * this.srcW);
          const sy = Math.floor(((r + 0.5) / rows) * this.srcH);
          const m = mag[sy * this.srcW + sx];
          if (m > 0.24 / Math.max(0.6, strength)) {
            const px = (c + 0.5) * cellW;
            const py = (r + 0.5) * cellH;
            const o = (sy * this.srcW + sx) * 4;
            nodes.push([px, py, `rgb(${tonedPixels[o]},${tonedPixels[o + 1]},${tonedPixels[o + 2]})`]);
          }
        }
      }
      ctx.strokeStyle = 'rgba(56,189,248,0.38)';
      ctx.lineWidth = 1;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < Math.min(nodes.length, i + 14); j++) {
          const d = Math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1]);
          if (d < w * 0.085) {
            ctx.beginPath();
            ctx.moveTo(nodes[i][0], nodes[i][1]);
            ctx.lineTo(nodes[j][0], nodes[j][1]);
            ctx.stroke();
          }
        }
      }
      for (const [nx, ny, col] of nodes) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(nx, ny, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (eff === 'topography') {
      // Elevation contour isolines (quantized luminance boundary edges)
      const levels = Math.max(4, Math.min(16, Math.round(9 * strength)));
      const outImg = this.workCtx.createImageData(this.srcW, this.srcH);
      const od = outImg.data;
      for (let y = 1; y < this.srcH - 1; y++) {
        for (let x = 1; x < this.srcW - 1; x++) {
          const i = y * this.srcW + x;
          const b0 = Math.floor(tonedLum[i] * levels);
          const bR = Math.floor(tonedLum[i + 1] * levels);
          const bD = Math.floor(tonedLum[i + this.srcW] * levels);
          const isLine = b0 !== bR || b0 !== bD;
          const o = i * 4;
          if (isLine) {
            od[o] = clamp255(tonedPixels[o] * 0.9 + 55);
            od[o + 1] = clamp255(tonedPixels[o + 1] * 0.9 + 65);
            od[o + 2] = clamp255(tonedPixels[o + 2] * 0.9 + 70);
          } else {
            od[o] = (tonedPixels[o] * 0.22) | 0;
            od[o + 1] = (tonedPixels[o + 1] * 0.22) | 0;
            od[o + 2] = (tonedPixels[o + 2] * 0.24) | 0;
          }
          od[o + 3] = 255;
        }
      }
      this.workCanvas.width = this.srcW;
      this.workCanvas.height = this.srcH;
      this.workCtx.putImageData(outImg, 0, 0);
      ctx.drawImage(this.workCanvas, 0, 0, w, h);
    }
  }

  private renderCompositeStyle(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    eff: string,
    p: AsciiRenderParams,
    tonedPixels: Uint8ClampedArray,
    tonedLum: Float32Array,
    strength: number,
  ): void {
    this.workCanvas.width = this.srcW;
    this.workCanvas.height = this.srcH;
    const img = this.workCtx.createImageData(this.srcW, this.srcH);
    const out = img.data;

    if (eff === 'warhol') {
      const quads: Array<[[number, number, number], [number, number, number]]> = [
        [[25, 0, 95], [250, 204, 21]],
        [[220, 38, 127], [56, 189, 248]],
        [[15, 118, 110], [251, 146, 60]],
        [[17, 24, 39], [244, 63, 94]],
      ];
      const hw = w * 0.5;
      const hh = h * 0.5;
      for (let q = 0; q < 4; q++) {
        const [darkC, lightC] = quads[q];
        for (let i = 0; i < this.srcW * this.srcH; i++) {
          const lum = clamp01(tonedLum[i]);
          const poster = lum < 0.35 ? 0 : lum < 0.65 ? 0.52 : 1.0;
          const o = i * 4;
          out[o] = darkC[0] + (lightC[0] - darkC[0]) * poster;
          out[o + 1] = darkC[1] + (lightC[1] - darkC[1]) * poster;
          out[o + 2] = darkC[2] + (lightC[2] - darkC[2]) * poster;
          out[o + 3] = 255;
        }
        this.workCtx.putImageData(img, 0, 0);
        ctx.drawImage(this.workCanvas, (q % 2) * hw, Math.floor(q / 2) * hh, hw, hh);
      }
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = Math.max(3, w * 0.008);
      ctx.beginPath();
      ctx.moveTo(hw, 0); ctx.lineTo(hw, h);
      ctx.moveTo(0, hh); ctx.lineTo(w, hh);
      ctx.stroke();
      return;
    }

    if (eff === 'droste') {
      for (let i = 0; i < out.length; i++) out[i] = tonedPixels[i];
      this.workCtx.putImageData(img, 0, 0);
      ctx.drawImage(this.workCanvas, 0, 0, w, h);
      let scale = 0.72;
      for (let k = 0; k < 5; k++) {
        const rw = w * scale;
        const rh = h * scale;
        ctx.save();
        ctx.translate(w * 0.5, h * 0.5);
        ctx.rotate((k + 1) * 0.055 * strength);
        ctx.drawImage(this.workCanvas, -rw * 0.5, -rh * 0.5, rw, rh);
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = Math.max(1.5, w * 0.003);
        ctx.strokeRect(-rw * 0.5, -rh * 0.5, rw, rh);
        ctx.restore();
        scale *= 0.68;
      }
      return;
    }

    if (eff === 'blueprint' || eff === 'neon_grid') {
      const { mag } = getBoxSobel(tonedLum, this.srcW, this.srcH);
      for (let i = 0; i < this.srcW * this.srcH; i++) {
        const o = i * 4;
        const e = Math.min(1, mag[i] * 2.2 * strength);
        if (eff === 'blueprint') {
          out[o] = clamp255(10 + e * 240);
          out[o + 1] = clamp255(54 + e * 198 + tonedLum[i] * 18);
          out[o + 2] = clamp255(126 + e * 129 + tonedLum[i] * 28);
        } else {
          out[o] = clamp255(10 + e * 242 + tonedPixels[o] * 0.25);
          out[o + 1] = clamp255(6 + e * 56 + tonedPixels[o + 1] * 0.25);
          out[o + 2] = clamp255(28 + e * 226 + tonedPixels[o + 2] * 0.4);
        }
        out[o + 3] = 255;
      }
      this.workCtx.putImageData(img, 0, 0);
      ctx.drawImage(this.workCanvas, 0, 0, w, h);
      const step = Math.max(24, Math.round(w / 18));
      ctx.strokeStyle = eff === 'blueprint' ? 'rgba(219,234,254,0.22)' : 'rgba(236,72,153,0.34)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y < h; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      return;
    }

    // dreamdust / light_wind / beacon
    for (let i = 0; i < out.length; i++) out[i] = tonedPixels[i];
    this.workCtx.putImageData(img, 0, 0);
    ctx.drawImage(this.workCanvas, 0, 0, w, h);
    if (eff === 'dreamdust') {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 65; i++) {
        const bx = hash2(i, 4.1) * w;
        const by = hash2(i, 8.3) * h;
        const rad = (0.015 + hash2(i, 1.9) * 0.055) * Math.min(w, h) * strength;
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, rad);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(255,235,190,0.45)' : 'rgba(186,230,253,0.42)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (eff === 'light_wind') {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let k = 0; k < 5; k++) {
        ctx.globalAlpha = 0.16 * strength;
        ctx.drawImage(this.workCanvas, (k + 1) * w * 0.015, -(k + 1) * h * 0.004, w, h);
      }
      ctx.restore();
    } else {
      // beacon radar ring
      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxR = Math.hypot(cx, cy);
      ctx.strokeStyle = `${ASCII_PALETTES[p.colorMode].glow}aa`;
      ctx.lineWidth = 2;
      for (let k = 1; k <= 5; k++) {
        ctx.beginPath();
        ctx.arc(cx, cy, (maxR * k) / 6, 0, Math.PI * 2);
        ctx.stroke();
      }
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxR * 0.72);
      g.addColorStop(0, `${ASCII_PALETTES[p.colorMode].glow}2e`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private renderPixelStyle(
    out: Uint8ClampedArray,
    w: number,
    h: number,
    eff: string,
    p: AsciiRenderParams,
    tonedPixels: Uint8ClampedArray,
    tonedLum: Float32Array,
    strength: number,
  ): void {
    const N = w * h;

    if (eff === 'dither') {
      const rgb = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        rgb[i * 3] = tonedPixels[i * 4];
        rgb[i * 3 + 1] = tonedPixels[i * 4 + 1];
        rgb[i * 3 + 2] = tonedPixels[i * 4 + 2];
      }
      const retro =
        p.retroPalette && p.retroPalette !== 'auto'
          ? ASCII_RETRO_PALETTES.find((rp) => rp.id === p.retroPalette)?.colors
          : null;
      const bgRgb: [number, number, number] | null =
        p.bgOverrideHex && /^#[0-9a-f]{6}$/i.test(p.bgOverrideHex.trim())
          ? [
              parseInt(p.bgOverrideHex.trim().slice(1, 3), 16),
              parseInt(p.bgOverrideHex.trim().slice(3, 5), 16),
              parseInt(p.bgOverrideHex.trim().slice(5, 7), 16),
            ]
          : null;
      const pal: Array<[number, number, number]> =
        retro && retro.length >= 2
          ? retro.map((c) => [c[0], c[1], c[2]])
          : p.colorMode === 'true_color'
            ? [
                bgRgb ?? [14, 18, 28],
                [236, 240, 246],
                [225, 29, 72],
                [245, 158, 11],
                [16, 185, 129],
                [37, 99, 235],
              ]
            : [
                bgRgb ?? [6, 8, 12],
                ASCII_PALETTES[p.colorMode].secondary,
                ASCII_PALETTES[p.colorMode].base,
                [248, 250, 252],
              ];
      const q = quantizeRgbPalette({
        rgb,
        width: w,
        height: h,
        palette: pal,
        method: p.ditherMethod,
        grainStrength: Math.min(1, 0.35 + strength * 0.45),
      });
      for (let i = 0; i < N; i++) {
        const c = pal[q[i]];
        out[i * 4] = c[0];
        out[i * 4 + 1] = c[1];
        out[i * 4 + 2] = c[2];
        out[i * 4 + 3] = 255;
      }
      return;
    }

    if (eff === 'pixel_sort') {
      // Real horizontal luminance-span sorting!
      out.set(tonedPixels);
      const lo = 0.25;
      const hi = Math.min(0.95, 0.62 + strength * 0.18);
      for (let y = 0; y < h; y++) {
        let x = 0;
        while (x < w) {
          const lum0 = tonedLum[y * w + x];
          if (lum0 < lo || lum0 > hi) { x++; continue; }
          let end = x + 1;
          while (end < w && end - x < 95 && tonedLum[y * w + end] >= lo && tonedLum[y * w + end] <= hi) end++;
          const span: Array<[number, number, number, number]> = [];
          for (let k = x; k < end; k++) {
            const o = (y * w + k) * 4;
            span.push([tonedPixels[o], tonedPixels[o + 1], tonedPixels[o + 2], tonedLum[y * w + k]]);
          }
          span.sort((a, b) => a[3] - b[3]);
          for (let k = 0; k < span.length; k++) {
            const o = (y * w + x + k) * 4;
            out[o] = span[k][0];
            out[o + 1] = span[k][1];
            out[o + 2] = span[k][2];
          }
          x = end;
        }
      }
      return;
    }

    if (eff === 'crystallize' || eff === 'shatter' || eff === 'ice_crackle') {
      const cells = eff === 'crystallize' ? Math.max(150, Math.min(340, Math.round(p.cols * 3.1))) : 68;
      const seeds: Array<[number, number, number, number, number]> = [];
      for (let i = 0; i < cells; i++) {
        const sx = Math.max(0, Math.min(w - 1, Math.floor(hash2(i * 3.1, 7.7) * w)));
        const sy = Math.max(0, Math.min(h - 1, Math.floor(hash2(i * 5.7, 2.3) * h)));
        const o = (sy * w + sx) * 4;
        seeds.push([sx, sy, tonedPixels[o], tonedPixels[o + 1], tonedPixels[o + 2]]);
      }
      // Spatial bucket grid reduces exact Voronoi lookup from O(cells) to ~O(1) per pixel
      const gCols = Math.max(4, Math.round(Math.sqrt(cells * (w / Math.max(1, h)))));
      const gRows = Math.max(4, Math.round(cells / gCols));
      const buckets: number[][] = Array.from({ length: gCols * gRows }, () => []);
      for (let k = 0; k < seeds.length; k++) {
        const bx = Math.min(gCols - 1, Math.floor((seeds[k][0] / w) * gCols));
        const by = Math.min(gRows - 1, Math.floor((seeds[k][1] / h) * gRows));
        buckets[by * gCols + bx].push(k);
      }
      for (let y = 0; y < h; y++) {
        const by = Math.min(gRows - 1, Math.floor((y / h) * gRows));
        for (let x = 0; x < w; x++) {
          const bx = Math.min(gCols - 1, Math.floor((x / w) * gCols));
          let d1 = 1e9, d2 = 1e9, b = 0;
          const searchR = 2;
          let found = 0;
          for (let oy = -searchR; oy <= searchR; oy++) {
            const cy = by + oy;
            if (cy < 0 || cy >= gRows) continue;
            for (let ox = -searchR; ox <= searchR; ox++) {
              const cx = bx + ox;
              if (cx < 0 || cx >= gCols) continue;
              const list = buckets[cy * gCols + cx];
              for (let m = 0; m < list.length; m++) {
                const k = list[m];
                const dx = x - seeds[k][0];
                const dy = y - seeds[k][1];
                const d = dx * dx + dy * dy;
                found++;
                if (d < d1) { d2 = d1; d1 = d; b = k; }
                else if (d < d2) d2 = d;
              }
            }
          }
          if (found < 2) {
            for (let k = 0; k < seeds.length; k++) {
              const dx = x - seeds[k][0];
              const dy = y - seeds[k][1];
              const d = dx * dx + dy * dy;
              if (d < d1) { d2 = d1; d1 = d; b = k; }
              else if (d < d2) d2 = d;
            }
          }
          const o = (y * w + x) * 4;
          const edge = Math.sqrt(d2) - Math.sqrt(d1);
          if (eff === 'crystallize') {
            out[o] = seeds[b][2];
            out[o + 1] = seeds[b][3];
            out[o + 2] = seeds[b][4];
          } else {
            const shift = ((b % 7) - 3) * 4 * strength;
            const [sr, sg, sb] = sampleClamped(tonedPixels, w, h, x + shift, y - shift * 0.5);
            const crack = edge < (eff === 'ice_crackle' ? 2.2 : 1.5) ? 1 : 0;
            out[o] = crack ? 235 : sr;
            out[o + 1] = crack ? 245 : sg;
            out[o + 2] = crack ? 255 : sb;
          }
          out[o + 3] = 255;
        }
      }
      return;
    }

    if (eff === 'comic' || eff === 'sketch' || eff === 'emboss' || eff === 'forensics' || eff === 'edge_glow' || eff === 'woodblock') {
      const { gx, gy, mag } = getBoxSobel(tonedLum, w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          const o = i * 4;
          const e = mag[i];
          if (eff === 'sketch') {
            const v = clamp255(246 - e * 245 * strength - (1 - tonedLum[i]) * 52 + (hash2(x, y) - 0.5) * 14);
            out[o] = v; out[o + 1] = v * 0.98; out[o + 2] = v * 0.94;
          } else if (eff === 'comic') {
            const ink = e > 0.28 / Math.max(0.6, strength) ? 0 : 1;
            const levels = 4;
            out[o] = ink * Math.round((tonedPixels[o] / 255) * levels) * (255 / levels);
            out[o + 1] = ink * Math.round((tonedPixels[o + 1] / 255) * levels) * (255 / levels);
            out[o + 2] = ink * Math.round((tonedPixels[o + 2] / 255) * levels) * (255 / levels);
          } else if (eff === 'woodblock') {
            const ink = tonedLum[i] + (e > 0.22 ? -0.45 : 0) > 0.42;
            out[o] = ink ? 242 : 24;
            out[o + 1] = ink ? 226 : 18;
            out[o + 2] = ink ? 196 : 16;
          } else if (eff === 'emboss') {
            const v = clamp255(128 + (gx[i] + gy[i]) * 185 * strength);
            out[o] = v; out[o + 1] = v; out[o + 2] = v;
          } else if (eff === 'forensics') {
            const [hr, hg, hb] = thermalRamp(clamp01(e * 2.5 * strength + tonedLum[i] * 0.28));
            out[o] = hr; out[o + 1] = hg; out[o + 2] = hb;
          } else {
            const glow = Math.min(1, e * 2.6 * strength);
            out[o] = clamp255(tonedPixels[o] * 0.25 + glow * (tonedPixels[o] * 0.8 + 40));
            out[o + 1] = clamp255(tonedPixels[o + 1] * 0.25 + glow * (tonedPixels[o + 1] * 0.8 + 165));
            out[o + 2] = clamp255(tonedPixels[o + 2] * 0.25 + glow * (tonedPixels[o + 2] * 0.9 + 255));
          }
          out[o + 3] = 255;
        }
      }
      return;
    }

    if (
      eff === 'gaussian_blur' || eff === 'motion_blur' ||
      eff === 'tilt_shift' || eff === 'radial_blur' || eff === 'oil_paint' || eff === 'watercolor'
    ) {
      const rMax = Math.max(2, Math.min(9, Math.round(4 * strength)));
      if (eff === 'gaussian_blur') {
        // Separable 2-pass box blur (O(r) instead of O(r^2))
        const tmp = new Float32Array(w * h * 3);
        const span = rMax * 2 + 1;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            let sr = 0, sg = 0, sb = 0;
            for (let kx = -rMax; kx <= rMax; kx++) {
              const ix = x + kx < 0 ? 0 : x + kx >= w ? w - 1 : x + kx;
              const io = (y * w + ix) * 4;
              sr += tonedPixels[io]; sg += tonedPixels[io + 1]; sb += tonedPixels[io + 2];
            }
            const to = (y * w + x) * 3;
            tmp[to] = sr / span; tmp[to + 1] = sg / span; tmp[to + 2] = sb / span;
          }
        }
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            let sr = 0, sg = 0, sb = 0;
            for (let ky = -rMax; ky <= rMax; ky++) {
              const iy = y + ky < 0 ? 0 : y + ky >= h ? h - 1 : y + ky;
              const to = (iy * w + x) * 3;
              sr += tmp[to]; sg += tmp[to + 1]; sb += tmp[to + 2];
            }
            const o = (y * w + x) * 4;
            out[o] = sr / span; out[o + 1] = sg / span; out[o + 2] = sb / span; out[o + 3] = 255;
          }
        }
        return;
      }
      const cx = w * 0.5;
      const cy = h * 0.5;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let sr = 0, sg = 0, sb = 0, cnt = 0;
          if (eff === 'motion_blur') {
            for (let k = -rMax; k <= rMax; k++) {
              const [pr, pg, pb] = sampleClamped(tonedPixels, w, h, x + k * 2.2, y + k * 0.4);
              sr += pr; sg += pg; sb += pb; cnt++;
            }
          } else if (eff === 'radial_blur') {
            const dx = (x - cx) * 0.025 * strength;
            const dy = (y - cy) * 0.025 * strength;
            for (let k = 0; k < 7; k++) {
              const [pr, pg, pb] = sampleClamped(tonedPixels, w, h, x - dx * k, y - dy * k);
              sr += pr; sg += pg; sb += pb; cnt++;
            }
          } else if (eff === 'tilt_shift') {
            const band = Math.abs(y / h - 0.5);
            const br = band < 0.14 ? 0 : Math.min(Math.min(rMax, 4), Math.round((band - 0.14) * 14 * strength));
            for (let ky = -br; ky <= br; ky++) {
              for (let kx = -br; kx <= br; kx++) {
                const [pr, pg, pb] = sampleClamped(tonedPixels, w, h, x + kx, y + ky);
                sr += pr; sg += pg; sb += pb; cnt++;
              }
            }
          } else {
            const step = eff === 'oil_paint' ? 2 : 1;
            for (let ky = -rMax; ky <= rMax; ky += step) {
              for (let kx = -rMax; kx <= rMax; kx += step) {
                const [pr, pg, pb] = sampleClamped(tonedPixels, w, h, x + kx, y + ky);
                sr += pr; sg += pg; sb += pb; cnt++;
              }
            }
          }
          const o = (y * w + x) * 4;
          let fr = sr / cnt, fg = sg / cnt, fb = sb / cnt;
          if (eff === 'oil_paint') {
            const lv = 10;
            fr = Math.round((fr / 255) * lv) * (255 / lv);
            fg = Math.round((fg / 255) * lv) * (255 / lv);
            fb = Math.round((fb / 255) * lv) * (255 / lv);
          } else if (eff === 'watercolor') {
            fr = clamp255(fr * 1.06 + (hash2(x, y) - 0.5) * 14);
            fg = clamp255(fg * 1.04 + (hash2(y, x) - 0.5) * 14);
            fb = clamp255(fb * 1.02 + (hash2(x + 7, y) - 0.5) * 14);
          }
          out[o] = fr; out[o + 1] = fg; out[o + 2] = fb; out[o + 3] = 255;
        }
      }
      return;
    }

    // Unified coordinate warp & chromatic / optical glass / material shader loop
    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.min(cx, cy);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sx = x;
        let sy = y;
        const dx = (x - cx) / maxR;
        const dy = (y - cy) / maxR;
        const rad = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);

        // Distortions
        if (eff === 'pinch' || eff === 'spherize' || eff === 'glass_orb') {
          if (eff !== 'glass_orb' || rad < 0.88) {
            const factor = eff === 'pinch'
              ? Math.pow(Math.max(0.01, rad), 1 + 0.55 * strength) / Math.max(0.01, rad)
              : Math.pow(Math.max(0.01, rad), 1 - 0.36 * strength) / Math.max(0.01, rad);
            sx = cx + dx * maxR * factor;
            sy = cy + dy * maxR * factor;
          }
        } else if (eff === 'twirl') {
          const twist = Math.max(0, 1 - rad / 1.15) * 2.4 * strength;
          sx = cx + Math.cos(ang + twist) * rad * maxR;
          sy = cy + Math.sin(ang + twist) * rad * maxR;
        } else if (eff === 'zigzag') {
          const wave = Math.sin(rad * 18) * 9 * strength * Math.max(0, 1 - rad * 0.6);
          sx = x + Math.cos(ang) * wave;
          sy = y + Math.sin(ang) * wave;
        } else if (eff === 'ripple' || eff === 'waves') {
          sx = x + Math.sin(y * 0.08) * 11 * strength;
          sy = y + Math.cos(x * 0.08) * (eff === 'waves' ? 9 : 4) * strength;
        } else if (eff === 'polar') {
          sx = ((ang + Math.PI) / (Math.PI * 2)) * w;
          sy = clamp01(rad / 1.35) * h;
        } else if (eff === 'shear') {
          sx = x + Math.sin((y / h) * Math.PI * 2) * 28 * strength;
        } else if (eff === 'smudge') {
          const n = Math.sin(x * 0.05) * Math.cos(y * 0.05);
          sx = x + n * 16 * strength;
          sy = y + Math.sin(y * 0.07 + n * 2) * 12 * strength;
        } else if (eff === 'kaleidoscope') {
          const seg = (Math.PI * 2) / 8;
          let ka = ((ang % seg) + seg) % seg;
          if (ka > seg * 0.5) ka = seg - ka;
          sx = cx + Math.cos(ka) * rad * maxR;
          sy = cy + Math.sin(ka) * rad * maxR;
        } else if (eff === 'fluted_glass' || eff === 'cross_reeded') {
          const ribW = Math.max(6, Math.round(14 / Math.max(0.6, strength * 0.85)));
          const fx = ((x % ribW) / ribW - 0.5) * 2;
          sx = x + fx * ribW * 0.68 * strength;
          if (eff === 'cross_reeded') {
            const fy = ((y % ribW) / ribW - 0.5) * 2;
            sy = y + fy * ribW * 0.68 * strength;
          }
        } else if (eff === 'frosted_glass') {
          sx = x + (hash2(x, y) - 0.5) * 16 * strength;
          sy = y + (hash2(y + 13, x + 5) - 0.5) * 16 * strength;
        } else if (eff === 'hammered' || eff === 'jello') {
          sx = x + Math.sin(x * 0.16) * Math.cos(y * 0.14) * 10 * strength;
          sy = y + Math.cos(x * 0.13) * Math.sin(y * 0.17) * 10 * strength;
        } else if (eff === 'hexagon_glass') {
          const hexS = Math.max(12, 22 / Math.max(0.6, strength * 0.75));
          const rowH = hexS * 0.866;
          const hr = Math.round(y / rowH);
          const xOff = (hr & 1) * hexS * 0.5;
          const cxHex = Math.round((x - xOff) / hexS) * hexS + xOff;
          const cyHex = hr * rowH;
          sx = cxHex + (x - cxHex) * 0.35 * strength;
          sy = cyHex + (y - cyHex) * 0.35 * strength;
        } else if (eff === 'diamond_glass' || eff === 'chevron_prism') {
          const pSize = 18;
          const px = ((x + (eff === 'chevron_prism' ? Math.abs((y % 36) - 18) : 0)) % pSize) / pSize - 0.5;
          const py = ((y % pSize) / pSize) - 0.5;
          sx = x + px * 16 * strength;
          sy = y + py * 14 * strength;
        } else if (eff === 'glass_pixel') {
          const bs = Math.max(6, Math.round(12 / Math.max(0.5, strength * 0.8)));
          const lx = (x % bs) / bs - 0.5;
          const ly = (y % bs) / bs - 0.5;
          sx = Math.floor(x / bs) * bs + bs * 0.5 + lx * bs * 0.45;
          sy = Math.floor(y / bs) * bs + bs * 0.5 + ly * bs * 0.45;
        } else if (eff === 'seedy_bubbles') {
          const cell = 22;
          const bx = Math.floor(x / cell) * cell + cell * 0.5;
          const by = Math.floor(y / cell) * cell + cell * 0.5;
          const bd = Math.hypot(x - bx, y - by);
          if (bd < cell * 0.36) {
            sx = x + (x - bx) * 0.7 * strength;
            sy = y + (y - by) * 0.7 * strength;
          }
        } else if (eff === 'datamosh' || eff === 'digital_distortion' || eff === 'scanline_fx') {
          const band = eff === 'scanline_fx' ? 4 : 12;
          const rowSeed = Math.floor(y / band);
          const jump = hash2(rowSeed, 7.3) > 0.72 ? (hash2(rowSeed, 1.9) - 0.5) * 48 * strength : 0;
          sx = x + jump;
        } else if (eff === 'vitrine') {
          const frame = 24;
          const ex = Math.min(x, w - 1 - x);
          const ey = Math.min(y, h - 1 - y);
          if (Math.min(ex, ey) < frame) {
            sx = x + (cx - x) * 0.08 * strength;
            sy = y + (cy - y) * 0.08 * strength;
          }
        }

        let [r, g, b] = sampleClamped(tonedPixels, w, h, sx, sy);

        // Color / Optical / Material post-treatments
        if (eff === 'rgb_split' || eff === 'anaglyph_3d' || eff === 'prism' || eff === 'aberration') {
          const off = (eff === 'aberration' ? rad * 9 : 6) * strength;
          const [rr] = sampleClamped(tonedPixels, w, h, sx + off, sy);
          const [, gg] = sampleClamped(tonedPixels, w, h, sx, sy + (eff === 'prism' ? off * 0.5 : 0));
          const [, , bb] = sampleClamped(tonedPixels, w, h, sx - off, sy);
          r = rr;
          g = eff === 'anaglyph_3d' ? bb * 0.55 + gg * 0.45 : gg;
          b = bb;
        } else if (eff === 'thermal' || eff === 'gradient_map') {
          [r, g, b] = thermalRamp(luma(r, g, b) / 255);
        } else if (eff === 'duotone') {
          const t = luma(r, g, b) / 255;
          r = 18 + t * 232;
          g = 24 + t * 140;
          b = 64 + (1 - t) * 140;
        } else if (eff === 'risograph') {
          const [ra] = sampleClamped(tonedPixels, w, h, sx - 4 * strength, sy - 2);
          const [, gb] = sampleClamped(tonedPixels, w, h, sx + 4 * strength, sy + 2);
          const noise = (hash2(x, y) - 0.5) * 28;
          r = clamp255(ra * 0.96 + 32 + noise);
          g = clamp255(gb * 0.35 + 46 + noise);
          b = clamp255(gb * 0.92 + 54 + noise);
        } else if (eff === 'cyanotype') {
          const t = luma(r, g, b) / 255;
          r = 14 + t * 212;
          g = 48 + t * 195;
          b = 118 + t * 135;
        } else if (eff === 'posterize' || eff === 'lofi') {
          const levels = eff === 'lofi' ? 5 : 4;
          r = Math.round((r / 255) * levels) * (255 / levels);
          g = Math.round((g / 255) * levels) * (255 / levels);
          b = Math.round((b / 255) * levels) * (255 / levels);
          if (eff === 'lofi') {
            const n = (hash2(x, y) - 0.5) * 24;
            r = clamp255(r + n); g = clamp255(g + n); b = clamp255(b + n);
          }
        } else if (eff === 'mezzotint') {
          const lum = luma(r, g, b) / 255;
          const ok = lum > hash2(x, y) ? 1 : 0;
          r = ok ? 245 : 18; g = ok ? 242 : 16; b = ok ? 235 : 14;
        } else if (eff === 'crumpled_print') {
          const fold = Math.abs(Math.sin((x * 0.025 + Math.cos(y * 0.03) * 1.4))) * 0.35 + 0.65;
          r = clamp255(r * fold); g = clamp255(g * fold); b = clamp255(b * fold);
        } else if (eff === 'tinted_glass') {
          r = clamp255(r * 0.72 + 24);
          g = clamp255(g * 0.96 + 38);
          b = clamp255(b * 1.15 + 54);
        } else if (eff === 'crt_screen') {
          const tri = x % 3;
          r = tri === 0 ? clamp255(r * 1.25) : r * 0.62;
          g = tri === 1 ? clamp255(g * 1.25) : g * 0.62;
          b = tri === 2 ? clamp255(b * 1.25) : b * 0.62;
        } else if (eff === 'warpbloom') {
          const bld = Math.max(0, 1 - rad * 0.65) * 0.48 * strength;
          r = clamp255(r * (1 + bld)); g = clamp255(g * (1 + bld)); b = clamp255(b * (1 + bld));
        } else if (eff === 'chrome' || eff === 'molten_metal') {
          const t = luma(r, g, b) / 255;
          const metallic = Math.abs(Math.sin(t * Math.PI * 2.5));
          r = clamp255(metallic * (eff === 'molten_metal' ? 255 : 230));
          g = clamp255(metallic * (eff === 'molten_metal' ? 175 : 236));
          b = clamp255(metallic * (eff === 'molten_metal' ? 75 : 246));
        } else if (eff === 'thin_film' || eff === 'petrol_sheen') {
          const t = luma(r, g, b) / 255 + (x + y) / (w + h) * 0.5;
          const [ir, ig, ib] = iridRamp(t * strength);
          const mixK = eff === 'petrol_sheen' ? 0.52 : 0.65;
          r = r * (1 - mixK) + ir * mixK;
          g = g * (1 - mixK) + ig * mixK;
          b = b * (1 - mixK) + ib * mixK;
        } else if (eff === 'marble') {
          const t = luma(r, g, b) / 255;
          const vein = Math.sin(x * 0.04 + y * 0.03 + t * 8 * strength) * 0.5 + 0.5;
          r = r * 0.55 + vein * 112;
          g = g * 0.55 + vein * 108;
          b = b * 0.55 + vein * 104;
        } else if (eff === 'heat_tint') {
          const t = clamp01(luma(r, g, b) / 255);
          r = clamp255(r * 0.4 + 210 * t);
          g = clamp255(g * 0.35 + 145 * Math.sin(t * Math.PI));
          b = clamp255(b * 0.4 + 245 * (1 - t));
        }

        const o = (y * w + x) * 4;
        out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = 255;
      }
    }
  }

  public renderFrame(opts: {
    canvas: HTMLCanvasElement;
    timeSec: number;
    durationSec: number;
    holdSec: number;
    params: AsciiRenderParams;
    isPreview: boolean;
  }): { lockedCount: number; totalCells: number; isReveal: boolean; progress: number } {
    const { canvas, timeSec, durationSec, holdSec, params, isPreview } = opts;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const totalCells = this.cols * this.rows;
    if (!ctx || totalCells === 0) return { lockedCount: 0, totalCells: 0, isReveal: true, progress: 1 };

    const pal = ASCII_PALETTES[params.colorMode];
    const resolvedBg =
      params.bgOverrideHex && params.bgOverrideHex !== 'auto' ? params.bgOverrideHex : pal.bg;
    ctx.fillStyle = resolvedBg;
    ctx.fillRect(0, 0, w, h);

    const direct = Boolean(params.directFrame);
    let iw: number;
    let ih: number;
    let ox: number;
    let oy: number;
    if (direct) {
      iw = w;
      ih = h;
      ox = 0;
      oy = 0;
    } else {
      // Frame matrix comfortably with space for top/bottom overlays
      const padX = w * 0.055;
      const maxW = w - padX * 2;
      const maxH = h * 0.58;
      const aspect = this.srcW / Math.max(1, this.srcH);
      let drawW = maxW;
      let drawH = drawW / Math.max(0.45, Math.min(2.2, aspect));
      if (drawH > maxH) {
        drawH = maxH;
        drawW = drawH * Math.max(0.45, Math.min(2.2, aspect));
      }
      iw = Math.round(drawW);
      ih = Math.round(drawH);
      ox = Math.round((w - iw) * 0.5);
      oy = Math.round(h * 0.46 - ih * 0.5);
    }

    this.ensureBaked(params, iw, ih);

    if (!direct) {
      // Ambient phosphor glow
      const glow = ctx.createRadialGradient(w * 0.5, oy + ih * 0.5, iw * 0.1, w * 0.5, oy + ih * 0.5, Math.max(iw, ih) * 0.78);
      glow.addColorStop(0, `${pal.glow}22`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    }

    const activeDur = Math.max(0.2, durationSec - holdSec);
    const rawP = isPreview ? 1 : clamp01(timeSec / activeDur);
    const isReveal = rawP >= 0.999;
    const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 2.2);
    const smoothBand = (edge0: number, edge1: number, x: number) => {
      const t = clamp01((x - edge0) / Math.max(1e-4, edge1 - edge0));
      return t * t * (3 - 2 * t);
    };

    // Compose reveal into fxCanvas before Post-FX stack (avoid reallocating when unchanged)
    if (this.fxCanvas.width !== iw || this.fxCanvas.height !== ih) {
      this.fxCanvas.width = iw;
      this.fxCanvas.height = ih;
    }
    const fCtx = this.fxCtx;
    fCtx.fillStyle = resolvedBg;
    fCtx.fillRect(0, 0, iw, ih);

    let lockedCount = 0;
    const mode = params.revealMode;
    const drawGlowLine = (x0: number, y0: number, x1: number, y1: number, isVertical: boolean, alpha: number) => {
      if (alpha <= 0.01) return;
      const g = isVertical
        ? fCtx.createLinearGradient(x0 - 18, 0, x0 + 18, 0)
        : fCtx.createLinearGradient(0, y0 - 18, 0, y0 + 18);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, pal.glow);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      fCtx.save();
      fCtx.globalAlpha = clamp01(alpha);
      fCtx.fillStyle = g;
      if (isVertical) fCtx.fillRect(x0 - 18, 0, 36, ih);
      else fCtx.fillRect(0, y0 - 18, iw, 36);
      fCtx.strokeStyle = pal.head;
      fCtx.lineWidth = 2;
      fCtx.beginPath();
      fCtx.moveTo(x0, y0);
      fCtx.lineTo(x1, y1);
      fCtx.stroke();
      fCtx.restore();
    };

    const drawShimmerPass = (curP: number) => {
      const revealAlpha = 1 - smoothBand(0, 0.35, curP);
      if (revealAlpha > 0.01) {
        fCtx.save();
        fCtx.fillStyle = resolvedBg;
        fCtx.globalAlpha = revealAlpha * 0.65;
        fCtx.fillRect(0, 0, iw, ih);
        fCtx.restore();
      }
      // Single continuous sweep formula across reveal & hold (zero speed/alpha jump at rawP = 0.999!)
      const sweepX = ((timeSec * 0.26) % 1.4 - 0.2) * iw;
      const sg = fCtx.createLinearGradient(sweepX - iw * 0.18, 0, sweepX + iw * 0.18, 0);
      sg.addColorStop(0, 'rgba(0,0,0,0)');
      sg.addColorStop(0.5, `${pal.glow}3e`);
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      fCtx.save();
      fCtx.globalCompositeOperation = 'screen';
      fCtx.globalAlpha = 0.72 + 0.18 * Math.sin(timeSec * 2.4);
      fCtx.fillStyle = sg;
      fCtx.fillRect(0, 0, iw, ih);
      fCtx.restore();
    };

    if (isPreview || isReveal) {
      lockedCount = totalCells;
      fCtx.drawImage(this.bakedEffectCanvas, 0, 0);
      if (!isPreview && mode === 'shimmer') {
        drawShimmerPass(rawP);
      }
    } else if (mode === 'scanline') {
      const p = clamp01(rawP / 0.96);
      const beamY = Math.round(ih * p);
      if (beamY >= 1) {
        fCtx.drawImage(this.bakedEffectCanvas, 0, 0, iw, beamY, 0, 0, iw, beamY);
      }
      const fade = 1 - smoothBand(0.88, 1, p);
      drawGlowLine(0, beamY, iw, beamY, false, fade * 0.9);
      lockedCount = Math.round(totalCells * p);
    } else if (mode === 'sweep_bt') {
      const p = clamp01(rawP / 0.96);
      const visH = Math.round(ih * p);
      const topY = ih - visH;
      if (visH >= 1) {
        fCtx.drawImage(this.bakedEffectCanvas, 0, topY, iw, visH, 0, topY, iw, visH);
      }
      const fade = 1 - smoothBand(0.88, 1, p);
      drawGlowLine(0, topY, iw, topY, false, fade * 0.9);
      lockedCount = Math.round(totalCells * p);
    } else if (mode === 'sweep_lr') {
      const p = clamp01(rawP / 0.96);
      const visW = Math.round(iw * p);
      if (visW >= 1) {
        fCtx.drawImage(this.bakedEffectCanvas, 0, 0, visW, ih, 0, 0, visW, ih);
      }
      const fade = 1 - smoothBand(0.88, 1, p);
      drawGlowLine(visW, 0, visW, ih, true, fade * 0.9);
      lockedCount = Math.round(totalCells * p);
    } else if (mode === 'sweep_rl') {
      const p = clamp01(rawP / 0.96);
      const visW = Math.round(iw * p);
      const leftX = iw - visW;
      if (visW >= 1) {
        fCtx.drawImage(this.bakedEffectCanvas, leftX, 0, visW, ih, leftX, 0, visW, ih);
      }
      const fade = 1 - smoothBand(0.88, 1, p);
      drawGlowLine(leftX, 0, leftX, ih, true, fade * 0.9);
      lockedCount = Math.round(totalCells * p);
    } else if (mode === 'radial_iris') {
      const p = clamp01(rawP / 0.96);
      const maxR = Math.hypot(iw, ih) * 0.52;
      const rIris = maxR * easeOut(p);
      if (rIris >= 1) {
        fCtx.save();
        fCtx.beginPath();
        fCtx.arc(iw * 0.5, ih * 0.5, rIris, 0, Math.PI * 2);
        fCtx.clip();
        fCtx.drawImage(this.bakedEffectCanvas, 0, 0);
        fCtx.restore();
      }
      const ringAlpha = (1 - smoothBand(0.82, 1, p)) * 0.75;
      if (ringAlpha > 0.01 && rIris >= 1) {
        fCtx.save();
        fCtx.globalAlpha = ringAlpha;
        fCtx.strokeStyle = pal.glow;
        fCtx.lineWidth = 3;
        fCtx.beginPath();
        fCtx.arc(iw * 0.5, ih * 0.5, rIris, 0, Math.PI * 2);
        fCtx.stroke();
        fCtx.restore();
      }
      lockedCount = Math.round(totalCells * Math.min(1, p * p * 1.15 + p * 0.15));
    } else if (mode === 'ripple_in') {
      const p = clamp01(rawP / 0.96);
      const maxR = Math.hypot(iw, ih) * 0.52;
      const holeR = Math.max(0, maxR * (1 - p));
      fCtx.save();
      fCtx.beginPath();
      fCtx.rect(0, 0, iw, ih);
      if (holeR >= 1) {
        fCtx.arc(iw * 0.5, ih * 0.5, holeR, 0, Math.PI * 2, true);
      }
      fCtx.clip('evenodd');
      fCtx.drawImage(this.bakedEffectCanvas, 0, 0);
      fCtx.restore();
      const ringAlpha = (1 - smoothBand(0.85, 1, p)) * 0.8;
      if (ringAlpha > 0.01 && holeR >= 1) {
        fCtx.save();
        fCtx.globalAlpha = ringAlpha;
        fCtx.strokeStyle = pal.glow;
        fCtx.lineWidth = 3;
        fCtx.beginPath();
        fCtx.arc(iw * 0.5, ih * 0.5, holeR, 0, Math.PI * 2);
        fCtx.stroke();
        fCtx.restore();
      }
      lockedCount = Math.round(totalCells * p);
    } else if (mode === 'shimmer') {
      fCtx.drawImage(this.bakedEffectCanvas, 0, 0);
      drawShimmerPass(rawP);
      lockedCount = Math.round(totalCells * Math.min(1, 0.25 + rawP * 0.75));
    } else {
      // Cell-based animated decode (rain_lock / decrypt / pixel_wave / diag_tr / spiral_lock)
      // Uses exact integer-bounded cell rects to eliminate edge clipping & grid seams across browsers.
      const cw = iw / this.cols;
      const ch = ih / this.rows;
      const frameTick = Math.floor(timeSec * 30);
      const customRaw = (params.customChars || '').trim();
      const presetCharset =
        params.charSet && params.charSet !== 'auto'
          ? ASCII_CHARSET_PRESETS.find((cs) => cs.id === params.charSet)?.chars ?? ''
          : '';
      const isClassicAscii =
        params.effect in CHARSETS ||
        params.effect === 'braille' ||
        params.effect === 'schematic';
      let rainGlyphStr: string;
      if (customRaw.length >= 2) {
        rainGlyphStr = customRaw;
      } else if (presetCharset.length >= 2) {
        const compact = presetCharset.replace(/ /g, '');
        rainGlyphStr = compact.length >= 2 ? compact : presetCharset;
      } else if (params.effect === 'binary') {
        rainGlyphStr = '01';
      } else if (params.effect === 'block') {
        rainGlyphStr = '░▒▓█';
      } else if (isClassicAscii) {
        rainGlyphStr = '01アイウエオ#%*+-=';
      } else {
        // Non-ASCII/painterly/LEGO/halftone styles use clean geometric dots instead of katakana
        rainGlyphStr = '·•▪▫◦+×';
      }
      const rainGlyphs = Array.from(rainGlyphStr);
      const headCol = pal.head;
      const midCol = `${pal.glow}bb`;
      const lowCol = `${pal.glow}55`;
      const faintCol = `${pal.glow}38`;
      const trailWindow = mode === 'rain_lock' ? 0.14 : 0.065;
      const lockFlashWindow = 0.045;
      let lastFillStyle = '';
      fCtx.font = `700 ${Math.max(7, ch * 0.9).toFixed(1)}px "JetBrains Mono", ui-monospace, monospace`;
      fCtx.textAlign = 'center';
      fCtx.textBaseline = 'middle';

      for (let r = 0; r < this.rows; r++) {
        const y0 = Math.round(r * ch);
        const y1 = Math.round((r + 1) * ch);
        const chPx = y1 - y0;
        if (chPx <= 0) continue;
        const rowNorm = r / Math.max(1, this.rows - 1);
        const rowCenterY = y0 + chPx * 0.5;
        let runStartX = -1;
        let runEndX = -1;

        const flushLockedRun = () => {
          if (runStartX >= 0 && runEndX > runStartX) {
            const rw = runEndX - runStartX;
            fCtx.drawImage(this.bakedEffectCanvas, runStartX, y0, rw, chPx, runStartX, y0, rw, chPx);
          }
          runStartX = -1;
          runEndX = -1;
        };

        for (let c = 0; c < this.cols; c++) {
          const x0 = Math.round(c * cw);
          const x1 = Math.round((c + 1) * cw);
          const cwPx = x1 - x0;
          if (cwPx <= 0) continue;
          const i = r * this.cols + c;
          const colNorm = c / Math.max(1, this.cols - 1);

          let threshold = 0;
          let isTrail = false;
          let headDist = 1;
          if (mode === 'decrypt') {
            threshold = this.cellRand[i] * 0.945;
            headDist = threshold - rawP;
            isTrail = headDist > 0 && headDist < 0.06;
          } else if (mode === 'pixel_wave') {
            threshold = colNorm * 0.48 + rowNorm * 0.38 + this.cellRand[i] * 0.085;
            headDist = threshold - rawP;
            isTrail = headDist > 0 && headDist < 0.065;
          } else if (mode === 'diag_tr') {
            threshold = colNorm * 0.48 + (1 - rowNorm) * 0.38 + this.cellRand[i] * 0.085;
            headDist = threshold - rawP;
            isTrail = headDist > 0 && headDist < 0.065;
          } else if (mode === 'spiral_lock') {
            const dx = colNorm - 0.5;
            const dy = rowNorm - 0.5;
            const dist = Math.min(1, Math.hypot(dx, dy) / 0.72);
            const rawAng = Math.atan2(dy, dx);
            // Smooth 2π-periodic spiral modulation eliminates the atan2/-π wrap seam!
            const spiralWave = 0.5 + 0.5 * Math.sin(rawAng - dist * Math.PI * 5.0);
            threshold = clamp01(dist * 0.80 + spiralWave * 0.145);
            headDist = threshold - rawP;
            isTrail = headDist > 0 && headDist < 0.06;
          } else {
            // rain_lock: colDelay in [0, 0.28], row sweeps across 0.665 -> locks cleanly by 0.945 (flash ends ~0.990!)
            threshold = this.colDelay[c] + rowNorm * 0.665;
            headDist = threshold - rawP;
            isTrail = headDist > 0 && headDist < 0.14;
          }

          if (rawP >= threshold) {
            lockedCount++;
            const lockAge = rawP - threshold;
            if (lockAge < lockFlashWindow) {
              // Smooth phosphor lock-in flash/fade settles freshly revealed cells cleanly
              flushLockedRun();
              fCtx.drawImage(this.bakedEffectCanvas, x0, y0, cwPx, chPx, x0, y0, cwPx, chPx);
              const flash = 1 - lockAge / lockFlashWindow;
              fCtx.save();
              fCtx.globalCompositeOperation = 'screen';
              fCtx.globalAlpha = flash * flash * 0.55;
              fCtx.fillStyle = headCol;
              fCtx.fillRect(x0, y0, cwPx, chPx);
              fCtx.restore();
              lastFillStyle = '';
              continue;
            }
            if (runStartX < 0) runStartX = x0;
            runEndX = x1;
            continue;
          }
          flushLockedRun();
          if (isTrail) {
            const glowFrac = 1 - headDist / trailWindow;
            const gch = rainGlyphs[(c * 19 + r * 29 + frameTick * 3) % rainGlyphs.length];
            const nextFill = glowFrac > 0.7 ? headCol : glowFrac > 0.35 ? midCol : lowCol;
            if (nextFill !== lastFillStyle) {
              fCtx.fillStyle = nextFill;
              lastFillStyle = nextFill;
            }
            fCtx.fillText(gch, x0 + cwPx * 0.5, rowCenterY);
          } else if ((c * 13 + r * 7 + frameTick) % 11 === 0) {
            const gch = rainGlyphs[(c * 17 + r * 23 + frameTick * 2) % rainGlyphs.length];
            if (faintCol !== lastFillStyle) {
              fCtx.fillStyle = faintCol;
              lastFillStyle = faintCol;
            }
            fCtx.fillText(gch, x0 + cwPx * 0.5, rowCenterY);
          }
        }
        flushLockedRun();
      }
    }

    // Apply stackable Post-FX pipeline!
    ctx.save();
    if (params.fxCurvature) {
      ctx.beginPath();
      ctx.roundRect(ox, oy, iw, ih, Math.min(iw, ih) * 0.08);
      ctx.clip();
    }

    // 1. Glitch tear bands (write directly into a scratch copy when RGB split follows so tears persist!)
    const needsGlitch = params.fxGlitch > 0.02;
    const needsRgbSplit = params.fxRgbSplit > 0.5;
    if (needsGlitch || needsRgbSplit) {
      if (!this.rgbCanvas) {
        this.rgbCanvas = document.createElement('canvas');
        this.rgbCtx = this.rgbCanvas.getContext('2d', { willReadFrequently: true });
      }
      if (this.rgbCanvas.width !== iw || this.rgbCanvas.height !== ih) {
        this.rgbCanvas.width = iw;
        this.rgbCanvas.height = ih;
      }
    }

    if (needsGlitch && needsRgbSplit && this.rgbCtx && this.rgbCanvas) {
      // Composite glitch tears into rgbCanvas, then apply horizontal R/B aberration on top of it
      this.rgbCtx.clearRect(0, 0, iw, ih);
      this.rgbCtx.drawImage(this.fxCanvas, 0, 0);
      const tick = Math.floor(timeSec * 12);
      const slices = Math.ceil(params.fxGlitch * 10);
      for (let s = 0; s < slices; s++) {
        if (hash2(tick, s * 3.1) > 0.62) {
          const sy = Math.floor(hash2(s, tick * 1.7) * ih);
          const sh = Math.max(4, Math.floor(hash2(s + 9, tick) * ih * 0.07));
          const shift = (hash2(tick + 5, s) - 0.5) * 44 * params.fxGlitch;
          this.rgbCtx.drawImage(this.fxCanvas, 0, sy, iw, sh, shift, sy, iw, sh);
        }
      }
      const off = Math.max(1, Math.min(24, Math.round(params.fxRgbSplit)));
      const srcImg = this.rgbCtx.getImageData(0, 0, iw, ih);
      const sData = srcImg.data;
      if (!this.rgbDstImg || this.rgbDstImg.width !== iw || this.rgbDstImg.height !== ih) {
        this.rgbDstImg = this.rgbCtx.createImageData(iw, ih);
      }
      const dstImg = this.rgbDstImg;
      const dData = dstImg.data;
      for (let y = 0; y < ih; y++) {
        const rowBase = y * iw;
        for (let x = 0; x < iw; x++) {
          const idx = (rowBase + x) * 4;
          const rx = Math.min(iw - 1, x + off);
          const bx = Math.max(0, x - off);
          dData[idx] = sData[(rowBase + rx) * 4];
          dData[idx + 1] = sData[idx + 1];
          dData[idx + 2] = sData[(rowBase + bx) * 4 + 2];
          dData[idx + 3] = sData[idx + 3];
        }
      }
      this.rgbCtx.putImageData(dstImg, 0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(ox, oy, iw, ih);
      ctx.clip();
      ctx.drawImage(this.rgbCanvas, ox, oy);
      ctx.restore();
    } else if (needsGlitch) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(ox, oy, iw, ih);
      ctx.clip();
      ctx.drawImage(this.fxCanvas, ox, oy);
      const tick = Math.floor(timeSec * 12);
      const slices = Math.ceil(params.fxGlitch * 10);
      for (let s = 0; s < slices; s++) {
        if (hash2(tick, s * 3.1) > 0.62) {
          const sy = Math.floor(hash2(s, tick * 1.7) * ih);
          const sh = Math.max(4, Math.floor(hash2(s + 9, tick) * ih * 0.07));
          const shift = (hash2(tick + 5, s) - 0.5) * 44 * params.fxGlitch;
          ctx.drawImage(this.fxCanvas, 0, sy, iw, sh, ox + shift, oy + sy, iw, sh);
        }
      }
      ctx.restore();
    } else if (needsRgbSplit && this.rgbCtx && this.rgbCanvas) {
      const off = Math.max(1, Math.min(24, Math.round(params.fxRgbSplit)));
      const srcImg = fCtx.getImageData(0, 0, iw, ih);
      const sData = srcImg.data;
      if (!this.rgbDstImg || this.rgbDstImg.width !== iw || this.rgbDstImg.height !== ih) {
        this.rgbDstImg = this.rgbCtx.createImageData(iw, ih);
      }
      const dstImg = this.rgbDstImg;
      const dData = dstImg.data;
      for (let y = 0; y < ih; y++) {
        const rowBase = y * iw;
        for (let x = 0; x < iw; x++) {
          const idx = (rowBase + x) * 4;
          const rx = Math.min(iw - 1, x + off);
          const bx = Math.max(0, x - off);
          dData[idx] = sData[(rowBase + rx) * 4];
          dData[idx + 1] = sData[idx + 1];
          dData[idx + 2] = sData[(rowBase + bx) * 4 + 2];
          dData[idx + 3] = sData[idx + 3];
        }
      }
      this.rgbCtx.putImageData(dstImg, 0, 0);
      ctx.drawImage(this.rgbCanvas, ox, oy);
    } else {
      ctx.drawImage(this.fxCanvas, ox, oy);
    }

    // 3. Additive Bloom glow
    if (params.fxBloom > 0.02) {
      const bw = Math.max(64, Math.round(iw / 6));
      const bh = Math.max(64, Math.round(ih / 6));
      if (this.bloomCanvas.width !== bw || this.bloomCanvas.height !== bh) {
        this.bloomCanvas.width = bw;
        this.bloomCanvas.height = bh;
      }
      this.bloomCtx.clearRect(0, 0, bw, bh);
      this.bloomCtx.drawImage(this.fxCanvas, 0, 0, bw, bh);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = params.fxBloom * 0.62;
      ctx.drawImage(this.bloomCanvas, ox, oy, iw, ih);
      ctx.restore();
    }

    // 4. Scanlines CRT
    if (params.fxScanlines > 0.02) {
      ctx.fillStyle = `rgba(0,0,0,${(params.fxScanlines * 0.42).toFixed(2)})`;
      for (let sy = oy; sy < oy + ih; sy += 4) {
        ctx.fillRect(ox, sy, iw, 1.6);
      }
    }

    // 5. Film Grain
    if (params.fxGrain > 0.02) {
      const tick = Math.floor(timeSec * 24);
      const count = Math.round(params.fxGrain * 1800);
      ctx.fillStyle = `rgba(255,255,255,${(params.fxGrain * 0.22).toFixed(2)})`;
      for (let i = 0; i < count; i++) {
        const gx = ox + hash2(i, tick * 1.13) * iw;
        const gy = oy + hash2(tick * 2.17, i) * ih;
        ctx.fillRect(gx, gy, 2, 2);
      }
    }

    // 6. Optical Vignette
    if (params.fxVignette > 0.02) {
      const vg = ctx.createRadialGradient(
        ox + iw * 0.5, oy + ih * 0.5, Math.min(iw, ih) * 0.28,
        ox + iw * 0.5, oy + ih * 0.5, Math.max(iw, ih) * 0.72,
      );
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, `rgba(0,0,0,${(params.fxVignette * 0.78).toFixed(2)})`);
      ctx.fillStyle = vg;
      ctx.fillRect(ox, oy, iw, ih);
    }

    ctx.restore();

    // Crisp outer CRT bezel frame (skip in edge-to-edge direct image mode unless curved)
    if (!direct || params.fxCurvature) {
      ctx.strokeStyle = `${pal.glow}45`;
      ctx.lineWidth = params.fxCurvature ? 3 : 1.5;
      ctx.beginPath();
      if (params.fxCurvature) {
        ctx.roundRect(ox + (direct ? 1 : -2), oy + (direct ? 1 : -2), iw + (direct ? -2 : 4), ih + (direct ? -2 : 4), Math.min(iw, ih) * 0.08);
      } else {
        ctx.rect(ox - 4, oy - 4, iw + 8, ih + 8);
      }
      ctx.stroke();
    }

    return { lockedCount, totalCells, isReveal, progress: rawP };
  }

  public dispose(): void {
    this.srcCanvas.width = 0;
    this.srcCanvas.height = 0;
    this.workCanvas.width = 0;
    this.workCanvas.height = 0;
    this.bakedEffectCanvas.width = 0;
    this.bakedEffectCanvas.height = 0;
    this.fxCanvas.width = 0;
    this.fxCanvas.height = 0;
    this.bloomCanvas.width = 0;
    this.bloomCanvas.height = 0;
    if (this.rgbCanvas) {
      this.rgbCanvas.width = 0;
      this.rgbCanvas.height = 0;
      this.rgbCanvas = null;
      this.rgbCtx = null;
    }
    this.rgbDstImg = null;
    this.cellLum = new Float32Array(0);
    this.bakedRgb = new Uint8Array(0);
    this.bakedKey = '';
    this.gridKey = '';
  }
}
