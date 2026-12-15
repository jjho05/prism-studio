import type {
  BgMode,
  BlockBgStyle,
  CustomBgSeed,
  ImageFitMode,
  SlabAspectMode,
} from '../types/pixelcut';

export interface ProcessedImageResult {
  originalCanvas: HTMLCanvasElement;
  preparedCanvas: HTMLCanvasElement;
  fgMask: Uint8Array;
  width: number;
  height: number;
  slabWidth: number;
  slabDepth: number;
  sourceWidth: number;
  sourceHeight: number;
  thumbDataUrl: string;
}

export function computeSlabAspectRatio(
  mode: SlabAspectMode,
  sourceW: number,
  sourceH: number,
): number {
  if (mode === '1:1') return 1;
  if (mode === '3:4') return 3 / 4;
  if (mode === '4:5') return 4 / 5;
  if (mode === '4:3') return 4 / 3;
  if (mode === '16:9') return 16 / 9;

  // 'auto': adapt cleanly to any real poster, 9:16 vertical, or panoramic banner aspect without forcing gray margins
  const raw = Math.max(1, sourceW) / Math.max(1, sourceH);
  return Math.max(0.35, Math.min(3.4, raw));
}

/**
 * Strips dead outer transparent borders (alpha <= 12) from loaded PNG/WebP/SVG images
 * so invisible canvas padding does not turn into unwanted gray block margins.
 * Opaque images are returned untouched without copying or cropping.
 */
export function trimTransparentOuterPadding(
  source: HTMLCanvasElement | HTMLImageElement,
  alphaThreshold = 12,
): HTMLCanvasElement | HTMLImageElement {
  const w = source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
  const h = source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;
  if (w < 8 || h < 8) return source;

  const probe = document.createElement('canvas');
  probe.width = w;
  probe.height = h;
  const ctx = probe.getContext('2d', { willReadFrequently: true });
  if (!ctx) return source;
  ctx.drawImage(source, 0, 0, w, h);

  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (data[rowOff + x * 4 + 3] > alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Fully transparent or negligible outer trim (< 2px) -> keep original source untouched
  if (maxX < minX || maxY < minY) return source;
  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  if (w - cropW <= 2 && h - cropH <= 2) return source;
  if (cropW < 4 || cropH < 4) return source;

  const trimmed = document.createElement('canvas');
  trimmed.width = cropW;
  trimmed.height = cropH;
  const tCtx = trimmed.getContext('2d');
  if (!tCtx) return source;
  tCtx.drawImage(probe, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
  return trimmed;
}

export function computeSlabWorldSize(aspectRatio: number): { slabWidth: number; slabDepth: number } {
  // Keep roughly constant visual area (~9.0 sq units) while keeping both axes within comfortable table bounds
  const targetArea = 8.6;
  let w = Math.sqrt(targetArea * aspectRatio);
  let d = w / aspectRatio;
  const maxDim = Math.max(w, d);
  if (maxDim > 3.7) {
    const scale = 3.7 / maxDim;
    w *= scale;
    d *= scale;
  }
  return {
    slabWidth: Number(w.toFixed(3)),
    slabDepth: Number(d.toFixed(3)),
  };
}

export function computeCanvasTargetDimensions(aspectRatio: number, maxSide = 560): { w: number; h: number } {
  const minFloor = Math.max(72, Math.round(maxSide * 0.22));
  if (aspectRatio >= 1) {
    return { w: maxSide, h: Math.max(minFloor, Math.round(maxSide / aspectRatio)) };
  }
  return { w: Math.max(minFloor, Math.round(maxSide * aspectRatio)), h: maxSide };
}

/**
 * Ported from Fourier Studio (maskAndColor.ts):
 * Extracts binary foreground mask (0 = background, 1 = subject).
 */
export function extractForegroundMaskHeuristic(
  imgData: ImageData,
  w: number,
  h: number,
  bgMode: BgMode,
  bgTol: number,
  customBgSeeds: CustomBgSeed[] = [],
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

  const hasNativeAlpha = totalBorder > 0 && transparentBorder / totalBorder > 0.14;
  const effectiveMode: BgMode =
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
      bgClusters.push(borderSamples[0]);
      for (let i = 1; i < borderSamples.length && bgClusters.length < 4; i++) {
        const s = borderSamples[i];
        let minD = Infinity;
        for (const c of bgClusters) {
          const d = Math.hypot(s[0] - c[0], s[1] - c[1], s[2] - c[2]);
          if (d < minD) minD = d;
        }
        if (minD > 26 && minD < 150) {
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
    }

    const tol = Math.max(8, bgTol);
    const tolSq = tol * tol;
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
    let qh = 0;
    let qt = 0;

    const pushSeed = (idx: number) => {
      if (!visited[idx] && isBgColor(idx)) {
        visited[idx] = 1;
        fg[idx] = 0;
        queue[qt++] = idx;
      }
    };

    for (let x = 0; x < w; x++) {
      pushSeed(x);
      pushSeed((h - 1) * w + x);
    }
    for (let y = 1; y < h - 1; y++) {
      pushSeed(y * w);
      pushSeed(y * w + (w - 1));
    }

    while (qh < qt) {
      const cur = queue[qh++];
      const cx = cur % w;
      const cy = (cur / w) | 0;
      if (cx > 0) pushSeed(cur - 1);
      if (cx + 1 < w) pushSeed(cur + 1);
      if (cy > 0) pushSeed(cur - w);
      if (cy + 1 < h) pushSeed(cur + w);
    }

    if (effectiveMode === 'remove_holes' && bgClusters.length > 0) {
      const holeTolSq = (tol * 0.72) ** 2;
      for (let i = 0; i < N; i++) {
        if (!fg[i]) continue;
        const r = data[i * 4];
        const g = data[i * 4 + 1];
        const b = data[i * 4 + 2];
        for (let c = 0; c < bgClusters.length; c++) {
          const cl = bgClusters[c];
          const dSq = (r - cl[0]) ** 2 + (g - cl[1]) ** 2 + (b - cl[2]) ** 2;
          if (dSq <= holeTolSq) {
            fg[i] = 0;
            break;
          }
        }
      }
    }
  }

  if (customBgSeeds.length > 0) {
    const seedTolSq = Math.max(18, bgTol * 0.92) ** 2;
    const queue = new Int32Array(N);
    for (const seed of customBgSeeds) {
      const sx = Math.max(0, Math.min(w - 1, Math.floor(seed.nx * w)));
      const sy = Math.max(0, Math.min(h - 1, Math.floor(seed.ny * h)));
      const startIdx = sy * w + sx;
      if (!fg[startIdx]) continue;
      const sr = seed.rgb[0];
      const sg = seed.rgb[1];
      const sb = seed.rgb[2];
      const visited = new Uint8Array(N);
      let qh = 0;
      let qt = 0;
      visited[startIdx] = 1;
      fg[startIdx] = 0;
      queue[qt++] = startIdx;

      while (qh < qt) {
        const cur = queue[qh++];
        const cx = cur % w;
        const cy = (cur / w) | 0;
        const neighbors: number[] = [];
        if (cx > 0) neighbors.push(cur - 1);
        if (cx + 1 < w) neighbors.push(cur + 1);
        if (cy > 0) neighbors.push(cur - w);
        if (cy + 1 < h) neighbors.push(cur + w);

        for (let k = 0; k < neighbors.length; k++) {
          const ni = neighbors[k];
          if (visited[ni] || !fg[ni]) continue;
          visited[ni] = 1;
          const dr = data[ni * 4] - sr;
          const dg = data[ni * 4 + 1] - sg;
          const db = data[ni * 4 + 2] - sb;
          if (dr * dr + dg * dg + db * db <= seedTolSq) {
            fg[ni] = 0;
            queue[qt++] = ni;
          }
        }
      }
    }
  }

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

export function detectBalancedBlockColor(source: HTMLCanvasElement | HTMLImageElement): string {
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return '#1e293b';
  ctx.drawImage(source, 0, 0, 48, 48);
  const d = ctx.getImageData(0, 0, 48, 48).data;

  // Sample average luminance of subject to choose a harmonious contrasting backdrop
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
  if (count === 0) return '#1e293b';
  const avgLum = lumSum / count;
  const r = rSum / count;
  const g = gSum / count;
  const b = bSum / count;

  // If image is bright (like gold/white), return a muted dark slate tint; if dark, return soft light tint
  const mix = avgLum > 130 ? 0.18 : 0.85;
  const base = avgLum > 130 ? 22 : 240;
  const outR = Math.round(r * 0.22 + base * (1 - 0.22) * (avgLum > 130 ? 1 : mix / 0.85));
  const outG = Math.round(g * 0.22 + base * (1 - 0.22) * (avgLum > 130 ? 1 : mix / 0.85));
  const outB = Math.round(b * 0.22 + base * (1 - 0.22) * (avgLum > 130 ? 1 : mix / 0.85));
  const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${toHex(outR)}${toHex(outG)}${toHex(outB)}`;
}

/**
 * Analyzes the foreground mask of an image and returns optimal (zoom, offsetX, offsetY)
 * to center the subject inside the target aspect frame with clean padding.
 */
export function computeAutoCenterTransform(params: {
  source: HTMLCanvasElement | HTMLImageElement;
  bgMode: BgMode;
  bgTol: number;
  customBgSeeds: CustomBgSeed[];
  slabAspect: SlabAspectMode;
  fitMode: ImageFitMode;
  paddingPct: number;
}): { imageZoom: number; imageOffsetX: number; imageOffsetY: number } {
  const sw = params.source instanceof HTMLImageElement ? params.source.naturalWidth || params.source.width : params.source.width;
  const sh = params.source instanceof HTMLImageElement ? params.source.naturalHeight || params.source.height : params.source.height;
  const aspectRatio = computeSlabAspectRatio(params.slabAspect, sw, sh);
  const { w, h } = computeCanvasTargetDimensions(aspectRatio, 256);

  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const ctx = tmp.getContext('2d', { willReadFrequently: true })!;
  const padFrac = Math.max(0, Math.min(0.3, params.paddingPct / 100));
  const innerW = w * (1 - padFrac * 2);
  const innerH = h * (1 - padFrac * 2);
  const scale =
    params.fitMode === 'cover'
      ? Math.max(innerW / Math.max(1, sw), innerH / Math.max(1, sh))
      : Math.min(innerW / Math.max(1, sw), innerH / Math.max(1, sh));
  const dw = sw * scale;
  const dh = sh * scale;
  ctx.drawImage(params.source, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);

  const imgData = ctx.getImageData(0, 0, w, h);
  const fg = extractForegroundMaskHeuristic(imgData, w, h, params.bgMode, params.bgTol, params.customBgSeeds);

  let minX = w, minY = h, maxX = -1, maxY = -1;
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

  const zoom = Math.max(0.6, Math.min(2.2, Math.min(innerW / boxW, innerH / boxH)));
  const offX = Math.max(-50, Math.min(50, Math.round(((w * 0.5 - boxCx) * zoom / (w * 0.5)) * 100)));
  const offY = Math.max(-50, Math.min(50, Math.round(((h * 0.5 - boxCy) * zoom / (h * 0.5)) * 100)));

  return {
    imageZoom: Number(zoom.toFixed(2)),
    imageOffsetX: offX,
    imageOffsetY: offY,
  };
}

export function buildAdaptedBlockImage(params: {
  source: HTMLCanvasElement | HTMLImageElement;
  slabAspect: SlabAspectMode;
  bgMode: BgMode;
  bgTol: number;
  blockBgStyle: BlockBgStyle;
  bgFillColor: string;
  bgFillColor2: string;
  fitMode: ImageFitMode;
  imagePaddingPct: number;
  imageZoom: number;
  imageOffsetX: number;
  imageOffsetY: number;
  customBgSeeds: CustomBgSeed[];
}): ProcessedImageResult {
  const sw = params.source instanceof HTMLImageElement ? params.source.naturalWidth || params.source.width : params.source.width;
  const sh = params.source instanceof HTMLImageElement ? params.source.naturalHeight || params.source.height : params.source.height;

  const aspectRatio = computeSlabAspectRatio(params.slabAspect, sw, sh);
  const { slabWidth, slabDepth } = computeSlabWorldSize(aspectRatio);
  const { w, h } = computeCanvasTargetDimensions(aspectRatio, 560);

  // 1. Render transformed image onto transparent canvas
  const origCanvas = document.createElement('canvas');
  origCanvas.width = w;
  origCanvas.height = h;
  const origCtx = origCanvas.getContext('2d', { willReadFrequently: true })!;
  origCtx.clearRect(0, 0, w, h);

  const padFrac = Math.max(0, Math.min(0.3, params.imagePaddingPct / 100));
  const innerW = w * (1 - padFrac * 2);
  const innerH = h * (1 - padFrac * 2);

  let dw: number;
  let dh: number;
  const srcRatio = Math.max(1, sw) / Math.max(1, sh);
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
    // Eliminate sub-pixel hairline gaps from integer canvas height rounding when block aspect matches image
    dw = w;
    dh = h;
  } else {
    const baseScale =
      params.fitMode === 'cover'
        ? Math.max(innerW / Math.max(1, sw), innerH / Math.max(1, sh))
        : Math.min(innerW / Math.max(1, sw), innerH / Math.max(1, sh));
    const drawScale = baseScale * Math.max(0.4, Math.min(2.5, params.imageZoom));
    dw = sw * drawScale;
    dh = sh * drawScale;
  }

  const dx = (w - dw) * 0.5 + (params.imageOffsetX / 100) * (w * 0.5);
  const dy = (h - dh) * 0.5 + (params.imageOffsetY / 100) * (h * 0.5);

  origCtx.drawImage(params.source, dx, dy, dw, dh);
  const imgData = origCtx.getImageData(0, 0, w, h);

  // Extract foreground mask
  const fgMask = extractForegroundMaskHeuristic(
    imgData,
    w,
    h,
    params.bgMode,
    params.bgTol,
    params.customBgSeeds,
  );

  // 2. Paint chosen backdrop style (solid, gradient, or blurred mirror)
  const prepCanvas = document.createElement('canvas');
  prepCanvas.width = w;
  prepCanvas.height = h;
  const prepCtx = prepCanvas.getContext('2d', { willReadFrequently: true })!;

  if (params.blockBgStyle === 'blur') {
    prepCtx.save();
    prepCtx.filter = 'blur(26px) brightness(0.82) saturate(1.15)';
    const coverScale = Math.max(w / Math.max(1, sw), h / Math.max(1, sh)) * 1.15;
    const bw = sw * coverScale;
    const bh = sh * coverScale;
    prepCtx.drawImage(params.source, (w - bw) * 0.5, (h - bh) * 0.5, bw, bh);
    prepCtx.restore();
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

  // 3. Alpha-composite foreground pixels cleanly over the chosen backdrop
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

  // Also paint clean solid background onto originalCanvas thumbnail so Original tab matches cleanly
  const origWithBg = document.createElement('canvas');
  origWithBg.width = w;
  origWithBg.height = h;
  const owCtx = origWithBg.getContext('2d')!;
  owCtx.fillStyle = '#181b22';
  owCtx.fillRect(0, 0, w, h);
  owCtx.drawImage(origCanvas, 0, 0);

  const thumb = document.createElement('canvas');
  thumb.width = 96;
  thumb.height = Math.round((96 * h) / w);
  thumb.getContext('2d')?.drawImage(prepCanvas, 0, 0, thumb.width, thumb.height);

  return {
    originalCanvas: origCanvas,
    preparedCanvas: prepCanvas,
    fgMask,
    width: w,
    height: h,
    slabWidth,
    slabDepth,
    sourceWidth: sw,
    sourceHeight: sh,
    thumbDataUrl: thumb.toDataURL('image/png'),
  };
}
