import {
  wasmBoxBlurSeparable,
  wasmPaintGradientField,
  wasmRubikKmeans,
} from '../../shared/wasm/prismCore';

export type PencilMedium =
  | 'graphite_cream'
  | 'graphite_white'
  | 'charcoal_kraft'
  | 'sanguine'
  | 'blueprint_white'
  | 'night_chalk'
  | 'color_pencil';

export type PencilTechnique = 'sketch_natural' | 'crosshatch' | 'flow_contour' | 'scribble' | 'stipple';

/**
 * 0 = HB construction contour
 * 1 = 2B light hatch
 * 2 = 4B mid cross-hatch
 * 3 = 6B deep core shadow
 * 4 = 6B dark focal contour reinforcement
 * 5 = White chalk / kneaded eraser highlight
 * 6 = Loose 2H ghost sketch under-line
 */
export type StrokeKind = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface SketchStroke {
  kind: StrokeKind;
  /** Interleaved normalized coordinates [x0, y0, x1, y1, ...] in [0, 1] */
  pts: Float32Array;
  /** Relative pressure/width multiplier */
  weight: number;
  /** Base graphite/chalk opacity */
  alpha: number;
  /** Optional sampled source pigment (0..255) for color_pencil mode */
  r: number;
  g: number;
  b: number;
  /** Index into SketchPlan.paletteRgb / paletteHex (0..k-1) */
  paletteIdx: number;
}

export interface MediumPalette {
  id: PencilMedium;
  paperHex: string;
  deskHex: string;
  /** Primary graphite/chalk pigment RGB */
  leadRgb: [number, number, number];
  /** Secondary warmer/darker shade RGB for deep 6B / accents */
  deepRgb: [number, number, number];
  /** Highlight chalk / eraser RGB */
  highlightRgb: [number, number, number];
  /** True for dark paper where pigment is light chalk (screen/normal blend) */
  isDarkPaper: boolean;
  /** Pencil barrel hex color for the live animated cursor */
  barrelHex: string;
  /** Accent tint for highlight wash (e.g. toned kraft supports dual dark+white!) */
  supportsHighlights: boolean;
  /** Strength multiplier for paper-tooth tonal smudge */
  toneScale: number;
  /** True when strokes sample RGB from source image */
  usesColor: boolean;
}

export const MEDIUM_PALETTES: Record<PencilMedium, MediumPalette> = {
  graphite_cream: {
    id: 'graphite_cream',
    paperHex: '#f3ede0',
    deskHex: '#15171c',
    leadRgb: [36, 38, 44],
    deepRgb: [16, 17, 21],
    highlightRgb: [255, 252, 244],
    isDarkPaper: false,
    barrelHex: '#eab308',
    supportsHighlights: true,
    toneScale: 0.94,
    usesColor: false,
  },
  graphite_white: {
    id: 'graphite_white',
    paperHex: '#f8f8f6',
    deskHex: '#17191f',
    leadRgb: [30, 32, 36],
    deepRgb: [12, 13, 16],
    highlightRgb: [255, 255, 255],
    isDarkPaper: false,
    barrelHex: '#2563eb',
    supportsHighlights: true,
    toneScale: 0.96,
    usesColor: false,
  },
  charcoal_kraft: {
    id: 'charcoal_kraft',
    paperHex: '#c6ad89',
    deskHex: '#1a1510',
    leadRgb: [30, 24, 20],
    deepRgb: [14, 11, 9],
    highlightRgb: [252, 248, 238],
    isDarkPaper: false,
    barrelHex: '#7c2d12',
    supportsHighlights: true,
    toneScale: 0.98,
    usesColor: false,
  },
  sanguine: {
    id: 'sanguine',
    paperHex: '#f3e7d5',
    deskHex: '#1c1512',
    leadRgb: [122, 46, 32],
    deepRgb: [62, 24, 18],
    highlightRgb: [255, 249, 238],
    isDarkPaper: false,
    barrelHex: '#9a3412',
    supportsHighlights: true,
    toneScale: 0.92,
    usesColor: false,
  },
  blueprint_white: {
    id: 'blueprint_white',
    paperHex: '#10243d',
    deskHex: '#070e18',
    leadRgb: [215, 232, 252],
    deepRgb: [248, 252, 255],
    highlightRgb: [125, 211, 252],
    isDarkPaper: true,
    barrelHex: '#e2e8f0',
    supportsHighlights: true,
    toneScale: 0.88,
    usesColor: false,
  },
  night_chalk: {
    id: 'night_chalk',
    paperHex: '#15171c',
    deskHex: '#090a0d',
    leadRgb: [222, 224, 230],
    deepRgb: [250, 250, 252],
    highlightRgb: [255, 255, 255],
    isDarkPaper: true,
    barrelHex: '#f8fafc',
    supportsHighlights: true,
    toneScale: 0.90,
    usesColor: false,
  },
  color_pencil: {
    id: 'color_pencil',
    paperHex: '#f5f0e6',
    deskHex: '#16181e',
    leadRgb: [46, 44, 48],
    deepRgb: [24, 22, 26],
    highlightRgb: [255, 253, 248],
    isDarkPaper: false,
    barrelHex: '#dc2626',
    supportsHighlights: true,
    toneScale: 0.92,
    usesColor: true,
  },
};

export interface SketchPlan {
  gridW: number;
  gridH: number;
  technique: PencilTechnique;
  /** Ordered stroke timeline drawn sequentially from stage 1 -> stage 4 */
  strokes: SketchStroke[];
  /** Stage index boundaries in `strokes` */
  stage1End: number; // HB contours
  stage2End: number; // 2B light shading
  stage3End: number; // 4B / 6B deep shading + accent contours
  /** Normalized luminance [0..1] for paper-tooth tonal blending */
  lum: Float32Array;
  /** Normalized contrast-shaped darkness [0..1] */
  darkness: Float32Array;
  /** Normalized XDoG crease/line map [0..1] */
  xdog: Float32Array;
  /** Foreground opacity mask [0..1] (0 for transparent background pixels) */
  fgAlpha: Float32Array;
  /** Sampled source RGB (gridW * gridH * 3) for color_pencil washes */
  rgb: Uint8Array;
  /** Deterministic dominant 8-color palette (slot 0 = dark charcoal contour) */
  paletteRgb: Array<[number, number, number]>;
  paletteHex: string[];
  /** Approximate focal center [0..1] */
  focalX: number;
  focalY: number;
}

export interface SolveSketchOptions {
  sourceCanvas: HTMLCanvasElement;
  technique: PencilTechnique;
  detailLevel: number; // 0.5 .. 1.6
  hatchDensity: number; // 0.6 .. 1.6
  contrast: number; // 0.75 .. 1.85
  maxSide?: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function boxBlurFallback(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const n = w * h;
  if (radius <= 0) return src.slice();
  const tmp = new Float32Array(n);
  const out = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let cnt = 0;
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w - 1, x + radius);
      for (let ix = x0; ix <= x1; ix++) {
        sum += src[row + ix];
        cnt++;
      }
      tmp[row + x] = sum / cnt;
    }
  }
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let cnt = 0;
      for (let iy = y0; iy <= y1; iy++) {
        sum += tmp[iy * w + x];
        cnt++;
      }
      out[y * w + x] = sum / cnt;
    }
  }
  return out;
}

function fastBlur(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const a = wasmBoxBlurSeparable(src, w, h, radius) ?? boxBlurFallback(src, w, h, radius);
  return wasmBoxBlurSeparable(a, w, h, radius) ?? boxBlurFallback(a, w, h, radius);
}

function blur3x3Js(src: Float32Array, w: number, h: number): Float32Array {
  const dst = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const ym = y > 0 ? y - 1 : 0;
    const yp = y + 1 < h ? y + 1 : h - 1;
    const r0 = ym * w;
    const r1 = y * w;
    const r2 = yp * w;
    for (let x = 0; x < w; x++) {
      const xm = x > 0 ? x - 1 : 0;
      const xp = x + 1 < w ? x + 1 : w - 1;
      dst[r1 + x] =
        (src[r0 + xm] +
          2 * src[r0 + x] +
          src[r0 + xp] +
          2 * src[r1 + xm] +
          4 * src[r1 + x] +
          2 * src[r1 + xp] +
          src[r2 + xm] +
          2 * src[r2 + x] +
          src[r2 + xp]) *
        0.0625;
    }
  }
  return dst;
}

function computeGradientFallback(
  rawLum: Float32Array,
  w: number,
  h: number,
): { gradMag: Float32Array; tangentAngle: Float32Array } {
  const n = w * h;
  const lum = blur3x3Js(blur3x3Js(rawLum, w, h), w, h);
  const rawMag = new Float32Array(n);
  const diff = new Float32Array(n);
  const cross = new Float32Array(n);

  for (let y = 1; y < h - 1; y++) {
    const r = y * w;
    for (let x = 1; x < w - 1; x++) {
      const i = r + x;
      const gx =
        -lum[i - w - 1] +
        lum[i - w + 1] -
        2 * lum[i - 1] +
        2 * lum[i + 1] -
        lum[i + w - 1] +
        lum[i + w + 1];
      const gy =
        -lum[i - w - 1] -
        2 * lum[i - w] -
        lum[i - w + 1] +
        lum[i + w - 1] +
        2 * lum[i + w] +
        lum[i + w + 1];
      rawMag[i] = Math.hypot(gx, gy);
      diff[i] = gy * gy - gx * gx;
      cross[i] = -2 * gx * gy;
    }
  }
  const sd = blur3x3Js(diff, w, h);
  const sc = blur3x3Js(cross, w, h);
  const gradMag = blur3x3Js(rawMag, w, h);
  const tangentAngle = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    const r = y * w;
    for (let x = 0; x < w; x++) {
      const i = r + x;
      const coh = Math.hypot(sd[i], sc[i]);
      tangentAngle[i] =
        coh > 0.0022 ? 0.5 * Math.atan2(sc[i], sd[i]) : 0.42 + Math.sin(x * 0.015 + y * 0.012) * 0.55;
    }
  }
  return { gradMag, tangentAngle };
}

function reversePts(pts: Float32Array): Float32Array {
  const n = pts.length;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 2) {
    const j = n - 2 - i;
    out[i] = pts[j];
    out[i + 1] = pts[j + 1];
  }
  return out;
}

function rgbToHex(rgb: [number, number, number]): string {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${clampByte(rgb[0]).toString(16).padStart(2, '0')}${clampByte(rgb[1]).toString(16).padStart(2, '0')}${clampByte(rgb[2]).toString(16).padStart(2, '0')}`;
}

function perceptualDist2(
  r0: number,
  g0: number,
  b0: number,
  r1: number,
  g1: number,
  b1: number,
): number {
  const dr = r0 - r1;
  const dg = g0 - g1;
  const db = b0 - b1;
  return dr * dr * 0.30 + dg * dg * 0.59 + db * db * 0.11;
}

/**
 * Endpoint-aware boustrophedon nearest-neighbor ordering:
 * checks both head and tail of every candidate stroke and reverses `pts` when
 * the tail is closer to the previous stroke end, producing smooth back-and-forth
 * human shading inside each local region.
 */
function orderStrokesBoustrophedonNN(
  strokes: SketchStroke[],
  startX: number,
  startY: number,
): SketchStroke[] {
  const n = strokes.length;
  if (n <= 1) return strokes.slice();

  const hx = new Float32Array(n);
  const hy = new Float32Array(n);
  const tx = new Float32Array(n);
  const ty = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = strokes[i].pts;
    hx[i] = p[0];
    hy[i] = p[1];
    tx[i] = p[p.length - 2];
    ty[i] = p[p.length - 1];
  }

  const grid = n > 2500 ? 28 : 20;
  const buckets: number[][] = Array.from({ length: grid * grid }, () => []);
  const cellOf = (x: number, y: number) => {
    const bx = Math.max(0, Math.min(grid - 1, Math.floor(x * grid)));
    const by = Math.max(0, Math.min(grid - 1, Math.floor(y * grid)));
    return by * grid + bx;
  };
  for (let i = 0; i < n; i++) {
    const ch = cellOf(hx[i], hy[i]);
    buckets[ch].push(i);
    const ct = cellOf(tx[i], ty[i]);
    if (ct !== ch) buckets[ct].push(i);
  }

  const used = new Uint8Array(n);
  const out: SketchStroke[] = [];
  let cx = startX;
  let cy = startY;

  for (let step = 0; step < n; step++) {
    const cbx = Math.max(0, Math.min(grid - 1, Math.floor(cx * grid)));
    const cby = Math.max(0, Math.min(grid - 1, Math.floor(cy * grid)));
    let best = -1;
    let bestD = Infinity;
    let bestRev = false;

    for (let rad = 0; rad < grid; rad++) {
      if (best >= 0 && rad > 1) {
        const minEdge = (rad - 1) / grid;
        if (bestD <= minEdge * minEdge) break;
      }
      const x0 = Math.max(0, cbx - rad);
      const xH = Math.min(grid - 1, cbx + rad);
      const y0 = Math.max(0, cby - rad);
      const yH = Math.min(grid - 1, cby + rad);
      for (let by = y0; by <= yH; by++) {
        for (let bx = x0; bx <= xH; bx++) {
          if (rad > 0 && bx > x0 && bx < xH && by > y0 && by < yH) continue;
          const b = buckets[by * grid + bx];
          for (let k = 0; k < b.length; k++) {
            const idx = b[k];
            if (used[idx]) continue;
            const dxh = hx[idx] - cx;
            const dyh = hy[idx] - cy;
            const dHead = dxh * dxh + dyh * dyh;
            if (dHead < bestD) {
              bestD = dHead;
              best = idx;
              bestRev = false;
            }
            const dxt = tx[idx] - cx;
            const dyt = ty[idx] - cy;
            const dTail = dxt * dxt + dyt * dyt;
            if (dTail < bestD) {
              bestD = dTail;
              best = idx;
              bestRev = true;
            }
          }
        }
      }
    }
    if (best < 0) break;
    used[best] = 1;
    const s = strokes[best];
    if (bestRev && s.pts.length >= 4) {
      out.push({ ...s, pts: reversePts(s.pts) });
      cx = hx[best];
      cy = hy[best];
    } else {
      out.push(s);
      cx = tx[best];
      cy = ty[best];
    }
  }
  return out;
}

function strokePolylineLen(pts: Float32Array): number {
  let len = 0;
  for (let i = 2; i < pts.length; i += 2) {
    len += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
  }
  return len;
}

function kmeansFallback(samples: Array<[number, number, number]>, k: number): Array<[number, number, number]> {
  if (samples.length === 0) {
    return Array.from({ length: k }, (_, i) => {
      const v = Math.round(52 + (i / Math.max(1, k - 1)) * 165);
      return [v, v, v];
    });
  }
  let darkIdx = 0;
  let minLum = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const lum = 0.299 * samples[i][0] + 0.587 * samples[i][1] + 0.114 * samples[i][2];
    if (lum < minLum) {
      minLum = lum;
      darkIdx = i;
    }
  }
  const centroids: Array<[number, number, number]> = [[...samples[darkIdx]]];
  while (centroids.length < k) {
    let bestIdx = 0;
    let bestScore = -1;
    for (let i = 0; i < samples.length; i++) {
      const [r, g, b] = samples[i];
      let nearest = Infinity;
      for (let c = 0; c < centroids.length; c++) {
        const d = perceptualDist2(r, g, b, centroids[c][0], centroids[c][1], centroids[c][2]);
        if (d < nearest) nearest = d;
      }
      if (nearest > bestScore) {
        bestScore = nearest;
        bestIdx = i;
      }
    }
    centroids.push([...samples[bestIdx]]);
  }
  for (let iter = 0; iter < 12; iter++) {
    const sumR = new Float64Array(k);
    const sumG = new Float64Array(k);
    const sumB = new Float64Array(k);
    const cnt = new Int32Array(k);
    for (let s = 0; s < samples.length; s++) {
      const [r, g, b] = samples[s];
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const d = perceptualDist2(r, g, b, centroids[c][0], centroids[c][1], centroids[c][2]);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      sumR[best] += r;
      sumG[best] += g;
      sumB[best] += b;
      cnt[best]++;
    }
    for (let c = 0; c < k; c++) {
      if (cnt[c] > 0) {
        centroids[c] = [sumR[c] / cnt[c], sumG[c] / cnt[c], sumB[c] / cnt[c]];
      }
    }
  }
  return centroids;
}

/**
 * Extracts a deterministic 8-pencil palette from strokes:
 * slot 0 = dark charcoal contour pencil, slots 1..7 = 7 dominant image hues
 * weighted by stroke length × opacity via `wasmRubikKmeans` (with TS fallback).
 */
function extractDominantPalette(strokes: SketchStroke[]): {
  paletteRgb: Array<[number, number, number]>;
  paletteHex: string[];
} {
  const kColors = 7;
  const maxSamples = 2100;
  const weighted: Array<[number, number, number]> = [];
  const step = Math.max(1, Math.floor(strokes.length / 900));

  for (let i = 0; i < strokes.length && weighted.length < maxSamples; i += step) {
    const s = strokes[i];
    if (s.kind === 5 || s.kind === 6) continue;
    const len = strokePolylineLen(s.pts);
    const reps = Math.max(1, Math.min(4, Math.round(clamp01(len * 8) * s.alpha * 3.5 + 0.6)));
    for (let r = 0; r < reps && weighted.length < maxSamples; r++) {
      weighted.push([s.r, s.g, s.b]);
    }
  }

  let extracted: Array<[number, number, number]>;
  if (weighted.length >= kColors) {
    const flat = new Float32Array(weighted.length * 3);
    for (let i = 0; i < weighted.length; i++) {
      flat[i * 3] = weighted[i][0];
      flat[i * 3 + 1] = weighted[i][1];
      flat[i * 3 + 2] = weighted[i][2];
    }
    const wasmRes = wasmRubikKmeans(flat, weighted.length, kColors);
    extracted = wasmRes && wasmRes.length === kColors ? wasmRes : kmeansFallback(weighted, kColors);
  } else {
    extracted = kmeansFallback(weighted, kColors);
  }

  const clampedColors: Array<[number, number, number]> = extracted.map(([r, g, b]) => [
    Math.max(0, Math.min(255, Math.round(r))),
    Math.max(0, Math.min(255, Math.round(g))),
    Math.max(0, Math.min(255, Math.round(b))),
  ]);

  // Sort hue slots light-to-dark so colored pencil rack reads cleanly like a curated set
  clampedColors.sort((a, b) => {
    const la = 0.299 * a[0] + 0.587 * a[1] + 0.114 * a[2];
    const lb = 0.299 * b[0] + 0.587 * b[1] + 0.114 * b[2];
    return lb - la;
  });

  const charcoalSlot: [number, number, number] = [28, 28, 34];
  const paletteRgb: Array<[number, number, number]> = [charcoalSlot, ...clampedColors];
  const paletteHex = paletteRgb.map(rgbToHex);
  return { paletteRgb, paletteHex };
}

function assignNearestPaletteIdx(
  r: number,
  g: number,
  b: number,
  paletteRgb: Array<[number, number, number]>,
  startIdx = 0,
): number {
  let best = startIdx;
  let bestD = Infinity;
  for (let i = startIdx; i < paletteRgb.length; i++) {
    const p = paletteRgb[i];
    const d = perceptualDist2(r, g, b, p[0], p[1], p[2]);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/**
 * Groups shading strokes by dominant palette swatch (light/chromatic hues first,
 * charcoal shadows last) and chains each cluster with boustrophedon NN ordering
 * so the artist finishes one region & hue family smoothly before picking the next pencil.
 */
function orderLayerByPaletteClusters(
  layer: SketchStroke[],
  paletteCount: number,
  startX: number,
  startY: number,
  useBoustrophedon: boolean,
): { strokes: SketchStroke[]; endX: number; endY: number } {
  if (layer.length <= 1) {
    const endX = layer.length === 1 ? layer[0].pts[layer[0].pts.length - 2] : startX;
    const endY = layer.length === 1 ? layer[0].pts[layer[0].pts.length - 1] : startY;
    return { strokes: layer, endX, endY };
  }

  const buckets: SketchStroke[][] = Array.from({ length: paletteCount }, () => []);
  for (let i = 0; i < layer.length; i++) {
    const idx = Math.max(0, Math.min(paletteCount - 1, layer[i].paletteIdx));
    buckets[idx].push(layer[i]);
  }

  // Color slots 1..k-1 first (light-to-dark), charcoal slot 0 last for crisp dark accents
  const orderIndices: number[] = [];
  for (let i = 1; i < paletteCount; i++) orderIndices.push(i);
  orderIndices.push(0);

  const out: SketchStroke[] = [];
  let cx = startX;
  let cy = startY;
  for (let oi = 0; oi < orderIndices.length; oi++) {
    const bucket = buckets[orderIndices[oi]];
    if (bucket.length === 0) continue;
    if (useBoustrophedon) {
      const ordered = orderStrokesBoustrophedonNN(bucket, cx, cy);
      for (let i = 0; i < ordered.length; i++) out.push(ordered[i]);
      const last = ordered[ordered.length - 1];
      cx = last.pts[last.pts.length - 2];
      cy = last.pts[last.pts.length - 1];
    } else {
      for (let i = 0; i < bucket.length; i++) out.push(bucket[i]);
    }
  }
  return { strokes: out, endX: cx, endY: cy };
}

function sampleBilinear(field: Float32Array, w: number, h: number, fx: number, fy: number): number {
  const cx = Math.max(0, Math.min(w - 1.001, fx));
  const cy = Math.max(0, Math.min(h - 1.001, fy));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const tx = cx - x0;
  const ty = cy - y0;
  const i00 = y0 * w + x0;
  const a = field[i00] + (field[i00 + 1] - field[i00]) * tx;
  const b = field[i00 + w] + (field[i00 + w + 1] - field[i00 + w]) * tx;
  return a + (b - a) * ty;
}

function sampleAngleUnit(
  tan: Float32Array,
  w: number,
  h: number,
  fx: number,
  fy: number,
  refCos: number,
  refSin: number,
): [number, number] {
  const ix = Math.max(0, Math.min(w - 1, Math.round(fx)));
  const iy = Math.max(0, Math.min(h - 1, Math.round(fy)));
  const ang = tan[iy * w + ix];
  let vx = Math.cos(ang);
  let vy = Math.sin(ang);
  if (vx * refCos + vy * refSin < 0) {
    vx = -vx;
    vy = -vy;
  }
  return [vx, vy];
}

function smoothChain(raw: number[], w: number, h: number): Float32Array {
  const count = raw.length / 2;
  if (count <= 2) {
    const out = new Float32Array(raw.length);
    for (let i = 0; i < count; i++) {
      out[i * 2] = raw[i * 2] / w;
      out[i * 2 + 1] = raw[i * 2 + 1] / h;
    }
    return out;
  }
  const out = new Float32Array(raw.length);
  out[0] = raw[0] / w;
  out[1] = raw[1] / h;
  for (let i = 1; i < count - 1; i++) {
    out[i * 2] = (raw[(i - 1) * 2] * 0.25 + raw[i * 2] * 0.5 + raw[(i + 1) * 2] * 0.25) / w;
    out[i * 2 + 1] =
      (raw[(i - 1) * 2 + 1] * 0.25 + raw[i * 2 + 1] * 0.5 + raw[(i + 1) * 2 + 1] * 0.25) / h;
  }
  const last = (count - 1) * 2;
  out[last] = raw[last] / w;
  out[last + 1] = raw[last + 1] / h;
  return out;
}

function sampleRgbAvg(
  rgb: Uint8Array,
  w: number,
  h: number,
  pts: Float32Array,
): [number, number, number] {
  const count = pts.length / 2;
  if (count === 0) return [40, 40, 44];
  let r = 0;
  let g = 0;
  let b = 0;
  const step = Math.max(1, Math.floor(count / 4));
  let n = 0;
  for (let i = 0; i < count; i += step) {
    const ix = Math.max(0, Math.min(w - 1, Math.floor(pts[i * 2] * w)));
    const iy = Math.max(0, Math.min(h - 1, Math.floor(pts[i * 2 + 1] * h)));
    const o = (iy * w + ix) * 3;
    r += rgb[o];
    g += rgb[o + 1];
    b += rgb[o + 2];
    n++;
  }
  // Slightly enrich pigment saturation for authentic colored-pencil feel
  const mr = r / n;
  const mg = g / n;
  const mb = b / n;
  const lum = 0.299 * mr + 0.587 * mg + 0.114 * mb;
  const sat = 1.52;
  return [
    Math.max(0, Math.min(255, Math.round(lum + (mr - lum) * sat))),
    Math.max(0, Math.min(255, Math.round(lum + (mg - lum) * sat))),
    Math.max(0, Math.min(255, Math.round(lum + (mb - lum) * sat))),
  ];
}

function percentile(sorted: Float32Array, p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.max(0, Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1))));
  return sorted[idx];
}

/**
 * Generates an authentic multi-stage hand-drawn vector stroke plan from any image.
 * Uses Rust/WASM (`prism-core`) for structure-tensor gradients, separable blur, and NN ordering.
 */
export function solvePencilSketch(opts: SolveSketchOptions): SketchPlan {
  const {
    sourceCanvas,
    technique,
    detailLevel,
    hatchDensity,
    contrast,
    maxSide = 420,
  } = opts;

  const srcW = Math.max(1, sourceCanvas.width);
  const srcH = Math.max(1, sourceCanvas.height);
  const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
  const w = Math.max(48, Math.round(srcW * scale));
  const h = Math.max(48, Math.round(srcH * scale));
  const n = w * h;

  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = w;
  sampleCanvas.height = h;
  const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true })!;
  sCtx.drawImage(sourceCanvas, 0, 0, w, h);
  const imgData = sCtx.getImageData(0, 0, w, h).data;
  sampleCanvas.width = 0;
  sampleCanvas.height = 0;

  const rawLum = new Float32Array(n);
  const fgAlpha = new Float32Array(n);
  const rgb = new Uint8Array(n * 3);
  const validLums: number[] = [];

  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const a = imgData[o + 3] / 255;
    fgAlpha[i] = a;
    const r = imgData[o];
    const g = imgData[o + 1];
    const b = imgData[o + 2];
    rgb[i * 3] = r;
    rgb[i * 3 + 1] = g;
    rgb[i * 3 + 2] = b;
    // Composite transparent pixels onto bare white paper
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const effLum = a > 0.05 ? lum * a + 1.0 * (1 - a) : 1.0;
    rawLum[i] = effLum;
    if (a > 0.25 && i % 4 === 0) validLums.push(effLum);
  }

  // Gentle adaptive level stretch keeping bright highlights PURE white cotton paper
  const sortedLum = Float32Array.from(validLums).sort();
  const pLo = Math.min(0.24, percentile(sortedLum, 0.02));
  const pHi = Math.max(pLo + 0.35, percentile(sortedLum, 0.94));
  const invRange = 1 / Math.max(0.2, pHi - pLo);

  const isNatural = technique === 'sketch_natural';
  const lum = new Float32Array(n);
  const darkness = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = fgAlpha[i];
    if (a <= 0.05) {
      lum[i] = 1;
      darkness[i] = 0;
      continue;
    }
    const stretched = clamp01((rawLum[i] - pLo) * invRange);
    // Natural sketchbook look stretches slightly harder so light walls & skin stay crisp white paper
    const eff = isNatural ? rawLum[i] * 0.22 + stretched * 0.78 : rawLum[i] * 0.32 + stretched * 0.68;
    lum[i] = eff;
    // White-paper floor: anything lighter than ~0.78 (natural) or ~0.88 (classic) stays untouched!
    const whiteFloor = isNatural ? 0.16 : 0.06;
    const baseDark = clamp01((1 - eff - whiteFloor) / (1 - whiteFloor));
    const shaped = clamp01(
      Math.pow(baseDark, 1.0 / Math.max(0.7, contrast * 0.88)) * Math.min(1.48, contrast * 1.02),
    );
    darkness[i] = shaped * a;
  }

  // Structure-tensor gradients via Rust/WASM (with TS fallback)
  const gradRes = wasmPaintGradientField(lum, w, h) ?? computeGradientFallback(lum, w, h);
  const { gradMag, tangentAngle } = gradRes;

  // Normalize gradient magnitude by p97
  const gSub = new Float32Array(Math.floor(n / 4));
  for (let i = 0; i < gSub.length; i++) gSub[i] = gradMag[i * 4];
  gSub.sort();
  const gScale = 1 / Math.max(0.18, percentile(gSub, 0.97));

  // Difference-of-Gaussians (XDoG) for crisp portrait creases (eyelids, lips, nose bridge)
  const blurFine = fastBlur(lum, w, h, 1);
  const blurCoarse = fastBlur(lum, w, h, 3);
  const xdog = new Float32Array(n);
  const edgeScore = new Float32Array(n);
  let fxAcc = 0;
  let fyAcc = 0;
  let fwAcc = 0;

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const i = row + x;
      if (fgAlpha[i] < 0.2) continue;
      // Positive where local pixel is darker than its neighborhood (creases/lines)
      const valley = Math.max(0, blurCoarse[i] - blurFine[i] * 0.982);
      const gNorm = clamp01(gradMag[i] * gScale);
      // Gate XDoG lightly by local gradient so flat skin/walls stay velvety instead of topographic loops
      const creaseGate = Math.min(1, 0.22 + gNorm * 1.65);
      const xdogVal = clamp01(valley * 6.4) * creaseGate;
      xdog[i] = xdogVal;
      const es = clamp01(gNorm * 0.68 + xdogVal * 0.62) * fgAlpha[i];
      edgeScore[i] = es;

      // Subtle center bias when locating focal core so portraits start right on the face
      const dx = x / w - 0.5;
      const dy = y / h - 0.42;
      const centerW = Math.exp(-(dx * dx + dy * dy) * 3.8);
      const wt = es * centerW;
      if (wt > 0.1) {
        fxAcc += (x / w) * wt;
        fyAcc += (y / h) * wt;
        fwAcc += wt;
      }
    }
  }

  const focalX = fwAcc > 1e-4 ? fxAcc / fwAcc : 0.5;
  const focalY = fwAcc > 1e-4 ? fyAcc / fwAcc : 0.44;
  const rng = mulberry32(Math.round(w * 7919 + h * 104729 + detailLevel * 1000));

  // Helper: trace organic contour polylines along local tangent field
  const traceContours = (
    kind: StrokeKind,
    seedThresh: number,
    stopThresh: number,
    stride: number,
    maxSteps: number,
    minPts: number,
    weightBase: number,
    alphaBase: number,
    maxChains: number,
    visited: Uint8Array,
    requireDark = 0,
  ): SketchStroke[] => {
    const candidates: Array<{ x: number; y: number; score: number }> = [];
    for (let y = 3; y < h - 3; y += stride) {
      const row = y * w;
      for (let x = 3; x < w - 3; x += stride) {
        const i = row + x;
        const s = edgeScore[i];
        if (s < seedThresh || darkness[i] < requireDark) continue;
        candidates.push({ x, y, score: s });
      }
    }
    candidates.sort((a, b) => b.score - a.score);

    const out: SketchStroke[] = [];
    const stepLen = 2.0;

    const markNear = (fx: number, fy: number, rad: number) => {
      const ix = Math.round(fx);
      const iy = Math.round(fy);
      for (let dy = -rad; dy <= rad; dy++) {
        const ny = iy + dy;
        if (ny < 0 || ny >= h) continue;
        const nr = ny * w;
        for (let dx = -rad; dx <= rad; dx++) {
          const nx = ix + dx;
          if (nx < 0 || nx >= w) continue;
          visited[nr + nx] = 1;
        }
      }
    };

    const traceDir = (sx: number, sy: number, dirSign: number, seedScore: number): number[] => {
      const pts: number[] = [];
      let cx = sx;
      let cy = sy;
      const initAng = tangentAngle[Math.round(sy) * w + Math.round(sx)];
      let vx = Math.cos(initAng) * dirSign;
      let vy = Math.sin(initAng) * dirSign;
      let weakRun = 0;

      for (let s = 0; s < maxSteps; s++) {
        const [k1x, k1y] = sampleAngleUnit(tangentAngle, w, h, cx, cy, vx, vy);
        const mx = cx + k1x * stepLen * 0.5;
        const my = cy + k1y * stepLen * 0.5;
        if (mx < 2 || mx >= w - 2 || my < 2 || my >= h - 2) break;
        const [k2x, k2y] = sampleAngleUnit(tangentAngle, w, h, mx, my, k1x, k1y);
        cx += k2x * stepLen;
        cy += k2y * stepLen;
        vx = k2x;
        vy = k2y;

        if (cx < 2 || cx >= w - 2 || cy < 2 || cy >= h - 2) break;
        const val = sampleBilinear(edgeScore, w, h, cx, cy);
        if (s > 2 && visited[Math.round(cy) * w + Math.round(cx)]) break;
        if (val < stopThresh) {
          weakRun++;
          if (weakRun >= 2) break;
        } else {
          weakRun = 0;
        }
        pts.push(cx, cy);
        if (pts.length / 2 >= maxSteps && val < seedScore * 0.4) break;
      }
      return pts;
    };

    for (let c = 0; c < candidates.length && out.length < maxChains; c++) {
      const seed = candidates[c];
      const idx = seed.y * w + seed.x;
      if (visited[idx]) continue;

      const fwd = traceDir(seed.x, seed.y, 1, seed.score);
      const bwd = traceDir(seed.x, seed.y, -1, seed.score);
      const full: number[] = [];
      for (let i = bwd.length - 2; i >= 0; i -= 2) full.push(bwd[i], bwd[i + 1]);
      full.push(seed.x, seed.y);
      for (let i = 0; i < fwd.length; i += 2) full.push(fwd[i], fwd[i + 1]);

      if (full.length / 2 < minPts) continue;
      for (let i = 0; i < full.length; i += 2) markNear(full[i], full[i + 1], stride > 2 ? 2 : 1);

      const normPts = smoothChain(full, w, h);
      const [cr, cg, cb] = sampleRgbAvg(rgb, w, h, normPts);
      const pressure = 0.65 + 0.55 * clamp01(seed.score);
      out.push({
        kind,
        pts: normPts,
        weight: weightBase * pressure,
        alpha: alphaBase * (0.72 + 0.36 * clamp01(seed.score)),
        r: cr,
        g: cg,
        b: cb,
        paletteIdx: 0,
      });
    }
    return orderStrokesBoustrophedonNN(out, focalX, focalY);
  };

  // --- STAGE 1: 2H loose ghost under-sketch + HB Construction Contours ---
  const visitedPrimary = new Uint8Array(n);
  const seedT1 = Math.max(0.14, (isNatural ? 0.27 : 0.31) - detailLevel * 0.09);
  const maxChains1 = Math.round((isNatural ? 920 : 780) + detailLevel * 1050);
  const primaryContours = traceContours(
    0,
    seedT1,
    seedT1 * 0.48,
    detailLevel > 1.28 ? 2 : 3,
    isNatural ? 36 : 30,
    isNatural ? 4 : 5,
    isNatural ? 1.52 : 1.24,
    isNatural ? 0.94 : 0.86,
    maxChains1,
    visitedPrimary,
    0,
  );

  // In natural sketchbook mode, interleave loose 2H construction flick lines RIGHT BEFORE each
  // matching HB contour (never front-loaded as an invisible opening batch or pencil jump!)
  const stage1: SketchStroke[] = [];
  const ghostCap = isNatural ? Math.min(primaryContours.length, 300) : 0;
  for (let i = 0; i < primaryContours.length; i++) {
    const src = primaryContours[i];
    if (isNatural && i < ghostCap && i % 3 === 0 && src.pts.length >= 6) {
      const oxG = (rng() - 0.5) * 0.006;
      const oyG = (rng() - 0.5) * 0.006;
      const pts = new Float32Array(src.pts.length);
      for (let k = 0; k < src.pts.length; k += 2) {
        pts[k] = src.pts[k] + oxG + (rng() - 0.5) * 0.0018;
        pts[k + 1] = src.pts[k + 1] + oyG + (rng() - 0.5) * 0.0018;
      }
      stage1.push({
        kind: 6,
        pts,
        weight: 0.90,
        alpha: 0.38,
        r: src.r,
        g: src.g,
        b: src.b,
        paletteIdx: 0,
      });
    }
    stage1.push(src);
  }

  // --- STAGES 2 & 3: Directional Shading Layers ---
  const stage2Layers: SketchStroke[][] = [];
  const stage3Layers: SketchStroke[][] = [];

  const generateDiagonalHatch = (
    targetLayers: SketchStroke[][],
    kind: StrokeKind,
    angleRad: number,
    spacingPx: number,
    darkMin: number,
    darkMax: number,
    weight: number,
    alphaBase: number,
    maxLenPx: number,
  ) => {
    const cosA = Math.cos(angleRad);
    const sinA = Math.sin(angleRad);
    const perpX = -sinA;
    const perpY = cosA;
    const diag = Math.hypot(w, h);
    const cx0 = w * 0.5;
    const cy0 = h * 0.5;
    const sampleStep = 2.6;
    const layerStrokes: SketchStroke[] = [];
    const bowScalePx = Math.min(w, h) * 0.0045;

    for (let d = -diag * 0.54; d <= diag * 0.54; d += spacingPx) {
      const jitterD = d + (rng() - 0.5) * spacingPx * 0.42;
      const ox = cx0 + perpX * jitterD;
      const oy = cy0 + perpY * jitterD;
      let seg: number[] = [];
      let segDarkSum = 0;
      let segPts = 0;

      const flush = () => {
        if (segPts >= 2) {
          const avgD = segDarkSum / segPts;
          // Isotropic pixel-space wrist curve before normalizing X/Y independently
          const normPts = new Float32Array(seg.length);
          const bowPx = (rng() - 0.5) * bowScalePx;
          for (let i = 0; i < segPts; i++) {
            const u = segPts > 1 ? i / (segPts - 1) : 0;
            const bendPx = Math.sin(u * Math.PI) * bowPx;
            normPts[i * 2] = clamp01((seg[i * 2] + perpX * bendPx) / w);
            normPts[i * 2 + 1] = clamp01((seg[i * 2 + 1] + perpY * bendPx) / h);
          }
          const [cr, cg, cb] = sampleRgbAvg(rgb, w, h, normPts);
          const intensity = clamp01((avgD - darkMin) / Math.max(0.18, darkMax - darkMin));
          layerStrokes.push({
            kind,
            pts: normPts,
            weight: weight * (0.72 + intensity * 0.55),
            alpha: alphaBase * (0.48 + intensity * 0.62),
            r: cr,
            g: cg,
            b: cb,
            paletteIdx: 0,
          });
        }
        seg = [];
        segDarkSum = 0;
        segPts = 0;
      };

      for (let s = -diag * 0.54; s <= diag * 0.54; s += sampleStep) {
        const px = ox + cosA * s;
        const py = oy + sinA * s;
        if (px < 1 || px >= w - 1 || py < 1 || py >= h - 1) {
          flush();
          continue;
        }
        const ix = Math.floor(px);
        const iy = Math.floor(py);
        const dk = darkness[iy * w + ix];
        if (dk >= darkMin && fgAlpha[iy * w + ix] > 0.2) {
          // Steady human wrist micro-jitter (cut down from 0.85 -> 0.24)
          const jx = (rng() - 0.5) * 0.24;
          const jy = (rng() - 0.5) * 0.24;
          seg.push(px + jx, py + jy);
          segDarkSum += dk;
          segPts++;
          // Break long solid ribbons into natural lifted hand strokes
          if (segPts * sampleStep >= maxLenPx * (0.55 + rng() * 0.75)) {
            flush();
            s += sampleStep * (0.6 + rng() * 1.1);
          }
        } else {
          flush();
        }
      }
      flush();
    }

    if (layerStrokes.length > 0) targetLayers.push(layerStrokes);
  };

  const generateFlowHatch = (
    targetLayers: SketchStroke[][],
    kind: StrokeKind,
    spacing: number,
    darkMin: number,
    maxSteps: number,
    weight: number,
    alphaBase: number,
    orthoBias = 0,
  ) => {
    const out: SketchStroke[] = [];
    const stepLen = 2.4;
    for (let y = 3; y < h - 3; y += spacing) {
      for (let x = 3; x < w - 3; x += spacing) {
        const sx = x + (rng() - 0.5) * spacing * 0.72;
        const sy = y + (rng() - 0.5) * spacing * 0.72;
        if (sx < 2 || sx >= w - 2 || sy < 2 || sy >= h - 2) continue;
        const idx = Math.floor(sy) * w + Math.floor(sx);
        const dk0 = darkness[idx];
        if (dk0 < darkMin || fgAlpha[idx] < 0.2) continue;

        const ang0 = tangentAngle[idx] + orthoBias;
        let vx = Math.cos(ang0);
        let vy = Math.sin(ang0);
        let cx = sx;
        let cy = sy;
        const raw: number[] = [cx, cy];
        let dSum = dk0;
        let count = 1;

        for (let s = 0; s < maxSteps; s++) {
          const iCur = Math.floor(cy) * w + Math.floor(cx);
          const aCur = tangentAngle[iCur] + orthoBias;
          let kx = Math.cos(aCur);
          let ky = Math.sin(aCur);
          if (kx * vx + ky * vy < 0) {
            kx = -kx;
            ky = -ky;
          }
          cx += kx * stepLen;
          cy += ky * stepLen;
          vx = kx;
          vy = ky;
          if (cx < 2 || cx >= w - 2 || cy < 2 || cy >= h - 2) break;
          const dNext = sampleBilinear(darkness, w, h, cx, cy);
          if (dNext < darkMin * 0.86) break;
          raw.push(cx, cy);
          dSum += dNext;
          count++;
        }
        if (count < 3) continue;
        const normPts = smoothChain(raw, w, h);
        const [cr, cg, cb] = sampleRgbAvg(rgb, w, h, normPts);
        const avgD = dSum / count;
        out.push({
          kind,
          pts: normPts,
          weight: weight * (0.7 + avgD * 0.65),
          alpha: alphaBase * clamp01(0.45 + avgD * 0.7),
          r: cr,
          g: cg,
          b: cb,
          paletteIdx: 0,
        });
      }
    }
    if (out.length > 0) targetLayers.push(out);
  };

  const generateScribbleLayer = (
    targetLayers: SketchStroke[][],
    kind: StrokeKind,
    spacing: number,
    darkMin: number,
    weight: number,
    alphaBase: number,
  ) => {
    const out: SketchStroke[] = [];
    for (let y = 4; y < h - 4; y += spacing) {
      for (let x = 4; x < w - 4; x += spacing) {
        const sx = x + (rng() - 0.5) * spacing * 0.85;
        const sy = y + (rng() - 0.5) * spacing * 0.85;
        if (sx < 3 || sx >= w - 3 || sy < 3 || sy >= h - 3) continue;
        const idx = Math.floor(sy) * w + Math.floor(sx);
        const dk = darkness[idx];
        if (dk < darkMin || fgAlpha[idx] < 0.2) continue;

        const loops = 5 + Math.floor(dk * 6);
        const rad = (2.4 + (1 - dk) * 3.8 + rng() * 2.2) * (0.85 + 0.35 / Math.max(0.6, hatchDensity));
        const raw: number[] = [];
        let lx = sx;
        let ly = sy;
        const baseAng = rng() * Math.PI * 2;
        for (let k = 0; k < loops; k++) {
          const ang = baseAng + k * (1.7 + rng() * 0.8);
          lx += Math.cos(ang) * rad * (0.65 + rng() * 0.55);
          ly += Math.sin(ang) * rad * (0.65 + rng() * 0.55);
          raw.push(Math.max(1, Math.min(w - 1, lx)), Math.max(1, Math.min(h - 1, ly)));
        }
        const normPts = smoothChain(raw, w, h);
        const [cr, cg, cb] = sampleRgbAvg(rgb, w, h, normPts);
        out.push({
          kind,
          pts: normPts,
          weight: weight * (0.7 + dk * 0.5),
          alpha: alphaBase * (0.4 + dk * 0.65),
          r: cr,
          g: cg,
          b: cb,
          paletteIdx: 0,
        });
      }
    }
    if (out.length > 0) targetLayers.push(out);
  };

  const generateStippleLayer = (
    targetLayers: SketchStroke[][],
    kind: StrokeKind,
    cell: number,
    darkMin: number,
    probMul: number,
    weight: number,
    alphaBase: number,
  ) => {
    const out: SketchStroke[] = [];
    for (let y = 2; y < h - 2; y += cell) {
      for (let x = 2; x < w - 2; x += cell) {
        const px = x + (rng() - 0.5) * cell * 0.92;
        const py = y + (rng() - 0.5) * cell * 0.92;
        if (px < 1 || px >= w - 1 || py < 1 || py >= h - 1) continue;
        const idx = Math.floor(py) * w + Math.floor(px);
        const dk = darkness[idx];
        if (dk < darkMin || fgAlpha[idx] < 0.2) continue;
        if (rng() > clamp01((dk - darkMin * 0.6) * probMul)) continue;
        const nx = px / w;
        const ny = py / h;
        const len = 0.0012 + rng() * 0.0018;
        const a = rng() * Math.PI * 2;
        const pts = new Float32Array([nx, ny, nx + Math.cos(a) * len, ny + Math.sin(a) * len]);
        const o = idx * 3;
        out.push({
          kind,
          pts,
          weight: weight * (0.85 + dk * 1.15),
          alpha: alphaBase * (0.55 + dk * 0.5),
          r: rgb[o],
          g: rgb[o + 1],
          b: rgb[o + 2],
          paletteIdx: 0,
        });
      }
    }
    // Sort in organic radial waves from focal center so stipple blossoms outward
    out.sort((a, b) => {
      const da = Math.hypot(a.pts[0] - focalX, a.pts[1] - focalY) + (a.kind - 1) * 0.08;
      const db = Math.hypot(b.pts[0] - focalX, b.pts[1] - focalY) + (b.kind - 1) * 0.08;
      return da - db;
    });
    if (out.length > 0) targetLayers.push(out);
  };

  const dScale = 1 / Math.max(0.55, hatchDensity);

  if (technique === 'sketch_natural') {
    // Authentic artist sketchbook value bands (like hand-drawn manga/portrait pencil art):
    // Band 0 (highlights) stays 100% pure bare white cotton paper!
    // Stage 2: Clean parallel diagonal HB/2B shading across midtones (e.g. clothing, lit shadows)
    generateDiagonalHatch(stage2Layers, 1, 0.88, 3.6 * dScale, 0.22, 0.72, 0.92, 0.36, 40);
    // Stage 3: Tighter directional 4B shadow plane + solid scrubbed 6B/8B blacks (hair, deep folds)
    generateDiagonalHatch(stage3Layers, 2, -0.74, 3.1 * dScale, 0.44, 0.88, 1.12, 0.48, 32);
    generateDiagonalHatch(stage3Layers, 3, 0.96, 2.35 * dScale, 0.68, 1.0, 1.52, 0.68, 30);
    generateDiagonalHatch(stage3Layers, 3, 0.16, 2.55 * dScale, 0.78, 1.0, 1.62, 0.72, 26);
  } else if (technique === 'crosshatch') {
    // Stage 2: 2B primary diagonal hatching
    generateDiagonalHatch(stage2Layers, 1, 0.72, 4.1 * dScale, 0.14, 0.85, 0.90, 0.30, 34);
    // Stage 3: 4B counter-hatch, 6B shadow core, 6B ultra-deep blacks
    generateDiagonalHatch(stage3Layers, 2, -0.78, 3.5 * dScale, 0.32, 0.95, 1.06, 0.40, 28);
    generateDiagonalHatch(stage3Layers, 3, 0.29, 3.2 * dScale, 0.52, 1.0, 1.22, 0.48, 24);
    generateDiagonalHatch(stage3Layers, 3, 1.34, 3.3 * dScale, 0.72, 1.0, 1.34, 0.54, 20);
  } else if (technique === 'flow_contour') {
    // Stage 2: tangent-following engraving curves
    generateFlowHatch(stage2Layers, 1, Math.max(3, Math.round(4.6 * dScale)), 0.14, 15, 0.92, 0.34, 0);
    // Stage 3: tighter flow + orthogonal cross-contour in dark shadows
    generateFlowHatch(stage3Layers, 2, Math.max(2, Math.round(3.7 * dScale)), 0.34, 13, 1.08, 0.44, 0);
    generateFlowHatch(stage3Layers, 3, Math.max(3, Math.round(3.8 * dScale)), 0.55, 10, 1.22, 0.48, Math.PI * 0.5);
  } else if (technique === 'scribble') {
    generateScribbleLayer(stage2Layers, 1, Math.max(4, Math.round(7.6 * dScale)), 0.15, 0.88, 0.28);
    generateScribbleLayer(stage3Layers, 2, Math.max(3, Math.round(6.1 * dScale)), 0.34, 1.04, 0.35);
    generateScribbleLayer(stage3Layers, 3, Math.max(3, Math.round(5.0 * dScale)), 0.56, 1.20, 0.42);
  } else {
    // stipple (cap cell density softly so 16:9 stays snappy while crisp)
    generateStippleLayer(stage2Layers, 1, Math.max(3, Math.round(3.6 * dScale)), 0.12, 1.02, 1.15, 0.48);
    generateStippleLayer(stage3Layers, 2, Math.max(2, Math.round(3.0 * dScale)), 0.34, 1.10, 1.32, 0.58);
    generateStippleLayer(stage3Layers, 3, Math.max(2, Math.round(2.7 * dScale)), 0.58, 1.22, 1.50, 0.68);
  }

  // Deep focal contour reinforcement at the end of stage 3 (6B eyes, lips, sharpest silhouettes)
  const visitedAccent = new Uint8Array(n);
  const seedT4 = Math.max(0.20, (isNatural ? 0.34 : 0.40) - detailLevel * 0.09);
  const accentContours = traceContours(
    4,
    seedT4,
    seedT4 * 0.52,
    2,
    isNatural ? 30 : 24,
    isNatural ? 4 : 5,
    isNatural ? 1.92 : 1.52,
    isNatural ? 0.96 : 0.92,
    Math.round((isNatural ? 760 : 520) + detailLevel * 720),
    visitedAccent,
    isNatural ? 0.16 : 0.26,
  );

  // Extract deterministic 8-pencil dominant palette across stage 1-3 strokes (always populated
  // so switching medium -> color_pencil never requires re-solving).
  const paletteSamplePool: SketchStroke[] = [...stage1];
  for (let i = 0; i < stage2Layers.length; i++) {
    for (let j = 0; j < stage2Layers[i].length; j++) paletteSamplePool.push(stage2Layers[i][j]);
  }
  for (let i = 0; i < stage3Layers.length; i++) {
    for (let j = 0; j < stage3Layers[i].length; j++) paletteSamplePool.push(stage3Layers[i][j]);
  }
  for (let i = 0; i < accentContours.length; i++) paletteSamplePool.push(accentContours[i]);
  const { paletteRgb, paletteHex } = extractDominantPalette(paletteSamplePool);

  // Assign palette indices (slot 0 = charcoal contours, brightest slot = highlights, 0..7 = shading)
  const brightestIdx = paletteRgb.length > 1 ? 1 : 0;
  for (let i = 0; i < stage1.length; i++) stage1[i].paletteIdx = 0;
  for (let i = 0; i < accentContours.length; i++) accentContours[i].paletteIdx = 0;
  for (let l = 0; l < stage2Layers.length; l++) {
    const layer = stage2Layers[l];
    for (let i = 0; i < layer.length; i++) {
      const s = layer[i];
      s.paletteIdx = assignNearestPaletteIdx(s.r, s.g, s.b, paletteRgb, 0);
    }
  }
  for (let l = 0; l < stage3Layers.length; l++) {
    const layer = stage3Layers[l];
    for (let i = 0; i < layer.length; i++) {
      const s = layer[i];
      s.paletteIdx = assignNearestPaletteIdx(s.r, s.g, s.b, paletteRgb, 0);
    }
  }

  // Order shading layers by hue cluster + boustrophedon NN chaining so shading glides smoothly
  const useBoustrophedon = technique !== 'stipple';
  let chainX = stage1.length > 0 ? stage1[stage1.length - 1].pts[stage1[stage1.length - 1].pts.length - 2] : focalX;
  let chainY = stage1.length > 0 ? stage1[stage1.length - 1].pts[stage1[stage1.length - 1].pts.length - 1] : focalY;

  const stage2: SketchStroke[] = [];
  for (let l = 0; l < stage2Layers.length; l++) {
    const res = orderLayerByPaletteClusters(stage2Layers[l], paletteRgb.length, chainX, chainY, useBoustrophedon);
    for (let i = 0; i < res.strokes.length; i++) stage2.push(res.strokes[i]);
    chainX = res.endX;
    chainY = res.endY;
  }

  const stage3: SketchStroke[] = [];
  for (let l = 0; l < stage3Layers.length; l++) {
    const res = orderLayerByPaletteClusters(stage3Layers[l], paletteRgb.length, chainX, chainY, useBoustrophedon);
    for (let i = 0; i < res.strokes.length; i++) stage3.push(res.strokes[i]);
    chainX = res.endX;
    chainY = res.endY;
  }
  if (technique === 'stipple' && stage3.length > 28000) stage3.length = 28000;
  for (let i = 0; i < accentContours.length; i++) stage3.push(accentContours[i]);

  // --- STAGE 4: White chalk / kneaded eraser highlights ---
  const stage4Highlights: SketchStroke[] = [];
  for (let y = 3; y < h - 3; y += 3) {
    for (let x = 3; x < w - 3; x += 3) {
      const i = y * w + x;
      if (fgAlpha[i] < 0.25) continue;
      if (lum[i] > 0.84 && edgeScore[i] > 0.08 && rng() < 0.45 * Math.min(1.2, detailLevel)) {
        const ang = tangentAngle[i];
        const len = 0.008 + rng() * 0.015;
        const cx = x / w;
        const cy = y / h;
        const dx = Math.cos(ang) * len;
        const dy = Math.sin(ang) * len;
        stage4Highlights.push({
          kind: 5,
          pts: new Float32Array([
            cx - dx * 0.5,
            cy - dy * 0.5,
            cx,
            cy,
            cx + dx * 0.5,
            cy + dy * 0.5,
          ]),
          weight: 1.05 + rng() * 0.9,
          alpha: clamp01((lum[i] - 0.80) * 3.8) * 0.52,
          r: 255,
          g: 255,
          b: 255,
          paletteIdx: brightestIdx,
        });
      }
    }
  }
  const orderedHL = orderStrokesBoustrophedonNN(stage4Highlights.slice(0, 650), chainX, chainY);

  const strokes: SketchStroke[] = [
    ...stage1,
    ...stage2,
    ...stage3,
    ...orderedHL,
  ];

  return {
    gridW: w,
    gridH: h,
    technique,
    strokes,
    stage1End: stage1.length,
    stage2End: stage1.length + stage2.length,
    stage3End: stage1.length + stage2.length + stage3.length,
    lum,
    darkness,
    xdog,
    fgAlpha,
    rgb,
    paletteRgb,
    paletteHex,
    focalX,
    focalY,
  };
}

/** Smooth 2D value hash for deterministic procedural cold-press paper tooth. */
function hash2(ix: number, iy: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export interface PaperAssets {
  canvas: HTMLCanvasElement;
  tooth: Float32Array;
  w: number;
  h: number;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 240,
      parseInt(clean[1] + clean[1], 16) || 235,
      parseInt(clean[2] + clean[2], 16) || 224,
    ];
  }
  const n = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(n)) return [240, 235, 224];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function isLightHex(hex: string): boolean {
  const [r, g, b] = parseHexRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 140;
}

/** Builds procedural cold-press cotton sketchbook paper + normalized tooth heightmap. */
export function buildPaperAssets(
  w: number,
  h: number,
  paperHex: string,
  grainPct: number,
): PaperAssets {
  const tw = Math.max(120, Math.min(540, Math.round(w)));
  const th = Math.max(120, Math.min(540, Math.round((tw * h) / Math.max(1, w))));
  const texCanvas = document.createElement('canvas');
  texCanvas.width = tw;
  texCanvas.height = th;
  const ctx = texCanvas.getContext('2d')!;
  const img = ctx.createImageData(tw, th);
  const data = img.data;
  const [br, bg, bb] = parseHexRgb(paperHex);
  const tooth = new Float32Array(tw * th);
  const grainAmp = (grainPct / 100) * 24;
  const light = 0.299 * br + 0.587 * bg + 0.114 * bb > 135;

  for (let y = 0; y < th; y++) {
    const laid = Math.sin(y * 0.85) * 0.06;
    for (let x = 0; x < tw; x++) {
      // 3-octave cold-press cotton tooth
      const n1 = valueNoise(x * 0.06, y * 0.06);
      const n2 = valueNoise(x * 0.22 + 13.4, y * 0.22 + 7.1);
      const n3 = hash2(x, y);
      const hVal = clamp01(n1 * 0.34 + n2 * 0.36 + n3 * 0.30 + laid);
      tooth[y * tw + x] = hVal;

      const delta = (hVal - 0.5) * grainAmp;
      // Rare warm pulp flecks on light paper
      const fleck = light && n3 > 0.996 ? -14 : 0;
      const o = (y * tw + x) * 4;
      data[o] = Math.max(0, Math.min(255, br + delta + fleck));
      data[o + 1] = Math.max(0, Math.min(255, bg + delta + fleck * 1.1));
      data[o + 2] = Math.max(0, Math.min(255, bb + delta + fleck * 1.25));
      data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  return { canvas: texCanvas, tooth, w: tw, h: th };
}

/**
 * Builds the tortillón / smudge tonal layer modulated strictly by cotton paper tooth,
 * so light midtones catch only paper peaks while deep shadows settle into valleys.
 */
export function buildToothToneCanvas(
  plan: SketchPlan,
  palette: MediumPalette,
  paper: PaperAssets,
  grainPct: number,
  colorOverrideLead?: [number, number, number],
): HTMLCanvasElement {
  const tw = plan.gridW;
  const th = plan.gridH;
  const c = document.createElement('canvas');
  c.width = tw;
  c.height = th;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(tw, th);
  const d = img.data;

  const [lr, lg, lb] = colorOverrideLead ?? palette.leadRgb;
  const [dr, dg, db] = colorOverrideLead ?? palette.deepRgb;
  const toothInfluence = Math.max(0.18, grainPct / 100);

  for (let y = 0; y < th; y++) {
    const py = Math.min(paper.h - 1, Math.floor((y / th) * paper.h));
    for (let x = 0; x < tw; x++) {
      const px = Math.min(paper.w - 1, Math.floor((x / tw) * paper.w));
      const i = y * tw + x;
      const aMask = plan.fgAlpha[i];
      if (aMask < 0.08) continue;

      const dk = plan.darkness[i];
      const crease = plan.xdog[i];
      const toothVal = paper.tooth[py * paper.w + px];

      // Natural graphite tooth physics: pure bare highlights, ridges in midtones, velvety 6B valleys in darks
      const isNaturalTone = plan.technique === 'sketch_natural';
      const dkGated = isNaturalTone
        ? clamp01((dk - 0.22) / 0.72)
        : clamp01((dk - 0.08) / 0.90);
      const toothCatch = clamp01(
        (toothVal * (0.62 + toothInfluence * 0.42) + dkGated * 0.96 - 0.14) / 0.82,
      );
      const toneVal = isNaturalTone
        ? clamp01(Math.pow(dkGated, 1.15) * 1.10 + crease * 0.22 * dkGated)
        : clamp01(Math.pow(dk, 0.88) * 1.04 + crease * 0.42);

      const o = i * 4;
      if (palette.isDarkPaper) {
        // Dark paper: chalk lightens the highlights (inverse of darkness!)
        const bright = clamp01(1 - dk);
        const lumChalk = clamp01(Math.pow(bright, 1.22) * 0.96 + crease * 0.20);
        const alpha = clamp01(lumChalk * (0.40 + 0.60 * toothCatch) * palette.toneScale) * aMask;
        d[o] = lr + (dr - lr) * lumChalk;
        d[o + 1] = lg + (dg - lg) * lumChalk;
        d[o + 2] = lb + (db - lb) * lumChalk;
        d[o + 3] = Math.round(alpha * 255);
      } else if (palette.usesColor) {
        const ro = i * 3;
        const sr = plan.rgb[ro];
        const sg = plan.rgb[ro + 1];
        const sb = plan.rgb[ro + 2];
        const mlum = 0.299 * sr + 0.587 * sg + 0.114 * sb;
        // Enrich colored-pencil chroma while keeping authentic cotton-grain paper tooth underneath
        const er = Math.max(0, Math.min(255, Math.round(mlum + (sr - mlum) * 1.48)));
        const eg = Math.max(0, Math.min(255, Math.round(mlum + (sg - mlum) * 1.48)));
        const eb = Math.max(0, Math.min(255, Math.round(mlum + (sb - mlum) * 1.48)));
        const mixG = 0.12 + dk * 0.22;
        d[o] = Math.round(er * (1 - mixG) + lr * mixG);
        d[o + 1] = Math.round(eg * (1 - mixG) + lg * mixG);
        d[o + 2] = Math.round(eb * (1 - mixG) + lb * mixG);
        const alpha = clamp01((0.18 + toneVal * 0.86) * (0.44 + 0.56 * toothCatch) * palette.toneScale) * aMask;
        d[o + 3] = Math.round(alpha * 255);
      } else {
        const t = clamp01(dk);
        d[o] = Math.round(lr + (dr - lr) * t);
        d[o + 1] = Math.round(lg + (dg - lg) * t);
        d[o + 2] = Math.round(lb + (db - lb) * t);
        const alpha = clamp01(toneVal * (0.42 + 0.58 * toothCatch) * palette.toneScale) * aMask;
        d[o + 3] = Math.round(alpha * 255);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
