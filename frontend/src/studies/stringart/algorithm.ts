import { quantizeRgbPalette } from '../../shared/lab/dither';

export type StringArtFrame = 'circle' | 'square';
export type StringArtMode = 'black_on_white' | 'white_on_black' | 'color_rgb' | 'adaptive_color';
export type StringArtSolverMode = 'avg' | 'sum';

export interface StringArtChord {
  from: number;
  to: number;
  color: string;
  alpha: number;
}

export interface StringArtPlan {
  gridSize: number;
  nails: Array<{ x: number; y: number }>;
  chords: StringArtChord[];
  frame: StringArtFrame;
  mode: StringArtMode;
  bgHex: string;
  paletteHexes?: string[];
}

/** Exact 24-color thread dictionary from roy-hachnochi/string-art (roy_preproc.py). */
const ROY_COLOR_DICT: ReadonlyArray<[number, number, number]> = [
  [0, 0, 0],       // black
  [255, 255, 255], // white
  [128, 128, 128], // gray
  [128, 0, 0],     // dark red
  [255, 128, 128], // light red
  [255, 0, 0],     // red
  [255, 128, 0],   // orange
  [153, 92, 0],    // brown
  [255, 255, 0],   // yellow
  [255, 255, 128], // skin / pale yellow
  [0, 128, 0],     // dark green
  [0, 255, 0],     // green
  [64, 230, 204],  // turquoise
  [0, 255, 255],   // cyan
  [0, 128, 128],   // dark cyan
  [51, 153, 217],  // pale blue
  [0, 120, 240],   // mid blue
  [0, 0, 255],     // blue
  [0, 0, 120],     // dark blue
  [153, 0, 255],   // pale purple
  [153, 0, 120],   // dark purple
  [255, 128, 255], // pale pink
  [255, 0, 255],   // magenta
  [242, 26, 115],  // pink
];

function rgbToHex(r: number, g: number, b: number): string {
  const h = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

/**
 * Selects optimal adaptive thread palette via smoothed histogram voting (roy_preproc.py).
 * Fixes white/black anchors for crisp tonal structure, then picks top `k - 2` chromatic hues.
 */
function selectRoyAdaptivePalette(imgData: Uint8ClampedArray, size: number, nColors = 5): Array<[number, number, number]> {
  const step = Math.max(2, Math.floor(size / 48));
  const hist = new Float64Array(ROY_COLOR_DICT.length);
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const o = (y * size + x) * 4;
      const r = imgData[o];
      const g = imgData[o + 1];
      const b = imgData[o + 2];
      let norm = 0;
      const w = new Float64Array(ROY_COLOR_DICT.length);
      for (let ci = 0; ci < ROY_COLOR_DICT.length; ci++) {
        const c = ROY_COLOR_DICT[ci];
        const dist = Math.hypot(r - c[0], g - c[1], b - c[2]) / 64;
        const val = Math.exp(-dist * 0.5);
        w[ci] = val;
        norm += val;
      }
      if (norm > 0) {
        for (let ci = 0; ci < ROY_COLOR_DICT.length; ci++) hist[ci] += w[ci] / norm;
      }
    }
  }

  // Always anchor black (thread 0) so portraits preserve razor-sharp eyes/contours on paper
  const fixed: Array<[number, number, number]> = [[0, 0, 0]];
  const candidates = ROY_COLOR_DICT.slice(2).map((c, idx) => ({ c, score: hist[idx + 2] }));
  candidates.sort((a, b) => b.score - a.score);
  for (const item of candidates) {
    if (fixed.length >= nColors) break;
    // Skip near-duplicate chosen colors so threads stay visually distinct
    const tooClose = fixed.some((f) => Math.hypot(f[0] - item.c[0], f[1] - item.c[1], f[2] - item.c[2]) < 78);
    if (!tooClose) fixed.push(item.c);
  }
  return fixed;
}

/** Fast 5x5 separable box-blur approximating cv2.GaussianBlur(mask, (5,5), 0) from roy_preproc.py. */
function blurMask5x5(mask: Float32Array, size: number): Float32Array {
  const tmp = new Float32Array(mask.length);
  const out = new Float32Array(mask.length);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let s = 0, cnt = 0;
      for (let k = -2; k <= 2; k++) {
        const nx = x + k;
        if (nx >= 0 && nx < size) { s += mask[y * size + nx]; cnt++; }
      }
      tmp[y * size + x] = s / cnt;
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let s = 0, cnt = 0;
      for (let k = -2; k <= 2; k++) {
        const ny = y + k;
        if (ny >= 0 && ny < size) { s += tmp[ny * size + x]; cnt++; }
      }
      out[y * size + x] = s / cnt;
    }
  }
  return out;
}

function buildNailCoords(count: number, frame: StringArtFrame, size: number): Array<{ x: number; y: number }> {
  const nails: Array<{ x: number; y: number }> = [];
  const half = size * 0.5;
  const r = half - 2.5;
  if (frame === 'circle') {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      nails.push({
        x: Math.round(half + Math.cos(ang) * r),
        y: Math.round(half + Math.sin(ang) * r),
      });
    }
    return nails;
  }

  const perim = r * 8;
  const edge = r * 2;
  for (let i = 0; i < count; i++) {
    const d = (i / count) * perim;
    let x = half - r;
    let y = half - r;
    if (d < edge) {
      x = half - r + d;
      y = half - r;
    } else if (d < edge * 2) {
      x = half + r;
      y = half - r + (d - edge);
    } else if (d < edge * 3) {
      x = half + r - (d - edge * 2);
      y = half + r;
    } else {
      x = half - r;
      y = half + r - (d - edge * 3);
    }
    nails.push({
      x: Math.max(0, Math.min(size - 1, Math.round(x))),
      y: Math.max(0, Math.min(size - 1, Math.round(y))),
    });
  }
  return nails;
}

function getLineIndices(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  size: number,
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
    outBuf[count++] = y * size + x;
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

function buildEnhancedChannel(
  src: Float32Array,
  inside: Uint8Array,
  size: number,
  contrastBoost: number,
  edgeWeight: number,
): Float32Array {
  const vals: number[] = [];
  for (let i = 0; i < src.length; i += 3) {
    if (inside[i]) vals.push(src[i]);
  }
  vals.sort((a, b) => a - b);
  const pLow = vals.length > 10 ? vals[Math.floor(vals.length * 0.03)] : 0;
  const pHigh = vals.length > 10 ? vals[Math.floor(vals.length * 0.97)] : 1;
  const span = Math.max(0.08, pHigh - pLow);

  const out = new Float32Array(src.length);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      if (!inside[idx]) continue;
      let v = (src[idx] - pLow) / span;
      v = Math.max(0, Math.min(1, v));
      v = Math.max(0, Math.min(1, (v - 0.5) * contrastBoost + 0.5));

      let edge = 0;
      if (edgeWeight > 0 && x > 0 && x + 1 < size && y > 0 && y + 1 < size) {
        const gx = src[idx + 1] - src[idx - 1];
        const gy = src[idx + size] - src[idx - size];
        edge = Math.min(1, Math.hypot(gx, gy) * 2.2);
      }
      out[idx] = Math.min(255, (v * (1 - edgeWeight * 0.25) + edge * edgeWeight) * 255);
    }
  }
  return out;
}

/**
 * Supports both balanced average residual ('avg') and exact fjzll/StringArtGeneratorLili ('sum'):
 * total error sum along chord, residual clamped [0, 255], lastPins = 20.
 */
function solveChannelPass(opts: {
  residual: Float32Array;
  nails: Array<{ x: number; y: number }>;
  size: number;
  maxLines: number;
  minDist: number;
  subtractAmt: number;
  color: string;
  alpha: number;
  startNail: number;
  lineBuf: Int32Array;
  solverMode: StringArtSolverMode;
}): StringArtChord[] {
  const { residual, nails, size, maxLines, minDist, subtractAmt, color, alpha, lineBuf, solverMode } = opts;
  const nCount = nails.length;
  const chords: StringArtChord[] = [];
  const usedPairs = new Set<number>();
  const recent: number[] = [];
  const recentLimit = solverMode === 'sum' ? 20 : 22;
  let cur = opts.startNail % nCount;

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
      const len = getLineIndices(n0.x, n0.y, n1.x, n1.y, size, lineBuf);
      if (len < 12) continue;

      let sum = 0;
      for (let k = 0; k < len; k++) {
        sum += residual[lineBuf[k]];
      }
      // In fjzll 'sum' mode, gently damp chord-length bias so the bottom rim doesn't swallow the face
      const score = solverMode === 'sum' ? sum / Math.pow(len, 0.28) : sum / len;
      if (score > bestScore) {
        bestScore = score;
        bestNail = cand;
      }
    }

    if (bestNail < 0) break;
    const n1 = nails[bestNail];
    const len = getLineIndices(n0.x, n0.y, n1.x, n1.y, size, lineBuf);
    const minClamp = solverMode === 'sum' ? 0 : -18;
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
  const size = 220;
  const N = size * size;
  const safeNails = Math.max(100, Math.min(300, Math.round(opts.nailCount)));
  const safeLines = Math.max(500, Math.min(4800, Math.round(opts.lineCount)));
  const solverMode: StringArtSolverMode = opts.solverMode || 'avg';
  const nails = buildNailCoords(safeNails, opts.frame, size);

  const sample = document.createElement('canvas');
  sample.width = size;
  sample.height = size;
  const sCtx = sample.getContext('2d', { willReadFrequently: true })!;
  const isDarkBg = opts.mode === 'white_on_black';
  const bgHex = isDarkBg ? '#0b0c10' : '#f7f4ed';
  sCtx.fillStyle = bgHex;
  sCtx.fillRect(0, 0, size, size);

  const sw = opts.sourceCanvas.width;
  const sh = opts.sourceCanvas.height;
  const side = Math.min(sw, sh);
  sCtx.drawImage(
    opts.sourceCanvas,
    (sw - side) * 0.5,
    (sh - side) * 0.5,
    side,
    side,
    0,
    0,
    size,
    size,
  );
  const img = sCtx.getImageData(0, 0, size, size).data;

  const inside = new Uint8Array(N);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      if (opts.frame === 'circle') {
        const dx = (x - size * 0.5) / (size * 0.49);
        const dy = (y - size * 0.5) / (size * 0.49);
        inside[idx] = dx * dx + dy * dy <= 1.0 ? 1 : 0;
      } else {
        inside[idx] = 1;
      }
    }
  }

  const lineBuf = new Int32Array(size * 2);
  const minDist = Math.max(14, Math.floor(safeNails * 0.12));
  const boost = Math.max(0.75, Math.min(2.0, opts.contrastBoost));

  if (opts.mode === 'black_on_white' || opts.mode === 'white_on_black') {
    const raw = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      const lum = (0.299 * img[o] + 0.587 * img[o + 1] + 0.114 * img[o + 2]) / 255;
      raw[i] = isDarkBg ? lum : 1 - lum;
    }
    const residual = buildEnhancedChannel(raw, inside, size, boost, 0.24);
    const subtractAmt = 18 + opts.threadOpacity * 34;
    const threadColor = isDarkBg ? '#f8fafc' : '#0f1115';
    const alpha = Math.max(0.16, Math.min(0.38, opts.threadOpacity * 1.05));

    const chords = solveChannelPass({
      residual,
      nails,
      size,
      maxLines: safeLines,
      minDist,
      subtractAmt,
      color: threadColor,
      alpha,
      startNail: 0,
      lineBuf,
      solverMode,
    });

    return { gridSize: size, nails, chords, frame: opts.frame, mode: opts.mode, bgHex };
  }

  if (opts.mode === 'adaptive_color') {
    // Roy Hachnochi pipeline: smoothed histogram palette selection + Floyd-Steinberg dithering + blurred per-color masks
    const threadPalette = selectRoyAdaptivePalette(img, size, 5);
    const ditherPalette: Array<[number, number, number]> = [[247, 244, 237], ...threadPalette];
    const rgb = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      rgb[i * 3] = img[o];
      rgb[i * 3 + 1] = img[o + 1];
      rgb[i * 3 + 2] = img[o + 2];
    }
    const qIndices = quantizeRgbPalette({
      rgb,
      width: size,
      height: size,
      palette: ditherPalette,
      method: 'error_diffusion',
      grainStrength: 0.55,
    });

    const pools: StringArtChord[][] = [];
    const perAlpha = Math.max(0.24, Math.min(0.42, opts.threadOpacity * 1.38));
    const subtractAmt = 24 + opts.threadOpacity * 36;
    const paletteHexes: string[] = [];

    for (let ti = 0; ti < threadPalette.length; ti++) {
      const col = threadPalette[ti];
      const hex = rgbToHex(col[0], col[1], col[2]);
      paletteHexes.push(hex);

      const mask = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        if (inside[i] && qIndices[i] === ti + 1) mask[i] = 1;
      }
      const blurred = blurMask5x5(mask, size);
      for (let i = 0; i < N; i++) {
        blurred[i] = inside[i] ? Math.min(255, Math.pow(blurred[i], 0.85) * 255 * (1.05 + (boost - 1) * 0.5)) : 0;
      }
      const weight = ti === 0 ? 0.36 : 0.64 / (threadPalette.length - 1);
      pools.push(
        solveChannelPass({
          residual: blurred,
          nails,
          size,
          maxLines: Math.max(160, Math.round(safeLines * weight)),
          minDist,
          subtractAmt: ti === 0 ? subtractAmt * 1.05 : subtractAmt,
          color: hex,
          alpha: ti === 0 ? Math.min(0.32, perAlpha * 0.92) : perAlpha,
          startNail: Math.floor((safeNails * ti) / threadPalette.length),
          lineBuf,
          solverMode,
        }),
      );
    }

    const chords: StringArtChord[] = [];
    const maxPool = Math.max(...pools.map((p) => p.length));
    for (let i = 0; i < maxPool; i++) {
      for (const pool of pools) {
        if (i < pool.length) chords.push(pool[i]);
      }
    }
    return { gridSize: size, nails, chords, frame: opts.frame, mode: opts.mode, bgHex, paletteHexes };
  }

  // CMYK subtractive thread layers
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
    const inv = Math.max(0.05, 1 - k);
    cRaw[i] = Math.max(0, (1 - r - k) / inv);
    mRaw[i] = Math.max(0, (1 - g - k) / inv);
    yRaw[i] = Math.max(0, (1 - b - k) / inv);
    kRaw[i] = k;
  }

  const perAlpha = Math.max(0.19, Math.min(0.36, opts.threadOpacity * 1.15));
  const subC = 22 + opts.threadOpacity * 28;
  const subK = 20 + opts.threadOpacity * 30;

  const yLines = solveChannelPass({
    residual: buildEnhancedChannel(yRaw, inside, size, boost * 0.95, 0.08),
    nails,
    size,
    maxLines: Math.round(safeLines * 0.20),
    minDist,
    subtractAmt: subC,
    color: '#eab308',
    alpha: perAlpha * 0.92,
    startNail: Math.floor(safeNails * 0.15),
    lineBuf,
    solverMode,
  });
  const cLines = solveChannelPass({
    residual: buildEnhancedChannel(cRaw, inside, size, boost, 0.14),
    nails,
    size,
    maxLines: Math.round(safeLines * 0.24),
    minDist,
    subtractAmt: subC,
    color: '#0284c7',
    alpha: perAlpha,
    startNail: Math.floor(safeNails * 0.4),
    lineBuf,
    solverMode,
  });
  const mLines = solveChannelPass({
    residual: buildEnhancedChannel(mRaw, inside, size, boost, 0.14),
    nails,
    size,
    maxLines: Math.round(safeLines * 0.24),
    minDist,
    subtractAmt: subC,
    color: '#db2777',
    alpha: perAlpha,
    startNail: Math.floor(safeNails * 0.65),
    lineBuf,
    solverMode,
  });
  const kLines = solveChannelPass({
    residual: buildEnhancedChannel(kRaw, inside, size, boost * 1.15, 0.28),
    nails,
    size,
    maxLines: Math.round(safeLines * 0.32),
    minDist,
    subtractAmt: subK,
    color: '#111827',
    alpha: Math.min(0.28, perAlpha * 0.95),
    startNail: 0,
    lineBuf,
    solverMode,
  });

  const chords: StringArtChord[] = [];
  const pools = [yLines, cLines, mLines, kLines];
  const maxPool = Math.max(...pools.map((p) => p.length));
  for (let i = 0; i < maxPool; i++) {
    for (const pool of pools) {
      if (i < pool.length) chords.push(pool[i]);
    }
  }

  return { gridSize: size, nails, chords, frame: opts.frame, mode: opts.mode, bgHex };
}
