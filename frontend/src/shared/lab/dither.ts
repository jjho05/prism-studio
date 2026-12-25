/**
 * Quantization & dithering algorithms adapted from Roman-/mosaic (bestsiteever.net/mosaic/js/ditheralgs.js)
 * originally based on ditherjs. Supports both arbitrary RGB palettes (RubikMosaic) and scalar tonal ramps (DiceMosaic).
 */

import { wasmQuantizeRgbPalette, wasmQuantizeScalarRamp } from '../wasm/prismCore';

export type DitherMethod =
  | 'error_diffusion'
  | 'atkinson'
  | 'stucki'
  | 'burkes'
  | 'sierra_lite'
  | 'ordered'
  | 'bayer_2'
  | 'bayer_8'
  | 'white_noise'
  | 'closest'
  | 'gradient';

export const DITHER_METHOD_OPTIONS: ReadonlyArray<{ value: DitherMethod; label: string }> = [
  { value: 'error_diffusion', label: 'Floyd–Steinberg (Error Diffusion)' },
  { value: 'atkinson', label: 'Atkinson (Puntada suave)' },
  { value: 'stucki', label: 'Stucki (Difusión amplia /42)' },
  { value: 'burkes', label: 'Burkes (Rápido /32)' },
  { value: 'sierra_lite', label: 'Sierra Lite (Ligero /4)' },
  { value: 'bayer_2', label: 'Ordered (Bayer 2×2)' },
  { value: 'ordered', label: 'Ordered (Bayer 4×4)' },
  { value: 'bayer_8', label: 'Ordered (Bayer 8×8)' },
  { value: 'white_noise', label: 'Ruido blanco estocástico' },
  { value: 'closest', label: 'Color más cercano (sin tramado)' },
  { value: 'gradient', label: 'Gradiente tonal (rostros)' },
];

/** Recursive Bayer threshold matrix generator (n = 2, 4, 8, 16) */
function makeBayer(n: number): number[][] {
  if (n === 2) return [[0, 2], [3, 1]];
  const prev = makeBayer(n >> 1);
  const h = n >> 1;
  const out: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < h; x++) {
      const v = prev[y][x] * 4;
      out[y][x] = v;
      out[y][x + h] = v + 2;
      out[y + h][x] = v + 3;
      out[y + h][x + h] = v + 1;
    }
  }
  return out;
}

const BAYER_2X2 = makeBayer(2);
const BAYER_8X8 = makeBayer(8);

/** Exact 4×4 Bayer threshold matrix from bestsiteever.net/mosaic/js/ditheralgs.js */
export const BAYER_4X4: ReadonlyArray<ReadonlyArray<number>> = [
  [1, 9, 3, 11],
  [13, 5, 15, 7],
  [4, 12, 2, 10],
  [16, 8, 14, 6],
];

/** Perceptual redmean color distance for accurate skin tones and dark shadows. */
export function pickClosestRgbIndex(
  r: number,
  g: number,
  b: number,
  palette: ReadonlyArray<[number, number, number]>,
): number {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < palette.length; i++) {
    const [pr, pg, pb] = palette[i];
    const rMean = (r + pr) * 0.5;
    const dr = r - pr;
    const dg = g - pg;
    const db = b - pb;
    const d = (2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

/**
 * Quantizes an RGB buffer into palette indices using Roman's exact 5 methods.
 * @param rgb Float32Array length width*height*3 in [0..255]
 * @param palette Array of [r,g,b] colors in [0..255]
 * @param grainStrength 0..1 (maps cleanly onto Roman's ratioDenom / ordered ratio)
 */
export function quantizeRgbPalette(opts: {
  rgb: Float32Array;
  width: number;
  height: number;
  palette: ReadonlyArray<[number, number, number]>;
  method: DitherMethod;
  grainStrength?: number;
}): Uint8Array {
  const { rgb, width, height, palette, method } = opts;
  const grain = Math.max(0.05, Math.min(1.0, opts.grainStrength ?? 0.55));
  const N = width * height;
  const out = new Uint8Array(N);

  if (
    method === 'closest' ||
    method === 'ordered' ||
    method === 'error_diffusion' ||
    method === 'atkinson'
  ) {
    const methodCode =
      method === 'closest' ? 0 : method === 'ordered' ? 1 : method === 'error_diffusion' ? 2 : 3;
    const wasmOut = wasmQuantizeRgbPalette({
      rgb,
      width,
      height,
      palette,
      methodCode,
      grainStrength: grain,
    });
    if (wasmOut) return wasmOut;
  }

  if (method === 'bayer_2' || method === 'bayer_8' || method === 'white_noise') {
    const mat = method === 'bayer_2' ? BAYER_2X2 : BAYER_8X8;
    const sz = method === 'bayer_2' ? 2 : 8;
    const denom = sz * sz;
    const amp = 22 + grain * 66;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const o = i * 3;
        let t = 0;
        if (method === 'white_noise') {
          let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) >>> 0;
          h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
          t = ((h ^ (h >>> 16)) >>> 0) / 4294967296 - 0.5;
        } else {
          t = (mat[y % sz][x % sz] + 0.5) / denom - 0.5;
        }
        const bias = t * amp;
        out[i] = pickClosestRgbIndex(
          Math.max(0, Math.min(255, rgb[o] + bias)),
          Math.max(0, Math.min(255, rgb[o + 1] + bias)),
          Math.max(0, Math.min(255, rgb[o + 2] + bias)),
          palette,
        );
      }
    }
    return out;
  }

  if (method === 'gradient') {
    // Sort palette indices darker-to-brighter and map grayscale tone directly across equal/balanced bands
    const sortedIndices = palette
      .map((c, idx) => ({ idx, lum: 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] }))
      .sort((a, b) => a.lum - b.lum)
      .map((item) => item.idx);

    const lumVals = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      lumVals[i] = (rgb[i * 3] + rgb[i * 3 + 1] + rgb[i * 3 + 2]) / 3;
    }
    const sample = Array.from(lumVals).sort((a, b) => a - b);
    const pLo = sample[Math.floor(N * 0.04)] ?? 0;
    const pHi = sample[Math.floor(N * 0.96)] ?? 255;
    const span = Math.max(12, pHi - pLo);
    const k = sortedIndices.length;
    for (let i = 0; i < N; i++) {
      const t = Math.max(0, Math.min(0.9999, (lumVals[i] - pLo) / span));
      out[i] = sortedIndices[Math.floor(t * k)];
    }
    return out;
  }

  if (method === 'closest') {
    for (let i = 0; i < N; i++) {
      const o = i * 3;
      out[i] = pickClosestRgbIndex(rgb[o], rgb[o + 1], rgb[o + 2], palette);
    }
    return out;
  }

  if (method === 'ordered') {
    // Roman's exact Bayer 4x4 ordered dither: ratio typically 0..5 (scaled around grain)
    const ratio = 1.4 + grain * 4.2;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const o = i * 3;
        const bias = (BAYER_4X4[x & 3][y & 3] - 8.5) * ratio;
        out[i] = pickClosestRgbIndex(
          Math.max(0, Math.min(255, rgb[o] + bias)),
          Math.max(0, Math.min(255, rgb[o + 1] + bias)),
          Math.max(0, Math.min(255, rgb[o + 2] + bias)),
          palette,
        );
      }
    }
    return out;
  }

  const work = new Float32Array(rgb);
  const ratio = method === 'atkinson' ? 0.08 + grain * 0.075 : 0.024 + grain * 0.036; // ~1/8 Atkinson, ~1/16 FS

  const addErr = (nx: number, ny: number, er: number, eg: number, eb: number, weight: number) => {
    if (nx < 0 || nx >= width || ny < 0 || ny >= height) return;
    const o = (ny * width + nx) * 3;
    work[o] += er * weight;
    work[o + 1] += eg * weight;
    work[o + 2] += eb * weight;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const o = i * 3;
      const r = Math.max(0, Math.min(255, work[o]));
      const g = Math.max(0, Math.min(255, work[o + 1]));
      const b = Math.max(0, Math.min(255, work[o + 2]));
      const best = pickClosestRgbIndex(r, g, b, palette);
      out[i] = best;

      const er = r - palette[best][0];
      const eg = g - palette[best][1];
      const eb = b - palette[best][2];

      if (method === 'atkinson') {
        addErr(x + 1, y, er, eg, eb, ratio);
        addErr(x + 2, y, er, eg, eb, ratio);
        addErr(x - 1, y + 1, er, eg, eb, ratio);
        addErr(x, y + 1, er, eg, eb, ratio);
        addErr(x + 1, y + 1, er, eg, eb, ratio);
        addErr(x, y + 2, er, eg, eb, ratio);
      } else if (method === 'stucki') {
        const s = (0.45 + grain * 0.55) / 42;
        addErr(x + 1, y, er, eg, eb, s * 8); addErr(x + 2, y, er, eg, eb, s * 4);
        addErr(x - 2, y + 1, er, eg, eb, s * 2); addErr(x - 1, y + 1, er, eg, eb, s * 4);
        addErr(x, y + 1, er, eg, eb, s * 8); addErr(x + 1, y + 1, er, eg, eb, s * 4); addErr(x + 2, y + 1, er, eg, eb, s * 2);
        addErr(x - 2, y + 2, er, eg, eb, s * 1); addErr(x - 1, y + 2, er, eg, eb, s * 2);
        addErr(x, y + 2, er, eg, eb, s * 4); addErr(x + 1, y + 2, er, eg, eb, s * 2); addErr(x + 2, y + 2, er, eg, eb, s * 1);
      } else if (method === 'burkes') {
        const s = (0.45 + grain * 0.55) / 32;
        addErr(x + 1, y, er, eg, eb, s * 8); addErr(x + 2, y, er, eg, eb, s * 4);
        addErr(x - 2, y + 1, er, eg, eb, s * 2); addErr(x - 1, y + 1, er, eg, eb, s * 4);
        addErr(x, y + 1, er, eg, eb, s * 8); addErr(x + 1, y + 1, er, eg, eb, s * 4); addErr(x + 2, y + 1, er, eg, eb, s * 2);
      } else if (method === 'sierra_lite') {
        const s = (0.45 + grain * 0.55) / 4;
        addErr(x + 1, y, er, eg, eb, s * 2);
        addErr(x - 1, y + 1, er, eg, eb, s);
        addErr(x, y + 1, er, eg, eb, s);
      } else {
        addErr(x + 1, y, er, eg, eb, ratio * 7);
        addErr(x - 1, y + 1, er, eg, eb, ratio * 3);
        addErr(x, y + 1, er, eg, eb, ratio * 5);
        addErr(x + 1, y + 1, er, eg, eb, ratio * 1);
      }
    }
  }
  return out;
}

/**
 * Quantizes a scalar tonal field (0..maxLevel, e.g. 0..5 for dice faces 1..6) using Roman's dithering algorithms.
 */
export function quantizeScalarLevels(opts: {
  values: Float32Array;
  width: number;
  height: number;
  maxLevel: number;
  method: DitherMethod;
}): Uint8Array {
  const { width, height, maxLevel, method } = opts;
  const N = width * height;
  const out = new Uint8Array(N);

  if (method === 'closest' || method === 'gradient') {
    for (let i = 0; i < N; i++) {
      out[i] = Math.max(0, Math.min(maxLevel, Math.round(opts.values[i])));
    }
    return out;
  }

  if (method === 'ordered') {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const bayer = (BAYER_4X4[x & 3][y & 3] / 17 - 0.5) * 0.92;
        out[i] = Math.max(0, Math.min(maxLevel, Math.round(opts.values[i] + bayer)));
      }
    }
    return out;
  }

  const work = new Float32Array(opts.values);
  const spread = (nx: number, ny: number, w: number, err: number) => {
    if (nx < 0 || nx >= width || ny < 0 || ny >= height) return;
    work[ny * width + nx] += err * w;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const oldV = work[i];
      const q = Math.max(0, Math.min(maxLevel, Math.round(oldV)));
      out[i] = q;
      const err = oldV - q;

      if (method === 'atkinson') {
        spread(x + 1, y, 1 / 8, err);
        spread(x + 2, y, 1 / 8, err);
        spread(x - 1, y + 1, 1 / 8, err);
        spread(x, y + 1, 1 / 8, err);
        spread(x + 1, y + 1, 1 / 8, err);
        spread(x, y + 2, 1 / 8, err);
      } else {
        spread(x + 1, y, 7 / 16, err);
        spread(x - 1, y + 1, 3 / 16, err);
        spread(x, y + 1, 5 / 16, err);
        spread(x + 1, y + 1, 1 / 16, err);
      }
    }
  }
  return out;
}

/**
 * Quantizes a scalar tonal field onto an arbitrary sorted array of physical luminance levels
 * (e.g. non-uniform real linear reflectances for 6-level monochrome or 12-level dual B&W dice).
 * Eliminates tone shift and residual runaway by diffusing true physical quantization error.
 */
export function quantizeScalarRamp(opts: {
  values: Float32Array;
  width: number;
  height: number;
  levels: ReadonlyArray<number>;
  method: DitherMethod;
}): Uint8Array {
  const { width, height, levels, method } = opts;
  const N = width * height;
  const out = new Uint8Array(N);
  const k = levels.length;
  if (k === 0) return out;

  if (
    method === 'closest' ||
    method === 'ordered' ||
    method === 'error_diffusion' ||
    method === 'atkinson'
  ) {
    const methodCode =
      method === 'closest' ? 0 : method === 'ordered' ? 1 : method === 'error_diffusion' ? 2 : 3;
    const wasmOut = wasmQuantizeScalarRamp({
      values: opts.values,
      width,
      height,
      levels,
      methodCode,
    });
    if (wasmOut) return wasmOut;
  }

  const pickNearest = (v: number): number => {
    let best = 0;
    let bestDist = Math.abs(v - levels[0]);
    for (let j = 1; j < k; j++) {
      const d = Math.abs(v - levels[j]);
      if (d < bestDist) {
        bestDist = d;
        best = j;
      }
    }
    return best;
  };

  if (method === 'gradient') {
    const sample = Array.from(opts.values).sort((a, b) => a - b);
    const pLo = sample[Math.floor(N * 0.03)] ?? levels[0];
    const pHi = sample[Math.floor(N * 0.97)] ?? levels[k - 1];
    const span = Math.max(0.05, pHi - pLo);
    for (let i = 0; i < N; i++) {
      const t = Math.max(0, Math.min(0.9999, (opts.values[i] - pLo) / span));
      out[i] = Math.floor(t * k);
    }
    return out;
  }

  if (method === 'closest') {
    for (let i = 0; i < N; i++) {
      out[i] = pickNearest(opts.values[i]);
    }
    return out;
  }

  if (method === 'ordered' || method === 'bayer_2' || method === 'bayer_8') {
    let avgGap = 0;
    for (let j = 1; j < k; j++) avgGap += Math.abs(levels[j] - levels[j - 1]);
    avgGap = k > 1 ? avgGap / (k - 1) : 0.1;
    const spreadAmp = avgGap * 1.15;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const thresh =
          method === 'bayer_2'
            ? BAYER_2X2[x & 1][y & 1] / 5
            : method === 'bayer_8'
              ? BAYER_8X8[x & 7][y & 7] / 65
              : BAYER_4X4[x & 3][y & 3] / 17;
        out[i] = pickNearest(opts.values[i] + (thresh - 0.5) * spreadAmp);
      }
    }
    return out;
  }

  if (method === 'white_noise') {
    let avgGap = 0;
    for (let j = 1; j < k; j++) avgGap += Math.abs(levels[j] - levels[j - 1]);
    avgGap = k > 1 ? avgGap / (k - 1) : 0.1;
    const spreadAmp = avgGap * 1.15;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const rand = n - Math.floor(n);
        out[i] = pickNearest(opts.values[i] + (rand - 0.5) * spreadAmp);
      }
    }
    return out;
  }

  const work = new Float32Array(opts.values);
  const lo = Math.min(levels[0], levels[k - 1]);
  const hi = Math.max(levels[0], levels[k - 1]);
  const spread = (nx: number, ny: number, w: number, err: number) => {
    if (nx < 0 || nx >= width || ny < 0 || ny >= height) return;
    const idx = ny * width + nx;
    work[idx] = Math.max(lo - 0.18, Math.min(hi + 0.18, work[idx] + err * w));
  };

  // Serpentine error diffusion (alternates L->R / R->L per row) eliminates
  // vertical worm/stripe artifacts across flat skies, walls, and wood textures.
  for (let y = 0; y < height; y++) {
    const rev = (y & 1) === 1;
    const xStart = rev ? width - 1 : 0;
    const xEnd = rev ? -1 : width;
    const dir = rev ? -1 : 1;

    for (let x = xStart; x !== xEnd; x += dir) {
      const i = y * width + x;
      const oldV = Math.max(lo, Math.min(hi, work[i]));
      const best = pickNearest(oldV);
      out[i] = best;
      const err = oldV - levels[best];

      if (method === 'atkinson') {
        spread(x + dir, y, 1 / 8, err);
        spread(x + dir * 2, y, 1 / 8, err);
        spread(x - dir, y + 1, 1 / 8, err);
        spread(x, y + 1, 1 / 8, err);
        spread(x + dir, y + 1, 1 / 8, err);
        spread(x, y + 2, 1 / 8, err);
      } else if (method === 'stucki') {
        spread(x + dir, y, 8 / 42, err);
        spread(x + dir * 2, y, 4 / 42, err);
        spread(x - dir * 2, y + 1, 2 / 42, err);
        spread(x - dir, y + 1, 4 / 42, err);
        spread(x, y + 1, 8 / 42, err);
        spread(x + dir, y + 1, 4 / 42, err);
        spread(x + dir * 2, y + 1, 2 / 42, err);
        spread(x - dir * 2, y + 2, 1 / 42, err);
        spread(x - dir, y + 2, 2 / 42, err);
        spread(x, y + 2, 4 / 42, err);
        spread(x + dir, y + 2, 2 / 42, err);
        spread(x + dir * 2, y + 2, 1 / 42, err);
      } else if (method === 'burkes') {
        spread(x + dir, y, 8 / 32, err);
        spread(x + dir * 2, y, 4 / 32, err);
        spread(x - dir * 2, y + 1, 2 / 32, err);
        spread(x - dir, y + 1, 4 / 32, err);
        spread(x, y + 1, 8 / 32, err);
        spread(x + dir, y + 1, 4 / 32, err);
        spread(x + dir * 2, y + 1, 2 / 32, err);
      } else if (method === 'sierra_lite') {
        spread(x + dir, y, 2 / 4, err);
        spread(x - dir, y + 1, 1 / 4, err);
        spread(x, y + 1, 1 / 4, err);
      } else {
        spread(x + dir, y, 7 / 16, err);
        spread(x - dir, y + 1, 3 / 16, err);
        spread(x, y + 1, 5 / 16, err);
        spread(x + dir, y + 1, 1 / 16, err);
      }
    }
  }
  return out;
}
