import { analyzeRgbaChroma, lumaByte } from '../../../shared/colorNeutrality';
import type {
  BrushStroke,
  DetailLevel,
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
    // Slightly brighter, airy translucent wash
    const lift = stageIdx === 1 ? 18 : 10;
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

  // Light 3x3 Gaussian smooth on luminance before Sobel so contour tangents don't chase JPEG noise
  const lum = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const ym = Math.max(0, y - 1);
    const yp = Math.min(h - 1, y + 1);
    for (let x = 0; x < w; x++) {
      const xm = Math.max(0, x - 1);
      const xp = Math.min(w - 1, x + 1);
      lum[y * w + x] =
        (rawLum[ym * w + xm] +
          2 * rawLum[ym * w + x] +
          rawLum[ym * w + xp] +
          2 * rawLum[y * w + xm] +
          4 * rawLum[y * w + x] +
          2 * rawLum[y * w + xp] +
          rawLum[yp * w + xm] +
          2 * rawLum[yp * w + x] +
          rawLum[yp * w + xp]) /
        16;
    }
  }

  const gradMag = new Float32Array(w * h);
  const tangentAngle = new Float32Array(w * h);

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
      const mag = Math.hypot(gx, gy);
      gradMag[idx] = mag;
      // Tangent perpendicular to gradient so strokes flow along contours; smooth flow field in flat zones
      tangentAngle[idx] =
        mag > 0.035
          ? Math.atan2(gy, gx) + Math.PI * 0.5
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
  if (items.length <= 2) return items;
  const used = new Uint8Array(items.length);
  const out: RawCandidate[] = [];
  let cx = startX;
  let cy = startY;

  for (let step = 0; step < items.length; step++) {
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < items.length; i++) {
      if (used[i]) continue;
      const dx = items[i].nx - cx;
      const dy = items[i].ny - cy;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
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

      if (enforceCanvasImprovement && step >= 2) {
        const simErr = colorDist(tr, tg, tb, simData[po], simData[po + 1], simData[po + 2]);
        if (drift > simErr + 6) break;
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
  if (spanPx < 1.2) {
    const minHalf = Math.max(1.2, Math.min(2.8, stepPx * 0.85));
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

  const meanR = sumR / sampleCount;
  const meanG = sumG / sampleCount;
  const meanB = sumB / sampleCount;
  const wSeed = seedColorWeight;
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

export function buildPainterlyTimeline(params: {
  sourceCanvas: HTMLCanvasElement;
  paintStyle: PaintStyle;
  detailLevel: DetailLevel;
  paintSpeed: number;
  stagePauseSec: number;
}): PaintTimelinePlan {
  const { sourceCanvas, paintStyle, detailLevel, paintSpeed, stagePauseSec } = params;
  const field = computeGradientField(sourceCanvas, paintStyle);
  const { w, h, sourceData, targetData } = field;
  const minDim = Math.min(w, h);
  const rand = mulberry32(1337 + w * 17 + h * 31);

  // Bake a 0.8x base factor into 1.0x nominal speed so default reveals breathe slightly longer (~25% slower).
  const speed = Math.max(0.4, Math.min(2.8, paintSpeed)) * 0.8;
  const pauseBase = Math.max(0.0, Math.min(2.5, stagePauseSec));
  const introHoldSec = Math.max(0.45, Math.min(0.85, pauseBase * 0.72));
  const finalHoldSec = 2.3;

  const isFast = detailLevel === 'fast';
  const isUltra = detailLevel === 'ultra';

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
        const centerBias = 1 - Math.hypot(nx - 0.5, ny - 0.5) * 0.9;

        if (distBg < 0.08 && mag < 0.08 && centerBias < 0.55) continue;

        const ang = field.tangentAngle[idx] + (rand() - 0.5) * 0.32;
        const len = len1 * (0.78 + rand() * 0.46);
        const half = len * 0.5;
        const dx = Math.cos(ang) * half;
        const dy = Math.sin(ang) * half;
        const bend = (rand() - 0.5) * len * 0.35;

        candidates1.push({
          x0: Math.max(0.01, Math.min(0.99, nx - dx)),
          y0: Math.max(0.01, Math.min(0.99, ny - dy)),
          cx: Math.max(0.01, Math.min(0.99, nx - Math.sin(ang) * bend)),
          cy: Math.max(0.01, Math.min(0.99, ny + Math.cos(ang) * bend)),
          x1: Math.max(0.01, Math.min(0.99, nx + dx)),
          y1: Math.max(0.01, Math.min(0.99, ny + dy)),
          nx,
          ny,
          width: width1 * (0.85 + rand() * 0.3),
          alpha: alpha1,
          rgb,
          score: distBg * 1.4 + mag * 1.1 + centerBias * 0.6 + rand() * 0.25,
        });
      }
    }

    candidates1.sort((a, b) => b.score - a.score);
    const chosen1 = orderByNearestNeighbor(candidates1.slice(0, 22), lastX, lastY);
    if (chosen1.length > 0) {
      commitStrokes(chosen1, 1, 'Boceto / Aguada', 0.145, true, true);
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
  // STAGES 2..5: Error-driven, edge-clipped painterly passes
  // =========================================================================
  const passes: ErrorPassSpec[] = [
    {
      stageIndex: 2,
      stageName: 'Bloqueo de Masas',
      baseGridShortSide: isFast ? 10 : isUltra ? 13 : 12,
      maxStrokes: isFast ? 160 : isUltra ? 260 : 220,
      widthNorm: 0.052,
      lenNorm: 0.135,
      alpha: paintStyle === 'watercolor' ? 0.52 : 0.84,
      maxColorDrift: 68,
      minAvgErr: 5,
      minMaxErr: 9,
      seedColorWeight: 0.45,
      enforceCanvasImprovement: false,
      durPerStroke: 0.036,
      pauseMul: 1.0,
      detailPct: 30,
      emitPause: true,
    },
    {
      stageIndex: 3,
      stageName: 'Volumen y Capas',
      baseGridShortSide: isFast ? 18 : isUltra ? 28 : 23,
      maxStrokes: isFast ? 240 : isUltra ? 640 : 420,
      widthNorm: 0.024,
      lenNorm: 0.068,
      alpha: paintStyle === 'watercolor' ? 0.64 : 0.90,
      maxColorDrift: 48,
      minAvgErr: 13,
      minMaxErr: 24,
      seedColorWeight: 0.60,
      enforceCanvasImprovement: true,
      durPerStroke: 0.0135,
      pauseMul: 0.95,
      detailPct: 55,
      emitPause: true,
    },
    {
      stageIndex: 4,
      stageName: 'Detalles Finos',
      baseGridShortSide: isFast ? 30 : isUltra ? 52 : 40,
      maxStrokes: isFast ? 320 : isUltra ? 1080 : 650,
      widthNorm: 0.0105,
      lenNorm: 0.030,
      alpha: paintStyle === 'watercolor' ? 0.76 : 0.95,
      maxColorDrift: 34,
      minAvgErr: 11,
      minMaxErr: 20,
      seedColorWeight: 0.75,
      enforceCanvasImprovement: true,
      durPerStroke: 0.0082,
      pauseMul: 0.85,
      detailPct: 80,
      emitPause: true,
    },
    // Stage 5A: Fine structure & targeted detail fill
    {
      stageIndex: 5,
      stageName: 'Acabado Fiel',
      baseGridShortSide: isFast ? 44 : isUltra ? 82 : 62,
      maxStrokes: isFast ? 220 : isUltra ? 960 : 580,
      widthNorm: 0.0054,
      lenNorm: 0.0155,
      alpha: paintStyle === 'watercolor' ? 0.85 : 0.96,
      maxColorDrift: 26,
      minAvgErr: 8,
      minMaxErr: 14,
      seedColorWeight: 0.86,
      enforceCanvasImprovement: true,
      durPerStroke: 0.0050,
      pauseMul: 0.0,
      detailPct: 92,
      emitPause: false,
    },
    // Stage 5B: Pinpoint residual-error finisher (eyes, catchlights, text, crisp edges)
    {
      stageIndex: 5,
      stageName: 'Acabado Fiel',
      baseGridShortSide: isFast ? 58 : isUltra ? 108 : 84,
      maxStrokes: isFast ? 210 : isUltra ? 1150 : 680,
      widthNorm: 0.0034,
      lenNorm: 0.010,
      alpha: paintStyle === 'watercolor' ? 0.90 : 0.98,
      maxColorDrift: 20,
      minAvgErr: 6,
      minMaxErr: 11,
      seedColorWeight: 0.92,
      enforceCanvasImprovement: true,
      durPerStroke: 0.0045,
      pauseMul: 0.36,
      detailPct: 100,
      emitPause: true,
    },
  ];

  // Track Stage 5 sub-passes so isStageStart / isStageEnd bracket Stage 5 cleanly
  let stage5Started = false;
  const errBuf = new Float32Array(w * h);

  for (let pIdx = 0; pIdx < passes.length; pIdx++) {
    const spec = passes[pIdx];
    const nextSpec = passes[pIdx + 1];
    const isLastPassOfStage = !nextSpec || nextSpec.stageIndex !== spec.stageIndex;
    const isFirstPassOfStage = spec.stageIndex !== 5 || !stage5Started;

    // Measure true per-pixel residual error against stylized target
    const simData = simCtx.getImageData(0, 0, w, h).data;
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

        // Add subtle spatial jitter only in Stage 2 so broad masses feel organic
        const seedX =
          spec.stageIndex === 2
            ? Math.max(1, Math.min(w - 2, Math.round((xStart + xEnd) * 0.5 + (rand() - 0.5) * cellW * 0.35)))
            : worstX;
        const seedY =
          spec.stageIndex === 2
            ? Math.max(1, Math.min(h - 2, Math.round((yStart + yEnd) * 0.5 + (rand() - 0.5) * cellH * 0.35)))
            : worstY;

        const maxHalfLenPx = spec.lenNorm * minDim * (0.78 + rand() * 0.42) * 0.5;
        const stepPx = Math.max(1.2, Math.min(3.5, spec.widthNorm * minDim * 0.42));
        const jitter = spec.stageIndex <= 3 ? (rand() - 0.5) * 0.22 : (rand() - 0.5) * 0.1;

        const strokeScore = avgErr * 0.55 + maxErr * 0.45 + field.gradMag[seedY * w + seedX] * 10;

        candidates.push(
          traceClippedBrushStroke({
            field,
            simData,
            seedX,
            seedY,
            maxHalfLenPx,
            stepPx,
            widthNorm: spec.widthNorm * (0.88 + rand() * 0.24),
            alpha: spec.alpha,
            maxColorDrift: spec.maxColorDrift,
            seedColorWeight: spec.seedColorWeight,
            enforceCanvasImprovement: spec.enforceCanvasImprovement,
            angleJitter: jitter,
            score: strokeScore,
          }),
        );
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    const chosen = orderByNearestNeighbor(candidates.slice(0, spec.maxStrokes), lastX, lastY);

    if (chosen.length > 0) {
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
): PaintTimelinePlan {
  const speed = Math.max(0.4, Math.min(2.8, paintSpeed)) * 0.8;
  const pauseBase = Math.max(0.0, Math.min(2.5, stagePauseSec));
  const introHoldSec = Math.max(0.45, Math.min(0.85, pauseBase * 0.72));
  const finalHoldSec = plan.finalHoldSec;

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
  const strokeW = Math.max(1.4, s.widthNorm * minDim);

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

  if (style === 'oil_impasto' && s.stageIndex >= 2 && s.stageIndex <= 4 && strokeW >= 4.2) {
    // Rich tactile relief in underlayers; keep final detail strokes crisp without muddy shadow
    const shadowAlpha = s.stageIndex === 4 ? s.alpha * 0.07 : s.alpha * 0.16;
    const off = s.stageIndex === 4 ? 0.65 : 1.3;
    ctx.globalAlpha = shadowAlpha;
    ctx.strokeStyle = 'rgba(18, 18, 20, 0.7)';
    ctx.lineWidth = strokeW * 1.03;
    ctx.beginPath();
    ctx.moveTo(px0 + off, py0 + off * 1.25);
    ctx.quadraticCurveTo(pcx + off, pcy + off * 1.25, px1 + off, py1 + off * 1.25);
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

  // Multi-bristle texture streaks along broader strokes
  if (strokeW >= 5.2 && style !== 'watercolor' && s.stageIndex <= 4) {
    const strands = 4;
    const [r, g, b] = s.rgb;
    const contrast = s.stageIndex === 4 ? 9 : 16;
    const streakAlpha = s.stageIndex === 4 ? s.alpha * 0.14 : s.alpha * 0.25;
    for (let i = 0; i < strands; i++) {
      const off = (i / (strands - 1) - 0.5) * strokeW * 0.6;
      const shade = i % 2 === 0 ? contrast : -contrast;
      ctx.globalAlpha = streakAlpha;
      ctx.strokeStyle = rgbToHex(r + shade, g + shade, b + shade);
      ctx.lineWidth = Math.max(0.9, strokeW * 0.15);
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

    for (let i = this.committedCount; i < targetCommitted; i++) {
      const s = strokes[i];
      drawBrushStrokeSegment(this.committedCtx, s, w, h, 1, this.paintStyle);
      if (s.isStageEnd && !this.stageSnapshots.has(i + 1)) {
        if (this.stageSnapshots.size >= 6) {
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
