import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getLiveAudioContext, playRevealChord } from '../../shared/lab/audioUtils';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';
import {
  applyPerspectiveCameraFraming,
  type CameraFramingPreset,
} from '../../shared/StudioCameraControl';
import { disposeSceneAndRenderer } from '../../shared/threeDispose';
import {
  initPrismCore,
  wasmBoxBlurSeparable,
  wasmPaintGradientField,
} from '../../shared/wasm/prismCore';

// ─── Types ──────────────────────────────────────────────────────────────────

type FoilType =
  | 'rainbow_foil'
  | 'gold_leaf'
  | 'holographic_prism'
  | 'silver_frost'
  | 'true_color';

type DeskSurface = 'walnut_table' | 'oak_desk' | 'dark_slate' | 'white_marble';

type CameraMode = 'artist_macro' | 'overhead_desk' | 'hero_angle';

interface FoilSpec {
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  iridescence: number;
  iridescenceIOR: number;
  envMapIntensity: number;
}

interface DeskSpec {
  bg: string;
  baseHex: string;
  grainDark: string;
  grainLight: string;
  roughBase: number;
  roughVar: number;
  frameWoodHex: string;
  frameMetalHex: string;
  frameMetalness: number;
  frameRoughness: number;
  hemiSky: string;
  hemiGround: string;
  hemiInt: number;
  keyColor: string;
  keyInt: number;
  rimColor: string;
  rimInt: number;
  exposure: number;
  envInt: number;
  kind: 'wood' | 'slate' | 'marble';
}

interface ScratchStroke {
  stage: 1 | 2;
  /** Interleaved normalized coords [x0, y0, x1, y1, ...] in [0, 1] */
  pts: Float32Array;
  /** Relative width per point (in normalized canvas fraction) */
  widths: Float32Array;
  /** Cumulative arc length in normalized coords */
  cumLen: Float32Array;
  totalLen: number;
  /** Normalized [0..1] active timeline range */
  travelStart: number;
  tStart: number;
  tEnd: number;
  /** Mean luminance underneath (0..1) */
  avgLum: number;
  /** Mean drawing speed in normalized units per active-unit time */
  speedNorm: number;
}

interface ScratchPlan {
  strokes: ScratchStroke[];
  stage1Count: number;
  stage2Count: number;
  totalLength: number;
  aspect: number;
  sourceCanvas: HTMLCanvasElement;
  buildKey: string;
}

interface EvalState {
  activeP: number;
  isReveal: boolean;
  revealP: number;
  /** Last stroke index fully completed (-1 if before first stroke finishes) */
  completedIdx: number;
  /** Index of stroke currently being drawn or approached */
  activeIdx: number;
  /** True while stylus nib touches board and scratches ink */
  isDrawing: boolean;
  /** Parametric arc fraction [0..1] along active stroke */
  strokeFrac: number;
  /** Normalized nib position [0..1] */
  tipX: number;
  tipY: number;
  /** Normalized tangent direction of current motion */
  dirX: number;
  dirY: number;
  /** Height lift in world units (0 while engraving, >0 during pen-lift) */
  liftY: number;
  /** Relative speed [0..1] for audio modulation */
  speedFactor: number;
  /** Relative engraving pressure [0..1] */
  pressureFactor: number;
  /** Strokes completed count (display metric) */
  drawnCount: number;
  /** Percentage of total ink path carved [0..100] */
  carvedPct: number;
  /** Milestone pop impulse [0..1] */
  milestonePop: number;
}

interface SettledFlake {
  strokeIdx: number;
  x: number;
  y: number;
  rotY: number;
  rotZ: number;
  scale: number;
  tone: number;
}

// ─── Material & Environment Tables ──────────────────────────────────────────

const FOIL_SPECS: Record<FoilType, FoilSpec> = {
  rainbow_foil: {
    metalness: 0.68,
    roughness: 0.21,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
    iridescence: 0.92,
    iridescenceIOR: 1.48,
    envMapIntensity: 1.25,
  },
  gold_leaf: {
    metalness: 0.80,
    roughness: 0.22,
    clearcoat: 0.48,
    clearcoatRoughness: 0.16,
    iridescence: 0.08,
    iridescenceIOR: 1.3,
    envMapIntensity: 1.38,
  },
  holographic_prism: {
    metalness: 0.72,
    roughness: 0.18,
    clearcoat: 0.88,
    clearcoatRoughness: 0.10,
    iridescence: 1.0,
    iridescenceIOR: 1.62,
    envMapIntensity: 1.35,
  },
  silver_frost: {
    metalness: 0.26,
    roughness: 0.34,
    clearcoat: 0.22,
    clearcoatRoughness: 0.28,
    iridescence: 0.0,
    iridescenceIOR: 1.3,
    envMapIntensity: 0.92,
  },
  true_color: {
    metalness: 0.05,
    roughness: 0.40,
    clearcoat: 0.12,
    clearcoatRoughness: 0.32,
    iridescence: 0.0,
    iridescenceIOR: 1.3,
    envMapIntensity: 0.68,
  },
};

const DESK_SPECS: Record<DeskSurface, DeskSpec> = {
  walnut_table: {
    bg: '#16120f',
    baseHex: '#4f3524',
    grainDark: '#26170e',
    grainLight: '#735037',
    roughBase: 0.66,
    roughVar: 0.18,
    frameWoodHex: '#2c1d13',
    frameMetalHex: '#d4af55',
    frameMetalness: 0.88,
    frameRoughness: 0.26,
    hemiSky: '#fff1dc',
    hemiGround: '#241810',
    hemiInt: 0.56,
    keyColor: '#fff5e4',
    keyInt: 2.05,
    rimColor: '#fde68a',
    rimInt: 0.92,
    exposure: 1.06,
    envInt: 0.82,
    kind: 'wood',
  },
  oak_desk: {
    bg: '#dfd5c6',
    baseHex: '#c8a67d',
    grainDark: '#9e7a50',
    grainLight: '#e0c6a2',
    roughBase: 0.72,
    roughVar: 0.16,
    frameWoodHex: '#5c432b',
    frameMetalHex: '#caa453',
    frameMetalness: 0.82,
    frameRoughness: 0.30,
    hemiSky: '#fffdf8',
    hemiGround: '#a89378',
    hemiInt: 0.78,
    keyColor: '#fff9ef',
    keyInt: 1.85,
    rimColor: '#fde6c4',
    rimInt: 0.72,
    exposure: 1.02,
    envInt: 0.78,
    kind: 'wood',
  },
  dark_slate: {
    bg: '#0e1116',
    baseHex: '#232830',
    grainDark: '#15181f',
    grainLight: '#363d49',
    roughBase: 0.76,
    roughVar: 0.18,
    frameWoodHex: '#181c22',
    frameMetalHex: '#d8be7c',
    frameMetalness: 0.90,
    frameRoughness: 0.24,
    hemiSky: '#dbe7fa',
    hemiGround: '#0d1016',
    hemiInt: 0.48,
    keyColor: '#f8fafc',
    keyInt: 2.15,
    rimColor: '#93c5fd',
    rimInt: 0.96,
    exposure: 1.08,
    envInt: 0.88,
    kind: 'slate',
  },
  white_marble: {
    bg: '#e5e3de',
    baseHex: '#eceae4',
    grainDark: '#b8b4aa',
    grainLight: '#f8f7f4',
    roughBase: 0.24,
    roughVar: 0.14,
    frameWoodHex: '#3c2c20',
    frameMetalHex: '#d4b468',
    frameMetalness: 0.88,
    frameRoughness: 0.22,
    hemiSky: '#ffffff',
    hemiGround: '#c4bfb6',
    hemiInt: 0.80,
    keyColor: '#fffcf5',
    keyInt: 1.72,
    rimColor: '#e2e8f0',
    rimInt: 0.68,
    exposure: 1.02,
    envInt: 0.86,
    kind: 'marble',
  },
};

const OVERHEAD_PRESETS: Record<'9:16' | '1:1' | '16:9', CameraFramingPreset> = {
  '9:16': { fov: 40, lookY: 0.04, offsetY: 9.2, offsetZ: 1.55 },
  '1:1': { fov: 40, lookY: 0.04, offsetY: 6.9, offsetZ: 1.15 },
  '16:9': { fov: 40, lookY: 0.04, offsetY: 6.3, offsetZ: 1.05 },
};

const HERO_PRESETS: Record<'9:16' | '1:1' | '16:9', CameraFramingPreset> = {
  '9:16': { fov: 42, lookY: 0.08, offsetY: 6.2, offsetZ: 6.9 },
  '1:1': { fov: 40, lookY: 0.08, offsetY: 4.85, offsetZ: 5.5 },
  '16:9': { fov: 40, lookY: 0.08, offsetY: 4.45, offsetZ: 5.05 },
};

const BOARD_THICKNESS = 0.062;
const BOARD_TOP_Y = BOARD_THICKNESS;
const INK_PLANE_Y = BOARD_TOP_Y + 0.0035;
const FLYING_CURL_COUNT = 30;
const SETTLED_FLAKE_COUNT = 190;

// ─── Deterministic Helpers ──────────────────────────────────────────────────

function hashFloat(seed: number): number {
  let x = (seed * 374761393 + 668265263) | 0;
  x = ((x ^ (x >>> 13)) * 1274126177) | 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeInOutCubic(t: number): number {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

// ─── Image Processing (WASM with Pure JS Fallbacks) ─────────────────────────

function jsBoxBlurSeparable(
  src: Float32Array,
  cols: number,
  rows: number,
  radius: number,
): Float32Array {
  const r = Math.max(0, Math.min(radius, Math.max(cols, rows)));
  if (r === 0) return src.slice();
  const tmp = new Float32Array(cols * rows);
  const dst = new Float32Array(cols * rows);
  const win = 2 * r + 1;

  for (let y = 0; y < rows; y++) {
    const rowOff = y * cols;
    let sum = 0;
    for (let k = -r; k <= r; k++) {
      const cx = k < 0 ? 0 : k >= cols ? cols - 1 : k;
      sum += src[rowOff + cx];
    }
    for (let x = 0; x < cols; x++) {
      tmp[rowOff + x] = sum / win;
      const outX = x - r;
      const inX = x + r + 1;
      sum -= src[rowOff + (outX < 0 ? 0 : outX)];
      sum += src[rowOff + (inX >= cols ? cols - 1 : inX)];
    }
  }

  for (let x = 0; x < cols; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) {
      const cy = k < 0 ? 0 : k >= rows ? rows - 1 : k;
      sum += tmp[cy * cols + x];
    }
    for (let y = 0; y < rows; y++) {
      dst[y * cols + x] = sum / win;
      const outY = y - r;
      const inY = y + r + 1;
      sum -= tmp[(outY < 0 ? 0 : outY) * cols + x];
      sum += tmp[(inY >= rows ? rows - 1 : inY) * cols + x];
    }
  }
  return dst;
}

function boxBlurSep(
  src: Float32Array,
  cols: number,
  rows: number,
  radius: number,
): Float32Array {
  return wasmBoxBlurSeparable(src, cols, rows, radius) ?? jsBoxBlurSeparable(src, cols, rows, radius);
}

function jsGradientField(
  lum: Float32Array,
  w: number,
  h: number,
): { gradMag: Float32Array; tangentAngle: Float32Array } {
  const n = w * h;
  const gradMag = new Float32Array(n);
  const tangentAngle = new Float32Array(n);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const tl = lum[i - w - 1];
      const tc = lum[i - w];
      const tr = lum[i - w + 1];
      const ml = lum[i - 1];
      const mr = lum[i + 1];
      const bl = lum[i + w - 1];
      const bc = lum[i + w];
      const br = lum[i + w + 1];
      const gx = -tl - 2 * ml - bl + tr + 2 * mr + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      gradMag[i] = Math.hypot(gx, gy);
      tangentAngle[i] = Math.atan2(gy, gx) + Math.PI * 0.5;
    }
  }
  return { gradMag, tangentAngle };
}

function computeGradientField(
  lum: Float32Array,
  w: number,
  h: number,
): { gradMag: Float32Array; tangentAngle: Float32Array } {
  return wasmPaintGradientField(lum, w, h) ?? jsGradientField(lum, w, h);
}

function sampleBilinear(field: Float32Array, w: number, h: number, fx: number, fy: number): number {
  const x = fx < 0 ? 0 : fx > w - 1.001 ? w - 1.001 : fx;
  const y = fy < 0 ? 0 : fy > h - 1.001 ? h - 1.001 : fy;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = x - x0;
  const ty = y - y0;
  const idx = y0 * w + x0;
  const v00 = field[idx];
  const v10 = field[idx + 1];
  const v01 = field[idx + w];
  const v11 = field[idx + w + 1];
  return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
}

function sampleTangent(
  cos2: Float32Array,
  sin2: Float32Array,
  w: number,
  h: number,
  fx: number,
  fy: number,
): [number, number] {
  const c2 = sampleBilinear(cos2, w, h, fx, fy);
  const s2 = sampleBilinear(sin2, w, h, fx, fy);
  const ang = 0.5 * Math.atan2(s2, c2);
  return [Math.cos(ang), Math.sin(ang)];
}

// ─── 2-Stage Scratchboard Stroke Extraction ─────────────────────────────────

function makeStrokeFromPoints(
  stage: 1 | 2,
  rawX: number[],
  rawY: number[],
  rawW: number[],
  avgLum: number,
): ScratchStroke | null {
  const count = rawX.length;
  if (count < 2) return null;
  const pts = new Float32Array(count * 2);
  const widths = new Float32Array(count);
  const cumLen = new Float32Array(count);
  let total = 0;
  for (let i = 0; i < count; i++) {
    pts[i * 2] = rawX[i];
    pts[i * 2 + 1] = rawY[i];
    widths[i] = rawW[i];
    if (i > 0) {
      total += Math.hypot(rawX[i] - rawX[i - 1], rawY[i] - rawY[i - 1]);
    }
    cumLen[i] = total;
  }
  if (total < 0.008) return null;
  return {
    stage,
    pts,
    widths,
    cumLen,
    totalLen: total,
    travelStart: 0,
    tStart: 0,
    tEnd: 0,
    avgLum,
    speedNorm: 1,
  };
}

function reverseStroke(s: ScratchStroke): void {
  const n = s.widths.length;
  for (let i = 0, j = n - 1; i < j; i++, j--) {
    const tx = s.pts[i * 2];
    const ty = s.pts[i * 2 + 1];
    s.pts[i * 2] = s.pts[j * 2];
    s.pts[i * 2 + 1] = s.pts[j * 2 + 1];
    s.pts[j * 2] = tx;
    s.pts[j * 2 + 1] = ty;

    const tw = s.widths[i];
    s.widths[i] = s.widths[j];
    s.widths[j] = tw;
  }
  let acc = 0;
  s.cumLen[0] = 0;
  for (let i = 1; i < n; i++) {
    acc += Math.hypot(s.pts[i * 2] - s.pts[(i - 1) * 2], s.pts[i * 2 + 1] - s.pts[(i - 1) * 2 + 1]);
    s.cumLen[i] = acc;
  }
  s.totalLen = acc;
}

function orderStrokesGreedy(strokes: ScratchStroke[], startX: number, startY: number): ScratchStroke[] {
  const n = strokes.length;
  if (n <= 1) return strokes;
  const used = new Uint8Array(n);
  const out: ScratchStroke[] = new Array(n);
  let cx = startX;
  let cy = startY;

  for (let k = 0; k < n; k++) {
    let bestIdx = -1;
    let bestDistSq = Infinity;
    let bestRev = false;

    for (let i = 0; i < n; i++) {
      if (used[i]) continue;
      const s = strokes[i];
      const x0 = s.pts[0];
      const y0 = s.pts[1];
      const dx0 = x0 - cx;
      const dy0 = y0 - cy;
      const d0 = dx0 * dx0 + dy0 * dy0;
      if (d0 < bestDistSq) {
        bestDistSq = d0;
        bestIdx = i;
        bestRev = false;
      }
      const last = s.pts.length - 2;
      const x1 = s.pts[last];
      const y1 = s.pts[last + 1];
      const dx1 = x1 - cx;
      const dy1 = y1 - cy;
      const d1 = dx1 * dx1 + dy1 * dy1;
      if (d1 < bestDistSq) {
        bestDistSq = d1;
        bestIdx = i;
        bestRev = true;
      }
    }

    const chosen = strokes[bestIdx];
    used[bestIdx] = 1;
    if (bestRev) reverseStroke(chosen);
    out[k] = chosen;
    const endOff = chosen.pts.length - 2;
    cx = chosen.pts[endOff];
    cy = chosen.pts[endOff + 1];
  }
  return out;
}

function orderHatchBoustrophedon(strokes: ScratchStroke[], bands = 8): ScratchStroke[] {
  if (strokes.length <= 2) return strokes;
  const buckets: ScratchStroke[][] = Array.from({ length: bands }, () => []);
  for (const s of strokes) {
    const midOff = Math.floor(s.widths.length * 0.5) * 2;
    const my = s.pts[midOff + 1];
    const b = Math.max(0, Math.min(bands - 1, Math.floor(my * bands)));
    buckets[b].push(s);
  }
  const ordered: ScratchStroke[] = [];
  let prevX = 0.08;
  let prevY = 0.08;
  for (let b = 0; b < bands; b++) {
    const band = buckets[b];
    if (band.length === 0) continue;
    // Alternate left-to-right / right-to-left band seeding before local greedy chaining
    const sorted = orderStrokesGreedy(band, prevX, prevY);
    for (const s of sorted) ordered.push(s);
    const last = sorted[sorted.length - 1];
    const endOff = last.pts.length - 2;
    prevX = last.pts[endOff];
    prevY = last.pts[endOff + 1];
  }
  return ordered;
}

function allocateTimelineRange(
  strokes: ScratchStroke[],
  rangeStart: number,
  rangeEnd: number,
  travelWeight: number,
  minTravelFrac: number,
): { prevX: number; prevY: number } {
  if (strokes.length === 0) return { prevX: 0.5, prevY: 0.5 };
  const costs = new Float32Array(strokes.length);
  const travels = new Float32Array(strokes.length);
  let totalCost = 0;
  let px = strokes[0].pts[0];
  let py = strokes[0].pts[1];

  for (let i = 0; i < strokes.length; i++) {
    const s = strokes[i];
    const dist = i === 0 ? 0.04 : Math.hypot(s.pts[0] - px, s.pts[1] - py);
    const tCost = Math.min(0.11, dist * travelWeight) + (i === 0 ? 0.0 : minTravelFrac);
    travels[i] = tCost;
    costs[i] = Math.max(0.012, s.totalLen);
    totalCost += tCost + costs[i];
    const endOff = s.pts.length - 2;
    px = s.pts[endOff];
    py = s.pts[endOff + 1];
  }

  const span = Math.max(1e-4, rangeEnd - rangeStart);
  let cursor = rangeStart;
  for (let i = 0; i < strokes.length; i++) {
    const s = strokes[i];
    const tShare = (travels[i] / totalCost) * span;
    const dShare = (costs[i] / totalCost) * span;
    s.travelStart = cursor;
    s.tStart = cursor + tShare;
    s.tEnd = cursor + tShare + dShare;
    s.speedNorm = s.totalLen / Math.max(1e-5, dShare);
    cursor = s.tEnd;
  }
  return { prevX: px, prevY: py };
}

function solveScratchPlan(
  sourceCanvas: HTMLCanvasElement,
  detailLevel: number,
  hatchDensity: number,
  contrast: number,
): ScratchPlan {
  const safeDetail = Math.max(0.6, Math.min(1.6, detailLevel));
  const safeHatch = Math.max(0.6, Math.min(1.6, hatchDensity));
  const safeContrast = Math.max(0.75, Math.min(1.8, contrast));
  const srcW = Math.max(1, sourceCanvas.width);
  const srcH = Math.max(1, sourceCanvas.height);
  const aspect = srcW / srcH;

  const maxSide = Math.round(Math.max(260, Math.min(440, 320 + safeDetail * 55)));
  const w = srcW >= srcH ? maxSide : Math.max(120, Math.round(maxSide * aspect));
  const h = srcH > srcW ? maxSide : Math.max(120, Math.round(maxSide / Math.max(0.25, aspect)));

  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const tctx = tmp.getContext('2d', { willReadFrequently: true });
  if (!tctx) {
    return {
      strokes: [],
      stage1Count: 0,
      stage2Count: 0,
      totalLength: 0,
      aspect,
      sourceCanvas,
      buildKey: 'empty',
    };
  }
  tctx.imageSmoothingEnabled = true;
  tctx.imageSmoothingQuality = 'high';
  tctx.fillStyle = '#000000';
  tctx.fillRect(0, 0, w, h);
  tctx.drawImage(sourceCanvas, 0, 0, w, h);
  const rgba = tctx.getImageData(0, 0, w, h).data;
  const n = w * h;

  // Luminance with contrast curve around mid-tone so bright areas shine and shadows stay black ink
  const lum = new Float32Array(n);
  const contrastPivot = 0.44;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const a = rgba[o + 3] / 255;
    const raw = (0.2126 * rgba[o] + 0.7152 * rgba[o + 1] + 0.0722 * rgba[o + 2]) / 255 * a;
    const adj = clamp01((raw - contrastPivot) * safeContrast + contrastPivot);
    lum[i] = Math.pow(adj, 0.96);
  }

  // Blur passes (WASM-accelerated with JS fallback)
  const b1 = boxBlurSep(lum, w, h, 1);
  const b3 = boxBlurSep(lum, w, h, 3);

  // Gradient field & tangent angle (WASM-accelerated with JS fallback)
  const { gradMag, tangentAngle } = computeGradientField(b1, w, h);

  // Robust gradient normalization (96th percentile approximation via max damp)
  let maxGrad = 0.001;
  for (let i = 0; i < n; i++) {
    if (gradMag[i] > maxGrad) maxGrad = gradMag[i];
  }
  const gradScale = 1 / Math.max(0.18, maxGrad * 0.62);

  // Build XDoG edge boost: B_3(L) - 0.98 * B_1(L)
  const edgeScore = new Float32Array(n);
  const cos2 = new Float32Array(n);
  const sin2 = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const xdog = b3[i] - 0.98 * b1[i];
    const xdogBoost = clamp01((Math.abs(xdog) - 0.020) * 11.5);
    const gm = clamp01(gradMag[i] * gradScale);
    edgeScore[i] = clamp01(gm * 0.68 + xdogBoost * 0.56);

    // Double-angle smoothing avoids PI discontinuity when interpolating tangents
    const ang2 = tangentAngle[i] * 2;
    const weight = 0.05 + gm;
    cos2[i] = Math.cos(ang2) * weight;
    sin2[i] = Math.sin(ang2) * weight;
  }

  // Smooth the tangent tensor lightly so streamlines glide like a real hand
  const smoothCos2 = boxBlurSep(cos2, w, h, 2);
  const smoothSin2 = boxBlurSep(sin2, w, h, 2);

  // ── Stage 1: Crisp bright contour outlines via RK2 tangent streamlines ──
  const stage1Raw: ScratchStroke[] = [];
  const occW = Math.max(64, Math.round(w * 0.48));
  const occH = Math.max(64, Math.round(h * 0.48));
  const occ = new Uint8Array(occW * occH);

  const seedStep = Math.max(2, Math.round(4.6 / safeDetail));
  const seedThreshold = clamp01(0.32 - (safeDetail - 1.0) * 0.11);
  const followThreshold = seedThreshold * 0.42;

  interface EdgeSeed {
    x: number;
    y: number;
    score: number;
  }
  const seeds: EdgeSeed[] = [];
  for (let y = 3; y < h - 3; y += seedStep) {
    for (let x = 3; x < w - 3; x += seedStep) {
      const sc = edgeScore[y * w + x];
      if (sc >= seedThreshold) {
        seeds.push({ x, y, score: sc });
      }
    }
  }
  seeds.sort((a, b) => b.score - a.score);

  const maxStage1 = Math.round(360 + safeDetail * 240);
  const stepPx = 1.65;
  const maxStepsEachWay = Math.round(28 + safeDetail * 14);
  const normScale = 1 / Math.max(w, h);
  const baseContourW = Math.max(0.0014, 0.0024 * (1.08 - (safeDetail - 0.6) * 0.25));

  const traceHalf = (
    sx: number,
    sy: number,
    sign: 1 | -1,
  ): Array<[number, number, number, number]> => {
    const out: Array<[number, number, number, number]> = [];
    let fx = sx;
    let fy = sy;
    let [tx, ty] = sampleTangent(smoothCos2, smoothSin2, w, h, fx, fy);
    let pdx = tx * sign;
    let pdy = ty * sign;
    let weakStreak = 0;

    for (let step = 0; step < maxStepsEachWay; step++) {
      // RK2 midpoint step in tangent field
      const mx = fx + pdx * stepPx * 0.5;
      const my = fy + pdy * stepPx * 0.5;
      if (mx < 1.5 || my < 1.5 || mx > w - 2.5 || my > h - 2.5) break;

      let [mtx, mty] = sampleTangent(smoothCos2, smoothSin2, w, h, mx, my);
      const dot = mtx * pdx + mty * pdy;
      if (dot < 0) {
        mtx = -mtx;
        mty = -mty;
      }
      if (step > 0 && Math.abs(dot) < 0.28) break;

      const nx = fx + mtx * stepPx;
      const ny = fy + mty * stepPx;
      if (nx < 1.5 || ny < 1.5 || nx > w - 2.5 || ny > h - 2.5) break;

      const sc = sampleBilinear(edgeScore, w, h, nx, ny);
      if (sc < followThreshold) {
        weakStreak++;
        if (weakStreak > 2) break;
      } else {
        weakStreak = 0;
      }

      if (step >= 3) {
        const ox = Math.floor((nx / w) * occW);
        const oy = Math.floor((ny / h) * occH);
        if (occ[oy * occW + ox] === 1) break;
      }

      const lv = sampleBilinear(b1, w, h, nx, ny);
      out.push([nx, ny, sc, lv]);
      fx = nx;
      fy = ny;
      pdx = mtx;
      pdy = mty;
    }
    return out;
  };

  for (const seed of seeds) {
    if (stage1Raw.length >= maxStage1) break;
    const ox = Math.floor((seed.x / w) * occW);
    const oy = Math.floor((seed.y / h) * occH);
    if (occ[oy * occW + ox] === 1) continue;

    const back = traceHalf(seed.x, seed.y, -1);
    const fwd = traceHalf(seed.x, seed.y, 1);
    const totalPts = back.length + 1 + fwd.length;
    if (totalPts < 4) continue;

    const rawX: number[] = new Array(totalPts);
    const rawY: number[] = new Array(totalPts);
    const rawW: number[] = new Array(totalPts);
    let lumSum = 0;

    let idx = 0;
    for (let i = back.length - 1; i >= 0; i--) {
      const [px, py, sc, lv] = back[i];
      rawX[idx] = px / w;
      rawY[idx] = py / h;
      rawW[idx] = sc * 0.55 + lv * 0.45;
      lumSum += lv;
      idx++;
    }
    const seedLum = b1[seed.y * w + seed.x];
    rawX[idx] = seed.x / w;
    rawY[idx] = seed.y / h;
    rawW[idx] = seed.score * 0.55 + seedLum * 0.45;
    lumSum += seedLum;
    idx++;
    for (let i = 0; i < fwd.length; i++) {
      const [px, py, sc, lv] = fwd[i];
      rawX[idx] = px / w;
      rawY[idx] = py / h;
      rawW[idx] = sc * 0.55 + lv * 0.45;
      lumSum += lv;
      idx++;
    }

    // Apply tapered burin entry/exit width
    for (let i = 0; i < totalPts; i++) {
      const u = i / Math.max(1, totalPts - 1);
      const taper = Math.pow(Math.sin(u * Math.PI), 0.55);
      rawW[i] = baseContourW * (0.55 + 0.95 * rawW[i]) * (0.35 + 0.75 * taper);
    }

    const stroke = makeStrokeFromPoints(1, rawX, rawY, rawW, lumSum / totalPts);
    if (!stroke) continue;

    // Mark occupancy halo so duplicate contours stay crisp and uncluttered
    for (let i = 0; i < totalPts; i++) {
      const gx = Math.min(occW - 1, Math.max(0, Math.floor(rawX[i] * occW)));
      const gy = Math.min(occH - 1, Math.max(0, Math.floor(rawY[i] * occH)));
      occ[gy * occW + gx] = 1;
      if (gx > 0) occ[gy * occW + gx - 1] = 1;
      if (gx + 1 < occW) occ[gy * occW + gx + 1] = 1;
      if (gy > 0) occ[(gy - 1) * occW + gx] = 1;
      if (gy + 1 < occH) occ[(gy + 1) * occW + gx] = 1;
    }

    stage1Raw.push(stroke);
  }

  // ── Stage 2: Tapered brightness-driven parallel & cross-hatch engraving ──
  const stage2Primary: ScratchStroke[] = [];
  const stage2Cross: ScratchStroke[] = [];
  const stage2Sparkle: ScratchStroke[] = [];

  const generateHatchPass = (opts: {
    angleDeg: number;
    spacingNorm: number;
    lumThreshold: number;
    widthScale: number;
    maxSegLenNorm: number;
    targetList: ScratchStroke[];
    phaseSeed: number;
    maxStrokes: number;
  }): void => {
    const rad = (opts.angleDeg * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    const nx = -dy;
    const ny = dx;

    const diag = Math.hypot(1, 1);
    const halfSpan = diag * 0.56;
    const stepNorm = Math.max(0.008, normScale * 2.2);
    const spacing = Math.max(0.0068, opts.spacingNorm);
    const wobbleAmp = spacing * 0.065;

    let lineIdx = 0;
    for (let perp = -halfSpan; perp <= halfSpan; perp += spacing) {
      if (opts.targetList.length >= opts.maxStrokes) break;
      const ox = 0.5 + nx * perp;
      const oy = 0.5 + ny * perp;

      let activeX: number[] = [];
      let activeY: number[] = [];
      let activeW: number[] = [];
      let activeLumSum = 0;
      let segLen = 0;
      let gapGrace = 0;

      const flush = (): void => {
        const cnt = activeX.length;
        if (cnt >= 2 && segLen >= 0.012) {
          for (let i = 0; i < cnt; i++) {
            const u = i / Math.max(1, cnt - 1);
            const env = Math.pow(Math.sin(u * Math.PI), 0.45);
            activeW[i] *= 0.28 + 0.86 * env;
          }
          const st = makeStrokeFromPoints(2, activeX, activeY, activeW, activeLumSum / cnt);
          if (st) opts.targetList.push(st);
        }
        activeX = [];
        activeY = [];
        activeW = [];
        activeLumSum = 0;
        segLen = 0;
        gapGrace = 0;
      };

      for (let t = -halfSpan; t <= halfSpan; t += stepNorm) {
        const wave = Math.sin(t * 26.0 + lineIdx * 1.7 + opts.phaseSeed) * wobbleAmp;
        const px = ox + dx * t + nx * wave;
        const py = oy + dy * t + ny * wave;

        if (px < 0.015 || px > 0.985 || py < 0.015 || py > 0.985) {
          flush();
          continue;
        }

        const lv = sampleBilinear(b1, w, h, px * (w - 1), py * (h - 1));
        if (lv >= opts.lumThreshold) {
          gapGrace = 0;
          const strength = clamp01((lv - opts.lumThreshold) / Math.max(0.1, 1 - opts.lumThreshold));
          const wVal = spacing * opts.widthScale * (0.20 + 0.96 * Math.pow(strength, 1.08));
          if (activeX.length > 0) {
            segLen += Math.hypot(px - activeX[activeX.length - 1], py - activeY[activeY.length - 1]);
          }
          activeX.push(px);
          activeY.push(py);
          activeW.push(wVal);
          activeLumSum += lv;

          if (segLen >= opts.maxSegLenNorm) {
            flush();
          }
        } else if (activeX.length > 0) {
          gapGrace++;
          if (gapGrace > 1) flush();
        }
      }
      flush();
      lineIdx++;
    }
  };

  // Primary diagonal engraving hatch (covers mid-tones to blazing highlights)
  const primarySpacing = 0.0112 / safeHatch;
  generateHatchPass({
    angleDeg: -37,
    spacingNorm: primarySpacing,
    lumThreshold: 0.16,
    widthScale: 0.72,
    maxSegLenNorm: 0.34,
    targetList: stage2Primary,
    phaseSeed: 0.4,
    maxStrokes: Math.round(980 * safeHatch),
  });

  // Orthogonal-ish diamond cross-hatch for bright areas (lum > 0.54)
  const crossSpacing = (0.0135 / safeHatch);
  generateHatchPass({
    angleDeg: 51,
    spacingNorm: crossSpacing,
    lumThreshold: 0.54,
    widthScale: 0.66,
    maxSegLenNorm: 0.24,
    targetList: stage2Cross,
    phaseSeed: 2.1,
    maxStrokes: Math.round(520 * safeHatch),
  });

  // Fine horizontal specular polish pass for peak highlights (eye catchlights, sun, foil blooms)
  generateHatchPass({
    angleDeg: 8,
    spacingNorm: 0.0108 / safeHatch,
    lumThreshold: 0.80,
    widthScale: 0.88,
    maxSegLenNorm: 0.18,
    targetList: stage2Sparkle,
    phaseSeed: 4.3,
    maxStrokes: Math.round(280 * safeHatch),
  });

  // Order Stage 1 & Stage 2 ergonomically so stylus flows naturally like a human artist
  const orderedStage1 = orderStrokesGreedy(stage1Raw, 0.28, 0.26);
  const last1 =
    orderedStage1.length > 0
      ? {
          x: orderedStage1[orderedStage1.length - 1].pts[orderedStage1[orderedStage1.length - 1].pts.length - 2],
          y: orderedStage1[orderedStage1.length - 1].pts[orderedStage1[orderedStage1.length - 1].pts.length - 1],
        }
      : { x: 0.1, y: 0.1 };

  const orderedPrimary = orderHatchBoustrophedon(stage2Primary, 8);
  const orderedCross = orderHatchBoustrophedon(stage2Cross, 6);
  const orderedSparkle = orderStrokesGreedy(stage2Sparkle, last1.x, last1.y);

  const stage2All = [...orderedPrimary, ...orderedCross, ...orderedSparkle];

  // Allocate exact 2-stage timeline: Stage 1 = [0..0.32], Stage 2 = [0.32..1.00]
  if (orderedStage1.length > 0 && stage2All.length > 0) {
    allocateTimelineRange(orderedStage1, 0.0, 0.32, 0.28, 0.0005);
    allocateTimelineRange(stage2All, 0.32, 1.0, 0.22, 0.0003);
  } else if (orderedStage1.length > 0) {
    allocateTimelineRange(orderedStage1, 0.0, 1.0, 0.28, 0.0005);
  } else if (stage2All.length > 0) {
    allocateTimelineRange(stage2All, 0.0, 1.0, 0.22, 0.0003);
  }

  const strokes = [...orderedStage1, ...stage2All];
  let totalLength = 0;
  for (const s of strokes) totalLength += s.totalLen;

  return {
    strokes,
    stage1Count: orderedStage1.length,
    stage2Count: stage2All.length,
    totalLength,
    aspect,
    sourceCanvas,
    buildKey: `${srcW}x${srcH}|${safeDetail.toFixed(2)}|${safeHatch.toFixed(2)}|${safeContrast.toFixed(2)}`,
  };
}

// ─── Stroke & Timeline Evaluation (100% Deterministic, Scrub-Safe) ──────────

function sampleStrokeAtLen(
  stroke: ScratchStroke,
  dist: number,
): { x: number; y: number; dx: number; dy: number } {
  const n = stroke.widths.length;
  if (n < 2 || dist <= 0) {
    const dx = stroke.pts[2] - stroke.pts[0];
    const dy = stroke.pts[3] - stroke.pts[1];
    const l = Math.hypot(dx, dy) || 1;
    return { x: stroke.pts[0], y: stroke.pts[1], dx: dx / l, dy: dy / l };
  }
  if (dist >= stroke.totalLen) {
    const o = (n - 1) * 2;
    const dx = stroke.pts[o] - stroke.pts[o - 2];
    const dy = stroke.pts[o + 1] - stroke.pts[o - 1];
    const l = Math.hypot(dx, dy) || 1;
    return { x: stroke.pts[o], y: stroke.pts[o + 1], dx: dx / l, dy: dy / l };
  }
  // Binary search cumulative length
  let lo = 0;
  let hi = n - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (stroke.cumLen[mid] <= dist) lo = mid;
    else hi = mid;
  }
  const segLen = Math.max(1e-6, stroke.cumLen[hi] - stroke.cumLen[lo]);
  const f = (dist - stroke.cumLen[lo]) / segLen;
  const x0 = stroke.pts[lo * 2];
  const y0 = stroke.pts[lo * 2 + 1];
  const x1 = stroke.pts[hi * 2];
  const y1 = stroke.pts[hi * 2 + 1];
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l = Math.hypot(dx, dy) || 1;
  return {
    x: x0 + dx * f,
    y: y0 + dy * f,
    dx: dx / l,
    dy: dy / l,
  };
}

function evaluatePlanAt(
  plan: ScratchPlan,
  timeSec: number,
  activeDur: number,
  isPreview: boolean,
): EvalState {
  const strokes = plan.strokes;
  const total = strokes.length;
  if (total === 0) {
    return {
      activeP: isPreview ? 1 : 0,
      isReveal: isPreview,
      revealP: isPreview ? 1 : 0,
      completedIdx: -1,
      activeIdx: -1,
      isDrawing: false,
      strokeFrac: 0,
      tipX: 0.5,
      tipY: 0.5,
      dirX: 1,
      dirY: 0,
      liftY: 0.3,
      speedFactor: 0,
      pressureFactor: 0,
      drawnCount: 0,
      carvedPct: isPreview ? 100 : 0,
      milestonePop: 0,
    };
  }

  if (isPreview || timeSec >= activeDur) {
    const revealP = isPreview ? 1 : clamp01((timeSec - activeDur) / 1.4);
    const last = strokes[total - 1];
    const eo = last.pts.length - 2;
    return {
      activeP: 1,
      isReveal: true,
      revealP,
      completedIdx: total - 1,
      activeIdx: total - 1,
      isDrawing: false,
      strokeFrac: 1,
      tipX: last.pts[eo],
      tipY: last.pts[eo + 1],
      dirX: 0.7,
      dirY: 0.7,
      liftY: 0.32,
      speedFactor: 0,
      pressureFactor: 0,
      drawnCount: total,
      carvedPct: 100,
      milestonePop: isPreview ? 0 : Math.max(0, 1 - Math.abs(timeSec - activeDur) / 0.55),
    };
  }

  const p = clamp01(timeSec / Math.max(0.1, activeDur));

  // Binary search stroke containing p in [travelStart, tEnd]
  let lo = 0;
  let hi = total - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (strokes[mid].tEnd < p) lo = mid + 1;
    else hi = mid;
  }
  const s = strokes[lo];
  const prevEnd = lo > 0 ? strokes[lo - 1] : null;

  // Milestone impulse at stage transitions (32% outlines done, 100% done)
  const stagePop = Math.max(0, 1 - Math.abs(p - 0.32) / 0.032) * 0.75;

  if (p < s.tStart && s.tStart > s.travelStart) {
    // Pen-lift travel arc between previous stroke end and current stroke start
    const u = clamp01((p - s.travelStart) / (s.tStart - s.travelStart));
    const easeU = easeInOutCubic(u);
    const sx = prevEnd ? prevEnd.pts[prevEnd.pts.length - 2] : s.pts[0];
    const sy = prevEnd ? prevEnd.pts[prevEnd.pts.length - 1] : s.pts[1];
    const ex = s.pts[0];
    const ey = s.pts[1];
    const travelDist = Math.hypot(ex - sx, ey - sy);
    const dx = ex - sx;
    const dy = ey - sy;
    const l = Math.hypot(dx, dy) || 1;
    const liftMax = Math.min(0.28, 0.065 + travelDist * 0.42);
    const liftY = Math.sin(u * Math.PI) * liftMax;
    const carvedPct = Math.min(99.9, p * 100);
    return {
      activeP: p,
      isReveal: false,
      revealP: 0,
      completedIdx: lo - 1,
      activeIdx: lo,
      isDrawing: false,
      strokeFrac: 0,
      tipX: sx + dx * easeU,
      tipY: sy + dy * easeU,
      dirX: dx / l,
      dirY: dy / l,
      liftY,
      speedFactor: 0,
      pressureFactor: 0,
      drawnCount: lo,
      carvedPct,
      milestonePop: stagePop,
    };
  }

  // Active engraving cut locked 1:1 on the board surface
  const frac = clamp01((p - s.tStart) / Math.max(1e-6, s.tEnd - s.tStart));
  const dist = frac * s.totalLen;
  const pose = sampleStrokeAtLen(s, dist);
  const speedNorm = clamp01(s.speedNorm * 0.055);
  const pressure = clamp01(0.35 + s.avgLum * 0.65);

  return {
    activeP: p,
    isReveal: false,
    revealP: 0,
    completedIdx: lo - 1,
    activeIdx: lo,
    isDrawing: true,
    strokeFrac: frac,
    tipX: pose.x,
    tipY: pose.y,
    dirX: pose.dx,
    dirY: pose.dy,
    liftY: 0,
    speedFactor: speedNorm,
    pressureFactor: pressure,
    drawnCount: lo + 1,
    carvedPct: Math.min(99.9, p * 100),
    milestonePop: stagePop,
  };
}

// ─── Procedural Textures: Foil Layers, Matte Ink Coat, Desk Surfaces ────────

function buildFoilCanvas(
  foilType: FoilType,
  sourceCanvas: HTMLCanvasElement,
  outW: number,
  outH: number,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = outW;
  c.height = outH;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (foilType === 'true_color') {
    ctx.drawImage(sourceCanvas, 0, 0, outW, outH);
    // Slight vibrancy boost so uncovered RGB pops sharply against matte black ink
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = 0.22;
    ctx.drawImage(sourceCanvas, 0, 0, outW, outH);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    return c;
  }

  if (foilType === 'rainbow_foil') {
    const g = ctx.createLinearGradient(0, 0, outW, outH);
    g.addColorStop(0.0, '#ff3366');
    g.addColorStop(0.16, '#ff8a00');
    g.addColorStop(0.32, '#ffe600');
    g.addColorStop(0.49, '#22e58b');
    g.addColorStop(0.66, '#00d2ff');
    g.addColorStop(0.83, '#6366f1');
    g.addColorStop(1.0, '#ec4899');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, outW, outH);

    // Subtle holographic diagonal sheen bands
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 6; i++) {
      const bx = (i / 5) * outW * 1.2 - outW * 0.1;
      const band = ctx.createLinearGradient(bx - outW * 0.12, 0, bx + outW * 0.18, outH * 0.5);
      band.addColorStop(0, 'rgba(255,255,255,0)');
      band.addColorStop(0.5, i % 2 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(255,250,210,0.18)');
      band.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = band;
      ctx.fillRect(0, 0, outW, outH);
    }
    ctx.restore();
  } else if (foilType === 'gold_leaf') {
    const g = ctx.createLinearGradient(0, outH * 0.1, outW, outH * 0.9);
    g.addColorStop(0.0, '#b87d14');
    g.addColorStop(0.22, '#facc15');
    g.addColorStop(0.38, '#fef08a');
    g.addColorStop(0.58, '#d97706');
    g.addColorStop(0.76, '#fde047');
    g.addColorStop(1.0, '#a16207');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, outW, outH);

    // Brushed metallic micro-lines
    ctx.save();
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 420; i++) {
      const y = hashFloat(i * 19 + 3) * outH;
      const alpha = 0.05 + hashFloat(i * 31 + 7) * 0.11;
      ctx.strokeStyle = i % 2 === 0 ? `rgba(255,251,220,${alpha})` : `rgba(120,65,8,${alpha})`;
      ctx.beginPath();
      ctx.moveTo(0, y - outH * 0.04);
      ctx.lineTo(outW, y + outH * 0.04);
      ctx.stroke();
    }
    ctx.restore();
  } else if (foilType === 'holographic_prism') {
    const g1 = ctx.createLinearGradient(0, 0, outW, outH);
    g1.addColorStop(0.0, '#00f5ff');
    g1.addColorStop(0.25, '#8b5cf6');
    g1.addColorStop(0.52, '#f43f8e');
    g1.addColorStop(0.78, '#fbbf24');
    g1.addColorStop(1.0, '#22d3ee');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, outW, outH);

    // Secondary oil-slick radial blooms
    const blooms: Array<[number, number, number, string]> = [
      [0.24, 0.30, 0.45, 'rgba(34,211,238,0.55)'],
      [0.74, 0.25, 0.42, 'rgba(232,121,249,0.50)'],
      [0.52, 0.72, 0.50, 'rgba(250,204,21,0.48)'],
      [0.18, 0.78, 0.38, 'rgba(99,102,241,0.52)'],
    ];
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const [bx, by, br, col] of blooms) {
      const rg = ctx.createRadialGradient(
        bx * outW,
        by * outH,
        0,
        bx * outW,
        by * outH,
        br * Math.max(outW, outH),
      );
      rg.addColorStop(0, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, outW, outH);
    }
    ctx.restore();
  } else {
    // Classic crisp silver-frost clayboard scratchboard
    const g = ctx.createLinearGradient(0, 0, outW, outH);
    g.addColorStop(0.0, '#e5e9f0');
    g.addColorStop(0.32, '#f9fafc');
    g.addColorStop(0.65, '#dce2ea');
    g.addColorStop(1.0, '#f4f6f9');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, outW, outH);
  }

  // Fine foil grain for realistic gleam
  const img = ctx.getImageData(0, 0, outW, outH);
  const d = img.data;
  const grainAmp = foilType === 'silver_frost' ? 6 : 9;
  for (let i = 0; i < d.length; i += 4) {
    const g = (hashFloat((i >> 2) + 911) - 0.5) * grainAmp;
    d[i] = Math.max(0, Math.min(255, d[i] + g));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + g));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + g));
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function buildInkBaseCanvas(outW: number, outH: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = outW;
  c.height = outH;
  const ctx = c.getContext('2d')!;
  // Velvety matte-black India ink (not pure flat #000000 so studio light reveals tactile surface)
  ctx.fillStyle = '#0d0f14';
  ctx.fillRect(0, 0, outW, outH);

  // Subtle clayboard matte tooth micro-speckle
  const img = ctx.getImageData(0, 0, outW, outH);
  const d = img.data;
  const pixCount = outW * outH;
  for (let i = 0; i < pixCount; i++) {
    const n = (hashFloat(i * 3 + 17) - 0.5) * 9;
    const o = i * 4;
    d[o] = Math.max(4, Math.min(34, 14 + n));
    d[o + 1] = Math.max(5, Math.min(36, 15 + n));
    d[o + 2] = Math.max(7, Math.min(42, 20 + n));
    d[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function buildDeskTextures(spec: DeskSpec): {
  colorTex: THREE.CanvasTexture;
  roughTex: THREE.CanvasTexture;
} {
  const size = 512;
  const cCol = document.createElement('canvas');
  cCol.width = size;
  cCol.height = size;
  const ctx = cCol.getContext('2d')!;

  const cRgh = document.createElement('canvas');
  cRgh.width = size;
  cRgh.height = size;
  const rctx = cRgh.getContext('2d')!;

  ctx.fillStyle = spec.baseHex;
  ctx.fillRect(0, 0, size, size);
  const rVal = Math.round(clamp01(spec.roughBase) * 255);
  rctx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
  rctx.fillRect(0, 0, size, size);

  if (spec.kind === 'wood') {
    // Organic planks with subtle wood fiber streaks
    const plankCount = 4;
    const plankH = size / plankCount;
    for (let p = 0; p < plankCount; p++) {
      const py = p * plankH;
      const shade = (hashFloat(p * 17 + 5) - 0.5) * 0.10;
      ctx.fillStyle = shade > 0 ? spec.grainLight : spec.grainDark;
      ctx.globalAlpha = Math.abs(shade) * 1.6;
      ctx.fillRect(0, py, size, plankH);
      ctx.globalAlpha = 1;

      // Fiber lines
      for (let i = 0; i < 65; i++) {
        const y = py + hashFloat(p * 101 + i * 7) * plankH;
        const h = 0.8 + hashFloat(p * 43 + i * 13) * 3.0;
        const dark = hashFloat(i * 23 + p) > 0.42;
        ctx.fillStyle = dark ? spec.grainDark : spec.grainLight;
        ctx.globalAlpha = 0.08 + hashFloat(i * 31 + p * 11) * 0.16;
        ctx.fillRect(0, y, size, h);

        const rv = Math.round(clamp01(spec.roughBase + (dark ? spec.roughVar : -spec.roughVar * 0.6)) * 255);
        rctx.fillStyle = `rgba(${rv},${rv},${rv},0.22)`;
        rctx.fillRect(0, y, size, h);
      }
      ctx.globalAlpha = 1;
      // Plank seam
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(0, py, size, 1.5);
    }
  } else if (spec.kind === 'slate') {
    // Honed slate mottling + fine mineral speckles
    for (let i = 0; i < 160; i++) {
      const rx = hashFloat(i * 19 + 3) * size;
      const ry = hashFloat(i * 29 + 7) * size;
      const rad = 24 + hashFloat(i * 11) * 76;
      const g = ctx.createRadialGradient(rx, ry, 0, rx, ry, rad);
      const col = i % 2 === 0 ? spec.grainLight : spec.grainDark;
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = g;
      ctx.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);

      const rv = Math.round(clamp01(spec.roughBase + (i % 2 === 0 ? -spec.roughVar : spec.roughVar * 0.7)) * 255);
      rctx.globalAlpha = 0.16;
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.beginPath();
      rctx.arc(rx, ry, rad * 0.65, 0, Math.PI * 2);
      rctx.fill();
    }
    ctx.globalAlpha = 1;
    rctx.globalAlpha = 1;
  } else {
    // Carrara white marble soft veins
    for (let v = 0; v < 22; v++) {
      ctx.save();
      ctx.strokeStyle = v % 3 === 0 ? '#a8a29e' : '#c6c3bc';
      ctx.lineWidth = 0.8 + hashFloat(v * 13 + 3) * 3.8;
      ctx.globalAlpha = 0.12 + hashFloat(v * 7) * 0.22;
      ctx.beginPath();
      let vx = hashFloat(v * 31) * size;
      let vy = 0;
      ctx.moveTo(vx, vy);
      for (let s = 1; s <= 12; s++) {
        vx += (hashFloat(v * 97 + s * 17) - 0.35) * 65;
        vy = (s / 12) * size;
        ctx.lineTo(vx, vy);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  const colorTex = new THREE.CanvasTexture(cCol);
  colorTex.wrapS = THREE.RepeatWrapping;
  colorTex.wrapT = THREE.RepeatWrapping;
  colorTex.repeat.set(3, 3);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = 4;

  const roughTex = new THREE.CanvasTexture(cRgh);
  roughTex.wrapS = THREE.RepeatWrapping;
  roughTex.wrapT = THREE.RepeatWrapping;
  roughTex.repeat.set(3, 3);
  roughTex.anisotropy = 4;

  return { colorTex, roughTex };
}

// ─── Incremental + Scrub-Safe Ink Mask Drawing ──────────────────────────────

function drawStrokeSegmentRange(
  ctx: CanvasRenderingContext2D,
  stroke: ScratchStroke,
  w: number,
  h: number,
  fromFrac: number,
  toFrac: number,
): void {
  const n = stroke.widths.length;
  if (n < 2 || toFrac <= fromFrac) return;
  const maxDim = Math.max(w, h);
  const startDist = clamp01(fromFrac) * stroke.totalLen;
  const endDist = clamp01(toFrac) * stroke.totalLen;

  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,1)';

  let prevX = 0;
  let prevY = 0;
  let prevW = 1;
  let started = false;

  for (let i = 0; i < n; i++) {
    const d = stroke.cumLen[i];
    const px = stroke.pts[i * 2] * w;
    const py = stroke.pts[i * 2 + 1] * h;
    const pw = Math.max(0.95, stroke.widths[i] * maxDim);

    const rawPrevW = i > 0 ? Math.max(0.95, stroke.widths[i - 1] * maxDim) : pw;
    if (d < startDist) {
      prevX = px;
      prevY = py;
      prevW = pw;
      continue;
    }

    if (!started) {
      if (i > 0 && d > startDist) {
        const segLen = Math.max(1e-6, d - stroke.cumLen[i - 1]);
        const t = clamp01((startDist - stroke.cumLen[i - 1]) / segLen);
        const startRawX = stroke.pts[(i - 1) * 2] * w;
        const startRawY = stroke.pts[(i - 1) * 2 + 1] * h;
        prevX = startRawX + (px - startRawX) * t;
        prevY = startRawY + (py - startRawY) * t;
        prevW = rawPrevW + (pw - rawPrevW) * t;
      } else {
        prevX = px;
        prevY = py;
        prevW = pw;
      }
      started = true;
      if (d <= startDist) continue;
    }

    if (d >= endDist) {
      if (i > 0) {
        const prevCum = Math.max(startDist, stroke.cumLen[i - 1]);
        const segLen = Math.max(1e-6, d - stroke.cumLen[i - 1]);
        const t = clamp01((endDist - stroke.cumLen[i - 1]) / segLen);
        const ex = stroke.pts[(i - 1) * 2] * w + (px - stroke.pts[(i - 1) * 2] * w) * t;
        const ey = stroke.pts[(i - 1) * 2 + 1] * h + (py - stroke.pts[(i - 1) * 2 + 1] * h) * t;
        const ew = rawPrevW + (pw - rawPrevW) * t;
        if (endDist > prevCum) {
          ctx.lineWidth = (prevW + ew) * 0.5;
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
      }
      break;
    }

    ctx.lineWidth = (prevW + pw) * 0.5;
    ctx.beginPath();
    ctx.moveTo(prevX, prevY);
    ctx.lineTo(px, py);
    ctx.stroke();

    prevX = px;
    prevY = py;
    prevW = pw;
  }

  ctx.restore();
}

// ─── Physical Angled Engraving Stylus Builder (Tip Locked at 0,0,0) ─────────

function createEngravingStylusGroup(): THREE.Group {
  const root = new THREE.Group();
  // Tilt natural artist grip ~34° from vertical leaning toward (+X, +Z) so carved art stays clear
  const body = new THREE.Group();
  body.rotation.set(0.42, 0.25, -0.52);
  root.add(body);

  // 1. Hardened steel sharp nib (tip exact at local 0,0,0!)
  const nibPts = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.011, 0.06),
    new THREE.Vector2(0.026, 0.16),
    new THREE.Vector2(0.044, 0.28),
    new THREE.Vector2(0.044, 0.34),
  ];
  const nibGeo = new THREE.LatheGeometry(nibPts, 24);
  const nibMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9dee6,
    metalness: 0.96,
    roughness: 0.12,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
  });
  const nib = new THREE.Mesh(nibGeo, nibMat);
  nib.castShadow = true;
  body.add(nib);

  // 2. Knurled brass/chrome chuck collet + tapered ferrule
  const ferrulePts = [
    new THREE.Vector2(0.042, 0.33),
    new THREE.Vector2(0.062, 0.35),
    new THREE.Vector2(0.066, 0.44),
    new THREE.Vector2(0.058, 0.46),
    new THREE.Vector2(0.068, 0.50),
    new THREE.Vector2(0.072, 0.68),
    new THREE.Vector2(0.066, 0.72),
  ];
  const ferruleGeo = new THREE.LatheGeometry(ferrulePts, 24);
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4af55,
    metalness: 0.92,
    roughness: 0.22,
    clearcoat: 0.6,
  });
  const ferrule = new THREE.Mesh(ferruleGeo, brassMat);
  ferrule.castShadow = true;
  body.add(ferrule);

  // Chrome collar ring accent
  const ringMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.069, 0.008, 12, 24),
    nibMat,
  );
  ringMesh.rotation.x = Math.PI * 0.5;
  ringMesh.position.y = 0.56;
  body.add(ringMesh);

  // 3. Turned ergonomic rosewood/ebony handle
  const handlePts = [
    new THREE.Vector2(0.064, 0.71),
    new THREE.Vector2(0.082, 0.86),
    new THREE.Vector2(0.094, 1.12),
    new THREE.Vector2(0.086, 1.48),
    new THREE.Vector2(0.074, 1.98),
    new THREE.Vector2(0.060, 2.38),
    new THREE.Vector2(0.044, 2.52),
  ];
  const handleGeo = new THREE.LatheGeometry(handlePts, 24);
  const handleMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b1f18,
    metalness: 0.06,
    roughness: 0.28,
    clearcoat: 0.78,
    clearcoatRoughness: 0.14,
  });
  const handle = new THREE.Mesh(handleGeo, handleMat);
  handle.castShadow = true;
  body.add(handle);

  // Brass end pommel cap
  const pommel = new THREE.Mesh(
    new THREE.SphereGeometry(0.044, 18, 12),
    brassMat,
  );
  pommel.position.y = 2.52;
  pommel.scale.set(1, 0.78, 1);
  pommel.castShadow = true;
  body.add(pommel);

  return root;
}

// Curved thin shaving/curl geometry for matte-black scratch flakes
function createScratchCurlGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.032, 0.011, 5, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = (x + 0.016) / 0.032;
    const z = Math.sin(t * Math.PI * 1.45) * 0.0085;
    const twist = (t - 0.5) * 0.004;
    pos.setXYZ(i, x, y + twist, z);
  }
  geo.rotateX(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function buildSettledFlakes(plan: ScratchPlan): SettledFlake[] {
  const strokes = plan.strokes;
  if (strokes.length === 0) return [];
  const out: SettledFlake[] = [];
  const stride = Math.max(1, Math.floor(strokes.length / SETTLED_FLAKE_COUNT));
  for (let i = 0; i < strokes.length && out.length < SETTLED_FLAKE_COUNT; i += stride) {
    const s = strokes[i];
    const seed = i * 53 + 17;
    const u = 0.25 + hashFloat(seed) * 0.65;
    const pt = sampleStrokeAtLen(s, u * s.totalLen);
    // Scatter lightly perpendicular to stroke tangent
    const side = hashFloat(seed + 3) > 0.5 ? 1 : -1;
    const dist = 0.012 + hashFloat(seed + 7) * 0.048;
    const fx = Math.max(0.02, Math.min(0.98, pt.x - pt.dy * side * dist));
    const fy = Math.max(0.02, Math.min(0.98, pt.y + pt.dx * side * dist));
    out.push({
      strokeIdx: i,
      x: fx,
      y: fy,
      rotY: hashFloat(seed + 11) * Math.PI * 2,
      rotZ: (hashFloat(seed + 13) - 0.5) * 0.45,
      scale: 0.48 + hashFloat(seed + 19) * 0.85,
      tone: 0.08 + hashFloat(seed + 23) * 0.09,
    });
  }
  return out;
}

// ─── Web Audio ASMR Metallic Scratch Synth (Live + Offline 48 kHz) ──────────

let cachedScratchBuf: AudioBuffer | null = null;
let cachedScratchSr = 0;
const masterLimiterMap = new WeakMap<BaseAudioContext, DynamicsCompressorNode>();

function getMasterLimiter(ctx: BaseAudioContext): AudioNode {
  let comp = masterLimiterMap.get(ctx);
  if (!comp) {
    comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-5, 0);
    comp.knee.setValueAtTime(6, 0);
    comp.ratio.setValueAtTime(4.5, 0);
    comp.attack.setValueAtTime(0.002, 0);
    comp.release.setValueAtTime(0.06, 0);
    comp.connect(ctx.destination);
    masterLimiterMap.set(ctx, comp);
  }
  return comp;
}

function getScratchNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (cachedScratchBuf && cachedScratchSr === ctx.sampleRate && ctx instanceof AudioContext) {
    return cachedScratchBuf;
  }
  const len = Math.floor(ctx.sampleRate * 1.4);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  let prev = 0;
  for (let i = 0; i < len; i++) {
    // High-pass tilted crisp white noise + deterministic fine ink-flake micro-transients
    const w = hashFloat(i * 13 + 7) * 2 - 1;
    const hp = w - prev * 0.62;
    prev = w;
    const flake = hashFloat(i * 29 + 19) > 0.992 ? (hashFloat(i * 41) * 2 - 1) * 0.85 : 0;
    ch[i] = Math.max(-1, Math.min(1, hp * 0.72 + flake));
  }
  if (ctx instanceof AudioContext) {
    cachedScratchBuf = buf;
    cachedScratchSr = ctx.sampleRate;
  }
  return buf;
}

function scheduleScratchGrain(
  ctx: BaseAudioContext,
  buf: AudioBuffer,
  when: number,
  durSec: number,
  vol: number,
  speedFactor: number,
  pressureFactor: number,
  offsetSec: number,
  jitter: number,
): void {
  const dur = Math.max(0.022, durSec);
  const end = when + dur;
  const centerHz = Math.max(
    2600,
    Math.min(4800, (2750 + speedFactor * 1650 + pressureFactor * 300) * jitter),
  );
  const gainPeak = Math.max(0.0002, vol * (0.14 + speedFactor * 0.16 + pressureFactor * 0.14));

  const src = ctx.createBufferSource();
  src.buffer = buf;

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(centerHz, when);
  bp.frequency.linearRampToValueAtTime(Math.max(2400, centerHz * 0.92), end);
  bp.Q.setValueAtTime(2.6, when);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, when);
  env.gain.linearRampToValueAtTime(gainPeak, when + Math.min(0.008, dur * 0.22));
  env.gain.exponentialRampToValueAtTime(0.0001, end);

  src.connect(bp);
  bp.connect(env);
  env.connect(getMasterLimiter(ctx));

  if (ctx instanceof AudioContext) {
    src.onended = () => {
      try {
        src.disconnect();
        bp.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };
  }
  const safeOff = Math.max(0, Math.min(Math.max(0, buf.duration - dur - 0.02), offsetSec));
  src.start(when, safeOff, dur + 0.01);
}

async function renderOfflineScratchAudio(opts: {
  plan: ScratchPlan;
  durationSec: number;
  holdSec: number;
  soundVol: number;
}): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const sr = 48000;
  const total = Math.max(1, opts.durationSec);
  const vol = Math.max(0, Math.min(1, opts.soundVol / 100));
  if (vol <= 0.005 || opts.plan.strokes.length === 0) return null;

  const ctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr);
  const noiseBuf = getScratchNoiseBuffer(ctx);
  const activeDur = Math.max(0.4, total - Math.max(0.4, opts.holdSec));

  // Sample grains only during active drawing strokes — strictly silent during pen-lifts!
  const grainStep = Math.max(0.048, activeDur / 1050);
  let idx = 0;
  for (let t = 0.0; t < activeDur - 0.03; t += grainStep) {
    const ev = evaluatePlanAt(opts.plan, t, activeDur, false);
    if (!ev.isDrawing) {
      idx++;
      continue;
    }
    const maxDur = Math.max(0.022, activeDur - t);
    const dur = Math.min(maxDur, grainStep * 1.18);
    const off = (idx * 0.137) % Math.max(0.1, noiseBuf.duration - dur - 0.02);
    const jitter = 0.94 + ((idx * 179) % 13) * 0.01;
    scheduleScratchGrain(ctx, noiseBuf, t, dur, vol, ev.speedFactor, ev.pressureFactor, off, jitter);
    idx++;
  }

  // Warm reveal chord synced right when final scratch completes
  const chordStart = Math.max(0.1, activeDur);
  const master = getMasterLimiter(ctx);
  [293.66, 369.99, 440.0, 587.33].forEach((freq, ci) => {
    const start = chordStart + ci * 0.06;
    if (start >= total - 0.12) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(vol * 0.065, start + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, Math.min(total, start + 0.92));
    osc.connect(env);
    env.connect(master);
    osc.start(start);
    osc.stop(Math.min(total, start + 0.98));
  });

  return ctx.startRendering();
}

// ─── Renderer Factory ───────────────────────────────────────────────────────

function createScratchBoardRenderer(): LabRendererHandle {
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let pmrem: THREE.PMREMGenerator | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;

  let hemiLight: THREE.HemisphereLight | null = null;
  let keyLight: THREE.DirectionalLight | null = null;
  let rimLight: THREE.DirectionalLight | null = null;

  let deskMesh: THREE.Mesh | null = null;
  let deskColorTex: THREE.CanvasTexture | null = null;
  let deskRoughTex: THREE.CanvasTexture | null = null;

  let boardGroup: THREE.Group | null = null;
  let cardBody: THREE.Mesh | null = null;
  let foilMesh: THREE.Mesh | null = null;
  let foilMat: THREE.MeshPhysicalMaterial | null = null;
  let foilTex: THREE.CanvasTexture | null = null;
  let inkMesh: THREE.Mesh | null = null;
  let inkMat: THREE.MeshStandardMaterial | null = null;
  let inkTex: THREE.CanvasTexture | null = null;
  let frameGroup: THREE.Group | null = null;
  let frameWoodMat: THREE.MeshStandardMaterial | null = null;
  let frameMetalMat: THREE.MeshStandardMaterial | null = null;

  let stylusGroup: THREE.Group | null = null;
  let flyingCurlsMesh: THREE.InstancedMesh | null = null;
  let settledFlakesMesh: THREE.InstancedMesh | null = null;

  // Offscreen canvases for incremental scratch mask
  let inkBaseCanvas: HTMLCanvasElement | null = null;
  let inkWorkCanvas: HTMLCanvasElement | null = null;
  let inkWorkCtx: CanvasRenderingContext2D | null = null;
  let texW = 1280;
  let texH = 1280;

  let sourceCanvas: HTMLCanvasElement | null = null;
  let plan: ScratchPlan | null = null;
  let settledFlakes: SettledFlake[] = [];
  let slabW = 3.2;
  let slabD = 3.2;

  // Incremental draw cursor state
  let drawnPlanKey = '';
  let drawnCompletedIdx = -1;
  let drawnPartialIdx = -1;
  let drawnPartialFrac = 0;

  // Cached scene appearance keys
  let lastDeskKey = '';
  let lastFoilKey = '';

  // Audio scheduler tracking
  let lastAudioTime = -1;
  let lastGrainAt = -1;

  // Scratch math objects (avoid per-frame allocations)
  const dummy = new THREE.Object3D();
  const colScratch = new THREE.Color();
  const macroLookTarget = new THREE.Vector3(0, BOARD_TOP_Y, 0);
  const macroPosTarget = new THREE.Vector3(0, 5, 4);

  const ensurePlan = (params: Record<string, unknown>): ScratchPlan => {
    const detail = Number(params.detailLevel ?? 1.0);
    const hatch = Number(params.hatchDensity ?? 1.0);
    const contrast = Number(params.contrast ?? 1.15);
    if (!sourceCanvas) {
      return (
        plan ?? {
          strokes: [],
          stage1Count: 0,
          stage2Count: 0,
          totalLength: 0,
          aspect: 1,
          sourceCanvas: document.createElement('canvas'),
          buildKey: 'empty',
        }
      );
    }
    const key = `${sourceCanvas.width}x${sourceCanvas.height}|${Math.max(0.6, Math.min(1.6, detail)).toFixed(2)}|${Math.max(0.6, Math.min(1.6, hatch)).toFixed(2)}|${Math.max(0.75, Math.min(1.8, contrast)).toFixed(2)}`;
    if (plan && plan.buildKey === key && plan.sourceCanvas === sourceCanvas) {
      return plan;
    }
    plan = solveScratchPlan(sourceCanvas, detail, hatch, contrast);
    settledFlakes = buildSettledFlakes(plan);
    drawnPlanKey = '';
    drawnCompletedIdx = -1;
    drawnPartialIdx = -1;
    drawnPartialFrac = 0;
    return plan;
  };

  const resetInkCanvas = (): void => {
    if (!inkWorkCtx || !inkBaseCanvas) return;
    inkWorkCtx.save();
    inkWorkCtx.globalCompositeOperation = 'source-over';
    inkWorkCtx.clearRect(0, 0, texW, texH);
    inkWorkCtx.drawImage(inkBaseCanvas, 0, 0, texW, texH);
    inkWorkCtx.restore();
    drawnCompletedIdx = -1;
    drawnPartialIdx = -1;
    drawnPartialFrac = 0;
  };

  const syncInkCanvasToState = (curPlan: ScratchPlan, ev: EvalState, isPreview: boolean): void => {
    if (!inkWorkCtx || !inkWorkCanvas || !inkTex) return;
    const strokes = curPlan.strokes;
    const key = `${curPlan.buildKey}|${texW}x${texH}`;

    if (key !== drawnPlanKey) {
      resetInkCanvas();
      drawnPlanKey = key;
    }

    if (isPreview || ev.isReveal) {
      if (drawnCompletedIdx < strokes.length - 1) {
        for (let i = Math.max(0, drawnCompletedIdx + 1); i < strokes.length; i++) {
          drawStrokeSegmentRange(inkWorkCtx, strokes[i], texW, texH, 0, 1);
        }
        drawnCompletedIdx = strokes.length - 1;
        drawnPartialIdx = -1;
        drawnPartialFrac = 0;
        inkTex.needsUpdate = true;
      }
      return;
    }

    // Detect backward seek (scrub-safe reset & catch up!)
    const targetCompleted = ev.completedIdx;
    const targetPartialIdx = ev.isDrawing ? ev.activeIdx : -1;
    const targetPartialFrac = ev.isDrawing ? ev.strokeFrac : 0;

    const wentBackward =
      targetCompleted < drawnCompletedIdx ||
      (targetCompleted === drawnCompletedIdx &&
        ((drawnPartialIdx >= 0 && targetPartialIdx < 0) ||
          (targetPartialIdx >= 0 && targetPartialIdx < drawnPartialIdx) ||
          (targetPartialIdx === drawnPartialIdx && targetPartialFrac < drawnPartialFrac - 1e-5)));

    if (wentBackward) {
      resetInkCanvas();
    }

    let dirty = false;

    // Complete previous partial stroke if we moved past it
    if (drawnPartialIdx >= 0 && drawnPartialIdx <= targetCompleted) {
      drawStrokeSegmentRange(inkWorkCtx, strokes[drawnPartialIdx], texW, texH, drawnPartialFrac, 1);
      drawnCompletedIdx = Math.max(drawnCompletedIdx, drawnPartialIdx);
      drawnPartialIdx = -1;
      drawnPartialFrac = 0;
      dirty = true;
    }

    // Draw newly completed full strokes incrementally
    for (let i = Math.max(0, drawnCompletedIdx + 1); i <= targetCompleted; i++) {
      drawStrokeSegmentRange(inkWorkCtx, strokes[i], texW, texH, 0, 1);
      drawnCompletedIdx = i;
      dirty = true;
    }

    // Draw partial tip segment incrementally
    if (targetPartialIdx >= 0 && targetPartialFrac > 0) {
      const startF = drawnPartialIdx === targetPartialIdx ? drawnPartialFrac : 0;
      if (targetPartialFrac > startF) {
        drawStrokeSegmentRange(
          inkWorkCtx,
          strokes[targetPartialIdx],
          texW,
          texH,
          startF,
          targetPartialFrac,
        );
        drawnPartialIdx = targetPartialIdx;
        drawnPartialFrac = targetPartialFrac;
        dirty = true;
      }
    }

    if (dirty) {
      inkTex.needsUpdate = true;
    }
  };

  const ensureScene = (w: number, h: number): void => {
    if (renderer) return;

    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    scene.background = new THREE.Color('#16120f');

    pmrem = new THREE.PMREMGenerator(renderer);
    envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;

    camera = new THREE.PerspectiveCamera(40, w / Math.max(1, h), 0.1, 80);

    hemiLight = new THREE.HemisphereLight('#fff1dc', '#241810', 0.56);
    scene.add(hemiLight);

    keyLight = new THREE.DirectionalLight('#fff5e4', 2.05);
    keyLight.position.set(4.6, 8.2, 4.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 1.5;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -5.5;
    keyLight.shadow.camera.right = 5.5;
    keyLight.shadow.camera.top = 5.5;
    keyLight.shadow.camera.bottom = -5.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    rimLight = new THREE.DirectionalLight('#fde68a', 0.92);
    rimLight.position.set(-5.0, 5.2, -4.6);
    scene.add(rimLight);

    // Desk tabletop plane
    deskMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 42),
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.68,
        metalness: 0.02,
      }),
    );
    deskMesh.rotation.x = -Math.PI * 0.5;
    deskMesh.position.y = 0;
    deskMesh.receiveShadow = true;
    scene.add(deskMesh);

    // Scratchboard card + frame + ink coating group
    boardGroup = new THREE.Group();
    scene.add(boardGroup);

    cardBody = new THREE.Mesh(
      new THREE.BoxGeometry(1, BOARD_THICKNESS, 1),
      new THREE.MeshStandardMaterial({
        color: '#1b1d24',
        roughness: 0.85,
        metalness: 0.05,
      }),
    );
    cardBody.position.y = BOARD_THICKNESS * 0.5;
    cardBody.castShadow = true;
    cardBody.receiveShadow = true;
    boardGroup.add(cardBody);

    foilMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.68,
      roughness: 0.21,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
      iridescence: 0.92,
      iridescenceIOR: 1.48,
      envMapIntensity: 1.25,
      fog: false,
    });
    foilMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), foilMat);
    foilMesh.rotation.x = -Math.PI * 0.5;
    foilMesh.position.y = BOARD_TOP_Y + 0.001;
    foilMesh.receiveShadow = true;
    foilMesh.renderOrder = 1;
    boardGroup.add(foilMesh);

    inkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      transparent: true,
      depthWrite: false,
      roughness: 0.91,
      metalness: 0.03,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      fog: false,
    });
    inkMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), inkMat);
    inkMesh.rotation.x = -Math.PI * 0.5;
    inkMesh.position.y = INK_PLANE_Y;
    inkMesh.receiveShadow = true;
    inkMesh.renderOrder = 2;
    boardGroup.add(inkMesh);

    // Subtle tabletop wood & brass border trim
    frameGroup = new THREE.Group();
    frameWoodMat = new THREE.MeshStandardMaterial({
      color: '#2c1d13',
      roughness: 0.42,
      metalness: 0.05,
    });
    frameMetalMat = new THREE.MeshStandardMaterial({
      color: '#d4af55',
      roughness: 0.25,
      metalness: 0.88,
    });
    for (const name of ['fN', 'fS', 'fW', 'fE'] as const) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.088, 1), frameWoodMat);
      m.name = name;
      m.castShadow = true;
      m.receiveShadow = true;
      frameGroup.add(m);
    }
    for (const name of ['bN', 'bS', 'bW', 'bE'] as const) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.094, 1), frameMetalMat);
      m.name = name;
      m.castShadow = true;
      m.receiveShadow = true;
      frameGroup.add(m);
    }
    boardGroup.add(frameGroup);

    // Physical angled steel engraving stylus
    stylusGroup = createEngravingStylusGroup();
    stylusGroup.visible = false;
    scene.add(stylusGroup);

    // Deterministic flying curls & settled board shavings
    const curlGeo = createScratchCurlGeometry();
    const curlMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    flyingCurlsMesh = new THREE.InstancedMesh(curlGeo, curlMat, FLYING_CURL_COUNT);
    flyingCurlsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    flyingCurlsMesh.count = 0;
    flyingCurlsMesh.castShadow = false;
    flyingCurlsMesh.renderOrder = 3;
    scene.add(flyingCurlsMesh);

    settledFlakesMesh = new THREE.InstancedMesh(
      curlGeo,
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.92,
        metalness: 0.03,
        side: THREE.DoubleSide,
      }),
      SETTLED_FLAKE_COUNT,
    );
    settledFlakesMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    settledFlakesMesh.count = 0;
    settledFlakesMesh.renderOrder = 3;
    scene.add(settledFlakesMesh);
  };

  const applyDeskSurface = (deskId: DeskSurface, bgOverride: string): void => {
    if (!scene || !renderer || !deskMesh || !hemiLight || !keyLight || !rimLight || !frameWoodMat || !frameMetalMat) {
      return;
    }
    const spec = DESK_SPECS[deskId] ?? DESK_SPECS.walnut_table;
    const hasCustom = Boolean(bgOverride && bgOverride !== 'auto');
    const key = `${deskId}|${hasCustom ? bgOverride : 'auto'}`;
    if (key === lastDeskKey) return;
    lastDeskKey = key;

    const bgColor = hasCustom ? bgOverride : spec.bg;
    scene.background = new THREE.Color(bgColor);
    scene.fog = new THREE.FogExp2(bgColor, 0.022);
    renderer.toneMappingExposure = spec.exposure;
    scene.environmentIntensity = spec.envInt;

    hemiLight.color.set(spec.hemiSky);
    hemiLight.groundColor.set(spec.hemiGround);
    hemiLight.intensity = spec.hemiInt;
    keyLight.color.set(spec.keyColor);
    keyLight.intensity = spec.keyInt;
    rimLight.color.set(spec.rimColor);
    rimLight.intensity = spec.rimInt;

    frameWoodMat.color.set(spec.frameWoodHex);
    frameMetalMat.color.set(spec.frameMetalHex);
    frameMetalMat.metalness = spec.frameMetalness;
    frameMetalMat.roughness = spec.frameRoughness;

    const dMat = deskMesh.material as THREE.MeshStandardMaterial;
    deskColorTex?.dispose();
    deskRoughTex?.dispose();
    const { colorTex, roughTex } = buildDeskTextures(spec);
    deskColorTex = colorTex;
    deskRoughTex = roughTex;
    dMat.map = deskColorTex;
    dMat.roughnessMap = deskRoughTex;
    dMat.color.set(hasCustom ? new THREE.Color(bgOverride).lerp(new THREE.Color('#ffffff'), 0.35) : '#ffffff');
    dMat.roughness = 1.0;
    dMat.needsUpdate = true;
  };

  const ensureFoilTexture = (foilType: FoilType): void => {
    if (!foilMat || !sourceCanvas) return;
    const key = `${foilType}|${texW}x${texH}|${sourceCanvas.width}x${sourceCanvas.height}`;
    if (key === lastFoilKey && foilTex) return;
    lastFoilKey = key;

    const spec = FOIL_SPECS[foilType] ?? FOIL_SPECS.rainbow_foil;
    foilMat.metalness = spec.metalness;
    foilMat.roughness = spec.roughness;
    foilMat.clearcoat = spec.clearcoat;
    foilMat.clearcoatRoughness = spec.clearcoatRoughness;
    foilMat.iridescence = spec.iridescence;
    foilMat.iridescenceIOR = spec.iridescenceIOR;
    foilMat.envMapIntensity = spec.envMapIntensity;

    const canvas = buildFoilCanvas(foilType, sourceCanvas, texW, texH);
    foilTex?.dispose();
    foilTex = new THREE.CanvasTexture(canvas);
    foilTex.colorSpace = THREE.SRGBColorSpace;
    foilTex.anisotropy = Math.min(8, renderer?.capabilities.getMaxAnisotropy() ?? 4);
    foilMat.map = foilTex;
    foilMat.needsUpdate = true;
  };

  const rebuildBoardDimensions = (): void => {
    if (!cardBody || !foilMesh || !inkMesh || !frameGroup) return;
    cardBody.scale.set(slabW, 1, slabD);
    foilMesh.scale.set(slabW, slabD, 1);
    inkMesh.scale.set(slabW, slabD, 1);

    const woodW = 0.085;
    const brassW = 0.022;
    const outerW = slabW + (woodW + brassW) * 2;
    const outerD = slabD + (woodW + brassW) * 2;

    const bN = frameGroup.getObjectByName('bN') as THREE.Mesh | undefined;
    const bS = frameGroup.getObjectByName('bS') as THREE.Mesh | undefined;
    const bW = frameGroup.getObjectByName('bW') as THREE.Mesh | undefined;
    const bE = frameGroup.getObjectByName('bE') as THREE.Mesh | undefined;
    if (bN) { bN.scale.set(slabW + brassW * 2, 1, brassW); bN.position.set(0, 0.044, -slabD * 0.5 - brassW * 0.5); }
    if (bS) { bS.scale.set(slabW + brassW * 2, 1, brassW); bS.position.set(0, 0.044, slabD * 0.5 + brassW * 0.5); }
    if (bW) { bW.scale.set(brassW, 1, slabD + brassW * 2); bW.position.set(-slabW * 0.5 - brassW * 0.5, 0.044, 0); }
    if (bE) { bE.scale.set(brassW, 1, slabD + brassW * 2); bE.position.set(slabW * 0.5 + brassW * 0.5, 0.044, 0); }

    const fN = frameGroup.getObjectByName('fN') as THREE.Mesh | undefined;
    const fS = frameGroup.getObjectByName('fS') as THREE.Mesh | undefined;
    const fW = frameGroup.getObjectByName('fW') as THREE.Mesh | undefined;
    const fE = frameGroup.getObjectByName('fE') as THREE.Mesh | undefined;
    const offZ = slabD * 0.5 + brassW + woodW * 0.5;
    const offX = slabW * 0.5 + brassW + woodW * 0.5;
    if (fN) { fN.scale.set(outerW, 1, woodW); fN.position.set(0, 0.041, -offZ); }
    if (fS) { fS.scale.set(outerW, 1, woodW); fS.position.set(0, 0.041, offZ); }
    if (fW) { fW.scale.set(woodW, 1, outerD - woodW * 2); fW.position.set(-offX, 0.041, 0); }
    if (fE) { fE.scale.set(woodW, 1, outerD - woodW * 2); fE.position.set(offX, 0.041, 0); }
  };

  const updateDustInstances = (
    showDust: boolean,
    ev: EvalState,
    timeSec: number,
    isPreview: boolean,
  ): void => {
    if (!flyingCurlsMesh || !settledFlakesMesh) return;
    if (!showDust) {
      flyingCurlsMesh.count = 0;
      settledFlakesMesh.count = 0;
      return;
    }

    // 1. Settled matte-black shavings resting near already-scratched strokes
    let sCount = 0;
    const limitIdx = isPreview || ev.isReveal ? 999999 : ev.completedIdx;
    for (let i = 0; i < settledFlakes.length && sCount < SETTLED_FLAKE_COUNT; i++) {
      const f = settledFlakes[i];
      if (f.strokeIdx > limitIdx) break;
      const wx = (f.x - 0.5) * slabW;
      const wz = (f.y - 0.5) * slabD;
      dummy.position.set(wx, INK_PLANE_Y + 0.004, wz);
      dummy.rotation.set(0.08, f.rotY, f.rotZ);
      dummy.scale.setScalar(f.scale);
      dummy.updateMatrix();
      settledFlakesMesh.setMatrixAt(sCount, dummy.matrix);
      colScratch.setRGB(f.tone, f.tone, f.tone * 1.08);
      settledFlakesMesh.setColorAt(sCount, colScratch);
      sCount++;
    }
    settledFlakesMesh.count = sCount;
    settledFlakesMesh.instanceMatrix.needsUpdate = true;
    if (settledFlakesMesh.instanceColor) settledFlakesMesh.instanceColor.needsUpdate = true;

    // 2. Active flying matte-black curls flaking directly off the engraving nib
    if (isPreview || ev.isReveal || !ev.isDrawing) {
      flyingCurlsMesh.count = 0;
      return;
    }

    const tipWx = (ev.tipX - 0.5) * slabW;
    const tipWz = (ev.tipY - 0.5) * slabD;
    let fCount = 0;
    const baseSeed = Math.floor(timeSec * 28) * 19 + ev.activeIdx * 7;

    for (let i = 0; i < FLYING_CURL_COUNT; i++) {
      const age = ((timeSec * 3.1 + hashFloat(i * 41 + 11)) % 1.0) * 0.42;
      const s = baseSeed + i * 31;
      const spread = (hashFloat(s + 3) - 0.5) * 1.85;
      const speed = 0.28 + hashFloat(s + 7) * 0.62;
      const baseAngle = Math.atan2(-ev.dirY, -ev.dirX) + spread;
      const vx = Math.cos(baseAngle) * speed;
      const vz = Math.sin(baseAngle) * speed;
      const vy = 0.42 + hashFloat(s + 13) * 0.48;

      const x = tipWx + vx * age;
      const z = tipWz + vz * age;
      const y = Math.max(INK_PLANE_Y + 0.005, INK_PLANE_Y + 0.008 + vy * age - 1.9 * age * age);
      const scale = Math.max(0.25, (0.62 + hashFloat(s + 17) * 0.85) * (1 - age * 1.35));

      dummy.position.set(x, y, z);
      dummy.rotation.set(
        age * (6 + hashFloat(s + 23) * 8),
        hashFloat(s + 29) * Math.PI * 2 + age * 7,
        age * (5 + hashFloat(s + 37) * 6),
      );
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      flyingCurlsMesh.setMatrixAt(fCount, dummy.matrix);
      const shade = 0.06 + hashFloat(s + 41) * 0.11;
      colScratch.setRGB(shade, shade, shade * 1.12);
      flyingCurlsMesh.setColorAt(fCount, colScratch);
      fCount++;
    }
    flyingCurlsMesh.count = fCount;
    flyingCurlsMesh.instanceMatrix.needsUpdate = true;
    if (flyingCurlsMesh.instanceColor) flyingCurlsMesh.instanceColor.needsUpdate = true;
  };

  return {
    getBaseDurationSec: (params, holdSec) => {
      const act = Math.max(12, Math.min(120, Number(params.activeDuration ?? 46)));
      return act + Math.max(0.5, holdSec);
    },
    getSummaryMeta: (params) => {
      const planNow = plan;
      const foil = String(params.foilType ?? 'rainbow_foil');
      const foilNames: Record<string, string> = {
        rainbow_foil: 'Arcoíris',
        gold_leaf: 'Oro cepillado',
        holographic_prism: 'Holográfico',
        silver_frost: 'Plata clásica',
        true_color: 'Color real',
      };
      const count = planNow ? planNow.strokes.length : 0;
      return `${foilNames[foil] ?? 'Foil'} · ${count.toLocaleString('en-US')} trazos`;
    },
    getPhaseLabel: (prog, isReveal, params) => {
      if (isReveal) return 'Lámina completa · 100%';
      const detail = Number(params.detailLevel ?? 1.0);
      if (prog < 0.32) {
        return `Grabando contornos · ${Math.round((prog / 0.32) * 100)}% (${detail.toFixed(1)}×)`;
      }
      return `Trama y sombreado · ${Math.round(prog * 100)}%`;
    },
    prepare: async (ctx, params) => {
      await initPrismCore();

      sourceCanvas = ctx.processed.preparedCanvas;
      const aspect = Math.max(0.32, Math.min(3.1, ctx.processed.width / Math.max(1, ctx.processed.height)));
      const area = 10.6;
      slabW = Math.sqrt(area * aspect);
      slabD = slabW / aspect;
      if (slabW > 3.95) {
        slabW = 3.95;
        slabD = slabW / aspect;
      }
      if (slabD > 4.25) {
        slabD = 4.25;
        slabW = slabD * aspect;
      }

      // High-res square-texel ink & foil textures (major side 1408 px, anisotropy <= 8)
      const hiSide = 1408;
      texW = aspect >= 1 ? hiSide : Math.max(512, Math.round(hiSide * aspect));
      texH = aspect < 1 ? hiSide : Math.max(512, Math.round(hiSide / aspect));
      texW = Math.min(1536, texW);
      texH = Math.min(1536, texH);

      ensureScene(ctx.width, ctx.height);
      rebuildBoardDimensions();

      inkBaseCanvas = buildInkBaseCanvas(texW, texH);
      inkWorkCanvas = document.createElement('canvas');
      inkWorkCanvas.width = texW;
      inkWorkCanvas.height = texH;
      inkWorkCtx = inkWorkCanvas.getContext('2d');

      inkTex?.dispose();
      inkTex = new THREE.CanvasTexture(inkWorkCanvas);
      inkTex.colorSpace = THREE.SRGBColorSpace;
      inkTex.anisotropy = Math.min(8, renderer?.capabilities.getMaxAnisotropy() ?? 4);
      if (inkMat) {
        inkMat.map = inkTex;
        inkMat.needsUpdate = true;
      }

      lastFoilKey = '';
      drawnPlanKey = '';
      lastAudioTime = -1;
      lastGrainAt = -1;
      plan = null;
      ensurePlan(params);
      resetInkCanvas();
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, params, isPreview }) => {
      const w = canvas.width;
      const h = canvas.height;
      const ctx = canvas.getContext('2d');
      if (!ctx || !sourceCanvas) {
        return { eyebrowText: 'SCRATCHBOARD 3D', headlineText: 'READY' };
      }

      ensureScene(w, h);
      if (renderer!.domElement.width !== w || renderer!.domElement.height !== h) {
        renderer!.setSize(w, h, false);
      }

      const curPlan = ensurePlan(params);
      const foilType = (params.foilType as FoilType) || 'rainbow_foil';
      const deskSurface = (params.deskSurface as DeskSurface) || 'walnut_table';
      const cameraMode = (params.cameraMode as CameraMode) || 'artist_macro';
      const cameraZoom = Math.max(0.75, Math.min(1.45, Number(params.cameraZoom ?? 1.0)));
      const showStylus = Boolean(params.showStylus ?? true);
      const showDust = Boolean(params.showDust ?? true);

      applyDeskSurface(deskSurface, config.sceneBgColor || 'auto');
      ensureFoilTexture(foilType);

      const safeHold = Math.max(0.5, holdSec);
      const activeDur = Math.max(0.4, durationSec - safeHold);
      const ev = evaluatePlanAt(curPlan, timeSec, activeDur, isPreview);

      // Update incremental / scrub-safe matte-black ink coating
      syncInkCanvasToState(curPlan, ev, isPreview);

      // Update stylus position 1:1 locked to active nib tip
      if (stylusGroup) {
        if (!showStylus || isPreview) {
          stylusGroup.visible = false;
        } else if (ev.isReveal) {
          // Gracefully pull stylus out of frame to bottom-right desk resting pose
          const out = easeOutCubic(clamp01(ev.revealP * 1.4));
          const sx = (ev.tipX - 0.5) * slabW;
          const sz = (ev.tipY - 0.5) * slabD;
          stylusGroup.visible = out < 0.99;
          stylusGroup.position.set(
            sx + out * (slabW * 0.95 + 1.4),
            INK_PLANE_Y + 0.08 + out * 0.65,
            sz + out * (slabD * 0.72 + 1.0),
          );
          stylusGroup.rotation.set(0, out * 0.35, 0);
        } else {
          const sx = (ev.tipX - 0.5) * slabW;
          const sz = (ev.tipY - 0.5) * slabD;
          stylusGroup.visible = true;
          stylusGroup.position.set(sx, INK_PLANE_Y + ev.liftY, sz);
          // Subtle natural wrist tilt following stroke angle
          stylusGroup.rotation.set(ev.dirY * 0.08, -ev.dirX * 0.06, -ev.dirX * 0.05);
        }
      }

      // Deterministic dust curls & settled flakes
      updateDustInstances(showDust, ev, timeSec, isPreview);

      // Camera framing across 9:16, 1:1, and 16:9 with generous overlay margins
      const aspectKey: '9:16' | '1:1' | '16:9' =
        h > w * 1.15 ? '9:16' : w > h * 1.15 ? '16:9' : '1:1';
      camera!.aspect = w / Math.max(1, h);

      const basePresets = cameraMode === 'overhead_desk' ? OVERHEAD_PRESETS : HERO_PRESETS;
      const preset = basePresets[aspectKey];
      const padW = slabW + 0.36;
      const padD = slabD + 0.36;
      const sizeBoost = Math.max(
        1,
        padD / (aspectKey === '9:16' ? 3.55 : aspectKey === '1:1' ? 3.15 : 3.25),
        padW / (aspectKey === '9:16' ? 2.85 : 3.85),
      );
      applyPerspectiveCameraFraming(camera!, preset, sizeBoost, cameraZoom);

      if (cameraMode === 'artist_macro' && !isPreview) {
        // Gentle close-up tracking of active tip, smoothly pulling back to full reveal after 82%
        const tipWx = (ev.tipX - 0.5) * slabW;
        const tipWz = (ev.tipY - 0.5) * slabD;
        const pullOut = ev.isReveal ? 1.0 : smoothstep(0.80, 1.0, ev.activeP);
        const macroWeight = 1.0 - easeInOutCubic(pullOut);

        const fullPosY = camera!.position.y;
        const fullPosZ = camera!.position.z;

        const closeDist = Math.max(2.6, Math.min(4.2, 3.35 / Math.max(0.75, cameraZoom)));
        const lookX = tipWx * 0.62 * macroWeight;
        const lookZ = tipWz * 0.62 * macroWeight;

        macroLookTarget.set(lookX, BOARD_TOP_Y, lookZ);
        macroPosTarget.set(
          lookX + 0.35 * macroWeight,
          THREE.MathUtils.lerp(fullPosY, closeDist * 0.92, macroWeight * 0.78),
          THREE.MathUtils.lerp(fullPosZ, lookZ + closeDist * 0.86, macroWeight * 0.78),
        );
        camera!.position.copy(macroPosTarget);
        camera!.lookAt(macroLookTarget);
      } else if (ev.isReveal && !isPreview) {
        // Slight celebratory gleaming tilt sweep on hero/overhead reveal
        const glide = easeOutCubic(ev.revealP);
        const baseY = camera!.position.y;
        const baseZ = camera!.position.z;
        camera!.position.set(
          Math.sin(glide * Math.PI) * 0.42,
          THREE.MathUtils.lerp(baseY, baseY * 0.97, glide),
          THREE.MathUtils.lerp(baseZ, baseZ * 0.96, glide),
        );
        camera!.lookAt(0, BOARD_TOP_Y, 0);
      }

      renderer!.render(scene!, camera!);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(renderer!.domElement, 0, 0, w, h);

      // Universal English canvas overlays
      const pctStr = `${Math.round(ev.carvedPct)}%`;
      const strokeLabel = `${ev.drawnCount.toLocaleString('en-US')} STROKES`;
      if (ev.isReveal) {
        return {
          eyebrowText: strokeLabel,
          headlineText: 'SCRATCH COMPLETE',
          highlightHeadline: true,
          milestonePop: ev.milestonePop,
        };
      }
      const stageTag = ev.activeP < 0.32 ? 'OUTLINES' : 'ENGRAVING';
      return {
        eyebrowText: `${stageTag} · ${strokeLabel}`,
        headlineText: pctStr,
        highlightHeadline: false,
        milestonePop: ev.milestonePop,
      };
    },
    onLiveAudioTick: ({ prevTime, curTime, durationSec, holdSec, soundVol }) => {
      if (soundVol <= 1 || !plan || plan.strokes.length === 0) return;
      if (curTime < prevTime || (lastAudioTime >= 0 && curTime < lastAudioTime - 0.05)) {
        lastGrainAt = -1;
      }
      lastAudioTime = curTime;

      const activeDur = Math.max(0.4, durationSec - Math.max(0.5, holdSec));
      if (curTime >= activeDur) return;

      const ev = evaluatePlanAt(plan, curTime, activeDur, false);
      if (!ev.isDrawing) return; // Strictly silent during pen-lifts!

      if (lastGrainAt >= 0 && curTime - lastGrainAt < 0.048) return;
      lastGrainAt = curTime;

      const ctx = getLiveAudioContext();
      if (!ctx || ctx.state !== 'running') return;
      const buf = getScratchNoiseBuffer(ctx);
      const vol = Math.min(1, soundVol / 100);
      const offset = Math.random() * Math.max(0.1, buf.duration - 0.08);
      const jitter = 0.93 + Math.random() * 0.14;
      scheduleScratchGrain(ctx, buf, ctx.currentTime, 0.062, vol, ev.speedFactor, ev.pressureFactor, offset, jitter);
    },
    playRevealChime: (vol) => playRevealChord(vol, 293.66),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol, params }) => {
      const p = ensurePlan(params);
      return renderOfflineScratchAudio({
        plan: p,
        durationSec,
        holdSec,
        soundVol,
      });
    },
    dispose: () => {
      const shared: THREE.Texture[] = [];
      if (deskColorTex) shared.push(deskColorTex);
      if (deskRoughTex) shared.push(deskRoughTex);
      if (foilTex) shared.push(foilTex);
      if (inkTex) shared.push(inkTex);
      if (scene && renderer) {
        disposeSceneAndRenderer({ scene, renderer, sharedTextures: shared });
      } else {
        for (const t of shared) t.dispose();
      }
      deskColorTex = null;
      deskRoughTex = null;
      foilTex = null;
      inkTex = null;
      envRT?.dispose();
      pmrem?.dispose();
      envRT = null;
      pmrem = null;
      renderer = null;
      scene = null;
      camera = null;
      hemiLight = null;
      keyLight = null;
      rimLight = null;
      deskMesh = null;
      boardGroup = null;
      cardBody = null;
      foilMesh = null;
      foilMat = null;
      inkMesh = null;
      inkMat = null;
      frameGroup = null;
      frameWoodMat = null;
      frameMetalMat = null;
      stylusGroup = null;
      flyingCurlsMesh = null;
      settledFlakesMesh = null;
      inkBaseCanvas = null;
      inkWorkCanvas = null;
      inkWorkCtx = null;
      sourceCanvas = null;
      plan = null;
      settledFlakes = [];
      drawnPlanKey = '';
      lastDeskKey = '';
      lastFoilKey = '';
      lastAudioTime = -1;
      lastGrainAt = -1;
    },
  };
}

// ─── Lab Definition Export ──────────────────────────────────────────────────

export const SCRATCH_BOARD_LAB: LabDefinition = {
  id: 'scratchboard',
  // Pending union entry in shared/lab/types.ts & config/brand.ts (not edited here)
  studyId: 'scratchboard',
  displayName: 'ScratchBoard 3D',
  shortName: 'Scratch',
  badge: 'Buril & Lámina Negra',
  accent: '#facc15',
  emptyTitle: 'Espacio de trabajo ScratchBoard 3D',
  emptyDescription:
    'Lámina negra mate de tinta china sobre escritorio 3D. Un buril de acero graba contornos y tramado cruzado revelando foil arcoíris, oro cepillado, prisma holográfico, plata o color real con virutas y audio ASMR metálico.',
  generateLabel: 'Grabar lámina 3D',
  compareRightTitle: 'SCRATCHBOARD',
  exportPrefix: 'scratchboard3d',
  subjectNoun: 'lámina scratchboard',
  defaultTopText: 'CAN YOU GUESS\nTHE SCRATCH ART?',
  defaultWatermark: '@scratchboard.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#161412',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: 'auto',
  defaultHoldSec: 3.8,
  defaultSoundVol: 74,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 1024,
  rebuildKeys: ['detailLevel', 'hatchDensity', 'contrast'],
  defaultParams: {
    foilType: 'rainbow_foil',
    deskSurface: 'walnut_table',
    cameraMode: 'artist_macro',
    detailLevel: 1.0,
    hatchDensity: 1.0,
    contrast: 1.15,
    activeDuration: 46,
    cameraZoom: 1.0,
    showStylus: true,
    showDust: true,
  },
  controls: [
    {
      kind: 'select',
      key: 'foilType',
      label: 'Lámina / Foil inferior',
      options: [
        { value: 'rainbow_foil', label: 'Arcoíris holográfico' },
        { value: 'gold_leaf', label: 'Pan de oro cepillado' },
        { value: 'holographic_prism', label: 'Prisma iridiscente' },
        { value: 'silver_frost', label: 'Plata clásica (ilustración)' },
        { value: 'true_color', label: 'Color fotográfico real' },
      ],
    },
    {
      kind: 'select',
      key: 'deskSurface',
      label: 'Escritorio',
      options: [
        { value: 'walnut_table', label: 'Mesa de nogal oscuro' },
        { value: 'oak_desk', label: 'Escritorio de roble claro' },
        { value: 'dark_slate', label: 'Pizarra arquitectónica' },
        { value: 'white_marble', label: 'Mármol Carrara blanco' },
      ],
    },
    {
      kind: 'select',
      key: 'cameraMode',
      label: 'Modo de cámara',
      options: [
        { value: 'artist_macro', label: 'Macro artista (sigue el buril)' },
        { value: 'overhead_desk', label: 'Cenital de escritorio' },
        { value: 'hero_angle', label: 'Ángulo hero 3/4' },
      ],
    },
    {
      kind: 'slider',
      key: 'detailLevel',
      label: 'Nivel de detalle (contornos)',
      min: 0.6,
      max: 1.6,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'hatchDensity',
      label: 'Densidad de tramado',
      min: 0.6,
      max: 1.6,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'contrast',
      label: 'Contraste de luz',
      min: 0.75,
      max: 1.8,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'activeDuration',
      label: 'Duración de grabado',
      min: 12,
      max: 120,
      step: 1,
      unit: 's',
    },
    {
      kind: 'slider',
      key: 'cameraZoom',
      label: 'Zoom de cámara',
      min: 0.75,
      max: 1.45,
      step: 0.01,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'toggle',
      key: 'showStylus',
      label: 'Mostrar buril de acero',
    },
    {
      kind: 'toggle',
      key: 'showDust',
      label: 'Virutas y polvo de tinta',
    },
  ],
  createRenderer: createScratchBoardRenderer,
};
