import { analyzeRgbaChroma, lumaByte } from '../../../shared/colorNeutrality';
import {
  wasmPaintErrorBuf,
  wasmPaintGradientField,
} from '../../../shared/wasm/prismCore';
import {
  MAX_PAINT_DURATION_SEC,
  MIN_PAINT_DURATION_SEC,
  type BrushDipEvent,
  type BrushStroke,
  type DetailLevel,
  type PaintOrder,
  type PaintStyle,
  type PaintTimelinePlan,
  type PaletteSwatch,
  type StagePauseWindow,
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

function orderByNearestNeighbor(
  items: RawCandidate[],
  startX = 0.5,
  startY = 0.5,
  colorWeight = 0.012,
  initialRgb?: [number, number, number],
): { ordered: RawCandidate[]; endX: number; endY: number } {
  const n = items.length;
  if (n === 0) return { ordered: [], endX: startX, endY: startY };
  if (n === 1) {
    const c = items[0];
    const d0 = (c.x0 - startX) ** 2 + (c.y0 - startY) ** 2;
    const d1 = (c.x1 - startX) ** 2 + (c.y1 - startY) ** 2;
    if (d1 < d0) {
      return {
        ordered: [{ ...c, x0: c.x1, y0: c.y1, x1: c.x0, y1: c.y0 }],
        endX: c.x0,
        endY: c.y0,
      };
    }
    return { ordered: [c], endX: c.x1, endY: c.y1 };
  }

  const gridSide = 24;
  const buckets: number[][] = Array.from({ length: gridSide * gridSide }, () => []);
  for (let i = 0; i < n; i++) {
    const mx = (items[i].x0 + 2 * items[i].cx + items[i].x1) * 0.25;
    const my = (items[i].y0 + 2 * items[i].cy + items[i].y1) * 0.25;
    const bx = Math.max(0, Math.min(gridSide - 1, Math.floor(mx * gridSide)));
    const by = Math.max(0, Math.min(gridSide - 1, Math.floor(my * gridSide)));
    buckets[by * gridSide + bx].push(i);
  }

  const used = new Uint8Array(n);
  const out: RawCandidate[] = [];
  let cx = startX;
  let cy = startY;
  let hasPrevRgb = Boolean(initialRgb);
  let prevR = initialRgb ? initialRgb[0] : 0;
  let prevG = initialRgb ? initialRgb[1] : 0;
  let prevB = initialRgb ? initialRgb[2] : 0;

  for (let step = 0; step < n; step++) {
    const cbx = Math.max(0, Math.min(gridSide - 1, Math.floor(cx * gridSide)));
    const cby = Math.max(0, Math.min(gridSide - 1, Math.floor(cy * gridSide)));

    let bestIdx = -1;
    let bestScore = Infinity;
    let bestReversed = false;

    for (let rad = 0; rad < gridSide; rad++) {
      // Generous lower bound accounts for stroke endpoints extending beyond midpoint cell
      if (bestIdx >= 0 && rad > 2) {
        const minEdge = (rad - 2) / gridSide;
        if (bestScore <= minEdge * minEdge) break;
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
            const c = items[idx];
            const d0x = c.x0 - cx;
            const d0y = c.y0 - cy;
            const d0 = d0x * d0x + d0y * d0y;
            const d1x = c.x1 - cx;
            const d1y = c.y1 - cy;
            const d1 = d1x * d1x + d1y * d1y;
            const rev = d1 < d0;
            const spatialDist2 = rev ? d1 : d0;
            let score = spatialDist2;
            if (hasPrevRgb && colorWeight > 0) {
              const cd = colorDist(prevR, prevG, prevB, c.rgb[0], c.rgb[1], c.rgb[2]) / 441;
              score += cd * cd * colorWeight;
            }
            if (score < bestScore) {
              bestScore = score;
              bestIdx = idx;
              bestReversed = rev;
            }
          }
        }
      }
    }

    if (bestIdx < 0) break;
    used[bestIdx] = 1;
    const picked = items[bestIdx];
    const finalCand = bestReversed
      ? { ...picked, x0: picked.x1, y0: picked.y1, x1: picked.x0, y1: picked.y0 }
      : picked;
    out.push(finalCand);
    cx = finalCand.x1;
    cy = finalCand.y1;
    hasPrevRgb = true;
    prevR = finalCand.rgb[0];
    prevG = finalCand.rgb[1];
    prevB = finalCand.rgb[2];
  }
  return { ordered: out, endX: cx, endY: cy };
}

function orderStrokesByNearestNeighbor(
  items: BrushStroke[],
  startX: number,
  startY: number,
  colorWeight = 0.014,
  initialRgb?: [number, number, number],
): { ordered: BrushStroke[]; endX: number; endY: number } {
  const n = items.length;
  if (n === 0) return { ordered: [], endX: startX, endY: startY };
  if (n === 1) {
    const s = items[0];
    const d0 = (s.x0 - startX) ** 2 + (s.y0 - startY) ** 2;
    const d1 = (s.x1 - startX) ** 2 + (s.y1 - startY) ** 2;
    if (d1 < d0) {
      return {
        ordered: [{ ...s, x0: s.x1, y0: s.y1, x1: s.x0, y1: s.y0 }],
        endX: s.x0,
        endY: s.y0,
      };
    }
    return { ordered: [s], endX: s.x1, endY: s.y1 };
  }

  const gridSide = 22;
  const buckets: number[][] = Array.from({ length: gridSide * gridSide }, () => []);
  for (let i = 0; i < n; i++) {
    const { mx, my } = strokeMid(items[i]);
    const bx = Math.max(0, Math.min(gridSide - 1, Math.floor(mx * gridSide)));
    const by = Math.max(0, Math.min(gridSide - 1, Math.floor(my * gridSide)));
    buckets[by * gridSide + bx].push(i);
  }

  const used = new Uint8Array(n);
  const out: BrushStroke[] = [];
  let cx = startX;
  let cy = startY;
  let hasPrevRgb = Boolean(initialRgb);
  let prevR = initialRgb ? initialRgb[0] : 0;
  let prevG = initialRgb ? initialRgb[1] : 0;
  let prevB = initialRgb ? initialRgb[2] : 0;

  for (let step = 0; step < n; step++) {
    const cbx = Math.max(0, Math.min(gridSide - 1, Math.floor(cx * gridSide)));
    const cby = Math.max(0, Math.min(gridSide - 1, Math.floor(cy * gridSide)));

    let bestIdx = -1;
    let bestScore = Infinity;
    let bestReversed = false;

    for (let rad = 0; rad < gridSide; rad++) {
      if (bestIdx >= 0 && rad > 2) {
        const minEdge = (rad - 2) / gridSide;
        if (bestScore <= minEdge * minEdge) break;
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
            const s = items[idx];
            const d0 = (s.x0 - cx) ** 2 + (s.y0 - cy) ** 2;
            const d1 = (s.x1 - cx) ** 2 + (s.y1 - cy) ** 2;
            const rev = d1 < d0;
            let score = rev ? d1 : d0;
            if (hasPrevRgb && colorWeight > 0) {
              const cd = colorDist(prevR, prevG, prevB, s.rgb[0], s.rgb[1], s.rgb[2]) / 441;
              score += cd * cd * colorWeight;
            }
            if (score < bestScore) {
              bestScore = score;
              bestIdx = idx;
              bestReversed = rev;
            }
          }
        }
      }
    }

    if (bestIdx < 0) break;
    used[bestIdx] = 1;
    const picked = items[bestIdx];
    const finalStroke = bestReversed
      ? { ...picked, x0: picked.x1, y0: picked.y1, x1: picked.x0, y1: picked.y0 }
      : picked;
    out.push(finalStroke);
    cx = finalStroke.x1;
    cy = finalStroke.y1;
    hasPrevRgb = true;
    prevR = finalStroke.rgb[0];
    prevG = finalStroke.rgb[1];
    prevB = finalStroke.rgb[2];
  }
  return { ordered: out, endX: cx, endY: cy };
}

function rgbHueAndLum(rgb: [number, number, number]): { hue: number; sat: number; lum: number } {
  const r = rgb[0] / 255;
  const g = rgb[1] / 255;
  const b = rgb[2] / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const sat = max === 0 ? 0 : d / max;
  let hue = 0;
  if (d > 1e-5) {
    if (max === r) hue = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) hue = ((b - r) / d + 2) / 6;
    else hue = ((r - g) / d + 4) / 6;
  }
  return { hue, sat, lum };
}

/**
 * Deterministic weighted k-means (k = 8) palette extraction matching the image
 * and strokes so the 3D wooden artist palette holds authentic paint mounds.
 */
function extractSmartPalette(
  field: GradientField,
  strokes: BrushStroke[],
  paintStyle: PaintStyle,
): PaletteSwatch[] {
  const K = 8;

  if (paintStyle === 'charcoal_sketch') {
    const charcoalRamp: ReadonlyArray<[number, number, number]> = [
      [246, 241, 232], // Highlight chalk
      [224, 214, 196], // Parchment light
      [192, 176, 152], // Warm taupe
      [154, 134, 108], // Raw sepia light
      [118, 95, 70],   // Sepia mid
      [86, 65, 47],    // Burnt umber
      [54, 46, 39],    // Warm graphite
      [26, 23, 20],    // Vine charcoal
    ];
    const counts = new Float32Array(K);
    for (let i = 0; i < strokes.length; i++) {
      const s = strokes[i];
      let best = 0;
      let bestD = Infinity;
      for (let j = 0; j < K; j++) {
        const c = charcoalRamp[j];
        const d = colorDist(s.rgb[0], s.rgb[1], s.rgb[2], c[0], c[1], c[2]);
        if (d < bestD) {
          bestD = d;
          best = j;
        }
      }
      counts[best] += 1;
    }
    const total = Math.max(1, strokes.length);
    return charcoalRamp.map((rgb, id) => ({
      id,
      rgb: [rgb[0], rgb[1], rgb[2]] as [number, number, number],
      hex: rgbToHex(rgb[0], rgb[1], rgb[2]),
      weight: Math.max(0.03, counts[id] / total),
    }));
  }

  if (field.isAchromatic) {
    const grayStops: ReadonlyArray<number> = [246, 218, 186, 152, 118, 86, 54, 22];
    const counts = new Float32Array(K);
    for (let i = 0; i < strokes.length; i++) {
      const l = lumaByte(strokes[i].rgb[0], strokes[i].rgb[1], strokes[i].rgb[2]);
      let best = 0;
      let bestD = Infinity;
      for (let j = 0; j < K; j++) {
        const d = Math.abs(l - grayStops[j]);
        if (d < bestD) {
          bestD = d;
          best = j;
        }
      }
      counts[best] += 1;
    }
    const total = Math.max(1, strokes.length);
    return grayStops.map((v, id) => ({
      id,
      rgb: [v, v, v] as [number, number, number],
      hex: rgbToHex(v, v, v),
      weight: Math.max(0.03, counts[id] / total),
    }));
  }

  // Collect weighted color samples from source pixels (saliency-boosted) + final strokes
  interface Sample { r: number; g: number; b: number; w: number; }
  const samples: Sample[] = [];
  const { w, h, targetData, gradMag } = field;
  const stride = Math.max(2, Math.round(Math.min(w, h) / 38));
  for (let y = stride; y < h - stride; y += stride) {
    for (let x = stride; x < w - stride; x += stride) {
      const idx = y * w + x;
      const o = idx * 4;
      const weight = 0.65 + Math.min(2.2, gradMag[idx] * 4.5);
      samples.push({ r: targetData[o], g: targetData[o + 1], b: targetData[o + 2], w: weight });
    }
  }
  const strokeStep = Math.max(1, Math.floor(strokes.length / 420));
  for (let i = 0; i < strokes.length; i += strokeStep) {
    const s = strokes[i];
    samples.push({ r: s.rgb[0], g: s.rgb[1], b: s.rgb[2], w: 0.9 + s.widthNorm * 8 });
  }

  if (samples.length < K) {
    const fallback: Array<[number, number, number]> = [
      [245, 240, 232], [234, 179, 8], [217, 70, 39], [168, 85, 47],
      [34, 139, 82], [29, 78, 216], [51, 65, 85], [18, 20, 26],
    ];
    return fallback.map((rgb, id) => ({ id, rgb, hex: rgbToHex(rgb[0], rgb[1], rgb[2]), weight: 1 / K }));
  }

  const rand = mulberry32(4242 + w * 23 + h * 41 + strokes.length * 13);

  // Deterministic weighted k-means++ seeding
  const centers: Array<[number, number, number]> = [];
  const firstIdx = Math.floor(rand() * samples.length);
  centers.push([samples[firstIdx].r, samples[firstIdx].g, samples[firstIdx].b]);

  const minD2 = new Float32Array(samples.length);
  for (let c = 1; c < K; c++) {
    let totalW = 0;
    for (let i = 0; i < samples.length; i++) {
      let best = Infinity;
      const sm = samples[i];
      for (let j = 0; j < centers.length; j++) {
        const d = colorDist(sm.r, sm.g, sm.b, centers[j][0], centers[j][1], centers[j][2]);
        const d2 = d * d;
        if (d2 < best) best = d2;
      }
      const ww = best * samples[i].w;
      minD2[i] = ww;
      totalW += ww;
    }
    if (totalW <= 1e-6) {
      const idx = Math.floor(rand() * samples.length);
      centers.push([samples[idx].r, samples[idx].g, samples[idx].b]);
      continue;
    }
    let target = rand() * totalW;
    let pick = samples.length - 1;
    for (let i = 0; i < samples.length; i++) {
      target -= minD2[i];
      if (target <= 0) {
        pick = i;
        break;
      }
    }
    centers.push([samples[pick].r, samples[pick].g, samples[pick].b]);
  }

  // Run 18 weighted Lloyd iterations
  const sumR = new Float64Array(K);
  const sumG = new Float64Array(K);
  const sumB = new Float64Array(K);
  const sumW = new Float64Array(K);

  for (let iter = 0; iter < 18; iter++) {
    sumR.fill(0);
    sumG.fill(0);
    sumB.fill(0);
    sumW.fill(0);
    for (let i = 0; i < samples.length; i++) {
      const sm = samples[i];
      let best = 0;
      let bestD = Infinity;
      for (let j = 0; j < K; j++) {
        const d = colorDist(sm.r, sm.g, sm.b, centers[j][0], centers[j][1], centers[j][2]);
        if (d < bestD) {
          bestD = d;
          best = j;
        }
      }
      sumR[best] += sm.r * sm.w;
      sumG[best] += sm.g * sm.w;
      sumB[best] += sm.b * sm.w;
      sumW[best] += sm.w;
    }
    for (let j = 0; j < K; j++) {
      if (sumW[j] > 1e-6) {
        centers[j] = [sumR[j] / sumW[j], sumG[j] / sumW[j], sumB[j] / sumW[j]];
      }
    }
  }

  let totalWeight = 0;
  for (let j = 0; j < K; j++) totalWeight += sumW[j];
  totalWeight = Math.max(1e-6, totalWeight);

  const rawSwatches = centers.map((c, idx) => {
    const rgb: [number, number, number] = [clamp255(c[0]), clamp255(c[1]), clamp255(c[2])];
    return { rgb, hex: rgbToHex(rgb[0], rgb[1], rgb[2]), weight: sumW[idx] / totalWeight };
  });

  // Sort artistically around the wooden rim: lights/whites first, then warm→cool hues, then deep darks
  rawSwatches.sort((a, b) => {
    const ha = rgbHueAndLum(a.rgb);
    const hb = rgbHueAndLum(b.rgb);
    const bucketA = ha.sat < 0.14 && ha.lum > 0.72 ? 0 : ha.lum < 0.18 ? 2 : 1;
    const bucketB = hb.sat < 0.14 && hb.lum > 0.72 ? 0 : hb.lum < 0.18 ? 2 : 1;
    if (bucketA !== bucketB) return bucketA - bucketB;
    if (bucketA === 1) return ha.hue - hb.hue;
    return hb.lum - ha.lum;
  });

  const weightSum = rawSwatches.reduce((acc, s) => acc + Math.max(0.01, s.weight), 0);
  return rawSwatches.map((s, id) => ({
    id,
    rgb: s.rgb,
    hex: s.hex,
    weight: Math.max(0.01, s.weight) / weightSum,
  }));
}

function assignSwatchesToStrokes(strokes: BrushStroke[], swatches: PaletteSwatch[]): void {
  if (swatches.length === 0) return;
  for (let i = 0; i < strokes.length; i++) {
    const s = strokes[i];
    let best = 0;
    let bestD = Infinity;
    for (let j = 0; j < swatches.length; j++) {
      const sw = swatches[j].rgb;
      const d = colorDist(s.rgb[0], s.rgb[1], s.rgb[2], sw[0], sw[1], sw[2]);
      if (d < bestD) {
        bestD = d;
        best = j;
      }
    }
    s.swatchIdx = best;
  }
}

function strokeArcLenNorm(s: BrushStroke): number {
  return (
    Math.hypot(s.cx - s.x0, s.cy - s.y0) +
    Math.hypot(s.x1 - s.cx, s.y1 - s.cy)
  );
}

function chainClusterBySwatch(
  clusterStrokes: BrushStroke[],
  swatches: PaletteSwatch[],
  loadedSwatchIdx: number,
  startX: number,
  startY: number,
): { ordered: BrushStroke[]; endX: number; endY: number; endSwatchIdx: number } {
  const buckets = new Map<number, BrushStroke[]>();
  for (let i = 0; i < clusterStrokes.length; i++) {
    const s = clusterStrokes[i];
    const sw = s.swatchIdx ?? 0;
    const list = buckets.get(sw);
    if (list) list.push(s);
    else buckets.set(sw, [s]);
  }

  const ordered: BrushStroke[] = [];
  const remaining = Array.from(buckets.keys());
  let lastX = startX;
  let lastY = startY;
  let curSwatch = loadedSwatchIdx;

  while (remaining.length > 0) {
    let pickPos = 0;
    if (curSwatch >= 0) {
      const samePos = remaining.indexOf(curSwatch);
      if (samePos >= 0) {
        pickPos = samePos;
      } else {
        const refRgb = swatches[curSwatch]?.rgb;
        if (refRgb) {
          let bestD = Infinity;
          for (let k = 0; k < remaining.length; k++) {
            const candRgb = swatches[remaining[k]]?.rgb;
            if (!candRgb) continue;
            const d = colorDist(refRgb[0], refRgb[1], refRgb[2], candRgb[0], candRgb[1], candRgb[2]);
            if (d < bestD) {
              bestD = d;
              pickPos = k;
            }
          }
        }
      }
    }
    const nextSwatch = remaining.splice(pickPos, 1)[0];
    const cluster = buckets.get(nextSwatch)!;
    const chained = orderStrokesByNearestNeighbor(cluster, lastX, lastY, 0);
    for (let i = 0; i < chained.ordered.length; i++) {
      ordered.push(chained.ordered[i]);
    }
    lastX = chained.endX;
    lastY = chained.endY;
    curSwatch = nextSwatch;
  }

  return { ordered, endX: lastX, endY: lastY, endSwatchIdx: curSwatch };
}

/**
 * Groups strokes inside each stage by palette swatch (`swatchIdx`) so the painter
 * completes a whole color cluster smoothly before dipping once into the next mound,
 * preserving natural layer order and keeping stage pause boundaries exact.
 */
function groupStrokesBySwatchPerStage(
  strokes: BrushStroke[],
  swatches: PaletteSwatch[],
): BrushStroke[] {
  if (strokes.length === 0 || swatches.length <= 1) return strokes;

  const out: BrushStroke[] = [];
  let loadedSwatchIdx = -1;
  let lastX = 0.5;
  let lastY = 0.5;

  let start = 0;
  while (start < strokes.length) {
    const stageIdx = strokes[start].stageIndex;
    let end = start + 1;
    while (end < strokes.length && strokes[end].stageIndex === stageIdx) end++;
    const res = chainClusterBySwatch(strokes.slice(start, end), swatches, loadedSwatchIdx, lastX, lastY);
    for (let i = 0; i < res.ordered.length; i++) out.push(res.ordered[i]);
    lastX = res.endX;
    lastY = res.endY;
    loadedSwatchIdx = res.endSwatchIdx;
    start = end;
  }

  return out;
}

/**
 * Generates authentic brush dip/mix events into the 3D wooden palette:
 * - GUARANTEES a visit to the matching paint mound on every real swatch change
 *   (no skipping via cooldown or arbitrary count cap, so the brush never morphs hue mid-air).
 * - Adds sparing same-color reload dips when the brush runs dry on long runs.
 */
function buildRawDipEvents(
  strokes: BrushStroke[],
  swatches: PaletteSwatch[],
  _paintStyle: PaintStyle,
  pauseAfterStrokeIdx: Set<number>,
  isGroupedByStage: boolean,
): BrushDipEvent[] {
  if (strokes.length === 0 || swatches.length === 0) return [];

  const rawDips: BrushDipEvent[] = [];
  let accumArc = 0;
  let strokesSinceDip = 0;
  let reloadCount = 0;
  const maxReloads = isGroupedByStage ? 10 : 6;
  let loadedSwatchIdx = -1;
  let loadedRgb: [number, number, number] = [228, 214, 192];

  // Count total swatch transitions to size quick dips cleanly in shell/wave modes
  let totalSwitches = 0;
  for (let i = 1; i < strokes.length; i++) {
    if ((strokes[i].swatchIdx ?? 0) !== (strokes[i - 1].swatchIdx ?? 0)) totalSwitches++;
  }
  const rapidDipMode = !isGroupedByStage && totalSwitches > 30;

  for (let i = 0; i < strokes.length; i++) {
    const s = strokes[i];
    const swatchIdx = s.swatchIdx ?? 0;
    const swatchRgb = swatches[swatchIdx]?.rgb ?? s.rgb;
    const distColor = colorDist(loadedRgb[0], loadedRgb[1], loadedRgb[2], s.rgb[0], s.rgb[1], s.rgb[2]);
    const distToMound = colorDist(s.rgb[0], s.rgb[1], s.rgb[2], swatchRgb[0], swatchRgb[1], swatchRgb[2]);
    const prev = i > 0 ? strokes[i - 1] : null;
    const hadPauseBefore = !prev || pauseAfterStrokeIdx.has(i);

    const isFirst = i === 0;
    const swatchChanged = swatchIdx !== loadedSwatchIdx;
    const depletionReload =
      !swatchChanged &&
      reloadCount < maxReloads &&
      (accumArc >= (s.stageIndex <= 2 ? 2.4 : s.stageIndex <= 4 ? 3.2 : 4.2) ||
        strokesSinceDip >= (s.stageIndex <= 2 ? 32 : s.stageIndex === 3 ? 75 : 220));

    if (isFirst || swatchChanged || depletionReload) {
      const mixInPuddle = !isFirst && swatchChanged && (distToMound > 18 || distColor > 72);
      const baseDur = isFirst
        ? 0.58
        : rapidDipMode
          ? mixInPuddle
            ? 0.28
            : 0.21
          : mixInPuddle
            ? 0.54
            : 0.38;
      rawDips.push({
        id: rawDips.length + 1,
        beforeStrokeIdx: i,
        swatchIdx,
        fromRgb: loadedRgb,
        toRgb: s.rgb,
        mixInPuddle,
        startTime: 0,
        endTime: 0,
        baseDur,
        fromNormX: prev ? prev.x1 : 0.72,
        fromNormY: prev ? prev.y1 : 0.78,
        toNormX: s.x0,
        toNormY: s.y0,
        hadPauseBefore,
      });
      if (depletionReload) reloadCount++;
      loadedSwatchIdx = swatchIdx;
      loadedRgb = s.rgb;
      accumArc = 0;
      strokesSinceDip = 0;
    }

    accumArc += strokeArcLenNorm(s);
    strokesSinceDip++;
  }

  return rawDips;
}

interface RetimeScheduleInput {
  strokes: BrushStroke[];
  pauseMeta: Map<
    number,
    { stageIndex: number; stageName: string; detailPct: number; pauseMul: number; isFinalPause: boolean }
  >;
  dips: BrushDipEvent[];
  paintSpeed: number;
  stagePauseSec: number;
  finalHoldSec: number;
  targetDurationSec?: number;
}

function scheduleTimelineWithCap(input: RetimeScheduleInput): {
  strokes: BrushStroke[];
  pauses: StagePauseWindow[];
  dipEvents: BrushDipEvent[];
  introHoldSec: number;
  finalHoldSec: number;
  totalDurationSec: number;
} {
  const { strokes, pauseMeta, dips, stagePauseSec, targetDurationSec } = input;
  const clampedSpeed = Math.max(0.2, Math.min(2.8, input.paintSpeed)) * 0.8;
  const pauseBase = Math.max(0.0, Math.min(2.5, stagePauseSec));
  let introHoldSec = Math.max(0.45, Math.min(0.85, pauseBase * 0.72));
  let finalHoldSec = Math.max(1.0, Math.min(10.0, input.finalHoldSec));

  let rawStrokeBase = 0;
  for (let i = 0; i < strokes.length; i++) rawStrokeBase += strokes[i].baseDur ?? 0.008;

  let rawDipBase = 0;
  for (let i = 0; i < dips.length; i++) rawDipBase += dips[i].baseDur;

  let rawPauseDur = 0;
  pauseMeta.forEach((pInfo) => {
    const pd = pInfo.isFinalPause
      ? Math.max(0.55, pauseBase * 0.45)
      : pauseBase * pInfo.pauseMul;
    if (pd > 0.02) rawPauseDur += pd;
  });

  // Compute uniform time multiplier for strokes & dips
  let strokeScale = 1 / clampedSpeed;
  let dipScale = Math.max(0.55, Math.min(1.45, strokeScale * 0.85));

  const hasExplicitTarget =
    typeof targetDurationSec === 'number' && Number.isFinite(targetDurationSec) && targetDurationSec > 0;
  const desiredTotal = hasExplicitTarget
    ? Math.max(MIN_PAINT_DURATION_SEC, Math.min(MAX_PAINT_DURATION_SEC, targetDurationSec))
    : null;

  if (desiredTotal !== null && rawStrokeBase > 1e-4) {
    // Clamp hold/pause budget so long targets stay full of painting & short targets still fit
    const availableForActive = Math.max(2.0, desiredTotal - introHoldSec - finalHoldSec - rawPauseDur);
    // Keep dips realistic and legible even when painting has ~25-35 swatch visits
    const candidateDipDur = dips.reduce(
      (acc, d) =>
        acc +
        Math.max(
          0.26,
          Math.min(1.65, d.baseDur * (availableForActive / Math.max(1, rawStrokeBase + rawDipBase))),
        ),
      0,
    );
    const maxAllowedDipDur = availableForActive * 0.36;
    const dipFactor =
      candidateDipDur > maxAllowedDipDur && candidateDipDur > 1e-4 ? maxAllowedDipDur / candidateDipDur : 1;
    const dipDurFinal = candidateDipDur * dipFactor;
    const targetStrokeDur = Math.max(1.0, availableForActive - dipDurFinal);
    strokeScale = targetStrokeDur / rawStrokeBase;
    dipScale = rawDipBase > 1e-4 ? dipDurFinal / rawDipBase : 1;
  }

  // Always guarantee hard ceiling MAX_PAINT_DURATION_SEC (180s)
  const projectedTotal =
    introHoldSec + finalHoldSec + rawPauseDur + rawStrokeBase * strokeScale + rawDipBase * dipScale;
  if (projectedTotal > MAX_PAINT_DURATION_SEC) {
    const excess = projectedTotal - MAX_PAINT_DURATION_SEC;
    const activeTotal = rawStrokeBase * strokeScale + rawDipBase * dipScale;
    if (activeTotal > excess + 2.0) {
      const compress = (activeTotal - excess) / activeTotal;
      strokeScale *= compress;
      dipScale *= compress;
    } else {
      const hardRatio = MAX_PAINT_DURATION_SEC / projectedTotal;
      introHoldSec *= hardRatio;
      finalHoldSec *= hardRatio;
      strokeScale *= hardRatio;
      dipScale *= hardRatio;
    }
  }

  const dipByStrokeIdx = new Map<number, BrushDipEvent>();
  for (let i = 0; i < dips.length; i++) {
    dipByStrokeIdx.set(dips[i].beforeStrokeIdx, dips[i]);
  }

  let t = introHoldSec;
  const timedStrokes: BrushStroke[] = new Array(strokes.length);
  const timedDips: BrushDipEvent[] = [];
  const timedPauses: StagePauseWindow[] = [];

  for (let i = 0; i < strokes.length; i++) {
    const dip = dipByStrokeIdx.get(i);
    if (dip) {
      const dDur = Math.max(0.24, Math.min(1.85, dip.baseDur * dipScale));
      timedDips.push({
        ...dip,
        startTime: t,
        endTime: t + dDur,
      });
      t += dDur;
    }

    const s = strokes[i];
    const dur = Math.max(0.0005, (s.baseDur ?? 0.008) * strokeScale);
    timedStrokes[i] = {
      ...s,
      index: i + 1,
      startTime: t,
      endTime: t + dur,
    };
    t += dur;

    const pInfo = pauseMeta.get(i + 1);
    if (pInfo) {
      const pauseDur = pInfo.isFinalPause
        ? Math.max(0.55, pauseBase * 0.45)
        : pauseBase * pInfo.pauseMul;
      if (pauseDur > 0.02) {
        timedPauses.push({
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
    strokes: timedStrokes,
    pauses: timedPauses,
    dipEvents: timedDips,
    introHoldSec,
    finalHoldSec,
    totalDurationSec: Math.min(MAX_PAINT_DURATION_SEC, t + finalHoldSec),
  };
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
  swatches: PaletteSwatch[];
  introHoldSec: number;
  finalHoldSec: number;
  speed: number;
  pauseBase: number;
}): {
  strokes: BrushStroke[];
  pauseMeta: Map<
    number,
    { stageIndex: number; stageName: string; detailPct: number; pauseMul: number; isFinalPause: boolean }
  >;
} {
  const { strokes, order, field, swatches } = params;
  const pauseMeta = new Map<
    number,
    { stageIndex: number; stageName: string; detailPct: number; pauseMul: number; isFinalPause: boolean }
  >();
  if (strokes.length === 0) {
    return { strokes: [], pauseMeta };
  }

  let ordered: BrushStroke[] = [];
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
      const wobble = 0.045 * Math.sin(ang * 4.0 + d * 2.2) + 0.025 * Math.cos(ang * 7.0);
      const lag = WAVE_STAGE_LAG[s.stageIndex] ?? 0.4;
      return { s, key: d + wobble + lag };
    });
    keyed.sort((a, b) => a.key - b.key);

    // Wide organic radial shells clustered by swatch so every hue change dips cleanly!
    const shellSize = Math.max(96, Math.round(keyed.length / 18));
    let curX = fx;
    let curY = fy;
    let curSwatch = -1;
    for (let i = 0; i < keyed.length; i += shellSize) {
      const shell = keyed.slice(i, i + shellSize).map((item) => item.s);
      const res = chainClusterBySwatch(shell, swatches, curSwatch, curX, curY);
      for (const st of res.ordered) ordered.push(st);
      curX = res.endX;
      curY = res.endY;
      curSwatch = res.endSwatchIdx;
    }
  } else if (order === 'sweep') {
    stageLabel = 'Barrido gradual';
    const keyed = strokes.map((s) => {
      const { mx, my } = strokeMid(s);
      const wave =
        my + 0.085 * Math.sin(mx * 6.4 + 0.4) + 0.035 * Math.cos(mx * 3.1 - 0.5);
      const lag = WAVE_STAGE_LAG[s.stageIndex] ?? 0.4;
      return { s, key: wave + lag };
    });
    keyed.sort((a, b) => a.key - b.key);

    // Smooth large organic wave bands clustered by swatch (eliminates scanline feel & skipped dips)
    const bandSize = Math.max(108, Math.round(keyed.length / 16));
    let curX = 0.05;
    let curY = 0.05;
    let curSwatch = -1;
    for (let i = 0; i < keyed.length; i += bandSize) {
      const band = keyed.slice(i, i + bandSize).map((item) => item.s);
      const res = chainClusterBySwatch(band, swatches, curSwatch, curX, curY);
      for (const st of res.ordered) ordered.push(st);
      curX = res.endX;
      curY = res.endY;
      curSwatch = res.endSwatchIdx;
    }
  } else {
    // 'palette': shadows -> midtones -> highlights per stage via organic spatial NN (no horizontal bands!)
    stageLabel = 'Por tonos';
    const groups = new Map<string, BrushStroke[]>();
    const groupOrder: string[] = [];
    for (let stage = 1; stage <= 5; stage++) {
      for (let bin = 0; bin < 5; bin++) {
        groupOrder.push(`${stage}:${bin}`);
      }
    }
    for (const s of strokes) {
      const k = `${s.stageIndex}:${strokeToneBin(s.rgb)}`;
      let arr = groups.get(k);
      if (!arr) {
        arr = [];
        groups.set(k, arr);
      }
      arr.push(s);
    }
    let curX = 0.5;
    let curY = 0.5;
    let lastRgb: [number, number, number] | undefined;
    for (const k of groupOrder) {
      const arr = groups.get(k);
      if (!arr || arr.length === 0) continue;
      const res = orderStrokesByNearestNeighbor(arr, curX, curY, 0.02, lastRgb);
      for (const st of res.ordered) ordered.push(st);
      curX = res.endX;
      curY = res.endY;
      if (res.ordered.length > 0) lastRgb = res.ordered[res.ordered.length - 1].rgb;
    }
  }

  const tagged = ordered.map((src, i) => ({
    ...src,
    index: i + 1,
    stageName: stageLabel,
    isStageStart: i === 0,
    isStageEnd: i === ordered.length - 1,
    baseDur: src.baseDur ?? 0.006,
  }));

  pauseMeta.set(tagged.length, {
    stageIndex: 5,
    stageName: stageLabel,
    detailPct: 100,
    pauseMul: 0.36,
    isFinalPause: true,
  });

  return { strokes: tagged, pauseMeta };
}

export function buildPainterlyTimeline(params: {
  sourceCanvas: HTMLCanvasElement;
  paintStyle: PaintStyle;
  paintOrder?: PaintOrder;
  detailLevel: DetailLevel;
  paintSpeed: number;
  stagePauseSec: number;
  revealHoldSec?: number;
  targetDurationSec?: number;
}): PaintTimelinePlan {
  const {
    sourceCanvas,
    paintStyle,
    paintOrder = 'layers',
    detailLevel,
    paintSpeed,
    stagePauseSec,
    revealHoldSec,
    targetDurationSec,
  } = params;
  const field = computeGradientField(sourceCanvas, paintStyle);
  const { w, h, sourceData, targetData } = field;
  const minDim = Math.min(w, h);
  const rand = mulberry32(1337 + w * 17 + h * 31);

  const pauseBase = Math.max(0.0, Math.min(2.5, stagePauseSec));
  const introHoldSec = Math.max(0.45, Math.min(0.85, pauseBase * 0.72));
  const finalHoldSec =
    typeof revealHoldSec === 'number'
      ? Math.max(1.0, Math.min(10.0, revealHoldSec))
      : 3.4;

  const profile = DETAIL_PROFILES[detailLevel] ?? DETAIL_PROFILES.medium;

  const allStrokes: BrushStroke[] = [];
  const pauseMeta = new Map<
    number,
    { stageIndex: number; stageName: string; detailPct: number; pauseMul: number; isFinalPause: boolean }
  >();
  let strokeCounter = 0;
  let lastX = 0.5;
  let lastY = 0.5;
  let lastRgb: [number, number, number] | undefined;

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
    for (let i = 0; i < chosen.length; i++) {
      const c = chosen[i];
      // Small distance-proportional travel time modulation for natural hand pacing
      const travel = Math.hypot(c.x0 - lastX, c.y0 - lastY);
      const baseDur = durPerStroke + Math.min(durPerStroke * 0.85, travel * (stageIndex <= 2 ? 0.025 : 0.008));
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
        startTime: 0,
        endTime: 0,
        baseDur,
      };
      allStrokes.push(stroke);
      drawBrushStrokeSegment(simCtx, stroke, w, h, 1, paintStyle);
      lastX = c.x1;
      lastY = c.y1;
      lastRgb = c.rgb;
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
    const chosen1Res = orderByNearestNeighbor(
      candidates1.slice(0, profile.stage1Limit),
      lastX,
      lastY,
      0.01,
      lastRgb,
    );
    if (chosen1Res.ordered.length > 0) {
      commitStrokes(chosen1Res.ordered, 1, 'Boceto / Aguada', profile.stage1Dur, true, true);
      pauseMeta.set(strokeCounter, {
        stageIndex: 1,
        stageName: 'Boceto / Aguada',
        detailPct: 10,
        pauseMul: 1.05,
        isFinalPause: false,
      });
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
    const chosenRes = orderByNearestNeighbor(
      candidates.slice(0, spec.maxStrokes),
      lastX,
      lastY,
      spec.stageIndex <= 2 ? 0.008 : 0.016,
      lastRgb,
    );
    const chosen = chosenRes.ordered;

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
      if (chosen.length > 0 || spec.stageIndex === 5 || isFinalEndPause) {
        pauseMeta.set(strokeCounter, {
          stageIndex: spec.stageIndex,
          stageName: spec.stageName,
          detailPct: spec.detailPct,
          pauseMul: spec.pauseMul,
          isFinalPause: isFinalEndPause,
        });
      }
    }
  }

  const paletteSwatches = extractSmartPalette(field, allStrokes, paintStyle);
  assignSwatchesToStrokes(allStrokes, paletteSwatches);

  let finalStrokes = allStrokes;
  let finalPauseMeta = pauseMeta;
  if (paintOrder !== 'layers') {
    const reordered = reorderStrokesForOrder({
      strokes: allStrokes,
      order: paintOrder,
      field,
      swatches: paletteSwatches,
      introHoldSec,
      finalHoldSec,
      speed: Math.max(0.2, Math.min(2.8, paintSpeed)) * 0.8,
      pauseBase,
    });
    finalStrokes = reordered.strokes;
    finalPauseMeta = reordered.pauseMeta;
  }

  const isGroupedByStage = paintOrder === 'layers' || paintOrder === 'palette';
  if (isGroupedByStage) {
    finalStrokes = groupStrokesBySwatchPerStage(finalStrokes, paletteSwatches);
  }

  const pauseAfterIdx = new Set<number>();
  finalPauseMeta.forEach((_, idx) => pauseAfterIdx.add(idx));
  const rawDips = buildRawDipEvents(
    finalStrokes,
    paletteSwatches,
    paintStyle,
    pauseAfterIdx,
    isGroupedByStage,
  );

  const scheduled = scheduleTimelineWithCap({
    strokes: finalStrokes,
    pauseMeta: finalPauseMeta,
    dips: rawDips,
    paintSpeed,
    stagePauseSec,
    finalHoldSec,
    targetDurationSec,
  });

  return {
    strokes: scheduled.strokes,
    pauses: scheduled.pauses,
    dipEvents: scheduled.dipEvents,
    paletteSwatches,
    introHoldSec: scheduled.introHoldSec,
    finalHoldSec: scheduled.finalHoldSec,
    totalDurationSec: scheduled.totalDurationSec,
    isAchromatic: field.isAchromatic,
  };
}

/**
 * Recomputes timestamps cleanly on speed, duration target, or stage pause edits without rebuilding strokes.
 */
export function retimePainterlyTimeline(
  plan: PaintTimelinePlan,
  paintSpeed: number,
  stagePauseSec: number,
  finalHoldOverrideSec?: number,
  targetDurationSec?: number,
): PaintTimelinePlan {
  const finalHoldSec =
    typeof finalHoldOverrideSec === 'number'
      ? Math.max(1.0, Math.min(10.0, finalHoldOverrideSec))
      : plan.finalHoldSec;

  const pauseMeta = new Map<
    number,
    { stageIndex: number; stageName: string; detailPct: number; pauseMul: number; isFinalPause: boolean }
  >();
  for (const pw of plan.pauses) {
    pauseMeta.set(pw.strokesCompleted, {
      stageIndex: pw.stageIndex,
      stageName: pw.stageName,
      detailPct: pw.detailPct,
      pauseMul:
        pw.pauseMul ??
        (pw.stageIndex === 1
          ? 1.05
          : pw.stageIndex === 2
            ? 1.0
            : pw.stageIndex === 3
              ? 0.95
              : pw.stageIndex === 4
                ? 0.85
                : 0.36),
      isFinalPause: Boolean(pw.isFinalPause),
    });
  }

  const scheduled = scheduleTimelineWithCap({
    strokes: plan.strokes,
    pauseMeta,
    dips: plan.dipEvents ?? [],
    paintSpeed,
    stagePauseSec,
    finalHoldSec,
    targetDurationSec,
  });

  return {
    strokes: scheduled.strokes,
    pauses: scheduled.pauses,
    dipEvents: scheduled.dipEvents,
    paletteSwatches: plan.paletteSwatches,
    introHoldSec: scheduled.introHoldSec,
    finalHoldSec: scheduled.finalHoldSec,
    totalDurationSec: scheduled.totalDurationSec,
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
  const spanPx = Math.hypot(px1 - px0, py1 - py0);

  if ((style === 'oil_impasto' || style === 'acrylic_bold') && s.stageIndex >= 2 && s.stageIndex <= 4 && strokeW >= 5.5) {
    // Tinted pigment relief shadow + subtle wet specular ridge
    const [r, g, b] = s.rgb;
    const off = Math.min(1.2, Math.max(0.55, strokeW * 0.075));
    const shadowAlpha = style === 'oil_impasto' ? s.alpha * 0.14 : s.alpha * 0.08;
    ctx.globalAlpha = shadowAlpha;
    ctx.strokeStyle = rgbToHex(r * 0.50, g * 0.50, b * 0.50);
    ctx.lineWidth = strokeW * 1.02;
    ctx.beginPath();
    ctx.moveTo(px0 + off, py0 + off * 1.2);
    ctx.quadraticCurveTo(pcx + off, pcy + off * 1.2, px1 + off, py1 + off * 1.2);
    ctx.stroke();

    ctx.globalAlpha = style === 'oil_impasto' ? s.alpha * 0.11 : s.alpha * 0.07;
    ctx.strokeStyle = rgbToHex(r + 28, g + 28, b + 28);
    ctx.lineWidth = strokeW * 0.88;
    ctx.beginPath();
    ctx.moveTo(px0 - off * 0.55, py0 - off * 0.65);
    ctx.quadraticCurveTo(pcx - off * 0.55, pcy - off * 0.65, px1 - off * 0.55, py1 - off * 0.65);
    ctx.stroke();
  }

  // Main stroke body with gentle entry/exit brush pressure taper
  ctx.globalAlpha = s.alpha;
  ctx.strokeStyle = s.colorHex;
  if (strokeW >= 3.2 && spanPx >= 4.0) {
    const evalSub = (ta: number, tb: number) => {
      const ax = evalQuad(px0, pcx, px1, ta);
      const ay = evalQuad(py0, pcy, py1, ta);
      const bx = evalQuad(px0, pcx, px1, tb);
      const by = evalQuad(py0, pcy, py1, tb);
      const tm = (ta + tb) * 0.5;
      const mx = evalQuad(px0, pcx, px1, tm);
      const my = evalQuad(py0, pcy, py1, tm);
      return { ax, ay, mx: 2 * mx - 0.5 * (ax + bx), my: 2 * my - 0.5 * (ay + by), bx, by };
    };
    const e1 = evalSub(0, 0.24);
    ctx.lineWidth = strokeW * 0.76;
    ctx.beginPath();
    ctx.moveTo(e1.ax, e1.ay);
    ctx.quadraticCurveTo(e1.mx, e1.my, e1.bx, e1.by);
    ctx.stroke();

    const body = evalSub(0.16, 0.84);
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.moveTo(body.ax, body.ay);
    ctx.quadraticCurveTo(body.mx, body.my, body.bx, body.by);
    ctx.stroke();

    const e2 = evalSub(0.76, 1.0);
    ctx.lineWidth = strokeW * 0.66;
    ctx.beginPath();
    ctx.moveTo(e2.ax, e2.ay);
    ctx.quadraticCurveTo(e2.mx, e2.my, e2.bx, e2.by);
    ctx.stroke();
  } else {
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.moveTo(px0, py0);
    ctx.quadraticCurveTo(pcx, pcy, px1, py1);
    ctx.stroke();
  }

  // Multi-bristle texture streaks down to strokeW >= 4.0 (excluding smooth watercolor washes)
  if (strokeW >= 4.0 && style !== 'watercolor' && s.stageIndex <= 4) {
    const strands = strokeW >= 8.0 ? 4 : 3;
    const [r, g, b] = s.rgb;
    const contrast = style === 'charcoal_sketch' ? 14 : s.stageIndex <= 3 ? 11 : 8;
    const streakAlpha = s.alpha * (strokeW >= 8.0 ? 0.14 : 0.10);
    for (let i = 0; i < strands; i++) {
      const off = (i / (strands - 1) - 0.5) * strokeW * 0.56;
      const shade = i % 2 === 0 ? contrast : -contrast;
      ctx.globalAlpha = streakAlpha;
      ctx.strokeStyle = rgbToHex(r + shade, g + shade, b + shade);
      ctx.lineWidth = Math.max(0.85, strokeW * 0.13);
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
