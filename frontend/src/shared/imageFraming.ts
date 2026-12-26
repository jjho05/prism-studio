export type SharedSlabAspectMode = 'auto' | '1:1' | '3:4' | '4:5' | '4:3' | '16:9';
import { wasmBgFloodFill } from './wasm/prismCore';

export type SharedBgMode = 'auto' | 'keep' | 'remove' | 'remove_holes';
export type SharedImageFitMode = 'contain' | 'cover' | 'stretch';
export type SharedBlockBgStyle = 'solid' | 'gradient' | 'blur';

export interface SharedCustomBgSeed {
  nx: number;
  ny: number;
  rgb: [number, number, number];
}

export interface SharedProcessedImageResult {
  originalCanvas: HTMLCanvasElement;
  preparedCanvas: HTMLCanvasElement;
  fgMask: Uint8Array;
  width: number;
  height: number;
  worldWidth: number;
  worldDepth: number;
  sourceWidth: number;
  sourceHeight: number;
  thumbDataUrl: string;
}

export interface SharedPreviewRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function getSourceDimensions(source: HTMLCanvasElement | HTMLImageElement): { sw: number; sh: number } {
  if (source instanceof HTMLImageElement) {
    return {
      sw: Math.max(1, source.naturalWidth || source.width),
      sh: Math.max(1, source.naturalHeight || source.height),
    };
  }
  return {
    sw: Math.max(1, source.width),
    sh: Math.max(1, source.height),
  };
}

export function computeAspectRatioFromMode(
  mode: SharedSlabAspectMode,
  sourceW: number,
  sourceH: number,
): number {
  if (mode === '1:1') return 1;
  if (mode === '3:4') return 3 / 4;
  if (mode === '4:5') return 4 / 5;
  if (mode === '4:3') return 4 / 3;
  if (mode === '16:9') return 16 / 9;

  const raw = Math.max(1, sourceW) / Math.max(1, sourceH);
  return Math.max(0.35, Math.min(3.4, raw));
}

export function computeWorldSize(
  aspectRatio: number,
  targetArea: number,
  maxDimLimit: number,
): { width: number; depth: number } {
  let w = Math.sqrt(targetArea * aspectRatio);
  let d = w / aspectRatio;
  const maxDim = Math.max(w, d);
  if (maxDim > maxDimLimit) {
    const scale = maxDimLimit / maxDim;
    w *= scale;
    d *= scale;
  }
  return {
    width: Number(w.toFixed(3)),
    depth: Number(d.toFixed(3)),
  };
}

export function computeCanvasTargetDimensions(aspectRatio: number, maxSide = 560): { w: number; h: number } {
  const minFloor = Math.max(72, Math.round(maxSide * 0.22));
  if (aspectRatio >= 1) {
    return { w: maxSide, h: Math.max(minFloor, Math.round(maxSide / aspectRatio)) };
  }
  return { w: Math.max(minFloor, Math.round(maxSide * aspectRatio)), h: maxSide };
}

export function getPreviewRectInCanvas(
  canvasW: number,
  canvasH: number,
  contentW: number,
  contentH: number,
  maxWFrac = 0.82,
  maxHFrac = 0.72,
): SharedPreviewRect {
  const maxW = canvasW * maxWFrac;
  const maxH = canvasH * maxHFrac;
  const ratio = Math.max(0.32, Math.min(3.5, contentW / Math.max(1, contentH)));

  let w = maxW;
  let h = w / ratio;
  if (h > maxH) {
    h = maxH;
    w = h * ratio;
  }

  return {
    x: Math.round((canvasW - w) * 0.5),
    y: Math.round((canvasH - h) * 0.5),
    w: Math.round(w),
    h: Math.round(h),
  };
}

/**
 * Strips dead outer transparent padding (alpha <= alphaThreshold) from PNG/WebP/SVG images
 * using an O(1) corner fast-path so opaque images incur near-zero allocation overhead.
 */
export function trimTransparentOuterPadding(
  source: HTMLCanvasElement | HTMLImageElement,
  alphaThreshold = 12,
): HTMLCanvasElement | HTMLImageElement {
  const { sw: w, sh: h } = getSourceDimensions(source);
  if (w < 8 || h < 8) return source;

  // Fast-path corner check: if any pair of opposite corners is opaque, min/max bounding box spans full 0..w-1, 0..h-1
  const cornerCanvas = document.createElement('canvas');
  cornerCanvas.width = 4;
  cornerCanvas.height = 1;
  const cCtx = cornerCanvas.getContext('2d', { willReadFrequently: true });
  if (cCtx) {
    cCtx.imageSmoothingEnabled = false;
    cCtx.drawImage(source, 0, 0, 1, 1, 0, 0, 1, 1);
    cCtx.drawImage(source, w - 1, 0, 1, 1, 1, 0, 1, 1);
    cCtx.drawImage(source, 0, h - 1, 1, 1, 2, 0, 1, 1);
    cCtx.drawImage(source, w - 1, h - 1, 1, 1, 3, 0, 1, 1);
    const cd = cCtx.getImageData(0, 0, 4, 1).data;
    const tl = cd[3] > alphaThreshold;
    const tr = cd[7] > alphaThreshold;
    const bl = cd[11] > alphaThreshold;
    const br = cd[15] > alphaThreshold;
    if ((tl && br) || (tr && bl)) {
      return source;
    }
  }

  // Downsample mega-images during alpha scan to prevent huge 2D allocations on mobile
  const maxScanSide = 1600;
  const scanScale = Math.max(w, h) > maxScanSide ? maxScanSide / Math.max(w, h) : 1;
  const swScan = Math.max(8, Math.round(w * scanScale));
  const shScan = Math.max(8, Math.round(h * scanScale));

  const probe = document.createElement('canvas');
  probe.width = swScan;
  probe.height = shScan;
  const ctx = probe.getContext('2d', { willReadFrequently: true });
  if (!ctx) return source;
  ctx.drawImage(source, 0, 0, swScan, shScan);

  const data = ctx.getImageData(0, 0, swScan, shScan).data;
  let minX = swScan;
  let minY = shScan;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < shScan; y++) {
    const rowOff = y * swScan * 4;
    for (let x = 0; x < swScan; x++) {
      if (data[rowOff + x * 4 + 3] > alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return source;

  const padBack = scanScale < 1 ? 1 : 0;
  const srcMinX = Math.max(0, Math.floor(minX / scanScale) - padBack);
  const srcMinY = Math.max(0, Math.floor(minY / scanScale) - padBack);
  const srcMaxX = Math.min(w - 1, Math.ceil((maxX + 1) / scanScale) - 1 + padBack);
  const srcMaxY = Math.min(h - 1, Math.ceil((maxY + 1) / scanScale) - 1 + padBack);

  const cropW = srcMaxX - srcMinX + 1;
  const cropH = srcMaxY - srcMinY + 1;
  if (w - cropW <= 2 && h - cropH <= 2) return source;
  if (cropW < 4 || cropH < 4) return source;

  const outScale = Math.max(cropW, cropH) > 2048 ? 2048 / Math.max(cropW, cropH) : 1;
  const outW = Math.max(4, Math.round(cropW * outScale));
  const outH = Math.max(4, Math.round(cropH * outScale));

  const trimmed = document.createElement('canvas');
  trimmed.width = outW;
  trimmed.height = outH;
  const tCtx = trimmed.getContext('2d');
  if (!tCtx) return source;
  tCtx.drawImage(source, srcMinX, srcMinY, cropW, cropH, 0, 0, outW, outH);
  return trimmed;
}

export function extractForegroundMaskHeuristic(
  imgData: ImageData,
  w: number,
  h: number,
  bgMode: SharedBgMode,
  bgTol: number,
  customBgSeeds: SharedCustomBgSeed[] = [],
): Uint8Array {
  const data = imgData.data;
  const N = w * h;
  const fg = new Uint8Array(N);

  let transparentBorder = 0;
  let totalBorder = 0;
  for (let x = 0; x < w; x++) {
    totalBorder += 2;
    if (data[x * 4 + 3] < 90) transparentBorder++;
    if (data[((h - 1) * w + x) * 4 + 3] < 90) transparentBorder++;
  }
  for (let y = 1; y < h - 1; y++) {
    totalBorder += 2;
    if (data[y * w * 4 + 3] < 90) transparentBorder++;
    if (data[(y * w + (w - 1)) * 4 + 3] < 90) transparentBorder++;
  }

  // Keep native alpha even on tight cutouts (threshold >= 4 border px or > 5% border transparency)
  const hasNativeAlpha =
    totalBorder > 0 && (transparentBorder >= Math.max(4, Math.round(totalBorder * 0.05)));
  const effectiveMode: SharedBgMode =
    bgMode === 'auto'
      ? hasNativeAlpha
        ? 'keep'
        : 'remove'
      : bgMode;

  for (let i = 0; i < N; i++) {
    fg[i] = data[i * 4 + 3] >= 90 ? 1 : 0;
  }

  if (effectiveMode === 'keep' && customBgSeeds.length === 0) {
    return fg;
  }

  if (effectiveMode !== 'keep') {
    const borderSamples: Array<[number, number, number]> = [];
    const addSample = (idx: number) => {
      if (data[idx * 4 + 3] < 90) return;
      borderSamples.push([data[idx * 4], data[idx * 4 + 1], data[idx * 4 + 2]]);
    };
    const stepX = Math.max(1, Math.floor(w / 48));
    const stepY = Math.max(1, Math.floor(h / 48));
    for (let x = 0; x < w; x += stepX) {
      addSample(x);
      addSample((h - 1) * w + x);
    }
    for (let y = 0; y < h; y += stepY) {
      addSample(y * w);
      addSample(y * w + (w - 1));
    }

    const bgClusters: Array<[number, number, number]> = [];
    if (borderSamples.length > 0) {
      // Seed dominant cluster first instead of blindly anchoring at pixel (0,0)
      for (let i = 0; i < borderSamples.length && bgClusters.length < 4; i++) {
        const s = borderSamples[i];
        let minD = Infinity;
        for (const c of bgClusters) {
          const d = Math.hypot(s[0] - c[0], s[1] - c[1], s[2] - c[2]);
          if (d < minD) minD = d;
        }
        if (bgClusters.length === 0 || minD > 26) {
          let matches = 0;
          for (let j = 0; j < borderSamples.length; j++) {
            const b = borderSamples[j];
            if (Math.hypot(b[0] - s[0], b[1] - s[1], b[2] - s[2]) < 24) matches++;
          }
          if (matches >= Math.max(2, borderSamples.length * 0.08)) {
            bgClusters.push(s);
          }
        }
      }
      if (bgClusters.length === 0) {
        bgClusters.push(borderSamples[0]);
      }
    }

    const tol = Math.max(8, bgTol);
    const tolSq = tol * tol;
    const wasmFg = wasmBgFloodFill(
      data,
      w,
      h,
      bgClusters,
      tolSq,
      effectiveMode === 'remove_holes',
    );
    if (wasmFg) {
      fg.set(wasmFg);
    } else {
    const isBgColor = (idx: number): boolean => {
      const a = data[idx * 4 + 3];
      if (a < 90) return true;
      if (bgClusters.length === 0) return false;
      const r = data[idx * 4];
      const g = data[idx * 4 + 1];
      const b = data[idx * 4 + 2];
      for (let c = 0; c < bgClusters.length; c++) {
        const cl = bgClusters[c];
        const dSq = (r - cl[0]) ** 2 + (g - cl[1]) ** 2 + (b - cl[2]) ** 2;
        if (dSq <= tolSq) return true;
      }
      return false;
    };

    const visited = new Uint8Array(N);
    const queue = new Int32Array(N);
    let qHead = 0;
    let qTail = 0;

    for (let x = 0; x < w; x++) {
      const top = x;
      if (!visited[top] && isBgColor(top)) {
        visited[top] = 1;
        fg[top] = 0;
        queue[qTail++] = top;
      }
      const bot = (h - 1) * w + x;
      if (!visited[bot] && isBgColor(bot)) {
        visited[bot] = 1;
        fg[bot] = 0;
        queue[qTail++] = bot;
      }
    }
    for (let y = 1; y < h - 1; y++) {
      const left = y * w;
      if (!visited[left] && isBgColor(left)) {
        visited[left] = 1;
        fg[left] = 0;
        queue[qTail++] = left;
      }
      const right = y * w + (w - 1);
      if (!visited[right] && isBgColor(right)) {
        visited[right] = 1;
        fg[right] = 0;
        queue[qTail++] = right;
      }
    }

    while (qHead < qTail) {
      const cur = queue[qHead++];
      const cx = cur % w;
      const cy = (cur / w) | 0;
      if (cx > 0) {
        const n = cur - 1;
        if (!visited[n] && isBgColor(n)) {
          visited[n] = 1;
          fg[n] = 0;
          queue[qTail++] = n;
        }
      }
      if (cx + 1 < w) {
        const n = cur + 1;
        if (!visited[n] && isBgColor(n)) {
          visited[n] = 1;
          fg[n] = 0;
          queue[qTail++] = n;
        }
      }
      if (cy > 0) {
        const n = cur - w;
        if (!visited[n] && isBgColor(n)) {
          visited[n] = 1;
          fg[n] = 0;
          queue[qTail++] = n;
        }
      }
      if (cy + 1 < h) {
        const n = cur + w;
        if (!visited[n] && isBgColor(n)) {
          visited[n] = 1;
          fg[n] = 0;
          queue[qTail++] = n;
        }
      }
    }

    if (effectiveMode === 'remove_holes') {
      for (let i = 0; i < N; i++) {
        if (fg[i] && isBgColor(i)) fg[i] = 0;
      }
    }
    }
  }

  // Apply custom eyedropper flood-fill seeds
  if (customBgSeeds.length > 0) {
    const seedTolSq = Math.max(12, bgTol * 1.1) ** 2;
    const sQueue = new Int32Array(N);
    const sVisited = new Uint8Array(N);
    for (const seed of customBgSeeds) {
      const sx = Math.max(0, Math.min(w - 1, Math.round(seed.nx * (w - 1))));
      const sy = Math.max(0, Math.min(h - 1, Math.round(seed.ny * (h - 1))));
      const startIdx = sy * w + sx;
      if (!fg[startIdx]) continue;
      const [sr, sg, sb] = seed.rgb;
      let sh = 0;
      let st = 0;
      sVisited[startIdx] = 1;
      fg[startIdx] = 0;
      sQueue[st++] = startIdx;
      while (sh < st) {
        const cur = sQueue[sh++];
        const cx = cur % w;
        const cy = (cur / w) | 0;
        const neighbors = [
          cx > 0 ? cur - 1 : -1,
          cx + 1 < w ? cur + 1 : -1,
          cy > 0 ? cur - w : -1,
          cy + 1 < h ? cur + w : -1,
        ];
        for (const n of neighbors) {
          if (n >= 0 && !sVisited[n] && fg[n]) {
            const r = data[n * 4];
            const g = data[n * 4 + 1];
            const b = data[n * 4 + 2];
            const dSq = (r - sr) ** 2 + (g - sg) ** 2 + (b - sb) ** 2;
            if (dSq <= seedTolSq) {
              sVisited[n] = 1;
              fg[n] = 0;
              sQueue[st++] = n;
            }
          }
        }
      }
    }
  }

  // Filter microscopic specks (< 10 px)
  const checked = new Uint8Array(N);
  const compQueue = new Int32Array(N);
  for (let i = 0; i < N; i++) {
    if (!fg[i] || checked[i]) continue;
    let qh = 0;
    let qt = 0;
    checked[i] = 1;
    compQueue[qt++] = i;
    while (qh < qt) {
      const cur = compQueue[qh++];
      const cx = cur % w;
      const cy = (cur / w) | 0;
      if (cx > 0 && fg[cur - 1] && !checked[cur - 1]) {
        checked[cur - 1] = 1;
        compQueue[qt++] = cur - 1;
      }
      if (cx + 1 < w && fg[cur + 1] && !checked[cur + 1]) {
        checked[cur + 1] = 1;
        compQueue[qt++] = cur + 1;
      }
      if (cy > 0 && fg[cur - w] && !checked[cur - w]) {
        checked[cur - w] = 1;
        compQueue[qt++] = cur - w;
      }
      if (cy + 1 < h && fg[cur + w] && !checked[cur + w]) {
        checked[cur + w] = 1;
        compQueue[qt++] = cur + w;
      }
    }
    if (qt < 10) {
      for (let k = 0; k < qt; k++) {
        fg[compQueue[k]] = 0;
      }
    }
  }

  let fgSum = 0;
  let opaqueSum = 0;
  for (let i = 0; i < N; i++) {
    if (fg[i]) fgSum++;
    if (data[i * 4 + 3] >= 90) opaqueSum++;
  }
  if (fgSum < 24 && opaqueSum > 48 && customBgSeeds.length === 0) {
    for (let i = 0; i < N; i++) {
      fg[i] = data[i * 4 + 3] >= 90 ? 1 : 0;
    }
  }

  return fg;
}

export function detectBalancedSurfaceColor(
  source: HTMLCanvasElement | HTMLImageElement,
  fallbackHex: string,
  toneStyle: 'slate' | 'easel',
): string {
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return fallbackHex;
  ctx.drawImage(source, 0, 0, 48, 48);
  const d = ctx.getImageData(0, 0, 48, 48).data;

  let lumSum = 0;
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 80) continue;
    rSum += d[i];
    gSum += d[i + 1];
    bSum += d[i + 2];
    lumSum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    count++;
  }
  if (count === 0) return fallbackHex;
  const avgLum = lumSum / count;
  const r = rSum / count;
  const g = gSum / count;
  const b = bSum / count;

  let outR: number;
  let outG: number;
  let outB: number;
  if (toneStyle === 'easel') {
    const base = avgLum > 135 ? 36 : 244;
    outR = Math.round(r * 0.16 + base * 0.84);
    outG = Math.round(g * 0.16 + base * 0.84);
    outB = Math.round(b * 0.16 + base * 0.84);
  } else {
    const base = avgLum > 130 ? 22 : 240;
    outR = Math.round(r * 0.22 + base * 0.78);
    outG = Math.round(g * 0.22 + base * 0.78);
    outB = Math.round(b * 0.22 + base * 0.78);
  }
  const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${toHex(outR)}${toHex(outG)}${toHex(outB)}`;
}

export function computeAutoCenterTransform(params: {
  source: HTMLCanvasElement | HTMLImageElement;
  bgMode: SharedBgMode;
  bgTol: number;
  customBgSeeds: SharedCustomBgSeed[];
  slabAspect: SharedSlabAspectMode;
  fitMode: SharedImageFitMode;
  paddingPct: number;
}): { imageZoom: number; imageOffsetX: number; imageOffsetY: number } {
  const { sw, sh } = getSourceDimensions(params.source);
  const aspectRatio = computeAspectRatioFromMode(params.slabAspect, sw, sh);
  const { w, h } = computeCanvasTargetDimensions(aspectRatio, 256);

  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const ctx = tmp.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { imageZoom: 1, imageOffsetX: 0, imageOffsetY: 0 };
  }
  const padFrac = Math.max(0, Math.min(0.3, params.paddingPct / 100));
  const innerW = w * (1 - padFrac * 2);
  const innerH = h * (1 - padFrac * 2);

  let dw: number;
  let dh: number;
  if (params.fitMode === 'stretch') {
    dw = innerW;
    dh = innerH;
  } else {
    const scale =
      params.fitMode === 'cover'
        ? Math.max(innerW / sw, innerH / sh)
        : Math.min(innerW / sw, innerH / sh);
    dw = sw * scale;
    dh = sh * scale;
  }
  ctx.drawImage(params.source, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);

  const imgData = ctx.getImageData(0, 0, w, h);
  const fg = extractForegroundMaskHeuristic(imgData, w, h, params.bgMode, params.bgTol, params.customBgSeeds);

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (fg[y * w + x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    return { imageZoom: 1, imageOffsetX: 0, imageOffsetY: 0 };
  }

  const boxW = maxX - minX + 1;
  const boxH = maxY - minY + 1;
  const boxCx = (minX + maxX) * 0.5;
  const boxCy = (minY + maxY) * 0.5;

  let zoom = Math.max(0.6, Math.min(2.2, Math.min(innerW / boxW, innerH / boxH)));
  const rawOffX = ((w * 0.5 - boxCx) * zoom / (w * 0.5)) * 100;
  const rawOffY = ((h * 0.5 - boxCy) * zoom / (h * 0.5)) * 100;
  // Cap zoom slightly if center offset exceeds +-50% so subject isn't clipped by slider clamp
  const maxRaw = Math.max(Math.abs(rawOffX), Math.abs(rawOffY));
  if (maxRaw > 50 && zoom > 1) {
    zoom = Math.max(0.6, zoom * (50 / maxRaw));
  }
  const offX = Math.max(-50, Math.min(50, Math.round(((w * 0.5 - boxCx) * zoom / (w * 0.5)) * 100)));
  const offY = Math.max(-50, Math.min(50, Math.round(((h * 0.5 - boxCy) * zoom / (h * 0.5)) * 100)));

  return {
    imageZoom: Number(zoom.toFixed(2)),
    imageOffsetX: offX,
    imageOffsetY: offY,
  };
}

function drawMirroredBlurBackdrop(
  prepCtx: CanvasRenderingContext2D,
  source: HTMLCanvasElement | HTMLImageElement,
  sw: number,
  sh: number,
  w: number,
  h: number,
): void {
  const coverScale = Math.max(w / sw, h / sh) * 1.15;
  const bw = sw * coverScale;
  const bh = sh * coverScale;
  const bx = (w - bw) * 0.5;
  const by = (h - bh) * 0.5;

  // Dual-pass: native canvas filter when supported + downsampled pass so WebViews without ctx.filter still blur smoothly
  const tmp = document.createElement('canvas');
  tmp.width = Math.max(24, Math.round(w * 0.08));
  tmp.height = Math.max(24, Math.round(h * 0.08));
  const tCtx = tmp.getContext('2d');
  if (tCtx) {
    tCtx.imageSmoothingEnabled = true;
    tCtx.imageSmoothingQuality = 'high';
    const ts = tmp.width / w;
    tCtx.drawImage(source, bx * ts, by * ts, bw * ts, bh * ts);
  }

  prepCtx.save();
  prepCtx.imageSmoothingEnabled = true;
  prepCtx.imageSmoothingQuality = 'high';
  const supportsFilter = typeof (prepCtx as { filter?: unknown }).filter === 'string';
  if (supportsFilter) {
    prepCtx.filter = 'blur(26px) brightness(0.84) saturate(1.14)';
    prepCtx.drawImage(tCtx ? tmp : source, tCtx ? 0 : bx, tCtx ? 0 : by, tCtx ? w : bw, tCtx ? h : bh);
  } else if (tCtx) {
    prepCtx.drawImage(tmp, 0, 0, w, h);
    prepCtx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    prepCtx.fillRect(0, 0, w, h);
  } else {
    prepCtx.drawImage(source, bx, by, bw, bh);
  }
  prepCtx.restore();
}

export function buildAdaptedSurfaceImage(params: {
  source: HTMLCanvasElement | HTMLImageElement;
  slabAspect: SharedSlabAspectMode;
  bgMode: SharedBgMode;
  bgTol: number;
  blockBgStyle: SharedBlockBgStyle;
  bgFillColor: string;
  bgFillColor2: string;
  fitMode: SharedImageFitMode;
  imagePaddingPct: number;
  imageZoom: number;
  imageOffsetX: number;
  imageOffsetY: number;
  customBgSeeds: SharedCustomBgSeed[];
  maxSide: number;
  targetArea: number;
  maxWorldDim: number;
}): SharedProcessedImageResult {
  const { sw, sh } = getSourceDimensions(params.source);

  const aspectRatio = computeAspectRatioFromMode(params.slabAspect, sw, sh);
  const { width: worldWidth, depth: worldDepth } = computeWorldSize(
    aspectRatio,
    params.targetArea,
    params.maxWorldDim,
  );
  const { w, h } = computeCanvasTargetDimensions(aspectRatio, params.maxSide);

  const origCanvas = document.createElement('canvas');
  origCanvas.width = w;
  origCanvas.height = h;
  const origCtx = origCanvas.getContext('2d', { willReadFrequently: true });
  if (!origCtx) {
    return {
      originalCanvas: origCanvas,
      preparedCanvas: origCanvas,
      fgMask: new Uint8Array(w * h),
      width: w,
      height: h,
      worldWidth,
      worldDepth,
      sourceWidth: sw,
      sourceHeight: sh,
      thumbDataUrl: '',
    };
  }
  origCtx.clearRect(0, 0, w, h);

  const padFrac = Math.max(0, Math.min(0.3, params.imagePaddingPct / 100));
  const innerW = w * (1 - padFrac * 2);
  const innerH = h * (1 - padFrac * 2);

  let dw: number;
  let dh: number;
  const srcRatio = sw / sh;
  const dstRatio = w / Math.max(1, h);
  const ratioMatched = Math.abs(srcRatio - dstRatio) / Math.max(srcRatio, dstRatio) < 0.02;

  if (params.fitMode === 'stretch') {
    dw = innerW * params.imageZoom;
    dh = innerH * params.imageZoom;
  } else if (
    params.fitMode === 'contain' &&
    padFrac === 0 &&
    Math.abs(params.imageZoom - 1) < 0.005 &&
    params.imageOffsetX === 0 &&
    params.imageOffsetY === 0 &&
    ratioMatched
  ) {
    dw = w;
    dh = h;
  } else {
    const baseScale =
      params.fitMode === 'cover'
        ? Math.max(innerW / sw, innerH / sh)
        : Math.min(innerW / sw, innerH / sh);
    const drawScale = baseScale * Math.max(0.4, Math.min(2.5, params.imageZoom));
    dw = sw * drawScale;
    dh = sh * drawScale;
  }

  const dx = (w - dw) * 0.5 + (params.imageOffsetX / 100) * (w * 0.5);
  const dy = (h - dh) * 0.5 + (params.imageOffsetY / 100) * (h * 0.5);

  origCtx.drawImage(params.source, dx, dy, dw, dh);
  const imgData = origCtx.getImageData(0, 0, w, h);

  const fgMask = extractForegroundMaskHeuristic(
    imgData,
    w,
    h,
    params.bgMode,
    params.bgTol,
    params.customBgSeeds,
  );

  const prepCanvas = document.createElement('canvas');
  prepCanvas.width = w;
  prepCanvas.height = h;
  const prepCtx = prepCanvas.getContext('2d', { willReadFrequently: true });
  if (!prepCtx) {
    return {
      originalCanvas: origCanvas,
      preparedCanvas: origCanvas,
      fgMask,
      width: w,
      height: h,
      worldWidth,
      worldDepth,
      sourceWidth: sw,
      sourceHeight: sh,
      thumbDataUrl: '',
    };
  }

  if (params.blockBgStyle === 'blur') {
    prepCtx.fillStyle = params.bgFillColor;
    prepCtx.fillRect(0, 0, w, h);
    drawMirroredBlurBackdrop(prepCtx, params.source, sw, sh, w, h);
  } else if (params.blockBgStyle === 'gradient') {
    const grad = prepCtx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, params.bgFillColor);
    grad.addColorStop(1, params.bgFillColor2);
    prepCtx.fillStyle = grad;
    prepCtx.fillRect(0, 0, w, h);
  } else {
    prepCtx.fillStyle = params.bgFillColor;
    prepCtx.fillRect(0, 0, w, h);
  }

  const bgData = prepCtx.getImageData(0, 0, w, h);
  const src = imgData.data;
  const dst = bgData.data;

  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    if (fgMask[i] && src[o + 3] >= 50) {
      const a = src[o + 3] / 255;
      dst[o] = Math.round(src[o] * a + dst[o] * (1 - a));
      dst[o + 1] = Math.round(src[o + 1] * a + dst[o + 1] * (1 - a));
      dst[o + 2] = Math.round(src[o + 2] * a + dst[o + 2] * (1 - a));
      dst[o + 3] = 255;
    }
  }
  prepCtx.putImageData(bgData, 0, 0);

  const thumb = document.createElement('canvas');
  thumb.width = 96;
  thumb.height = Math.max(36, Math.round((96 * h) / w));
  thumb.getContext('2d')?.drawImage(prepCanvas, 0, 0, thumb.width, thumb.height);

  return {
    originalCanvas: origCanvas,
    preparedCanvas: prepCanvas,
    fgMask,
    width: w,
    height: h,
    worldWidth,
    worldDepth,
    sourceWidth: sw,
    sourceHeight: sh,
    thumbDataUrl: thumb.toDataURL('image/png'),
  };
}
