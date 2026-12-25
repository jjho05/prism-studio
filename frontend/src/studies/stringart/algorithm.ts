import {
  wasmBoxBlurSeparable,
  wasmStringArtGreedy,
  wasmStringArtRgbGreedy,
} from '../../shared/wasm/prismCore';
import { stringArtWorkerClient } from './stringArtWorker';

export type StringArtFrame = 'rect_auto' | 'circle' | 'square';
export type StringArtMode = 'black_on_white' | 'white_on_black' | 'color_rgb' | 'adaptive_color';
export type StringArtSolverMode = 'avg' | 'sum';

export interface StringArtChord {
  from: number;
  to: number;
  color: string;
  alpha: number;
}

export interface StringArtPlan {
  gridW: number;
  gridH: number;
  nails: Array<{ x: number; y: number }>;
  chords: StringArtChord[];
  frame: StringArtFrame;
  mode: StringArtMode;
  bgHex: string;
  paletteHexes?: string[];
}

function rgbToHex(r: number, g: number, b: number): string {
  const h = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const mx = Math.max(rf, gf, bf);
  const mn = Math.min(rf, gf, bf);
  const d = mx - mn;
  let h = 0;
  if (d > 1e-6) {
    if (mx === rf) h = ((gf - bf) / d + (gf < bf ? 6 : 0)) / 6;
    else if (mx === gf) h = ((bf - rf) / d + 2) / 6;
    else h = ((rf - gf) / d + 4) / 6;
  }
  const s = mx > 1e-6 ? d / mx : 0;
  return [h, s, mx];
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  let r = v;
  let g = t;
  let b = p;
  switch (i % 6) {
    case 1: r = q; g = v; b = p; break;
    case 2: r = p; g = v; b = t; break;
    case 3: r = p; g = q; b = v; break;
    case 4: r = t; g = p; b = v; break;
    case 5: r = v; g = p; b = q; break;
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

/**
 * Extracts a vivid hue-separated palette anchored by deep shadow + luminous cream.
 * Returns null for effectively monochrome images so we weave archival ink tones instead of bogus hues.
 */
function selectHsvAdaptivePalette(
  imgData: Uint8ClampedArray,
  w: number,
  h: number,
  kHues = 4,
): Array<[number, number, number]> | null {
  const total = w * h;
  const stride = Math.max(1, Math.floor(total / 6000));
  const lums: number[] = [];
  let satSum = 0;
  let sampleCnt = 0;

  const binWeight = new Float64Array(12);
  const binR = new Float64Array(12);
  const binG = new Float64Array(12);
  const binB = new Float64Array(12);

  for (let i = 0; i < total; i += stride) {
    const o = i * 4;
    const r = imgData[o];
    const g = imgData[o + 1];
    const b = imgData[o + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    lums.push(lum);
    const [hue, sat, val] = rgbToHsv(r, g, b);
    satSum += sat;
    sampleCnt++;
    // Exclude pitch-black / muddy background pixels so cobalt blue, gold & coral always surface
    if (sat < 0.22 || val < 0.28) continue;
    const bi = Math.floor(hue * 12) % 12;
    const wt = Math.pow(sat, 1.5) * Math.pow(val, 0.7);
    binWeight[bi] += wt;
    binR[bi] += r * wt;
    binG[bi] += g * wt;
    binB[bi] += b * wt;
  }

  if (sampleCnt === 0 || satSum / sampleCnt < 0.085) {
    return null;
  }

  lums.sort((a, b) => a - b);
  const loCut = lums.length > 10 ? lums[Math.floor(lums.length * 0.12)] : 0.12;
  const hiCut = lums.length > 10 ? lums[Math.floor(lums.length * 0.95)] : 0.92;
  let dr = 0; let dg = 0; let db = 0; let dc = 0;
  let br = 0; let bg = 0; let bb = 0; let bc = 0;
  for (let i = 0; i < total; i += stride) {
    const o = i * 4;
    const r = imgData[o];
    const g = imgData[o + 1];
    const b = imgData[o + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum <= loCut) { dr += r; dg += g; db += b; dc++; }
    if (lum >= hiCut) { br += r; bg += g; bb += b; bc++; }
  }
  const darkAnchor: [number, number, number] = [
    Math.min(26, Math.round(dc > 0 ? dr / dc : 14)),
    Math.min(26, Math.round(dc > 0 ? dg / dc : 13)),
    Math.min(26, Math.round(dc > 0 ? db / dc : 12)),
  ];
  const brightAnchor: [number, number, number] = [
    Math.max(235, Math.round(bc > 0 ? br / bc : 242)),
    Math.max(228, Math.round(bc > 0 ? bg / bc : 235)),
    Math.max(212, Math.round(bc > 0 ? bb / bc : 220)),
  ];

  const ranked = Array.from({ length: 12 }, (_, bi) => ({ bi, w: binWeight[bi] })).sort(
    (a, b) => b.w - a.w,
  );
  const pickedBins: number[] = [];
  for (const item of ranked) {
    if (pickedBins.length >= kHues) break;
    if (item.w < 1.2) break;
    const tooClose = pickedBins.some((pb) => Math.min(Math.abs(item.bi - pb), 12 - Math.abs(item.bi - pb)) < 2);
    if (!tooClose) pickedBins.push(item.bi);
  }
  if (pickedBins.length === 0) return null;

  const palette: Array<[number, number, number]> = [darkAnchor, brightAnchor];
  for (const bi of pickedBins) {
    const wSum = Math.max(1e-6, binWeight[bi]);
    const [hVal, sVal, vVal] = rgbToHsv(binR[bi] / wSum, binG[bi] / wSum, binB[bi] / wSum);
    // Boost woven thread dye richness slightly so overlapping pigments stay vivid
    const boosted = hsvToRgb(
      hVal,
      Math.min(0.90, sVal * 1.28),
      Math.max(0.42, Math.min(0.94, vVal * 1.08)),
    );
    palette.push(boosted);
  }
  return palette;
}

function buildNailCoords(count: number, frame: StringArtFrame, w: number, h: number): Array<{ x: number; y: number }> {
  const nails: Array<{ x: number; y: number }> = [];
  if (frame === 'circle') {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const r = Math.min(w, h) * 0.5 - 1.5;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      nails.push({
        x: Math.max(0, Math.min(w - 1, Math.round(cx + Math.cos(ang) * r))),
        y: Math.max(0, Math.min(h - 1, Math.round(cy + Math.sin(ang) * r))),
      });
    }
    return nails;
  }

  const m = 1.5;
  const edgeW = Math.max(10, w - m * 2);
  const edgeH = Math.max(10, h - m * 2);
  const perim = (edgeW + edgeH) * 2;
  const step = perim / count;
  const phaseOffset = step * 0.37;
  // Deterministic blue-noise jitter breaks both horizontal AND vertical Nyquist moiré bands
  const hash01 = (k: number) => {
    const s = Math.sin((k + 1) * 12.9898 + count * 0.31) * 43758.5453;
    return s - Math.floor(s);
  };
  for (let i = 0; i < count; i++) {
    const jitter = (hash01(i) - 0.5) * step * 0.56;
    const d = ((i * step + phaseOffset + jitter) % perim + perim) % perim;
    let x = m;
    let y = m;
    if (d < edgeW) {
      x = m + d;
      y = m;
    } else if (d < edgeW + edgeH) {
      x = m + edgeW;
      y = m + (d - edgeW);
    } else if (d < edgeW * 2 + edgeH) {
      x = m + edgeW - (d - edgeW - edgeH);
      y = m + edgeH;
    } else {
      x = m;
      y = m + edgeH - (d - edgeW * 2 - edgeH);
    }
    nails.push({
      x: Math.max(0, Math.min(w - 1, Math.round(x))),
      y: Math.max(0, Math.min(h - 1, Math.round(y))),
    });
  }
  return nails;
}

function getLineIndices(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  strideW: number,
  outBuf: Int32Array,
): number {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  let count = 0;
  const maxLen = outBuf.length;

  while (count < maxLen) {
    outBuf[count++] = y * strideW + x;
    if (x === x1 && y === y1) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
  return count;
}

function blurSeparableFallback(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const tmp = new Float32Array(src.length);
  const dst = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let cnt = 0;
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w - 1, x + radius);
      for (let xx = x0; xx <= x1; xx++) { sum += src[row + xx]; cnt++; }
      tmp[row + x] = sum / cnt;
    }
  }
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let cnt = 0;
      for (let yy = y0; yy <= y1; yy++) { sum += tmp[yy * w + x]; cnt++; }
      dst[y * w + x] = sum / cnt;
    }
  }
  return dst;
}

function applyUnsharp(src: Float32Array, w: number, h: number, amount: number, radius = 2): Float32Array {
  if (amount <= 0) return src;
  const blur = wasmBoxBlurSeparable(src, w, h, radius) ?? blurSeparableFallback(src, w, h, radius);
  const out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i++) {
    const v = src[i] + amount * (src[i] - blur[i]);
    out[i] = v < 0 ? 0 : v > 1 ? 1 : v;
  }
  return out;
}

function buildEnhancedChannel(
  src: Float32Array,
  inside: Uint8Array,
  w: number,
  h: number,
  contrastBoost: number,
  edgeWeight: number,
  options?: { isCircle?: boolean; gamma?: number; unsharpAmount?: number },
): Float32Array {
  const isCircle = Boolean(options?.isCircle);
  const gamma = options?.gamma ?? 1.24;
  const sharpened = applyUnsharp(src, w, h, options?.unsharpAmount ?? 0, 2);

  const vals: number[] = [];
  for (let i = 0; i < sharpened.length; i += 3) {
    if (inside[i]) vals.push(sharpened[i]);
  }
  vals.sort((a, b) => a - b);
  const pLow = vals.length > 10 ? vals[Math.floor(vals.length * 0.02)] : 0;
  const pHigh = vals.length > 10 ? vals[Math.floor(vals.length * 0.98)] : 1;
  const span = Math.max(0.08, pHigh - pLow);

  const out = new Float32Array(sharpened.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (!inside[idx]) continue;
      let v = (sharpened[idx] - pLow) / span;
      v = Math.max(0, Math.min(1, v));
      v = Math.pow(v, gamma);
      v = Math.max(0, Math.min(1, (v - 0.5) * contrastBoost + 0.5));

      let target01 = v;
      if (edgeWeight > 0 && x > 0 && x + 1 < w && y > 0 && y + 1 < h) {
        const gx = src[idx + 1] - src[idx - 1];
        const gy = src[idx + w] - src[idx - w];
        const edge = Math.min(1, Math.hypot(gx, gy) * 2.4);
        target01 = Math.min(1, v * (1 - edgeWeight * 0.14) + edge * edgeWeight);
      }

      if (isCircle) {
        const dx = (x - w * 0.5) / (w * 0.49);
        const dy = (y - h * 0.5) / (h * 0.49);
        const r = Math.hypot(dx, dy);
        if (r > 0.94) {
          target01 *= Math.max(0.3, (1 - r) / 0.06);
        }
      }

      out[idx] = Math.min(255, target01 * 255);
    }
  }
  return out;
}

function solveChannelPass(opts: {
  residual: Float32Array;
  nails: Array<{ x: number; y: number }>;
  strideW: number;
  maxLines: number;
  minDist: number;
  subtractAmt: number;
  color: string;
  alpha: number;
  startNail: number;
  lineBuf: Int32Array;
  solverMode: StringArtSolverMode;
}): StringArtChord[] {
  const { residual, nails, strideW, maxLines, minDist, subtractAmt, color, alpha, lineBuf, solverMode } = opts;
  const nCount = nails.length;

  const wasmPairs = wasmStringArtGreedy({
    residual,
    strideW,
    nails,
    maxLines,
    minDist,
    subtractAmt,
    startNail: opts.startNail,
    isSumMode: solverMode === 'sum',
  });
  if (wasmPairs) {
    const chords: StringArtChord[] = new Array(wasmPairs.length / 2);
    for (let i = 0; i < chords.length; i++) {
      chords[i] = { from: wasmPairs[i * 2], to: wasmPairs[i * 2 + 1], color, alpha };
    }
    return chords;
  }

  const chords: StringArtChord[] = [];
  const usedPairs = new Set<number>();
  const recent: number[] = [];
  const recentLimit = solverMode === 'sum' ? 20 : 18;
  let cur = opts.startNail % nCount;
  const minClamp = solverMode === 'sum' ? 0 : -255;

  for (let step = 0; step < maxLines; step++) {
    let bestNail = -1;
    let bestScore = -1e9;
    const n0 = nails[cur];

    for (let cand = 0; cand < nCount; cand++) {
      if (cand === cur) continue;
      const ringDist = Math.min(Math.abs(cand - cur), nCount - Math.abs(cand - cur));
      if (ringDist < minDist) continue;
      if (recent.includes(cand)) continue;
      const pairKey = cur < cand ? cur * 1000 + cand : cand * 1000 + cur;
      if (usedPairs.has(pairKey)) continue;

      const n1 = nails[cand];
      const len = getLineIndices(n0.x, n0.y, n1.x, n1.y, strideW, lineBuf);
      if (len < 10) continue;

      let sum = 0;
      for (let k = 0; k < len; k++) {
        sum += residual[lineBuf[k]];
      }
      const score = solverMode === 'sum' ? sum / Math.pow(len, 0.28) : sum / len;
      if (score > bestScore) {
        bestScore = score;
        bestNail = cand;
      }
    }

    if (bestNail < 0) break;
    // Exact L2 optimality stop: adding a chord reduces ||target - canvas||^2 iff mean(res) > sub/2
    if (solverMode !== 'sum' && chords.length >= 500 && bestScore <= subtractAmt * 0.5) break;
    const n1 = nails[bestNail];
    const len = getLineIndices(n0.x, n0.y, n1.x, n1.y, strideW, lineBuf);
    for (let k = 0; k < len; k++) {
      const pi = lineBuf[k];
      let nextV = residual[pi] - subtractAmt;
      if (nextV < minClamp) nextV = minClamp;
      if (nextV > 255) nextV = 255;
      residual[pi] = nextV;
    }
    const pairKey = cur < bestNail ? cur * 1000 + bestNail : bestNail * 1000 + cur;
    usedPairs.add(pairKey);
    chords.push({ from: cur, to: bestNail, color, alpha });
    recent.push(cur);
    if (recent.length > recentLimit) recent.shift();
    cur = bestNail;
  }

  return chords;
}

const yieldFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function solveChannelPassAsyncFallback(opts: {
  residual: Float32Array;
  nails: Array<{ x: number; y: number }>;
  strideW: number;
  maxLines: number;
  minDist: number;
  subtractAmt: number;
  color: string;
  alpha: number;
  startNail: number;
  lineBuf: Int32Array;
  solverMode: StringArtSolverMode;
  isCancelled?: () => boolean;
}): Promise<StringArtChord[]> {
  const { residual, nails, strideW, maxLines, minDist, subtractAmt, color, alpha, lineBuf, solverMode, isCancelled } = opts;
  const nCount = nails.length;
  const chords: StringArtChord[] = [];
  const usedPairs = new Set<number>();
  const recent: number[] = [];
  const recentLimit = solverMode === 'sum' ? 20 : 18;
  let cur = opts.startNail % nCount;
  const minClamp = solverMode === 'sum' ? 0 : -255;

  for (let step = 0; step < maxLines; step++) {
    if (step > 0 && step % 120 === 0) {
      await yieldFrame();
      if (isCancelled?.()) return [];
    }
    let bestNail = -1;
    let bestScore = -1e9;
    const n0 = nails[cur];
    for (let cand = 0; cand < nCount; cand++) {
      if (cand === cur) continue;
      const ringDist = Math.min(Math.abs(cand - cur), nCount - Math.abs(cand - cur));
      if (ringDist < minDist || recent.includes(cand)) continue;
      const pairKey = cur < cand ? cur * 1000 + cand : cand * 1000 + cur;
      if (usedPairs.has(pairKey)) continue;
      const n1 = nails[cand];
      const len = getLineIndices(n0.x, n0.y, n1.x, n1.y, strideW, lineBuf);
      if (len < 10) continue;
      let sum = 0;
      for (let k = 0; k < len; k++) sum += residual[lineBuf[k]];
      const score = solverMode === 'sum' ? sum / Math.pow(len, 0.28) : sum / len;
      if (score > bestScore) { bestScore = score; bestNail = cand; }
    }
    if (bestNail < 0) break;
    if (solverMode !== 'sum' && chords.length >= 500 && bestScore <= subtractAmt * 0.5) break;
    const n1 = nails[bestNail];
    const len = getLineIndices(n0.x, n0.y, n1.x, n1.y, strideW, lineBuf);
    for (let k = 0; k < len; k++) {
      const pi = lineBuf[k];
      let nextV = residual[pi] - subtractAmt;
      if (nextV < minClamp) nextV = minClamp;
      if (nextV > 255) nextV = 255;
      residual[pi] = nextV;
    }
    usedPairs.add(cur < bestNail ? cur * 1000 + bestNail : bestNail * 1000 + cur);
    chords.push({ from: cur, to: bestNail, color, alpha });
    recent.push(cur);
    if (recent.length > recentLimit) recent.shift();
    cur = bestNail;
  }
  return chords;
}

function solveRgbGreedyFallback(opts: {
  targetRgb: Float32Array;
  bgRgb: [number, number, number];
  strideW: number;
  nails: Array<{ x: number; y: number }>;
  palette: Array<[number, number, number]>;
  maxLines: number;
  minDist: number;
  alphaStep: number;
}): Int32Array {
  const { targetRgb, bgRgb, strideW, nails, palette, maxLines, minDist, alphaStep } = opts;
  const nCount = nails.length;
  const k = palette.length;
  const pixelCount = targetRgb.length / 3;
  const cur = new Float32Array(pixelCount * 3);
  for (let p = 0; p < pixelCount; p++) {
    cur[p * 3] = bgRgb[0];
    cur[p * 3 + 1] = bgRgb[1];
    cur[p * 3 + 2] = bgRgb[2];
  }
  const used = Array.from({ length: k }, () => new Set<number>());
  const recent: number[][] = Array.from({ length: k }, () => []);
  const curNail = Array.from({ length: k }, (_, ti) => Math.floor((ti * nCount) / k));
  const lineBuf = new Int32Array(strideW * 4);
  const out: number[] = [];

  for (let step = 0; step < maxLines; step++) {
    let picked = false;
    for (let offTi = 0; offTi < k; offTi++) {
      const ti = (step + offTi) % k;
      const [cr, cg, cb] = palette[ti];
      const u = curNail[ti];
      const n0 = nails[u];
      let bestJ = -1;
      let bestSc = 2.0;

      for (let cand = 0; cand < nCount; cand++) {
        if (cand === u) continue;
        const rd = Math.min(Math.abs(cand - u), nCount - Math.abs(cand - u));
        if (rd < minDist) continue;
        if (recent[ti].includes(cand)) continue;
        const pk = u < cand ? u * 1000 + cand : cand * 1000 + u;
        if (used[ti].has(pk)) continue;
        const n1 = nails[cand];
        const len = getLineIndices(n0.x, n0.y, n1.x, n1.y, strideW, lineBuf);
        if (len < 10) continue;
        let acc = 0;
        for (let m = 0; m < len; m++) {
          const o = lineBuf[m] * 3;
          const dr = cr - cur[o];
          const dg = cg - cur[o + 1];
          const db = cb - cur[o + 2];
          const er = targetRgb[o] - cur[o];
          const eg = targetRgb[o + 1] - cur[o + 1];
          const eb = targetRgb[o + 2] - cur[o + 2];
          acc += 2 * (er * dr + eg * dg + eb * db) - alphaStep * (dr * dr + dg * dg + db * db);
        }
        const sc = acc / len;
        if (sc > bestSc) {
          bestSc = sc;
          bestJ = cand;
        }
      }

      if (bestJ >= 0) {
        const n1 = nails[bestJ];
        const len = getLineIndices(n0.x, n0.y, n1.x, n1.y, strideW, lineBuf);
        for (let m = 0; m < len; m++) {
          const o = lineBuf[m] * 3;
          cur[o] += alphaStep * (cr - cur[o]);
          cur[o + 1] += alphaStep * (cg - cur[o + 1]);
          cur[o + 2] += alphaStep * (cb - cur[o + 2]);
        }
        const pk = u < bestJ ? u * 1000 + bestJ : bestJ * 1000 + u;
        used[ti].add(pk);
        out.push(u, bestJ, ti);
        recent[ti].push(u);
        if (recent[ti].length > 14) recent[ti].shift();
        curNail[ti] = bestJ;
        picked = true;
        break;
      }
    }
    if (!picked) break;
  }
  return new Int32Array(out);
}

async function solveRgbGreedyFallbackAsync(opts: {
  targetRgb: Float32Array;
  bgRgb: [number, number, number];
  strideW: number;
  nails: Array<{ x: number; y: number }>;
  palette: Array<[number, number, number]>;
  maxLines: number;
  minDist: number;
  alphaStep: number;
  isCancelled?: () => boolean;
}): Promise<Int32Array> {
  const { targetRgb, bgRgb, strideW, nails, palette, maxLines, minDist, alphaStep, isCancelled } = opts;
  const nCount = nails.length;
  const k = palette.length;
  const pixelCount = targetRgb.length / 3;
  const cur = new Float32Array(pixelCount * 3);
  for (let p = 0; p < pixelCount; p++) {
    cur[p * 3] = bgRgb[0];
    cur[p * 3 + 1] = bgRgb[1];
    cur[p * 3 + 2] = bgRgb[2];
  }
  const used = Array.from({ length: k }, () => new Set<number>());
  const recent: number[][] = Array.from({ length: k }, () => []);
  const curNail = Array.from({ length: k }, (_, ti) => Math.floor((ti * nCount) / k));
  const lineBuf = new Int32Array(strideW * 4);
  const out: number[] = [];

  for (let step = 0; step < maxLines; step++) {
    if (step > 0 && step % 80 === 0) {
      await yieldFrame();
      if (isCancelled?.()) return new Int32Array(0);
    }
    let picked = false;
    for (let offTi = 0; offTi < k; offTi++) {
      const ti = (step + offTi) % k;
      const [cr, cg, cb] = palette[ti];
      const u = curNail[ti];
      const n0 = nails[u];
      let bestJ = -1;
      let bestSc = 2.0;
      for (let cand = 0; cand < nCount; cand++) {
        if (cand === u) continue;
        const rd = Math.min(Math.abs(cand - u), nCount - Math.abs(cand - u));
        if (rd < minDist || recent[ti].includes(cand)) continue;
        const pk = u < cand ? u * 1000 + cand : cand * 1000 + u;
        if (used[ti].has(pk)) continue;
        const n1 = nails[cand];
        const len = getLineIndices(n0.x, n0.y, n1.x, n1.y, strideW, lineBuf);
        if (len < 10) continue;
        let acc = 0;
        for (let m = 0; m < len; m++) {
          const o = lineBuf[m] * 3;
          const dr = cr - cur[o];
          const dg = cg - cur[o + 1];
          const db = cb - cur[o + 2];
          const er = targetRgb[o] - cur[o];
          const eg = targetRgb[o + 1] - cur[o + 1];
          const eb = targetRgb[o + 2] - cur[o + 2];
          acc += 2 * (er * dr + eg * dg + eb * db) - alphaStep * (dr * dr + dg * dg + db * db);
        }
        const sc = acc / len;
        if (sc > bestSc) { bestSc = sc; bestJ = cand; }
      }
      if (bestJ >= 0) {
        const n1 = nails[bestJ];
        const len = getLineIndices(n0.x, n0.y, n1.x, n1.y, strideW, lineBuf);
        for (let m = 0; m < len; m++) {
          const o = lineBuf[m] * 3;
          cur[o] += alphaStep * (cr - cur[o]);
          cur[o + 1] += alphaStep * (cg - cur[o + 1]);
          cur[o + 2] += alphaStep * (cb - cur[o + 2]);
        }
        used[ti].add(u < bestJ ? u * 1000 + bestJ : bestJ * 1000 + u);
        out.push(u, bestJ, ti);
        recent[ti].push(u);
        if (recent[ti].length > 14) recent[ti].shift();
        curNail[ti] = bestJ;
        picked = true;
        break;
      }
    }
    if (!picked) break;
  }
  return new Int32Array(out);
}

/** Computes fine per-chord ink subtraction targeting balanced tonal equilibrium over targetLines. */
function computeEquilibriumSub(
  residual: Float32Array,
  inside: Uint8Array,
  gridW: number,
  gridH: number,
  targetLines: number,
  solverMode: StringArtSolverMode,
): number {
  if (solverMode === 'sum') return 26;
  let sum = 0;
  let active = 0;
  for (let i = 0; i < residual.length; i++) {
    if (!inside[i]) continue;
    active++;
    if (residual[i] > 0) sum += residual[i];
  }
  const meanInk = active > 0 ? sum / active : 100;
  const avgChordLen = 0.72 * Math.min(gridW, gridH);
  // 1.15 keeps solver weaving fine multi-angle threads cleanly through pupils, lips & suit folds
  const ideal = ((meanInk * active) / Math.max(1, targetLines * avgChordLen)) * 1.15;
  return Math.max(4.8, Math.min(24, ideal));
}

function buildBalancedMonoPass(opts: {
  residual: Float32Array;
  inside: Uint8Array;
  gridW: number;
  gridH: number;
  maxLines: number;
  threadOpacity: number;
  solverMode: StringArtSolverMode;
  color: string;
  startNail: number;
  alphaGain?: number;
}): PassSpec {
  const sub = computeEquilibriumSub(
    opts.residual,
    opts.inside,
    opts.gridW,
    opts.gridH,
    opts.maxLines,
    opts.solverMode,
  );
  // Calibrated to match 1px AA Canvas source-over rendering at ~3.0-3.6px/solver-cell scale
  const opacityScale = 0.62 + opts.threadOpacity * 1.75;
  const alpha = Math.max(
    0.10,
    Math.min(0.30, (sub / 255) * 5.0 * opacityScale * (opts.alphaGain ?? 1.0)),
  );
  return {
    residual: opts.residual,
    maxLines: opts.maxLines,
    subtractAmt: sub,
    color: opts.color,
    alpha,
    startNail: opts.startNail,
  };
}

interface PassSpec {
  residual: Float32Array;
  maxLines: number;
  subtractAmt: number;
  color: string;
  alpha: number;
  startNail: number;
}

interface RgbPlanSpec {
  targetRgb: Float32Array;
  bgRgb: [number, number, number];
  palette: Array<[number, number, number]>;
  maxLines: number;
  alphaStep: number;
  renderAlpha: number;
}

interface PreparedPlan {
  gridW: number;
  gridH: number;
  safeNails: number;
  minDist: number;
  bgHex: string;
  nails: Array<{ x: number; y: number }>;
  passes: PassSpec[];
  rgbSpec?: RgbPlanSpec;
  paletteHexes?: string[];
}

function prepareStringArtPasses(opts: {
  sourceCanvas: HTMLCanvasElement;
  nailCount: number;
  lineCount: number;
  frame: StringArtFrame;
  mode: StringArtMode;
  solverMode: StringArtSolverMode;
  contrastBoost: number;
  threadOpacity: number;
}): PreparedPlan {
  // 250px maxSide for mono (62,500 <= 65,535); 220px for joint RGB (faster cache + sharper threads)
  const maxSide = opts.mode === 'adaptive_color' ? 220 : 250;
  const sw = opts.sourceCanvas.width;
  const sh = opts.sourceCanvas.height;
  const aspect = sw / Math.max(1, sh);
  let gridW = maxSide;
  let gridH = maxSide;
  if (opts.frame === 'rect_auto') {
    if (aspect >= 1) {
      gridW = maxSide;
      gridH = Math.max(108, Math.round(maxSide / Math.min(2.2, aspect)));
    } else {
      gridH = maxSide;
      gridW = Math.max(108, Math.round(maxSide * Math.max(0.45, aspect)));
    }
  }
  const N = gridW * gridH;
  const safeNails = Math.max(120, Math.min(280, Math.round(opts.nailCount)));
  const safeLines = Math.max(600, Math.min(6800, Math.round(opts.lineCount)));
  const isCircle = opts.frame === 'circle';
  const solverMode = opts.solverMode;
  const nails = buildNailCoords(safeNails, opts.frame, gridW, gridH);

  const sample = document.createElement('canvas');
  sample.width = gridW;
  sample.height = gridH;
  const sCtx = sample.getContext('2d', { willReadFrequently: true })!;
  const isDarkBg = opts.mode === 'white_on_black';
  const bgHex = isDarkBg ? '#0b0c10' : '#f7f4ed';
  const bgRgb: [number, number, number] = isDarkBg ? [11, 12, 16] : [247, 244, 237];
  sCtx.fillStyle = bgHex;
  sCtx.fillRect(0, 0, gridW, gridH);
  if (opts.frame === 'rect_auto') {
    sCtx.drawImage(opts.sourceCanvas, 0, 0, gridW, gridH);
  } else {
    const side = Math.min(sw, sh);
    sCtx.drawImage(
      opts.sourceCanvas,
      (sw - side) * 0.5,
      (sh - side) * 0.5,
      side,
      side,
      0,
      0,
      gridW,
      gridH,
    );
  }
  const img = sCtx.getImageData(0, 0, gridW, gridH).data;
  sample.width = 0;
  sample.height = 0;
  const inside = new Uint8Array(N);
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      const idx = y * gridW + x;
      if (isCircle) {
        const dx = (x - gridW * 0.5) / (gridW * 0.49);
        const dy = (y - gridH * 0.5) / (gridH * 0.49);
        inside[idx] = dx * dx + dy * dy <= 1.0 ? 1 : 0;
      } else {
        inside[idx] = 1;
      }
    }
  }

  // ~6.5% perimeter gap avoids giant empty ovals around foreheads/cheeks while keeping threads crisp
  const minDist = Math.max(14, Math.floor(safeNails * 0.065));
  const boost = Math.max(0.75, Math.min(2.0, opts.contrastBoost));

  if (opts.mode === 'black_on_white' || opts.mode === 'white_on_black') {
    const raw = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      const lum = (0.299 * img[o] + 0.587 * img[o + 1] + 0.114 * img[o + 2]) / 255;
      raw[i] = isDarkBg ? lum : 1 - lum;
    }
    const residual = buildEnhancedChannel(raw, inside, gridW, gridH, boost, 0, {
      isCircle,
      gamma: isDarkBg ? 1.10 : 1.24,
      unsharpAmount: isDarkBg ? 0.85 : 0.78,
    });
    return {
      gridW,
      gridH,
      safeNails,
      minDist,
      bgHex,
      nails,
      passes: [
        buildBalancedMonoPass({
          residual,
          inside,
          gridW,
          gridH,
          maxLines: safeLines,
          threadOpacity: opts.threadOpacity,
          solverMode,
          color: isDarkBg ? '#f8fafc' : '#0a0c10',
          startNail: 0,
          alphaGain: isDarkBg ? 1.25 : 1.0,
        }),
      ],
    };
  }

  if (opts.mode === 'adaptive_color') {
    const palette = selectHsvAdaptivePalette(img, gridW, gridH, 4);

    if (!palette) {
      // Monochrome photo: archival ink trio (deep ink + graphite + warm sepia)
      const lumRaw = new Float32Array(N);
      const midRaw = new Float32Array(N);
      const warmRaw = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const o = i * 4;
        const d = 1 - (0.299 * img[o] + 0.587 * img[o + 1] + 0.114 * img[o + 2]) / 255;
        lumRaw[i] = d;
        midRaw[i] = Math.max(0, Math.min(1, d * 1.15 - 0.08));
        warmRaw[i] = Math.max(0, Math.min(1, Math.exp(-Math.pow((d - 0.42) / 0.28, 2)) * 0.88));
      }
      return {
        gridW,
        gridH,
        safeNails,
        minDist,
        bgHex,
        nails,
        paletteHexes: ['#0a0c10', '#3f4550', '#8d8070'],
        passes: [
          buildBalancedMonoPass({
            residual: buildEnhancedChannel(lumRaw, inside, gridW, gridH, boost, 0, {
              isCircle,
              gamma: 1.26,
              unsharpAmount: 0.78,
            }),
            inside,
            gridW,
            gridH,
            maxLines: Math.round(safeLines * 0.58),
            threadOpacity: opts.threadOpacity,
            solverMode,
            color: '#0a0c10',
            startNail: 0,
          }),
          buildBalancedMonoPass({
            residual: buildEnhancedChannel(midRaw, inside, gridW, gridH, boost * 0.95, 0, {
              isCircle,
              gamma: 1.08,
              unsharpAmount: 0.35,
            }),
            inside,
            gridW,
            gridH,
            maxLines: Math.round(safeLines * 0.24),
            threadOpacity: opts.threadOpacity,
            solverMode,
            color: '#3f4550',
            startNail: Math.floor(safeNails * 0.33),
            alphaGain: 0.92,
          }),
          buildBalancedMonoPass({
            residual: buildEnhancedChannel(warmRaw, inside, gridW, gridH, 1.0, 0, {
              isCircle,
              gamma: 1.0,
            }),
            inside,
            gridW,
            gridH,
            maxLines: Math.round(safeLines * 0.18),
            threadOpacity: opts.threadOpacity,
            solverMode,
            color: '#8d8070',
            startNail: Math.floor(safeNails * 0.66),
            alphaGain: 0.85,
          }),
        ],
      };
    }

    // Joint source-over RGB greedy target with subtle luminance unsharp so eyes/lips/edges stay sharp
    const lum01 = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      lum01[i] = (0.299 * img[o] + 0.587 * img[o + 1] + 0.114 * img[o + 2]) / 255;
    }
    const sharpLum = applyUnsharp(lum01, gridW, gridH, 0.72, 2);
    const targetRgb = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      if (!inside[i]) {
        targetRgb[i * 3] = bgRgb[0];
        targetRgb[i * 3 + 1] = bgRgb[1];
        targetRgb[i * 3 + 2] = bgRgb[2];
        continue;
      }
      const delta = (sharpLum[i] - lum01[i]) * 255;
      targetRgb[i * 3] = Math.max(0, Math.min(255, img[o] + delta));
      targetRgb[i * 3 + 1] = Math.max(0, Math.min(255, img[o + 1] + delta));
      targetRgb[i * 3 + 2] = Math.max(0, Math.min(255, img[o + 2] + delta));
    }

    const renderAlpha = Math.max(0.15, Math.min(0.32, 0.16 + opts.threadOpacity * 0.30));
    return {
      gridW,
      gridH,
      safeNails,
      minDist,
      bgHex,
      nails,
      passes: [],
      paletteHexes: palette.map((c) => rgbToHex(c[0], c[1], c[2])),
      rgbSpec: {
        targetRgb,
        bgRgb,
        palette,
        maxLines: Math.min(8500, Math.round(safeLines * 1.25)),
        alphaStep: 0.12,
        renderAlpha,
      },
    };
  }

  // CMYK subtractive thread layers with true equilibrium subtraction
  const cRaw = new Float32Array(N);
  const mRaw = new Float32Array(N);
  const yRaw = new Float32Array(N);
  const kRaw = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    const r = img[o] / 255;
    const g = img[o + 1] / 255;
    const b = img[o + 2] / 255;
    const k = 1 - Math.max(r, g, b);
    const inv = Math.max(0.08, 1 - k);
    cRaw[i] = Math.max(0, (1 - r - k) / inv);
    mRaw[i] = Math.max(0, (1 - g - k) / inv);
    yRaw[i] = Math.max(0, (1 - b - k) / inv);
    kRaw[i] = k;
  }

  return {
    gridW,
    gridH,
    safeNails,
    minDist,
    bgHex,
    nails,
    passes: [
      buildBalancedMonoPass({
        residual: buildEnhancedChannel(yRaw, inside, gridW, gridH, boost * 0.95, 0, {
          isCircle,
          gamma: 1.22,
          unsharpAmount: 0.45,
        }),
        inside,
        gridW,
        gridH,
        maxLines: Math.round(safeLines * 0.18),
        threadOpacity: opts.threadOpacity,
        solverMode,
        color: '#eab308',
        startNail: Math.floor(safeNails * 0.15),
        alphaGain: 0.92,
      }),
      buildBalancedMonoPass({
        residual: buildEnhancedChannel(cRaw, inside, gridW, gridH, boost, 0, {
          isCircle,
          gamma: 1.24,
          unsharpAmount: 0.5,
        }),
        inside,
        gridW,
        gridH,
        maxLines: Math.round(safeLines * 0.22),
        threadOpacity: opts.threadOpacity,
        solverMode,
        color: '#0284c7',
        startNail: Math.floor(safeNails * 0.4),
        alphaGain: 1.05,
      }),
      buildBalancedMonoPass({
        residual: buildEnhancedChannel(mRaw, inside, gridW, gridH, boost, 0, {
          isCircle,
          gamma: 1.24,
          unsharpAmount: 0.5,
        }),
        inside,
        gridW,
        gridH,
        maxLines: Math.round(safeLines * 0.22),
        threadOpacity: opts.threadOpacity,
        solverMode,
        color: '#db2777',
        startNail: Math.floor(safeNails * 0.65),
        alphaGain: 1.05,
      }),
      buildBalancedMonoPass({
        residual: buildEnhancedChannel(kRaw, inside, gridW, gridH, boost * 1.12, 0, {
          isCircle,
          gamma: 1.30,
          unsharpAmount: 0.72,
        }),
        inside,
        gridW,
        gridH,
        maxLines: Math.round(safeLines * 0.38),
        threadOpacity: opts.threadOpacity,
        solverMode,
        color: '#0a0c10',
        startNail: 0,
        alphaGain: 0.95,
      }),
    ],
  };
}

function triplesToChords(
  triples: Int32Array,
  palette: ReadonlyArray<[number, number, number]>,
  renderAlpha: number,
): StringArtChord[] {
  const hexes = palette.map((c) => rgbToHex(c[0], c[1], c[2]));
  const count = Math.floor(triples.length / 3);
  const chords: StringArtChord[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const ti = Math.max(0, Math.min(hexes.length - 1, triples[i * 3 + 2]));
    chords[i] = {
      from: triples[i * 3],
      to: triples[i * 3 + 1],
      color: hexes[ti],
      alpha: renderAlpha,
    };
  }
  return chords;
}

function interleavePools(pools: StringArtChord[][]): StringArtChord[] {
  const chords: StringArtChord[] = [];
  const maxPool = pools.reduce((m, p) => Math.max(m, p.length), 0);
  for (let i = 0; i < maxPool; i++) {
    for (const pool of pools) {
      if (i < pool.length) chords.push(pool[i]);
    }
  }
  return chords;
}

export function solveStringArt(opts: {
  sourceCanvas: HTMLCanvasElement;
  nailCount: number;
  lineCount: number;
  frame: StringArtFrame;
  mode: StringArtMode;
  solverMode?: StringArtSolverMode;
  contrastBoost: number;
  threadOpacity: number;
}): StringArtPlan {
  const solverMode: StringArtSolverMode = opts.solverMode || 'avg';
  const prep = prepareStringArtPasses({ ...opts, solverMode });

  if (prep.rgbSpec) {
    const spec = prep.rgbSpec;
    const triples =
      wasmStringArtRgbGreedy({
        targetRgb: spec.targetRgb,
        bgRgb: spec.bgRgb,
        strideW: prep.gridW,
        nails: prep.nails,
        palette: spec.palette,
        maxLines: spec.maxLines,
        minDist: prep.minDist,
        alphaStep: spec.alphaStep,
      }) ??
      solveRgbGreedyFallback({
        targetRgb: spec.targetRgb,
        bgRgb: spec.bgRgb,
        strideW: prep.gridW,
        nails: prep.nails,
        palette: spec.palette,
        maxLines: spec.maxLines,
        minDist: prep.minDist,
        alphaStep: spec.alphaStep,
      });
    return {
      gridW: prep.gridW,
      gridH: prep.gridH,
      nails: prep.nails,
      chords: triplesToChords(triples, spec.palette, spec.renderAlpha),
      frame: opts.frame,
      mode: opts.mode,
      bgHex: prep.bgHex,
      paletteHexes: prep.paletteHexes,
    };
  }

  const lineBuf = new Int32Array((prep.gridW + prep.gridH) * 2);
  const pools = prep.passes.map((p) =>
    solveChannelPass({
      residual: p.residual,
      nails: prep.nails,
      strideW: prep.gridW,
      maxLines: p.maxLines,
      minDist: prep.minDist,
      subtractAmt: p.subtractAmt,
      color: p.color,
      alpha: p.alpha,
      startNail: p.startNail,
      lineBuf,
      solverMode,
    }),
  );
  return {
    gridW: prep.gridW,
    gridH: prep.gridH,
    nails: prep.nails,
    chords: interleavePools(pools),
    frame: opts.frame,
    mode: opts.mode,
    bgHex: prep.bgHex,
    paletteHexes: prep.paletteHexes,
  };
}

/**
 * Off-main-thread StringArt solver powered by an inline Blob Web Worker + prism-core WASM.
 * Falls back cleanly to synchronous solveChannelPass / solveRgbGreedyFallback if Workers are unavailable.
 */
export async function solveStringArtAsync(opts: {
  sourceCanvas: HTMLCanvasElement;
  nailCount: number;
  lineCount: number;
  frame: StringArtFrame;
  mode: StringArtMode;
  solverMode?: StringArtSolverMode;
  contrastBoost: number;
  threadOpacity: number;
}): Promise<StringArtPlan> {
  const solverMode: StringArtSolverMode = opts.solverMode || 'avg';
  const runToken = stringArtWorkerClient.getRunToken();
  const isCancelled = () => stringArtWorkerClient.isRunCancelled(runToken);
  const prep = prepareStringArtPasses({ ...opts, solverMode });

  if (prep.rgbSpec) {
    const spec = prep.rgbSpec;
    const workerRes = await stringArtWorkerClient.solveRgbGreedy(
      {
        targetRgb: spec.targetRgb,
        bgRgb: spec.bgRgb,
        strideW: prep.gridW,
        nails: prep.nails,
        palette: spec.palette,
        maxLines: spec.maxLines,
        minDist: prep.minDist,
        alphaStep: spec.alphaStep,
      },
      runToken,
    );
    if (workerRes.cancelled || isCancelled()) {
      return {
        gridW: prep.gridW,
        gridH: prep.gridH,
        nails: prep.nails,
        chords: [],
        frame: opts.frame,
        mode: opts.mode,
        bgHex: prep.bgHex,
        paletteHexes: prep.paletteHexes,
      };
    }
    const triples =
      workerRes.pairs ??
      (await solveRgbGreedyFallbackAsync({
        targetRgb: spec.targetRgb,
        bgRgb: spec.bgRgb,
        strideW: prep.gridW,
        nails: prep.nails,
        palette: spec.palette,
        maxLines: spec.maxLines,
        minDist: prep.minDist,
        alphaStep: spec.alphaStep,
        isCancelled,
      }));
    return {
      gridW: prep.gridW,
      gridH: prep.gridH,
      nails: prep.nails,
      chords: isCancelled() ? [] : triplesToChords(triples, spec.palette, spec.renderAlpha),
      frame: opts.frame,
      mode: opts.mode,
      bgHex: prep.bgHex,
      paletteHexes: prep.paletteHexes,
    };
  }

  const lineBuf = new Int32Array((prep.gridW + prep.gridH) * 2);
  const pools = await Promise.all(
    prep.passes.map(async (p) => {
      const workerRes = await stringArtWorkerClient.solveGreedy(
        {
          residual: p.residual,
          strideW: prep.gridW,
          nails: prep.nails,
          maxLines: p.maxLines,
          minDist: prep.minDist,
          subtractAmt: p.subtractAmt,
          startNail: p.startNail,
          isSumMode: solverMode === 'sum',
        },
        runToken,
      );
      if (workerRes.cancelled || isCancelled()) {
        return null;
      }
      if (workerRes.pairs) {
        const pairs = workerRes.pairs;
        const chords: StringArtChord[] = new Array(pairs.length / 2);
        for (let i = 0; i < chords.length; i++) {
          chords[i] = { from: pairs[i * 2], to: pairs[i * 2 + 1], color: p.color, alpha: p.alpha };
        }
        return chords;
      }
      return solveChannelPassAsyncFallback({
        residual: p.residual,
        nails: prep.nails,
        strideW: prep.gridW,
        maxLines: p.maxLines,
        minDist: prep.minDist,
        subtractAmt: p.subtractAmt,
        color: p.color,
        alpha: p.alpha,
        startNail: p.startNail,
        lineBuf,
        solverMode,
        isCancelled,
      });
    }),
  );

  const validPools = isCancelled() || pools.some((p) => p === null) ? [] : (pools as StringArtChord[][]);
  return {
    gridW: prep.gridW,
    gridH: prep.gridH,
    nails: prep.nails,
    chords: interleavePools(validPools),
    frame: opts.frame,
    mode: opts.mode,
    bgHex: prep.bgHex,
    paletteHexes: prep.paletteHexes,
  };
}
