import { analyzeRgbaChroma, lumaByte } from '../../../shared/colorNeutrality';
import {
  wasmPaintErrorBuf,
  wasmPaintGradientField,
  wasmPaintNearestNeighbor,
} from '../../../shared/wasm/prismCore';
import type {
  BrushStroke,
  DetailLevel,
  PaintOrder,
  PaintStyle,
  PaintTimelinePlan,
  StagePauseWindow,
} from '../types/paint';

interface GradientField {
  w: number;
  h: number;
  isAchromatic: boolean;
  sourceData: Uint8ClampedArray;
  targetData: Uint8ClampedArray;
  gradMag: Float32Array;
  tangentAngle: Float32Array;
}

function clamp255(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function rgbToHex(r: number, g: number, b: number): string {
  const h = (n: number) => clamp255(n).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

function stylizeColor(
  r: number,
  g: number,
  b: number,
  style: PaintStyle,
  stageIdx: number,
  isAchromatic = false,
): [number, number, number] {
  if (style === 'charcoal_sketch') {
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    // Warm charcoal / sepia pencil tones
    return [clamp255(lum * 0.96 + 8), clamp255(lum * 0.92 + 4), clamp255(lum * 0.86)];
  }
  if (isAchromatic) {
    const lum = lumaByte(r, g, b);
    if (style === 'watercolor') {
      const lift = stageIdx === 1 ? 14 : 6;
      const v = clamp255(lum + lift);
      return [v, v, v];
    }
    return [lum, lum, lum];
  }
  if (style === 'watercolor') {
    // Preserve deep shadows while lifting airy midtones/highlights subtly
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const baseLift = stageIdx === 1 ? 14 : 6;
    const lift = baseLift * Math.min(1, lum / 128);
    return [clamp255(r + lift), clamp255(g + lift), clamp255(b + lift)];
  }
  if (style === 'acrylic_bold') {
    const avg = (r + g + b) / 3;
    const sat = 1.18;
    return [
      clamp255(avg + (r - avg) * sat),
      clamp255(avg + (g - avg) * sat),
      clamp255(avg + (b - avg) * sat),
    ];
  }
  // oil_impasto
  if (stageIdx === 1) {
    // Diluted wash underpainting
    const avg = (r + g + b) / 3;
    return [
      clamp255(avg * 0.35 + r * 0.65),
      clamp255(avg * 0.35 + g * 0.65),
      clamp255(avg * 0.35 + b * 0.65),
    ];
  }
  return [clamp255(r), clamp255(g), clamp255(b)];
}

function computeGradientField(canvas: HTMLCanvasElement, paintStyle: PaintStyle): GradientField {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const imgData = ctx.getImageData(0, 0, w, h);
  const sourceData = imgData.data;
  const isAchromatic = analyzeRgbaChroma(sourceData, null, 2000).isAchromatic;

  // Precompute style-matched final target RGB buffer so error evaluation works cleanly for all styles
  const targetData = new Uint8ClampedArray(sourceData.length);
  const rawLum = new Float32Array(w * h);

  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    let r = sourceData[o];
    let g = sourceData[o + 1];
    let b = sourceData[o + 2];
    if (isAchromatic && paintStyle !== 'charcoal_sketch') {
      const lum = lumaByte(r, g, b);
      r = lum;
      g = lum;
      b = lum;
      sourceData[o] = lum;
      sourceData[o + 1] = lum;
      sourceData[o + 2] = lum;
    }
    rawLum[i] = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

    const [tr, tg, tb] = stylizeColor(r, g, b, paintStyle, 4, isAchromatic);
    targetData[o] = tr;
    targetData[o + 1] = tg;
    targetData[o + 2] = tb;
    targetData[o + 3] = 255;
  }

  // Fast path: Rust/WASM double Gaussian + Sobel + 2D structure tensor
  const wasmField = wasmPaintGradientField(rawLum, w, h);
  if (wasmField) {
    return {
      w,
      h,
      isAchromatic,
      sourceData,
      targetData,
      gradMag: wasmField.gradMag,
      tangentAngle: wasmField.tangentAngle,
    };
  }

  // Two-pass 3x3 Gaussian smooth on luminance + structure-tensor orientation smoothing
  const blur3x3 = (src: Float32Array): Float32Array => {
    const dst = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const ym = y > 0 ? y - 1 : 0;
      const yp = y < h - 1 ? y + 1 : h - 1;
      for (let x = 0; x < w; x++) {
        const xm = x > 0 ? x - 1 : 0;
        const xp = x < w - 1 ? x + 1 : w - 1;
        dst[y * w + x] =
          (src[ym * w + xm] +
            2 * src[ym * w + x] +
            src[ym * w + xp] +
            2 * src[y * w + xm] +
            4 * src[y * w + x] +
            2 * src[y * w + xp] +
            src[yp * w + xm] +
            2 * src[yp * w + x] +
            src[yp * w + xp]) /
          16;
      }
    }
    return dst;
  };

  const lum = blur3x3(blur3x3(rawLum));
  const rawMag = new Float32Array(w * h);
  const tensorDiff = new Float32Array(w * h);
  const tensorCross = new Float32Array(w * h);

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const gx =
        -lum[idx - w - 1] +
        lum[idx - w + 1] -
        2 * lum[idx - 1] +
        2 * lum[idx + 1] -
        lum[idx + w - 1] +
        lum[idx + w + 1];
      const gy =
        -lum[idx - w - 1] -
        2 * lum[idx - w] -
        lum[idx - w + 1] +
        lum[idx + w - 1] +
        2 * lum[idx + w] +
        lum[idx + w + 1];
      rawMag[idx] = Math.hypot(gx, gy);
      tensorDiff[idx] = gy * gy - gx * gx;
      tensorCross[idx] = -2 * gx * gy;
    }
  }

  const smoothDiff = blur3x3(tensorDiff);
  const smoothCross = blur3x3(tensorCross);
  const gradMag = blur3x3(rawMag);
  const tangentAngle = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const td = smoothDiff[idx];
      const tc = smoothCross[idx];
      const coherence = Math.hypot(td, tc);
      tangentAngle[idx] =
        coherence > 0.0022
          ? 0.5 * Math.atan2(tc, td)
          : 0.42 + Math.sin(x * 0.015 + y * 0.012) * 0.55;
    }
  }

  return { w, h, isAchromatic, sourceData, targetData, gradMag, tangentAngle };
}

function sampleRegionAverage(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  nx: number,
  ny: number,
  radiusNorm: number,
): [number, number, number] {
  const cx = Math.max(0, Math.min(w - 1, Math.round(nx * w)));
  const cy = Math.max(0, Math.min(h - 1, Math.round(ny * h)));
  const rad = Math.max(1, Math.round(radiusNorm * Math.min(w, h) * 0.5));
  const step = Math.max(1, Math.floor(rad / 4));

  let sr = 0,
    sg = 0,
    sb = 0,
    cnt = 0;
  for (let dy = -rad; dy <= rad; dy += step) {
    const yy = cy + dy;
    if (yy < 0 || yy >= h) continue;
    for (let dx = -rad; dx <= rad; dx += step) {
      const xx = cx + dx;
      if (xx < 0 || xx >= w) continue;
      const o = (yy * w + xx) * 4;
      sr += data[o];
      sg += data[o + 1];
      sb += data[o + 2];
      cnt++;
    }
  }
  if (cnt === 0) {
    const o = (cy * w + cx) * 4;
    return [data[o], data[o + 1], data[o + 2]];
  }
  return [sr / cnt, sg / cnt, sb / cnt];
}

// Perceptual weighted Euclidean color distance (0..~441 scale)
function colorDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(0.32 * dr * dr + 0.48 * dg * dg + 0.2 * db * db) * 1.732;
}

// Deterministic PRNG so painting plans are identical across scrubs & exports
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface RawCandidate {
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  nx: number;
  ny: number;
  width: number;
  alpha: number;
  rgb: [number, number, number];
  score: number;
}

function orderByNearestNeighbor(items: RawCandidate[], startX = 0.5, startY = 0.5): RawCandidate[] {
  const n = items.length;
  if (n <= 2) return items;

  const nxArr = new Float32Array(n);
  const nyArr = new Float32Array(n);
  const x1Arr = new Float32Array(n);
  const y1Arr = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    nxArr[i] = items[i].nx;
    nyArr[i] = items[i].ny;
    x1Arr[i] = items[i].x1;
    y1Arr[i] = items[i].y1;
  }
  const wasmOrder = wasmPaintNearestNeighbor(nxArr, nyArr, x1Arr, y1Arr, startX, startY);
  if (wasmOrder && wasmOrder.length === n) {
    const ordered: RawCandidate[] = new Array(n);
    for (let i = 0; i < n; i++) ordered[i] = items[wasmOrder[i]];
    return ordered;
  }

  const gridSide = 24;
  const buckets: number[][] = Array.from({ length: gridSide * gridSide }, () => []);
  for (let i = 0; i < n; i++) {
    const bx = Math.max(0, Math.min(gridSide - 1, Math.floor(items[i].nx * gridSide)));
    const by = Math.max(0, Math.min(gridSide - 1, Math.floor(items[i].ny * gridSide)));
    buckets[by * gridSide + bx].push(i);
  }

  const used = new Uint8Array(n);
  const out: RawCandidate[] = [];
  let cx = startX;
  let cy = startY;

  for (let step = 0; step < n; step++) {
    const cbx = Math.max(0, Math.min(gridSide - 1, Math.floor(cx * gridSide)));
    const cby = Math.max(0, Math.min(gridSide - 1, Math.floor(cy * gridSide)));

    let bestIdx = -1;
    let bestDist = Infinity;

    for (let rad = 0; rad < gridSide; rad++) {
      // Lower bound distance to ring `rad`: if `bestIdx` is strictly closer than outside cells, stop expanding!
      if (bestIdx >= 0 && rad > 1) {
        const minEdge = (rad - 1) / gridSide;
        if (bestDist <= minEdge * minEdge) break;
      }

      const x0 = Math.max(0, cbx - rad);
      const x1 = Math.min(gridSide - 1, cbx + rad);
      const y0 = Math.max(0, cby - rad);
      const y1 = Math.min(gridSide - 1, cby + rad);

      for (let by = y0; by <= y1; by++) {
        for (let bx = x0; bx <= x1; bx++) {
          if (rad > 0 && bx > x0 && bx < x1 && by > y0 && by < y1) continue;
          const bucket = buckets[by * gridSide + bx];
          for (let k = 0; k < bucket.length; k++) {
            const idx = bucket[k];
            if (used[idx]) continue;
            const dx = items[idx].nx - cx;
            const dy = items[idx].ny - cy;
            const d = dx * dx + dy * dy;
            if (d < bestDist) {
              bestDist = d;
              bestIdx = idx;
            }
          }
        }
      }
    }

    if (bestIdx < 0) break;
    used[bestIdx] = 1;
    out.push(items[bestIdx]);
    cx = items[bestIdx].x1;
    cy = items[bestIdx].y1;
  }
  return out;
}

/**
 * Traces an edge-clipped, contour-following curved quadratic Bezier brushstroke around a worst-error seed pixel.
 * Stops before crossing hard color boundaries or overwriting already-accurate painted regions (Hertzmann criterion).
 */
function traceClippedBrushStroke(params: {
  field: GradientField;
  simData: Uint8ClampedArray;
  seedX: number;
  seedY: number;
  maxHalfLenPx: number;
  stepPx: number;
  widthNorm: number;
  alpha: number;
  maxColorDrift: number;
  seedColorWeight: number;
  enforceCanvasImprovement: boolean;
  angleJitter: number;
  score: number;
}): RawCandidate {
  const {
    field,
    simData,
    seedX,
    seedY,
    maxHalfLenPx,
    stepPx,
    widthNorm,
    alpha,
    maxColorDrift,
    seedColorWeight,
    enforceCanvasImprovement,
    angleJitter,
    score,
  } = params;

  const { w, h, targetData, tangentAngle } = field;
  const sIdx = seedY * w + seedX;
  const so = sIdx * 4;
  const seedR = targetData[so];
  const seedG = targetData[so + 1];
  const seedB = targetData[so + 2];

  const baseAngle = tangentAngle[sIdx] + angleJitter;
  const maxStepsEachWay = Math.max(1, Math.round(maxHalfLenPx / Math.max(1, stepPx)));

  let sumR = seedR;
  let sumG = seedG;
  let sumB = seedB;
  let sampleCount = 1;

  const traceHalf = (dirSign: number): Array<{ x: number; y: number }> => {
    const pts: Array<{ x: number; y: number }> = [];
    let curX = seedX;
    let curY = seedY;
    let curAngle = dirSign > 0 ? baseAngle : baseAngle + Math.PI;

    for (let step = 1; step <= maxStepsEachWay; step++) {
      const nextX = curX + Math.cos(curAngle) * stepPx;
      const nextY = curY + Math.sin(curAngle) * stepPx;
      if (nextX < 1 || nextX >= w - 1 || nextY < 1 || nextY >= h - 1) break;

      const ix = Math.round(nextX);
      const iy = Math.round(nextY);
      const pIdx = iy * w + ix;
      const po = pIdx * 4;
      const tr = targetData[po];
      const tg = targetData[po + 1];
      const tb = targetData[po + 2];

      const drift = colorDist(tr, tg, tb, seedR, seedG, seedB);
      if (drift > maxColorDrift) break;

      if (enforceCanvasImprovement && step >= 1) {
        const simErr = colorDist(tr, tg, tb, simData[po], simData[po + 1], simData[po + 2]);
        if (drift > simErr + 5) break;
      }

      pts.push({ x: nextX, y: nextY });
      sumR += tr;
      sumG += tg;
      sumB += tb;
      sampleCount++;

      // Align smoothly with local contour tangent while preserving forward sense
      let localTan = tangentAngle[pIdx];
      const dot = Math.cos(curAngle) * Math.cos(localTan) + Math.sin(curAngle) * Math.sin(localTan);
      if (dot < 0) localTan += Math.PI;
      const dAng = Math.atan2(Math.sin(localTan - curAngle), Math.cos(localTan - curAngle));
      curAngle += dAng * 0.45;
      curX = nextX;
      curY = nextY;
    }
    return pts;
  };

  const backPts = traceHalf(-1);
  const fwdPts = traceHalf(1);

  const orderedPts: Array<{ x: number; y: number }> = [
    ...backPts.reverse(),
    { x: seedX, y: seedY },
    ...fwdPts,
  ];

  // Guarantee minimum visible dab along baseAngle if immediately clipped on all sides
  let p0 = orderedPts[0];
  let p1 = orderedPts[orderedPts.length - 1];
  const spanPx = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  if (spanPx < 1.1) {
    const minHalf = Math.max(0.85, Math.min(2.2, stepPx * 0.72));
    const dx = Math.cos(baseAngle) * minHalf;
    const dy = Math.sin(baseAngle) * minHalf;
    p0 = {
      x: Math.max(1, Math.min(w - 2, seedX - dx)),
      y: Math.max(1, Math.min(h - 2, seedY - dy)),
    };
    p1 = {
      x: Math.max(1, Math.min(w - 2, seedX + dx)),
      y: Math.max(1, Math.min(h - 2, seedY + dy)),
    };
  }

  const midPt = orderedPts[Math.floor(orderedPts.length / 2)];
  // Solve quadratic Bezier control point so B(0.5) passes through midPt
  const ctrlX = 2 * midPt.x - 0.5 * (p0.x + p1.x);
  const ctrlY = 2 * midPt.y - 0.5 * (p0.y + p1.y);

  const wSeed = seedColorWeight;
  let meanR = sumR / sampleCount;
  let meanG = sumG / sampleCount;
  let meanB = sumB / sampleCount;
  if (wSeed < 0.55) {
    // Broad base passes sample a 2D area average so coarse strokes don't smear 1px edge specks
    const [regR, regG, regB] = sampleRegionAverage(
      targetData,
      w,
      h,
      seedX / w,
      seedY / h,
      Math.min(0.08, widthNorm * 0.55),
    );
    meanR = meanR * 0.5 + regR * 0.5;
    meanG = meanG * 0.5 + regG * 0.5;
    meanB = meanB * 0.5 + regB * 0.5;
  }
  const finalRgb: [number, number, number] = [
    clamp255(seedR * wSeed + meanR * (1 - wSeed)),
    clamp255(seedG * wSeed + meanG * (1 - wSeed)),
    clamp255(seedB * wSeed + meanB * (1 - wSeed)),
  ];

  return {
    x0: Math.max(0.005, Math.min(0.995, p0.x / w)),
    y0: Math.max(0.005, Math.min(0.995, p0.y / h)),
    cx: Math.max(0.005, Math.min(0.995, ctrlX / w)),
    cy: Math.max(0.005, Math.min(0.995, ctrlY / h)),
    x1: Math.max(0.005, Math.min(0.995, p1.x / w)),
    y1: Math.max(0.005, Math.min(0.995, p1.y / h)),
    nx: seedX / w,
    ny: seedY / h,
    width: widthNorm,
    alpha,
    rgb: finalRgb,
    score,
  };
}

interface ErrorPassSpec {
  stageIndex: number;
  stageName: string;
  baseGridShortSide: number;
  maxStrokes: number;
  widthNorm: number;
  lenNorm: number;
  alpha: number;
  maxColorDrift: number;
  minAvgErr: number;
  minMaxErr: number;
  seedColorWeight: number;
  enforceCanvasImprovement: boolean;
  durPerStroke: number;
  pauseMul: number;
  detailPct: number;
  emitPause: boolean;
}

interface DetailPassTuple {
  grid: number;
  maxStrokes: number;
  widthNorm: number;
}

interface DetailProfile {
  stage1Limit: number;
  stage1Dur: number;
  durMul: number;
  s2: DetailPassTuple;
  s3: DetailPassTuple;
  s4a: DetailPassTuple;
  s4b: DetailPassTuple;
  s5a: DetailPassTuple;
  s5b: DetailPassTuple;
}

const DETAIL_PROFILES: Record<DetailLevel, DetailProfile> = {
  fast: {
    stage1Limit: 20,
    stage1Dur: 0.14,
    durMul: 1.32,
    s2: { grid: 12, maxStrokes: 220, widthNorm: 0.105 },
    s3: { grid: 22, maxStrokes: 380, widthNorm: 0.052 },
    s4a: { grid: 36, maxStrokes: 480, widthNorm: 0.030 },
    s4b: { grid: 52, maxStrokes: 540, widthNorm: 0.020 },
    s5a: { grid: 72, maxStrokes: 560, widthNorm: 0.013 },
    s5b: { grid: 92, maxStrokes: 520, widthNorm: 0.0088 },
  },
  medium: {
    stage1Limit: 24,
    stage1Dur: 0.125,
    durMul: 1.15,
    s2: { grid: 13, maxStrokes: 290, widthNorm: 0.102 },
    s3: { grid: 25, maxStrokes: 660, widthNorm: 0.048 },
    s4a: { grid: 42, maxStrokes: 960, widthNorm: 0.027 },
    s4b: { grid: 62, maxStrokes: 1200, widthNorm: 0.017 },
    s5a: { grid: 88, maxStrokes: 1350, widthNorm: 0.0108 },
    s5b: { grid: 115, maxStrokes: 1300, widthNorm: 0.0070 },
  },
  high: {
    stage1Limit: 28,
    stage1Dur: 0.11,
    durMul: 1.0,
    s2: { grid: 14, maxStrokes: 360, widthNorm: 0.098 },
    s3: { grid: 28, maxStrokes: 960, widthNorm: 0.044 },
    s4a: { grid: 48, maxStrokes: 1500, widthNorm: 0.024 },
    s4b: { grid: 72, maxStrokes: 1900, widthNorm: 0.0145 },
    s5a: { grid: 104, maxStrokes: 2200, widthNorm: 0.0088 },
    s5b: { grid: 138, maxStrokes: 2200, widthNorm: 0.0054 },
  },
  ultra: {
    stage1Limit: 34,
    stage1Dur: 0.095,
    durMul: 0.78,
    s2: { grid: 16, maxStrokes: 480, widthNorm: 0.088 },
    s3: { grid: 34, maxStrokes: 1450, widthNorm: 0.037 },
    s4a: { grid: 58, maxStrokes: 2350, widthNorm: 0.020 },
    s4b: { grid: 90, maxStrokes: 3100, widthNorm: 0.0115 },
    s5a: { grid: 132, maxStrokes: 3600, widthNorm: 0.0068 },
    s5b: { grid: 176, maxStrokes: 3800, widthNorm: 0.0039 },
  },
};

const WAVE_STAGE_LAG: Record<number, number> = {
  1: 0.0,
  2: 0.13,
  3: 0.25,
  4: 0.36,
  5: 0.44,
};

function computeSaliencyFocus(field: GradientField): { fx: number; fy: number } {
  const { w, h, gradMag } = field;
  let wSum = 0;
  let xSum = 0;
  let ySum = 0;
  const step = Math.max(2, Math.round(Math.min(w, h) / 64));
  for (let y = step; y < h - step; y += step) {
    const ny = y / h;
    for (let x = step; x < w - step; x += step) {
      const nx = x / w;
      const distCenter = Math.hypot(nx - 0.5, ny - 0.46);
      const centerW = Math.max(0.18, 1 - distCenter * 0.9);
      const weight = (gradMag[y * w + x] + 0.02) * centerW;
      wSum += weight;
      xSum += nx * weight;
      ySum += ny * weight;
    }
  }
  if (wSum <= 1e-6) return { fx: 0.5, fy: 0.46 };
  return {
    fx: Math.max(0.25, Math.min(0.75, xSum / wSum)),
    fy: Math.max(0.20, Math.min(0.72, ySum / wSum)),
  };
}

function strokeMid(s: BrushStroke): { mx: number; my: number } {
  return {
    mx: (s.x0 + 2 * s.cx + s.x1) * 0.25,
    my: (s.y0 + 2 * s.cy + s.y1) * 0.25,
  };
}

function strokeToneBin(rgb: [number, number, number]): number {
  const luma = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  if (luma < 0.22) return 0; // Deep shadows
  if (luma < 0.44) return 1; // Dark midtones
  if (luma < 0.66) return 2; // Midtones
  if (luma < 0.84) return 3; // Light tones
  return 4; // Highlights
}

function reorderStrokesForOrder(params: {
  strokes: BrushStroke[];
  order: PaintOrder;
  field: GradientField;
  introHoldSec: number;
  finalHoldSec: number;
  speed: number;
  pauseBase: number;
}): {
  strokes: BrushStroke[];
  pauses: StagePauseWindow[];
  totalDurationSec: number;
} {
  const { strokes, order, field, introHoldSec, finalHoldSec, speed, pauseBase } = params;
  if (strokes.length === 0) {
    return { strokes: [], pauses: [], totalDurationSec: introHoldSec + finalHoldSec };
  }

  let ordered: BrushStroke[];
  let stageLabel = 'Obra progresiva';

  if (order === 'progressive') {
    stageLabel = 'Desde el centro';
    const { fx, fy } = computeSaliencyFocus(field);
    const maxDist = Math.max(
      Math.hypot(fx, fy),
      Math.hypot(1 - fx, fy),
      Math.hypot(fx, 1 - fy),
      Math.hypot(1 - fx, 1 - fy),
      0.35,
    );
    const keyed = strokes.map((s) => {
      const { mx, my } = strokeMid(s);
      const ang = Math.atan2(my - fy, mx - fx);
      const d = Math.hypot(mx - fx, my - fy) / maxDist;
      const wobble = 0.03 * Math.sin(ang * 5.0);
      const lag = WAVE_STAGE_LAG[s.stageIndex] ?? 0.4;
      return { s, key: d + wobble + lag, ang };
    });
    keyed.sort((a, b) => a.key - b.key);

    // Lightly sort narrow wave slices by angle around the focus so the brush spirals smoothly
    const sliceSize = 28;
    ordered = [];
    for (let i = 0; i < keyed.length; i += sliceSize) {
      const slice = keyed.slice(i, i + sliceSize);
      slice.sort((a, b) => a.ang - b.ang);
      for (const item of slice) ordered.push(item.s);
    }
  } else if (order === 'sweep') {
    stageLabel = 'Barrido gradual';
    const keyed = strokes.map((s) => {
      const { mx, my } = strokeMid(s);
      const wave = my + 0.05 * Math.sin(mx * 8.2 + 0.4);
      const lag = WAVE_STAGE_LAG[s.stageIndex] ?? 0.4;
      return { s, key: wave + lag, mx };
    });
    keyed.sort((a, b) => a.key - b.key);

    // Alternate left-to-right / right-to-left sweeps inside narrow bands for natural brush travel
    const sliceSize = 32;
    ordered = [];
    let bandIdx = 0;
    for (let i = 0; i < keyed.length; i += sliceSize) {
      const slice = keyed.slice(i, i + sliceSize);
      const rev = bandIdx % 2 === 1;
      slice.sort((a, b) => (rev ? b.mx - a.mx : a.mx - b.mx));
      for (const item of slice) ordered.push(item.s);
      bandIdx++;
    }
  } else {
    // 'palette': shadows -> midtones -> highlights within each scale pass so fine details stay sharp
    stageLabel = 'Por tonos';
    const keyed = strokes.map((s) => {
      const { mx, my } = strokeMid(s);
      const bin = strokeToneBin(s.rgb);
      return { s, stage: s.stageIndex, bin, mx, my };
    });
    keyed.sort((a, b) => {
      if (a.stage !== b.stage) return a.stage - b.stage;
      if (a.bin !== b.bin) return a.bin - b.bin;
      const bandA = Math.floor(a.my * 12);
      const bandB = Math.floor(b.my * 12);
      if (bandA !== bandB) return bandA - bandB;
      return bandA % 2 === 0 ? a.mx - b.mx : b.mx - a.mx;
    });
    ordered = keyed.map((k) => k.s);
  }

  let t = introHoldSec;
  const timed: BrushStroke[] = [];
  for (let i = 0; i < ordered.length; i++) {
    const src = ordered[i];
    const baseDur = src.baseDur ?? 0.006;
    const dur = baseDur / speed;
    timed.push({
      ...src,
      index: i + 1,
      stageName: stageLabel,
      isStageStart: i === 0,
      isStageEnd: i === ordered.length - 1,
      startTime: t,
      endTime: t + dur,
      baseDur,
    });
    t += dur;
  }

  const pauses: StagePauseWindow[] = [];
  const endPauseDur = Math.max(0.55, pauseBase * 0.45);
  if (endPauseDur > 0.02) {
    pauses.push({
      stageIndex: 5,
      stageName: stageLabel,
      startTime: t,
      endTime: t + endPauseDur,
      strokesCompleted: timed.length,
      detailPct: 100,
      pauseMul: 0.36,
      isFinalPause: true,
    });
    t += endPauseDur;
  }

  return {
    strokes: timed,
    pauses,
    totalDurationSec: t + finalHoldSec,
  };
}

export function buildPainterlyTimeline(params: {
  sourceCanvas: HTMLCanvasElement;
  paintStyle: PaintStyle;
  paintOrder?: PaintOrder;
  detailLevel: DetailLevel;
  paintSpeed: number;
  stagePauseSec: number;
  revealHoldSec?: number;
}): PaintTimelinePlan {
  const {
    sourceCanvas,
    paintStyle,
    paintOrder = 'layers',
    detailLevel,
    paintSpeed,
    stagePauseSec,
    revealHoldSec,
  } = params;
  const field = computeGradientField(sourceCanvas, paintStyle);
  const { w, h, sourceData, targetData } = field;
  const minDim = Math.min(w, h);
  const rand = mulberry32(1337 + w * 17 + h * 31);

  // Bake a 0.8x base factor into 1.0x nominal speed so default reveals breathe slightly longer (~25% slower).
  const speed = Math.max(0.4, Math.min(2.8, paintSpeed)) * 0.8;
  const pauseBase = Math.max(0.0, Math.min(2.5, stagePauseSec));
  const introHoldSec = Math.max(0.45, Math.min(0.85, pauseBase * 0.72));
  const finalHoldSec =
    typeof revealHoldSec === 'number'
      ? Math.max(1.0, Math.min(10.0, revealHoldSec))
      : 3.4;

  const profile = DETAIL_PROFILES[detailLevel] ?? DETAIL_PROFILES.medium;

  const allStrokes: BrushStroke[] = [];
  const pauses: StagePauseWindow[] = [];
  let t = introHoldSec;
  let strokeCounter = 0;
  let lastX = 0.5;
  let lastY = 0.5;

  // Live offscreen painted canvas simulator used for true residual-error planning across Stages 2..5
  const simCanvas = createWovenCanvasTexture(w, h, paintStyle, field.isAchromatic);
  const simCtx = simCanvas.getContext('2d', { willReadFrequently: true })!;

  const commitStrokes = (
    chosen: RawCandidate[],
    stageIndex: number,
    stageName: string,
    durPerStroke: number,
    isFirstInStage: boolean,
    isLastInStage: boolean,
  ) => {
    const dur = durPerStroke / speed;
    for (let i = 0; i < chosen.length; i++) {
      const c = chosen[i];
      strokeCounter++;
      const stroke: BrushStroke = {
        index: strokeCounter,
        stageIndex,
        stageName,
        isStageStart: isFirstInStage && i === 0,
        isStageEnd: isLastInStage && i === chosen.length - 1,
        x0: c.x0,
        y0: c.y0,
        cx: c.cx,
        cy: c.cy,
        x1: c.x1,
        y1: c.y1,
        widthNorm: c.width,
        alpha: c.alpha,
        rgb: c.rgb,
        colorHex: rgbToHex(c.rgb[0], c.rgb[1], c.rgb[2]),
        startTime: t,
        endTime: t + dur,
        baseDur: durPerStroke,
      };
      allStrokes.push(stroke);
      drawBrushStrokeSegment(simCtx, stroke, w, h, 1, paintStyle);
      t += dur;
      lastX = c.x1;
      lastY = c.y1;
    }
  };

  // =========================================================================
  // STAGE 1: Boceto / Aguada (loose, mysterious underpainting gestures)
  // =========================================================================
  {
    const cornerRgb = sampleRegionAverage(sourceData, w, h, 0.04, 0.04, 0.04);
    const cols1 = Math.max(5, Math.round((6 * w) / minDim));
    const rows1 = Math.max(5, Math.round((6 * h) / minDim));
    const width1 = 0.09;
    const len1 = 0.22;
    const alpha1 = paintStyle === 'watercolor' ? 0.26 : 0.40;
    const candidates1: RawCandidate[] = [];

    for (let gy = 0; gy < rows1; gy++) {
      for (let gx = 0; gx < cols1; gx++) {
        const nx = Math.max(0.04, Math.min(0.96, (gx + 0.25 + rand() * 0.5) / cols1));
        const ny = Math.max(0.04, Math.min(0.96, (gy + 0.25 + rand() * 0.5) / rows1));
        const px = Math.max(1, Math.min(w - 2, Math.floor(nx * w)));
        const py = Math.max(1, Math.min(h - 2, Math.floor(ny * h)));
        const idx = py * w + px;

        const [rawR, rawG, rawB] = sampleRegionAverage(sourceData, w, h, nx, ny, width1);
        const rgb = stylizeColor(rawR, rawG, rawB, paintStyle, 1, field.isAchromatic);

        const mag = field.gradMag[idx];
        const distBg = Math.hypot(rawR - cornerRgb[0], rawG - cornerRgb[1], rawB - cornerRgb[2]) / 441;
        const centerBias = 1 - Math.hypot(nx - 0.5, ny - 0.5) * 0.75;

        const ang = field.tangentAngle[idx] + (rand() - 0.5) * 0.28;
        const len = len1 * (0.82 + rand() * 0.42);
        const half = len * 0.5;
        const dx = Math.cos(ang) * half;
        const dy = Math.sin(ang) * half;
        const bend = (rand() - 0.5) * len * 0.3;

        candidates1.push({
          x0: Math.max(0.01, Math.min(0.99, nx - dx)),
          y0: Math.max(0.01, Math.min(0.99, ny - dy)),
          cx: Math.max(0.01, Math.min(0.99, nx - Math.sin(ang) * bend)),
          cy: Math.max(0.01, Math.min(0.99, ny + Math.cos(ang) * bend)),
          x1: Math.max(0.01, Math.min(0.99, nx + dx)),
          y1: Math.max(0.01, Math.min(0.99, ny + dy)),
          nx,
          ny,
          width: width1 * (0.9 + rand() * 0.25),
          alpha: alpha1,
          rgb,
          score: distBg * 1.45 + mag * 1.15 + centerBias * 0.55 + rand() * 0.22,
        });
      }
    }

    candidates1.sort((a, b) => b.score - a.score);
    const chosen1 = orderByNearestNeighbor(candidates1.slice(0, profile.stage1Limit), lastX, lastY);
    if (chosen1.length > 0) {
      commitStrokes(chosen1, 1, 'Boceto / Aguada', profile.stage1Dur, true, true);
      const pauseDur = pauseBase * 1.05;
      if (pauseDur > 0.02) {
        pauses.push({
          stageIndex: 1,
          stageName: 'Boceto / Aguada',
          startTime: t,
          endTime: t + pauseDur,
          strokesCompleted: strokeCounter,
          detailPct: 10,
          pauseMul: 1.05,
          isFinalPause: false,
        });
        t += pauseDur;
      }
    }
  }

  // =========================================================================
  // STAGES 2..5: Multi-scale Hertzmann residual-error passes (~95%+ fidelity)
  // =========================================================================
  const areaScale = Math.max(1, (w * h) / (minDim * minDim));
  const durMul = profile.durMul / Math.pow(areaScale, 0.35);

  const passes: ErrorPassSpec[] = [
    // Stage 2: Full-canvas ground blocking (overlapping strokes guarantee zero bare linen gaps)
    {
      stageIndex: 2,
      stageName: 'Bloqueo de Masas',
      baseGridShortSide: profile.s2.grid,
      maxStrokes: Math.round(profile.s2.maxStrokes * areaScale),
      widthNorm: profile.s2.widthNorm,
      lenNorm: 0.175,
      alpha: paintStyle === 'watercolor' ? 0.65 : 0.92,
      maxColorDrift: 92,
      minAvgErr: 2.0,
      minMaxErr: 4.0,
      seedColorWeight: 0.30,
      enforceCanvasImprovement: false,
      durPerStroke: 0.017 * durMul,
      pauseMul: 1.0,
      detailPct: 30,
      emitPause: true,
    },
    // Stage 3: Volumetric forms & color transitions
    {
      stageIndex: 3,
      stageName: 'Volumen y Capas',
      baseGridShortSide: profile.s3.grid,
      maxStrokes: Math.round(profile.s3.maxStrokes * areaScale),
      widthNorm: profile.s3.widthNorm,
      lenNorm: 0.105,
      alpha: paintStyle === 'watercolor' ? 0.72 : 0.94,
      maxColorDrift: 54,
      minAvgErr: 9.0,
      minMaxErr: 18.0,
      seedColorWeight: 0.35,
      enforceCanvasImprovement: true,
      durPerStroke: 0.0056 * durMul,
      pauseMul: 0.95,
      detailPct: 55,
      emitPause: true,
    },
    // Stage 4A: Primary edge contours & mid-detail shading
    {
      stageIndex: 4,
      stageName: 'Detalles Finos',
      baseGridShortSide: profile.s4a.grid,
      maxStrokes: Math.round(profile.s4a.maxStrokes * areaScale),
      widthNorm: profile.s4a.widthNorm,
      lenNorm: 0.062,
      alpha: paintStyle === 'watercolor' ? 0.80 : 0.96,
      maxColorDrift: 38,
      minAvgErr: 7.5,
      minMaxErr: 15.0,
      seedColorWeight: 0.55,
      enforceCanvasImprovement: true,
      durPerStroke: 0.0031 * durMul,
      pauseMul: 0.0,
      detailPct: 70,
      emitPause: false,
    },
    // Stage 4B: Secondary feature modeling (jaw, muscles, folds, hair strands)
    {
      stageIndex: 4,
      stageName: 'Detalles Finos',
      baseGridShortSide: profile.s4b.grid,
      maxStrokes: Math.round(profile.s4b.maxStrokes * areaScale),
      widthNorm: profile.s4b.widthNorm,
      lenNorm: 0.038,
      alpha: paintStyle === 'watercolor' ? 0.85 : 0.97,
      maxColorDrift: 28,
      minAvgErr: 6.2,
      minMaxErr: 12.0,
      seedColorWeight: 0.78,
      enforceCanvasImprovement: true,
      durPerStroke: 0.0021 * durMul,
      pauseMul: 0.85,
      detailPct: 80,
      emitPause: true,
    },
    // Stage 5A: Fine texture & web/facial definition
    {
      stageIndex: 5,
      stageName: 'Acabado Fiel',
      baseGridShortSide: profile.s5a.grid,
      maxStrokes: Math.round(profile.s5a.maxStrokes * areaScale),
      widthNorm: profile.s5a.widthNorm,
      lenNorm: 0.024,
      alpha: paintStyle === 'watercolor' ? 0.90 : 0.98,
      maxColorDrift: 20,
      minAvgErr: 5.0,
      minMaxErr: 9.5,
      seedColorWeight: 0.90,
      enforceCanvasImprovement: true,
      durPerStroke: 0.00145 * durMul,
      pauseMul: 0.0,
      detailPct: 92,
      emitPause: false,
    },
    // Stage 5B: Hair-fine residual-error finisher (eyes, catchlights, text, crisp rims)
    {
      stageIndex: 5,
      stageName: 'Acabado Fiel',
      baseGridShortSide: profile.s5b.grid,
      maxStrokes: Math.round(profile.s5b.maxStrokes * areaScale),
      widthNorm: profile.s5b.widthNorm,
      lenNorm: 0.0145,
      alpha: paintStyle === 'watercolor' ? 0.94 : 0.99,
      maxColorDrift: 15,
      minAvgErr: 4.2,
      minMaxErr: 8.0,
      seedColorWeight: 0.96,
      enforceCanvasImprovement: true,
      durPerStroke: 0.0012 * durMul,
      pauseMul: 0.36,
      detailPct: 100,
      emitPause: true,
    },
  ];

  let stage4Started = false;
  let stage5Started = false;
  const errBuf = new Float32Array(w * h);

  for (let pIdx = 0; pIdx < passes.length; pIdx++) {
    const spec = passes[pIdx];
    const nextSpec = passes[pIdx + 1];
    const isLastPassOfStage = !nextSpec || nextSpec.stageIndex !== spec.stageIndex;
    const isFirstPassOfStage =
      spec.stageIndex === 4 ? !stage4Started : spec.stageIndex === 5 ? !stage5Started : true;

    // Measure true per-pixel residual error against stylized target
    const simData = simCtx.getImageData(0, 0, w, h).data;
    if (!wasmPaintErrorBuf(targetData, simData, errBuf)) {
      for (let i = 0; i < w * h; i++) {
        const o = i * 4;
        errBuf[i] = colorDist(
          targetData[o],
          targetData[o + 1],
          targetData[o + 2],
          simData[o],
          simData[o + 1],
          simData[o + 2],
        );
      }
    }

    const cols = Math.max(4, Math.round((spec.baseGridShortSide * w) / minDim));
    const rows = Math.max(4, Math.round((spec.baseGridShortSide * h) / minDim));
    const cellW = w / cols;
    const cellH = h / rows;

    const candidates: RawCandidate[] = [];

    for (let gy = 0; gy < rows; gy++) {
      const yStart = Math.max(1, Math.floor(gy * cellH));
      const yEnd = Math.min(h - 2, Math.max(yStart + 1, Math.floor((gy + 1) * cellH)));

      for (let gx = 0; gx < cols; gx++) {
        const xStart = Math.max(1, Math.floor(gx * cellW));
        const xEnd = Math.min(w - 2, Math.max(xStart + 1, Math.floor((gx + 1) * cellW)));

        let errSum = 0;
        let maxErr = -1;
        let worstX = xStart;
        let worstY = yStart;
        let pxCount = 0;

        for (let py = yStart; py < yEnd; py++) {
          const rowOff = py * w;
          for (let px = xStart; px < xEnd; px++) {
            const e = errBuf[rowOff + px];
            errSum += e;
            pxCount++;
            if (e > maxErr) {
              maxErr = e;
              worstX = px;
              worstY = py;
            }
          }
        }

        if (pxCount === 0) continue;
        const avgErr = errSum / pxCount;
        if (avgErr < spec.minAvgErr && maxErr < spec.minMaxErr) continue;

        // Stage 2 uses slightly randomized cell centers for full seamless ground coverage
        const seedX =
          spec.stageIndex === 2
            ? Math.max(1, Math.min(w - 2, Math.round((xStart + xEnd) * 0.5 + (rand() - 0.5) * cellW * 0.3)))
            : worstX;
        const seedY =
          spec.stageIndex === 2
            ? Math.max(1, Math.min(h - 2, Math.round((yStart + yEnd) * 0.5 + (rand() - 0.5) * cellH * 0.3)))
            : worstY;

        const maxHalfLenPx = spec.lenNorm * minDim * (0.8 + rand() * 0.38) * 0.5;
        const stepPx = Math.max(1.0, Math.min(3.2, spec.widthNorm * minDim * 0.42));
        const jitter = spec.stageIndex <= 2 ? (rand() - 0.5) * 0.24 : spec.stageIndex === 3 ? (rand() - 0.5) * 0.14 : (rand() - 0.5) * 0.06;

        const strokeScore = avgErr * 0.58 + maxErr * 0.42 + field.gradMag[seedY * w + seedX] * 12;

        const cand = traceClippedBrushStroke({
          field,
          simData,
          seedX,
          seedY,
          maxHalfLenPx,
          stepPx,
          widthNorm: spec.widthNorm * (0.9 + rand() * 0.2),
          alpha: spec.alpha,
          maxColorDrift: spec.maxColorDrift,
          seedColorWeight: spec.seedColorWeight,
          enforceCanvasImprovement: spec.enforceCanvasImprovement,
          angleJitter: jitter,
          score: strokeScore,
        });

        if (spec.stageIndex >= 4) {
          const sOff = (seedY * w + seedX) * 4;
          const postErr = colorDist(
            cand.rgb[0],
            cand.rgb[1],
            cand.rgb[2],
            targetData[sOff],
            targetData[sOff + 1],
            targetData[sOff + 2],
          );
          if (postErr >= errBuf[seedY * w + seedX] * 0.94) continue;
        }

        candidates.push(cand);
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    const chosen = orderByNearestNeighbor(candidates.slice(0, spec.maxStrokes), lastX, lastY);

    if (chosen.length > 0) {
      if (spec.stageIndex === 4) stage4Started = true;
      if (spec.stageIndex === 5) stage5Started = true;
      commitStrokes(
        chosen,
        spec.stageIndex,
        spec.stageName,
        spec.durPerStroke,
        isFirstPassOfStage,
        isLastPassOfStage,
      );
    }

    if (spec.emitPause) {
      const isFinalEndPause = pIdx === passes.length - 1;
      const pauseDur = isFinalEndPause ? Math.max(0.55, pauseBase * 0.45) : pauseBase * spec.pauseMul;
      if (pauseDur > 0.02 && (chosen.length > 0 || spec.stageIndex === 5 || isFinalEndPause)) {
        pauses.push({
          stageIndex: spec.stageIndex,
          stageName: spec.stageName,
          startTime: t,
          endTime: t + pauseDur,
          strokesCompleted: strokeCounter,
          detailPct: spec.detailPct,
          pauseMul: spec.pauseMul,
          isFinalPause: isFinalEndPause,
        });
        t += pauseDur;
      }
    }
  }

  if (paintOrder !== 'layers') {
    const reordered = reorderStrokesForOrder({
      strokes: allStrokes,
      order: paintOrder,
      field,
      introHoldSec,
      finalHoldSec,
      speed,
      pauseBase,
    });
    return {
      strokes: reordered.strokes,
      pauses: reordered.pauses,
      introHoldSec,
      finalHoldSec,
      totalDurationSec: reordered.totalDurationSec,
      isAchromatic: field.isAchromatic,
    };
  }

  return {
    strokes: allStrokes,
    pauses,
    introHoldSec,
    finalHoldSec,
    totalDurationSec: t + finalHoldSec,
    isAchromatic: field.isAchromatic,
  };
}

/**
 * Recomputes timestamps cleanly on speed or stage pause edits without rebuilding strokes.
 */
export function retimePainterlyTimeline(
  plan: PaintTimelinePlan,
  paintSpeed: number,
  stagePauseSec: number,
  finalHoldOverrideSec?: number,
): PaintTimelinePlan {
  const speed = Math.max(0.4, Math.min(2.8, paintSpeed)) * 0.8;
  const pauseBase = Math.max(0.0, Math.min(2.5, stagePauseSec));
  const introHoldSec = Math.max(0.45, Math.min(0.85, pauseBase * 0.72));
  const finalHoldSec =
    typeof finalHoldOverrideSec === 'number'
      ? Math.max(1.0, Math.min(10.0, finalHoldOverrideSec))
      : plan.finalHoldSec;

  const pauseMap = new Map<number, { stageIndex: number; stageName: string; detailPct: number; pauseMul: number; isFinalPause: boolean }>();
  for (const pw of plan.pauses) {
    pauseMap.set(pw.strokesCompleted, {
      stageIndex: pw.stageIndex,
      stageName: pw.stageName,
      detailPct: pw.detailPct,
      pauseMul: pw.pauseMul ?? (pw.stageIndex === 1 ? 1.05 : pw.stageIndex === 2 ? 1.0 : pw.stageIndex === 3 ? 0.95 : pw.stageIndex === 4 ? 0.85 : 0.36),
      isFinalPause: Boolean(pw.isFinalPause),
    });
  }

  let t = introHoldSec;
  const retimedStrokes: typeof plan.strokes = [];
  const retimedPauses: typeof plan.pauses = [];

  for (let i = 0; i < plan.strokes.length; i++) {
    const s = plan.strokes[i];
    const dur = (s.baseDur ?? 0.01) / speed;
    retimedStrokes.push({
      ...s,
      startTime: t,
      endTime: t + dur,
    });
    t += dur;

    const pInfo = pauseMap.get(i + 1);
    if (pInfo) {
      const pauseDur = pInfo.isFinalPause
        ? Math.max(0.55, pauseBase * 0.45)
        : pauseBase * pInfo.pauseMul;
      if (pauseDur > 0.02) {
        retimedPauses.push({
          stageIndex: pInfo.stageIndex,
          stageName: pInfo.stageName,
          startTime: t,
          endTime: t + pauseDur,
          strokesCompleted: i + 1,
          detailPct: pInfo.detailPct,
          pauseMul: pInfo.pauseMul,
          isFinalPause: pInfo.isFinalPause,
        });
        t += pauseDur;
      }
    }
  }

  return {
    strokes: retimedStrokes,
    pauses: retimedPauses,
    introHoldSec,
    finalHoldSec,
    totalDurationSec: t + finalHoldSec,
    isAchromatic: plan.isAchromatic,
  };
}

export function createWovenCanvasTexture(
  w: number,
  h: number,
  style: PaintStyle,
  isAchromatic = false,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;

  ctx.fillStyle = style === 'charcoal_sketch' ? '#f4efe4' : isAchromatic ? '#f6f6f7' : '#f7f5f0';
  ctx.fillRect(0, 0, w, h);

  // Subtle cotton/linen canvas weave lines
  ctx.strokeStyle =
    isAchromatic && style !== 'charcoal_sketch' ? 'rgba(128, 128, 132, 0.045)' : 'rgba(130, 120, 105, 0.055)';
  ctx.lineWidth = 1;
  const step = 4;
  ctx.beginPath();
  for (let x = 0; x < w; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = 0; y < h; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // Gentle vignette near wooden stretcher edges
  const vig = ctx.createRadialGradient(
    w * 0.5,
    h * 0.5,
    Math.min(w, h) * 0.35,
    w * 0.5,
    h * 0.5,
    Math.max(w, h) * 0.75,
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(
    1,
    isAchromatic && style !== 'charcoal_sketch' ? 'rgba(72, 72, 76, 0.06)' : 'rgba(90, 75, 58, 0.08)',
  );
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  return c;
}

function evalQuad(p0: number, pc: number, p1: number, t: number): number {
  const inv = 1 - t;
  return inv * inv * p0 + 2 * inv * t * pc + t * t * p1;
}

export function drawBrushStrokeSegment(
  ctx: CanvasRenderingContext2D,
  s: BrushStroke,
  w: number,
  h: number,
  progress01: number,
  style: PaintStyle,
): void {
  const p = Math.max(0.02, Math.min(1, progress01));
  const minDim = Math.min(w, h);
  const strokeW = Math.max(1.15, s.widthNorm * minDim);

  // Subdivide quadratic Bezier up to `p`
  const subCx = (1 - p) * s.x0 + p * s.cx;
  const subCy = (1 - p) * s.y0 + p * s.cy;
  const endX = evalQuad(s.x0, s.cx, s.x1, p);
  const endY = evalQuad(s.y0, s.cy, s.y1, p);

  const px0 = s.x0 * w;
  const py0 = s.y0 * h;
  const pcx = subCx * w;
  const pcy = subCy * h;
  const px1 = endX * w;
  const py1 = endY * h;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Angle perpendicular to stroke for multi-bristle offsets
  const ang = Math.atan2(s.y1 - s.y0, s.x1 - s.x0) + Math.PI * 0.5;
  const nx = Math.cos(ang);
  const ny = Math.sin(ang);

  if (style === 'oil_impasto' && s.stageIndex >= 2 && s.stageIndex <= 3 && strokeW >= 7.5) {
    // Tinted pigment relief shadow + subtle catchlight in broad underlayers only (keeps fine detail pure)
    const [r, g, b] = s.rgb;
    const off = 1.1;
    ctx.globalAlpha = s.alpha * 0.14;
    ctx.strokeStyle = rgbToHex(r * 0.52, g * 0.52, b * 0.52);
    ctx.lineWidth = strokeW * 1.02;
    ctx.beginPath();
    ctx.moveTo(px0 + off, py0 + off * 1.2);
    ctx.quadraticCurveTo(pcx + off, pcy + off * 1.2, px1 + off, py1 + off * 1.2);
    ctx.stroke();

    ctx.globalAlpha = s.alpha * 0.10;
    ctx.strokeStyle = rgbToHex(r + 24, g + 24, b + 24);
    ctx.lineWidth = strokeW * 0.92;
    ctx.beginPath();
    ctx.moveTo(px0 - off * 0.5, py0 - off * 0.6);
    ctx.quadraticCurveTo(pcx - off * 0.5, pcy - off * 0.6, px1 - off * 0.5, py1 - off * 0.6);
    ctx.stroke();
  }

  // Main base stroke body
  ctx.globalAlpha = s.alpha;
  ctx.strokeStyle = s.colorHex;
  ctx.lineWidth = strokeW;
  ctx.beginPath();
  ctx.moveTo(px0, py0);
  ctx.quadraticCurveTo(pcx, pcy, px1, py1);
  ctx.stroke();

  // Multi-bristle texture streaks along broad foundation strokes only
  if (strokeW >= 8.0 && style !== 'watercolor' && s.stageIndex <= 3) {
    const strands = 4;
    const [r, g, b] = s.rgb;
    const contrast = 10;
    const streakAlpha = s.alpha * 0.14;
    for (let i = 0; i < strands; i++) {
      const off = (i / (strands - 1) - 0.5) * strokeW * 0.58;
      const shade = i % 2 === 0 ? contrast : -contrast;
      ctx.globalAlpha = streakAlpha;
      ctx.strokeStyle = rgbToHex(r + shade, g + shade, b + shade);
      ctx.lineWidth = Math.max(1.0, strokeW * 0.14);
      ctx.beginPath();
      ctx.moveTo(px0 + nx * off, py0 + ny * off);
      ctx.quadraticCurveTo(pcx + nx * off, pcy + ny * off, px1 + nx * off, py1 + ny * off);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export class IncrementalPaintRenderer {
  private blankTemplate: HTMLCanvasElement;
  private committedCanvas: HTMLCanvasElement;
  private committedCtx: CanvasRenderingContext2D;
  private compositeCanvas: HTMLCanvasElement;
  private compositeCtx: CanvasRenderingContext2D;
  private stageSnapshots = new Map<number, ImageData>();
  private committedCount = 0;
  private paintStyle: PaintStyle;

  constructor(w: number, h: number, paintStyle: PaintStyle, isAchromatic = false) {
    this.paintStyle = paintStyle;
    this.blankTemplate = createWovenCanvasTexture(w, h, paintStyle, isAchromatic);

    this.committedCanvas = document.createElement('canvas');
    this.committedCanvas.width = w;
    this.committedCanvas.height = h;
    this.committedCtx = this.committedCanvas.getContext('2d', { willReadFrequently: true })!;
    this.committedCtx.drawImage(this.blankTemplate, 0, 0);

    this.compositeCanvas = document.createElement('canvas');
    this.compositeCanvas.width = w;
    this.compositeCanvas.height = h;
    this.compositeCtx = this.compositeCanvas.getContext('2d')!;
  }

  public clearSnapshots(): void {
    this.stageSnapshots.clear();
    this.committedCount = 0;
    this.committedCtx.setTransform(1, 0, 0, 1, 0, 0);
    this.committedCtx.drawImage(this.blankTemplate, 0, 0);
  }

  public reset(w: number, h: number, paintStyle: PaintStyle, isAchromatic = false): void {
    this.paintStyle = paintStyle;
    this.blankTemplate = createWovenCanvasTexture(w, h, paintStyle, isAchromatic);
    this.committedCanvas.width = w;
    this.committedCanvas.height = h;
    this.compositeCanvas.width = w;
    this.compositeCanvas.height = h;
    this.committedCtx.drawImage(this.blankTemplate, 0, 0);
    this.stageSnapshots.clear();
    this.committedCount = 0;
  }

  public renderAtState(
    strokes: BrushStroke[],
    completedCount: number,
    activeStroke: BrushStroke | null,
    activeProgress: number,
  ): HTMLCanvasElement {
    const w = this.committedCanvas.width;
    const h = this.committedCanvas.height;
    const targetCommitted = Math.max(0, Math.min(strokes.length, completedCount));

    if (targetCommitted < this.committedCount) {
      let bestSnapCount = 0;
      let bestSnap: ImageData | null = null;
      this.stageSnapshots.forEach((snap, count) => {
        if (count <= targetCommitted && count > bestSnapCount) {
          bestSnapCount = count;
          bestSnap = snap;
        }
      });

      if (bestSnap) {
        this.committedCtx.putImageData(bestSnap, 0, 0);
        this.committedCount = bestSnapCount;
      } else {
        this.committedCtx.drawImage(this.blankTemplate, 0, 0);
        this.committedCount = 0;
      }
    }

    const checkpointStep = Math.max(350, Math.ceil(strokes.length / 18));
    for (let i = this.committedCount; i < targetCommitted; i++) {
      const s = strokes[i];
      drawBrushStrokeSegment(this.committedCtx, s, w, h, 1, this.paintStyle);
      const isCheckpoint = s.isStageEnd || (i + 1) % checkpointStep === 0;
      if (isCheckpoint && !this.stageSnapshots.has(i + 1)) {
        if (this.stageSnapshots.size >= 20) {
          const oldestKey = this.stageSnapshots.keys().next().value;
          if (oldestKey !== undefined) this.stageSnapshots.delete(oldestKey);
        }
        this.stageSnapshots.set(i + 1, this.committedCtx.getImageData(0, 0, w, h));
      }
    }
    this.committedCount = targetCommitted;

    this.compositeCtx.drawImage(this.committedCanvas, 0, 0);
    if (activeStroke && activeProgress > 0) {
      drawBrushStrokeSegment(this.compositeCtx, activeStroke, w, h, activeProgress, this.paintStyle);
    }
    return this.compositeCanvas;
  }
}
