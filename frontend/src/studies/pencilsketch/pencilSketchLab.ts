import { getLiveAudioContext, playRevealChord } from '../../shared/lab/audioUtils';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';
import {
  buildPaperAssets,
  buildToothToneCanvas,
  isLightHex,
  MEDIUM_PALETTES,
  solvePencilSketch,
  type MediumPalette,
  type PaperAssets,
  type PencilMedium,
  type PencilTechnique,
  type SketchPlan,
  type SketchStroke,
} from './sketchEngine';
import {
  SketchScene3DController,
  type SketchCameraMode,
  type SketchDeskSurface,
  type SketchEnvironment3D,
} from './sketchScene3d';

let cachedNoiseBuf: AudioBuffer | null = null;
let cachedNoiseSr = 0;
const masterCompMap = new WeakMap<BaseAudioContext, DynamicsCompressorNode>();

function getMasterOutput(ctx: BaseAudioContext): AudioNode {
  let comp = masterCompMap.get(ctx);
  if (!comp) {
    comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-4, 0);
    comp.knee.setValueAtTime(6, 0);
    comp.ratio.setValueAtTime(4, 0);
    comp.attack.setValueAtTime(0.003, 0);
    comp.release.setValueAtTime(0.08, 0);
    comp.connect(ctx.destination);
    masterCompMap.set(ctx, comp);
  }
  return comp;
}

function getNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (cachedNoiseBuf && cachedNoiseSr === ctx.sampleRate && ctx instanceof AudioContext) {
    return cachedNoiseBuf;
  }
  const len = Math.floor(ctx.sampleRate * 1.2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.950 * b2 + white * 0.048;
    ch[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.38) * 1.55));
  }
  if (ctx instanceof AudioContext) {
    cachedNoiseBuf = buf;
    cachedNoiseSr = ctx.sampleRate;
  }
  return buf;
}

interface GraphiteStageProfile {
  bodyHz: number;
  bodyQ: number;
  bodyGain: number;
  gritHz: number;
  gritQ: number;
  gritGain: number;
  durSec: number;
}

/**
 * Calibrated dual-band graphite friction across all 4 stages (+8.1 dB lift, scale = 2.55):
 * ~-28.0 to -26.5 dBFS RMS at vol=70; peak 0.582 at vol=100 (zero clipping, guarded by compressor).
 */
function getGraphiteStageProfile(rawP: number, vol: number): GraphiteStageProfile {
  if (rawP < 0.22) {
    return {
      bodyHz: 2150,
      bodyQ: 1.35,
      bodyGain: vol * 0.867,
      gritHz: 3800,
      gritQ: 1.9,
      gritGain: vol * 0.357,
      durSec: 0.118,
    };
  }
  if (rawP < 0.48) {
    return {
      bodyHz: 1750,
      bodyQ: 1.25,
      bodyGain: vol * 0.918,
      gritHz: 3100,
      gritQ: 1.8,
      gritGain: vol * 0.281,
      durSec: 0.125,
    };
  }
  if (rawP < 0.84) {
    return {
      bodyHz: 1420,
      bodyQ: 1.15,
      bodyGain: vol * 0.969,
      gritHz: 2600,
      gritQ: 1.7,
      gritGain: vol * 0.230,
      durSec: 0.130,
    };
  }
  return {
    bodyHz: 980,
    bodyQ: 0.95,
    bodyGain: vol * 0.765,
    gritHz: 1950,
    gritQ: 1.4,
    gritGain: vol * 0.153,
    durSec: 0.165,
  };
}

function scheduleGraphiteGrain(
  ctx: BaseAudioContext,
  buf: AudioBuffer,
  when: number,
  profile: GraphiteStageProfile,
  offset: number,
  jitter: number,
  maxDur?: number,
): void {
  const dur = Math.max(0.02, maxDur !== undefined ? Math.min(profile.durSec, maxDur) : profile.durSec);
  const atk = dur * 0.16;
  const end = when + dur;

  const src = ctx.createBufferSource();
  src.buffer = buf;

  const bodyFilt = ctx.createBiquadFilter();
  bodyFilt.type = 'bandpass';
  bodyFilt.frequency.setValueAtTime(profile.bodyHz * jitter, when);
  bodyFilt.frequency.linearRampToValueAtTime(profile.bodyHz * (jitter * 0.94), end);
  bodyFilt.Q.setValueAtTime(profile.bodyQ, when);

  const bodyGain = ctx.createGain();
  bodyGain.gain.setValueAtTime(profile.bodyGain, when);

  const gritFilt = ctx.createBiquadFilter();
  gritFilt.type = 'bandpass';
  gritFilt.frequency.setValueAtTime(profile.gritHz * jitter, when);
  gritFilt.Q.setValueAtTime(profile.gritQ, when);

  const gritGain = ctx.createGain();
  gritGain.gain.setValueAtTime(profile.gritGain, when);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, when);
  env.gain.linearRampToValueAtTime(1.0, when + atk);
  env.gain.exponentialRampToValueAtTime(0.0001, end);

  src.connect(bodyFilt);
  bodyFilt.connect(bodyGain);
  bodyGain.connect(env);
  src.connect(gritFilt);
  gritFilt.connect(gritGain);
  gritGain.connect(env);
  env.connect(getMasterOutput(ctx));

  if (ctx instanceof AudioContext) {
    src.onended = () => {
      try {
        src.disconnect();
        bodyFilt.disconnect();
        bodyGain.disconnect();
        gritFilt.disconnect();
        gritGain.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };
  }
  const safeOffset = Math.max(0, Math.min(Math.max(0, buf.duration - dur - 0.02), offset));
  src.start(when, safeOffset, dur + 0.01);
}

function playGraphiteScratch(rawP: number, soundVol: number): boolean {
  const vol = Math.max(0, Math.min(1, soundVol / 100));
  if (vol < 0.01) return true;
  const ctx = getLiveAudioContext();
  if (!ctx) return false;
  if (ctx.state !== 'running') {
    ctx.resume().catch(() => undefined);
    return false;
  }
  const buf = getNoiseBuffer(ctx);
  const profile = getGraphiteStageProfile(rawP, vol);
  const offset = Math.random() * Math.max(0.05, buf.duration - profile.durSec - 0.05);
  const jitter = 0.91 + Math.random() * 0.18;
  scheduleGraphiteGrain(ctx, buf, ctx.currentTime, profile, offset, jitter);
  return true;
}

async function renderOfflineGraphiteAudio(opts: {
  durationSec: number;
  holdSec: number;
  soundVol: number;
}): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const sr = 48000;
  const total = Math.max(1, opts.durationSec);
  const vol = Math.max(0, Math.min(1, opts.soundVol / 100));
  if (vol <= 0.005) return null;

  const ctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr);
  const masterOut = getMasterOutput(ctx);
  const activeDur = Math.max(0.4, total - Math.max(0.4, opts.holdSec));
  const noiseBuf = getNoiseBuffer(ctx);

  let idx = 0;
  const stepSec = 1 / 11.5;
  for (let t = 0.0; t < activeDur - 0.05; t += stepSec) {
    const p = t / activeDur;
    // Gentle organic hand-breathing amplitude envelope in [0.78..1.05]
    const breath = 0.915 + 0.085 * Math.sin(t * 1.15) + 0.05 * Math.sin(t * 2.93 + 0.7);
    const profile = getGraphiteStageProfile(p, Math.min(1.05, vol * breath));
    const maxDur = Math.max(0.02, total - t - 0.01);
    const off = (idx * 0.17) % Math.max(0.1, noiseBuf.duration - profile.durSec - 0.02);
    const jitter = 0.92 + ((idx * 193) % 17) * 0.01;
    scheduleGraphiteGrain(ctx, noiseBuf, t, profile, off, jitter, maxDur);
    idx++;
  }

  const chordStart = Math.max(0.1, activeDur);
  [261.63, 329.63, 392.0, 523.25].forEach((f, ci) => {
    const start = chordStart + ci * 0.06;
    if (start >= total - 0.1) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(vol * 0.05, start + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, Math.min(total, start + 0.95));
    osc.connect(env);
    env.connect(masterOut);
    osc.start(start);
    osc.stop(Math.min(total, start + 1.0));
  });

  return ctx.startRendering();
}

function rgbStr(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function strokeStyleFor(
  s: SketchStroke,
  pal: MediumPalette,
  leadOverride?: [number, number, number],
  deepOverride?: [number, number, number],
): string {
  if (s.kind === 5) {
    return rgbStr(pal.highlightRgb, s.alpha);
  }
  if (pal.usesColor) {
    if (s.kind === 0 || s.kind === 4 || s.kind === 6) {
      const darkRgb: [number, number, number] = [
        Math.round(s.r * 0.30 + 18),
        Math.round(s.g * 0.30 + 18),
        Math.round(s.b * 0.30 + 22),
      ];
      return rgbStr(darkRgb, s.alpha * (s.kind === 4 ? 0.96 : s.kind === 6 ? 0.8 : 0.88));
    }
    return rgbStr([s.r, s.g, s.b], Math.min(0.95, s.alpha * 1.65));
  }
  const baseLead = leadOverride ?? pal.leadRgb;
  const baseDeep = deepOverride ?? pal.deepRgb;
  if (s.kind === 6) return rgbStr(baseLead, Math.min(0.85, s.alpha * 0.85));
  if (s.kind === 3 || s.kind === 4) return rgbStr(baseDeep, s.alpha);
  return rgbStr(baseLead, s.alpha);
}

function sliceStrokePtsByFrac(
  pts: Float32Array,
  frac: number,
): { subPts: Float32Array; tipX: number; tipY: number; dirX: number; dirY: number } {
  const count = pts.length / 2;
  if (count < 2) {
    return { subPts: pts, tipX: pts[0] ?? 0.5, tipY: pts[1] ?? 0.5, dirX: 0, dirY: 0 };
  }
  const f = Math.max(0, Math.min(1, frac));
  if (f >= 0.9999) {
    const x1 = pts[pts.length - 2];
    const y1 = pts[pts.length - 1];
    const x0 = pts[pts.length - 4];
    const y0 = pts[pts.length - 3];
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    return { subPts: pts, tipX: x1, tipY: y1, dirX: (x1 - x0) / len, dirY: (y1 - y0) / len };
  }

  let total = 0;
  for (let i = 1; i < count; i++) {
    total += Math.hypot(pts[i * 2] - pts[(i - 1) * 2], pts[i * 2 + 1] - pts[(i - 1) * 2 + 1]);
  }
  if (total <= 1e-6 || f <= 0.0001) {
    const x0 = pts[0];
    const y0 = pts[1];
    const x1 = pts[2];
    const y1 = pts[3];
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    return {
      subPts: new Float32Array([x0, y0]),
      tipX: x0,
      tipY: y0,
      dirX: (x1 - x0) / len,
      dirY: (y1 - y0) / len,
    };
  }

  const target = total * f;
  let acc = 0;
  const out: number[] = [pts[0], pts[1]];
  for (let i = 1; i < count; i++) {
    const x0 = pts[(i - 1) * 2];
    const y0 = pts[(i - 1) * 2 + 1];
    const x1 = pts[i * 2];
    const y1 = pts[i * 2 + 1];
    const segLen = Math.hypot(x1 - x0, y1 - y0);
    if (acc + segLen >= target) {
      const t = segLen > 1e-6 ? (target - acc) / segLen : 0;
      const ix = x0 + (x1 - x0) * t;
      const iy = y0 + (y1 - y0) * t;
      out.push(ix, iy);
      const len = segLen || 1;
      return {
        subPts: Float32Array.from(out),
        tipX: ix,
        tipY: iy,
        dirX: (x1 - x0) / len,
        dirY: (y1 - y0) / len,
      };
    }
    out.push(x1, y1);
    acc += segLen;
  }
  const lx = pts[pts.length - 2];
  const ly = pts[pts.length - 1];
  const px = pts[pts.length - 4];
  const py = pts[pts.length - 3];
  const l = Math.hypot(lx - px, ly - py) || 1;
  return { subPts: Float32Array.from(out), tipX: lx, tipY: ly, dirX: (lx - px) / l, dirY: (ly - py) / l };
}

/**
 * Draws a stroke onto the sheet canvas. Contours (kind 0 & 4) AND shading strokes
 * (kind 1, 2, 3, 6) taper smoothly from fine entry -> pressured body -> fine exit!
 */
function paintStrokeOnCtx(
  ctx: CanvasRenderingContext2D,
  s: SketchStroke,
  drawW: number,
  drawH: number,
  baseLineW: number,
  pal: MediumPalette,
  showHighlights: boolean,
  leadOverride?: [number, number, number],
  deepOverride?: [number, number, number],
  maxFrac = 1,
): void {
  if (s.kind === 5 && !showHighlights) return;
  if (maxFrac <= 0.002) return;
  const pts = maxFrac < 0.9999 ? sliceStrokePtsByFrac(s.pts, maxFrac).subPts : s.pts;
  const count = pts.length / 2;
  if (count < 2) return;

  ctx.strokeStyle = strokeStyleFor(s, pal, leadOverride, deepOverride);

  // Variable-pressure tapered hand-drawn contours
  if ((s.kind === 0 || s.kind === 4) && count >= 4) {
    const segs = Math.min(5, count - 1);
    const step = (count - 1) / segs;
    const peakW = Math.max(0.65, baseLineW * s.weight);
    for (let seg = 0; seg < segs; seg++) {
      const i0 = Math.floor(seg * step);
      const i1 = seg === segs - 1 ? count - 1 : Math.floor((seg + 1) * step);
      if (i1 <= i0) continue;
      const uMid = ((seg + 0.5) / segs) * maxFrac;
      const pressure = 0.58 + 0.62 * Math.sin(uMid * Math.PI);
      ctx.lineWidth = Math.max(0.85, peakW * pressure);
      ctx.beginPath();
      ctx.moveTo(pts[i0 * 2] * drawW, pts[i0 * 2 + 1] * drawH);
      for (let i = i0 + 1; i <= i1; i++) {
        ctx.lineTo(pts[i * 2] * drawW, pts[i * 2 + 1] * drawH);
      }
      ctx.stroke();
    }
    return;
  }

  // Subtle feathered entry/exit pressure taper on hatching & ghost under-lines
  if ((s.kind === 1 || s.kind === 2 || s.kind === 3 || s.kind === 6) && count >= 3) {
    const segs = Math.min(3, count - 1);
    const step = (count - 1) / segs;
    const peakW = Math.max(0.55, baseLineW * s.weight);
    for (let seg = 0; seg < segs; seg++) {
      const i0 = Math.floor(seg * step);
      const i1 = seg === segs - 1 ? count - 1 : Math.floor((seg + 1) * step);
      if (i1 <= i0) continue;
      const uMid = ((seg + 0.5) / segs) * maxFrac;
      const pressure = 0.72 + 0.42 * Math.sin(uMid * Math.PI);
      ctx.lineWidth = Math.max(0.50, peakW * pressure);
      ctx.beginPath();
      ctx.moveTo(pts[i0 * 2] * drawW, pts[i0 * 2 + 1] * drawH);
      for (let i = i0 + 1; i <= i1; i++) {
        ctx.lineTo(pts[i * 2] * drawW, pts[i * 2 + 1] * drawH);
      }
      ctx.stroke();
    }
    return;
  }

  ctx.lineWidth = Math.max(0.55, baseLineW * s.weight);
  ctx.beginPath();
  ctx.moveTo(pts[0] * drawW, pts[1] * drawH);
  if (count === 2) {
    ctx.lineTo(pts[2] * drawW, pts[3] * drawH);
  } else {
    for (let i = 1; i < count - 1; i++) {
      const mx = (pts[i * 2] + pts[(i + 1) * 2]) * 0.5 * drawW;
      const my = (pts[i * 2 + 1] + pts[(i + 1) * 2 + 1]) * 0.5 * drawH;
      ctx.quadraticCurveTo(pts[i * 2] * drawW, pts[i * 2 + 1] * drawH, mx, my);
    }
    const last = (count - 1) * 2;
    ctx.lineTo(pts[last] * drawW, pts[last + 1] * drawH);
  }
  ctx.stroke();
}

/** Flat 2D hexagonal pencil cursor used exclusively in `flat_sheet` mode. */
function drawFlatPencilCursor(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  unit: number,
  barrelHex: string,
  leadHex: string,
  liftFactor: number,
  tiltWobble: number,
): void {
  const len = Math.max(82, unit * 0.29);
  const halfW = Math.max(5.2, len * 0.048);
  const tipLen = halfW * 3.1;
  const ferruleLen = halfW * 2.2;
  const eraserLen = halfW * 1.45;
  const angle = -0.68 + tiltWobble;
  const liftOffset = liftFactor * halfW * 3.2;

  ctx.save();
  ctx.save();
  ctx.translate(tipX + halfW * 1.2 + liftOffset * 1.1, tipY + halfW * 1.8 + liftOffset * 1.35);
  ctx.rotate(angle);
  ctx.fillStyle = `rgba(0,0,0,${Math.max(0.08, 0.24 - liftFactor * 0.1).toFixed(3)})`;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(tipLen, -halfW);
  ctx.lineTo(len + ferruleLen + eraserLen, -halfW);
  ctx.lineTo(len + ferruleLen + eraserLen, halfW);
  ctx.lineTo(tipLen, halfW);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.translate(tipX - liftOffset * 0.25, tipY - liftOffset);
  ctx.rotate(angle);
  ctx.fillStyle = '#e5cfa9';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(tipLen, -halfW);
  ctx.lineTo(tipLen, halfW);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = leadHex;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(tipLen * 0.32, -halfW * 0.32);
  ctx.lineTo(tipLen * 0.32, halfW * 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = barrelHex;
  ctx.fillRect(tipLen, -halfW, len - tipLen, halfW * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.24)';
  ctx.fillRect(tipLen, -halfW, len - tipLen, halfW * 0.6);
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.fillRect(tipLen, halfW * 0.4, len - tipLen, halfW * 0.6);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(len, -halfW * 1.03, ferruleLen, halfW * 2.06);
  ctx.fillStyle = '#e58c8a';
  ctx.beginPath();
  ctx.roundRect(len + ferruleLen, -halfW * 0.94, eraserLen, halfW * 1.88, [0, halfW * 0.45, halfW * 0.45, 0]);
  ctx.fill();
  ctx.restore();
}

interface PlanTiming {
  /** Cumulative weighted path cost (stroke length + travel lift) [length = strokes + 1] */
  cumCost: Float64Array;
  /** Gap distance from previous stroke end to stroke[i] start */
  gapDist: Float32Array;
  /** Fraction [0..0.45] of stroke[i]'s time budget spent traveling in a lifted arc */
  travelRatio: Float32Array;
}

function buildPlanTiming(curPlan: SketchPlan): PlanTiming {
  const n = curPlan.strokes.length;
  const cumCost = new Float64Array(n + 1);
  const gapDist = new Float32Array(n);
  const travelRatio = new Float32Array(n);
  let prevX = curPlan.focalX;
  let prevY = curPlan.focalY;
  for (let i = 0; i < n; i++) {
    const pts = curPlan.strokes[i].pts;
    let sLen = 0;
    for (let k = 2; k < pts.length; k += 2) {
      sLen += Math.hypot(pts[k] - pts[k - 2], pts[k + 1] - pts[k - 1]);
    }
    const drawCost = Math.max(0.004, sLen);
    const sx = pts[0];
    const sy = pts[1];
    const isStageStart =
      i === 0 || i === curPlan.stage1End || i === curPlan.stage2End || i === curPlan.stage3End;
    const isColorSwap =
      i > 0 && !isStageStart && curPlan.strokes[i].paletteIdx !== curPlan.strokes[i - 1].paletteIdx;
    const gap = isStageStart ? 0 : Math.hypot(sx - prevX, sy - prevY);
    gapDist[i] = isColorSwap ? Math.max(gap, 0.14) : gap;
    const travelCost = gap > 0.015 ? gap * 0.35 : isColorSwap ? 0.055 : 0;
    const totalCost = drawCost + travelCost;
    travelRatio[i] = travelCost > 0 ? Math.min(0.45, travelCost / totalCost) : 0;
    cumCost[i + 1] = cumCost[i] + totalCost;
    prevX = pts[pts.length - 2];
    prevY = pts[pts.length - 1];
  }
  return { cumCost, gapDist, travelRatio };
}

function stampVisitedMaskStroke(
  ctx: CanvasRenderingContext2D,
  s: SketchStroke,
  maskW: number,
  maskH: number,
  brushR: number,
  maxFrac = 1,
): void {
  if (s.kind === 5 || maxFrac <= 0.002) return;
  const pts = maxFrac < 0.9999 ? sliceStrokePtsByFrac(s.pts, maxFrac).subPts : s.pts;
  const count = pts.length / 2;
  if (count < 1) return;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0] * maskW, pts[1] * maskH);
  if (count === 1) {
    ctx.lineTo(pts[0] * maskW + 0.01, pts[1] * maskH);
  } else {
    for (let i = 1; i < count; i++) {
      ctx.lineTo(pts[i * 2] * maskW, pts[i * 2 + 1] * maskH);
    }
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.34)';
  ctx.lineWidth = brushR * 2.4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.78)';
  ctx.lineWidth = brushR * 1.3;
  ctx.stroke();
}

function createPencilSketchRenderer(): LabRendererHandle {
  let plan: SketchPlan | null = null;
  let planTiming: PlanTiming | null = null;
  let lastAudioBucket = -1;
  let activePenContactGain = 1.0;
  let scene3d: SketchScene3DController | null = null;

  // Offscreen high-res drawing texture fed to both 3D sheet mesh AND flat 2D mode
  const paperCanvas = document.createElement('canvas');
  const strokeCanvas = document.createElement('canvas');
  const compositeSheetCanvas = document.createElement('canvas');
  const visitedMaskCanvas = document.createElement('canvas');
  const maskedToneCanvas = document.createElement('canvas');
  let paperAssets: PaperAssets | null = null;
  let toneCanvas: HTMLCanvasElement | null = null;

  let cachedPlanRef: SketchPlan | null = null;
  let cachedSheetW = 0;
  let cachedSheetH = 0;
  let cachedMedium: PencilMedium = 'graphite_cream';
  let cachedGrain = 40;
  let cachedHighlights = true;
  let cachedBgKey = 'auto';
  let cachedEnv = 'sketchbook_spiral';
  let cachedCount = -1;
  let lastToneAlpha = -1;
  let lastPartialIdx = -1;
  let lastDrawFrac = -1;

  // Smooth damped pencil tip & velocity state
  let smoothTipX = 0.5;
  let smoothTipY = 0.5;
  let smoothLift = 0;
  let smoothVelX = 0;
  let smoothVelY = 0;
  let tipInitialized = false;
  let lastTimeSec = -1;

  const ensureScene3D = () => {
    if (!scene3d) scene3d = new SketchScene3DController();
    return scene3d;
  };

  const evaluateProgress = (rawP: number, curPlan: SketchPlan, timing: PlanTiming) => {
    const s1 = curPlan.stage1End;
    const s2 = curPlan.stage2End;
    const s3 = curPlan.stage3End;
    const total = curPlan.strokes.length;

    let lo = 0;
    let hi = s1;
    let u = 0;
    let toneProgress = 0;
    let stageCode: 1 | 2 | 3 | 4 = 1;

    if (rawP < 0.22) {
      u = Math.max(0, rawP / 0.22);
      lo = 0;
      hi = s1;
      toneProgress = 0;
      stageCode = 1;
    } else if (rawP < 0.48) {
      u = (rawP - 0.22) / 0.26;
      lo = s1;
      hi = s2;
      toneProgress = u * 0.14;
      stageCode = 2;
    } else if (rawP < 0.84) {
      u = (rawP - 0.48) / 0.36;
      lo = s2;
      hi = s3;
      toneProgress = 0.14 + u * 0.36;
      stageCode = 3;
    } else {
      const rawU = Math.min(1, (rawP - 0.84) / 0.16);
      const eased = rawU * rawU * (3 - 2 * rawU);
      u = eased;
      lo = s3;
      hi = total;
      toneProgress = 0.50 + eased * 0.50;
      stageCode = 4;
    }

    if (hi <= lo || total === 0) {
      return {
        fullCount: Math.max(0, Math.min(total, hi)),
        strokeFrac: 0,
        toneProgress: Math.max(0, Math.min(1, toneProgress)),
        stageCode,
      };
    }

    if (u >= 0.9999) {
      return {
        fullCount: hi,
        strokeFrac: 0,
        toneProgress: Math.max(0, Math.min(1, toneProgress)),
        stageCode,
      };
    }

    const cLo = timing.cumCost[lo];
    const cHi = timing.cumCost[hi];
    const targetCost = cLo + u * (cHi - cLo);

    // Binary search for largest index in [lo, hi-1] with cumCost[idx] <= targetCost
    let a = lo;
    let b = hi - 1;
    while (a < b) {
      const mid = (a + b + 1) >> 1;
      if (timing.cumCost[mid] <= targetCost) a = mid;
      else b = mid - 1;
    }
    const denom = Math.max(1e-6, timing.cumCost[a + 1] - timing.cumCost[a]);
    const strokeFrac = Math.max(0, Math.min(1, (targetCost - timing.cumCost[a]) / denom));

    return {
      fullCount: a,
      strokeFrac,
      toneProgress: Math.max(0, Math.min(1, toneProgress)),
      stageCode,
    };
  };

  return {
    getBaseDurationSec: (params, holdSec) => {
      const active = Math.max(12, Math.min(180, Number(params.activeDuration ?? 45)));
      return active + holdSec;
    },
    getSummaryMeta: (params) => {
      const n = plan?.strokes.length ?? 0;
      const techMap: Record<string, string> = {
        sketch_natural: 'Lápiz natural',
        crosshatch: 'Achurado',
        flow_contour: 'Flujo',
        scribble: 'Gestual',
        stipple: 'Punteado',
      };
      const t = techMap[String(params.technique ?? 'sketch_natural')] ?? 'Lápiz natural';
      return n > 0 ? `${t} · ${n.toLocaleString('en-US')} trazos` : t;
    },
    getPhaseLabel: (prog, isReveal) => {
      if (isReveal) return `Dibujo completado · ${plan?.strokes.length.toLocaleString('en-US') ?? 0} trazos`;
      if (prog < 0.22) return `Trazo guía HB · ${Math.round(prog * 100)}%`;
      if (prog < 0.48) return `Sombreado 2B · ${Math.round(prog * 100)}%`;
      if (prog < 0.84) return `Capas 4B/6B · ${Math.round(prog * 100)}%`;
      return `Difuminado y luces · ${Math.round(prog * 100)}%`;
    },
    prepare: async (ctx, params) => {
      plan = solvePencilSketch({
        sourceCanvas: ctx.processed.preparedCanvas,
        technique: (params.technique as PencilTechnique) || 'sketch_natural',
        detailLevel: Number(params.detailLevel ?? 1.15),
        hatchDensity: Number(params.hatchDensity ?? 1.12),
        contrast: Number(params.contrast ?? 1.24),
        maxSide: 420,
      });
      planTiming = buildPlanTiming(plan);
      cachedPlanRef = null;
      cachedCount = -1;
      lastToneAlpha = -1;
      lastPartialIdx = -1;
      lastDrawFrac = -1;
      lastAudioBucket = -1;
      activePenContactGain = 1.0;
      tipInitialized = false;
      lastTimeSec = -1;
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, params, isPreview }) => {
      const w = canvas.width;
      const h = canvas.height;
      if (!plan || !planTiming) {
        return { eyebrowText: 'PENCILSKETCH 3D', headlineText: 'READY' };
      }

      const medium = ((params.medium as PencilMedium) || 'graphite_white') as PencilMedium;
      const basePal = MEDIUM_PALETTES[medium] ?? MEDIUM_PALETTES.graphite_white;
      const env = ((params.environment as SketchEnvironment3D) || 'sketchbook_spiral') as SketchEnvironment3D;
      const deskSurface = ((params.deskSurface as SketchDeskSurface) || 'oak_wood') as SketchDeskSurface;
      const cameraMode = ((params.cameraMode as SketchCameraMode) || 'artist_macro') as SketchCameraMode;
      const cameraZoom = Math.max(0.6, Math.min(1.8, Number(params.cameraZoom ?? 1.0)));
      const showProps = Boolean(params.showProps ?? true);
      const grainPct = Math.max(0, Math.min(100, Number(params.paperGrain ?? 40)));
      const blendPct = Math.max(0, Math.min(100, Number(params.blendStrength ?? 26)));
      const showPencil = Boolean(params.showPencil ?? true);
      const showHighlights = Boolean(params.showHighlights ?? true);
      const bgKey = config.sceneBgColor || 'auto';
      const hasCustomBg = bgKey !== 'auto';

      const isFlat = env === 'flat_sheet';
      const paperHex = isFlat && hasCustomBg ? bgKey : basePal.paperHex;
      const effectiveDarkPaper = isFlat && hasCustomBg ? !isLightHex(paperHex) : basePal.isDarkPaper;
      const leadOverride: [number, number, number] | undefined =
        isFlat && hasCustomBg && effectiveDarkPaper !== basePal.isDarkPaper
          ? effectiveDarkPaper
            ? [226, 232, 240]
            : [26, 28, 32]
          : undefined;
      const deepOverride: [number, number, number] | undefined =
        leadOverride ? (effectiveDarkPaper ? [252, 252, 255] : [12, 13, 16]) : undefined;
      const effectivePal: MediumPalette =
        effectiveDarkPaper === basePal.isDarkPaper
          ? basePal
          : { ...basePal, isDarkPaper: effectiveDarkPaper, paperHex };

      const aspect = plan.gridW / Math.max(1, plan.gridH);
      const maxTex = isFlat ? Math.max(w, h) : Math.max(w, h) >= 2160 ? 2048 : 1408;
      let texW = maxTex;
      let texH = Math.round(texW / aspect);
      if (texH > maxTex) {
        texH = maxTex;
        texW = Math.round(texH * aspect);
      }

      const activeDur = Math.max(0.4, durationSec - holdSec);
      const rawP = isPreview ? 1 : Math.max(0, Math.min(1, timeSec / activeDur));
      const { fullCount, strokeFrac, toneProgress, stageCode } = evaluateProgress(rawP, plan, planTiming);
      const targetCount = fullCount;

      // Split strokeFrac into lifted gap travel arc [0..tRatio] and continuous paper draw [tRatio..1]
      const hasActiveStroke = !isPreview && rawP < 0.999 && fullCount < plan.strokes.length;
      const tRatio = hasActiveStroke ? planTiming.travelRatio[fullCount] : 0;
      const isTraveling = hasActiveStroke && tRatio > 0 && strokeFrac < tRatio;
      const travelU = isTraveling ? strokeFrac / tRatio : 1;
      const drawFrac = hasActiveStroke
        ? isTraveling
          ? 0
          : tRatio < 0.999
            ? (strokeFrac - tRatio) / (1 - tRatio)
            : strokeFrac
        : 0;

      const rebuildAll =
        cachedPlanRef !== plan ||
        cachedSheetW !== texW ||
        cachedSheetH !== texH ||
        cachedMedium !== medium ||
        cachedGrain !== grainPct ||
        cachedHighlights !== showHighlights ||
        cachedBgKey !== bgKey ||
        cachedEnv !== env;

      let drawingDirty = false;
      if (rebuildAll || targetCount < cachedCount || cachedCount < 0) {
        if (paperAssets?.canvas) {
          paperAssets.canvas.width = 0;
          paperAssets.canvas.height = 0;
        }
        paperAssets = buildPaperAssets(texW, texH, paperHex, grainPct);
        paperCanvas.width = texW;
        paperCanvas.height = texH;
        const pCtx = paperCanvas.getContext('2d')!;
        pCtx.drawImage(paperAssets.canvas, 0, 0, texW, texH);

        // Very gentle warm inner margin tone only near edges (keeps paper white & clean!)
        const sv = pCtx.createRadialGradient(
          texW * 0.5,
          texH * 0.5,
          Math.min(texW, texH) * 0.34,
          texW * 0.5,
          texH * 0.5,
          Math.max(texW, texH) * 0.74,
        );
        sv.addColorStop(0, 'rgba(0,0,0,0)');
        sv.addColorStop(1, effectivePal.isDarkPaper ? 'rgba(0,0,0,0.22)' : 'rgba(65,50,32,0.06)');
        pCtx.fillStyle = sv;
        pCtx.fillRect(0, 0, texW, texH);

        if (toneCanvas) {
          toneCanvas.width = 0;
          toneCanvas.height = 0;
        }
        toneCanvas = buildToothToneCanvas(plan, effectivePal, paperAssets, grainPct, leadOverride);

        strokeCanvas.width = texW;
        strokeCanvas.height = texH;
        strokeCanvas.getContext('2d')!.clearRect(0, 0, texW, texH);

        const maskW = Math.max(64, Math.min(256, Math.round(texW / 4)));
        const maskH = Math.max(64, Math.min(256, Math.round(texH / 4)));
        visitedMaskCanvas.width = maskW;
        visitedMaskCanvas.height = maskH;
        visitedMaskCanvas.getContext('2d')!.clearRect(0, 0, maskW, maskH);
        maskedToneCanvas.width = maskW;
        maskedToneCanvas.height = maskH;
        maskedToneCanvas.getContext('2d')!.clearRect(0, 0, maskW, maskH);

        compositeSheetCanvas.width = texW;
        compositeSheetCanvas.height = texH;

        cachedPlanRef = plan;
        cachedSheetW = texW;
        cachedSheetH = texH;
        cachedMedium = medium;
        cachedGrain = grainPct;
        cachedHighlights = showHighlights;
        cachedBgKey = bgKey;
        cachedEnv = env;
        cachedCount = 0;
        lastToneAlpha = -1;
        lastPartialIdx = -1;
        lastDrawFrac = -1;
        tipInitialized = false;
        drawingDirty = true;
      }

      // Incremental stroke render: O(delta completed strokes) into strokeCanvas & visitedMaskCanvas!
      const sCtx = strokeCanvas.getContext('2d')!;
      const mCtx = visitedMaskCanvas.getContext('2d')!;
      const maskW = visitedMaskCanvas.width;
      const maskH = visitedMaskCanvas.height;
      const maskBrushR = Math.max(4, Math.min(maskW, maskH) * 0.048);
      const baseLineW = Math.max(1.1, Math.min(texW, texH) / 470);
      if (targetCount > cachedCount) {
        sCtx.save();
        sCtx.lineCap = 'round';
        sCtx.lineJoin = 'round';
        for (let i = cachedCount; i < targetCount; i++) {
          const st = plan.strokes[i];
          paintStrokeOnCtx(
            sCtx,
            st,
            texW,
            texH,
            baseLineW,
            effectivePal,
            showHighlights,
            leadOverride,
            deepOverride,
            1,
          );
          stampVisitedMaskStroke(mCtx, st, maskW, maskH, maskBrushR, 1);
        }
        sCtx.restore();
        cachedCount = targetCount;
        drawingDirty = true;
      }

      const toneAlpha = Math.max(
        0,
        Math.min(1, (blendPct / 100) * toneProgress * (effectivePal.isDarkPaper ? 0.90 : 0.86)),
      );
      if (Math.abs(toneAlpha - lastToneAlpha) > 0.004) {
        drawingDirty = true;
        lastToneAlpha = toneAlpha;
      }

      const partialIdx = hasActiveStroke && drawFrac > 0.002 ? fullCount : -1;
      const partialChanged =
        partialIdx !== lastPartialIdx || (partialIdx >= 0 && Math.abs(drawFrac - lastDrawFrac) > 0.002);
      if (partialChanged) {
        drawingDirty = true;
        lastPartialIdx = partialIdx;
        lastDrawFrac = partialIdx >= 0 ? drawFrac : -1;
      }

      if (drawingDirty) {
        const cCtx = compositeSheetCanvas.getContext('2d')!;
        cCtx.clearRect(0, 0, texW, texH);
        cCtx.drawImage(paperCanvas, 0, 0);

        if (toneCanvas && toneAlpha > 0.004) {
          cCtx.save();
          cCtx.globalAlpha = toneAlpha;
          cCtx.globalCompositeOperation = effectivePal.isDarkPaper ? 'screen' : 'multiply';
          if (isPreview || rawP >= 0.999) {
            cCtx.drawImage(toneCanvas, 0, 0, texW, texH);
          } else {
            // Strictly reveal tonal wash only where the pencil has actually passed during Stages 2-3;
            // blend smoothly to full-sheet paper tooth only during Stage 4 (blending stump pass).
            const stumpU = rawP >= 0.84 ? Math.min(1, (rawP - 0.84) / 0.15) : 0;
            const stumpBlend = stumpU * stumpU * (3 - 2 * stumpU);
            const mtCtx = maskedToneCanvas.getContext('2d')!;
            mtCtx.globalCompositeOperation = 'source-over';
            mtCtx.clearRect(0, 0, maskW, maskH);
            mtCtx.drawImage(visitedMaskCanvas, 0, 0);
            if (partialIdx >= 0 && partialIdx < plan.strokes.length) {
              stampVisitedMaskStroke(mtCtx, plan.strokes[partialIdx], maskW, maskH, maskBrushR, drawFrac);
            }
            if (stumpBlend > 0.004) {
              mtCtx.fillStyle = `rgba(255,255,255,${stumpBlend.toFixed(3)})`;
              mtCtx.fillRect(0, 0, maskW, maskH);
            }
            mtCtx.globalCompositeOperation = 'source-in';
            mtCtx.drawImage(toneCanvas, 0, 0, maskW, maskH);
            mtCtx.globalCompositeOperation = 'source-over';
            cCtx.drawImage(maskedToneCanvas, 0, 0, texW, texH);
          }
          cCtx.restore();
        }

        cCtx.drawImage(strokeCanvas, 0, 0);

        // Paint active partial stroke onto compositeSheetCanvas cleanly (never baked into strokeCanvas)
        if (partialIdx >= 0 && partialIdx < plan.strokes.length) {
          cCtx.save();
          cCtx.lineCap = 'round';
          cCtx.lineJoin = 'round';
          paintStrokeOnCtx(
            cCtx,
            plan.strokes[partialIdx],
            texW,
            texH,
            baseLineW,
            effectivePal,
            showHighlights,
            leadOverride,
            deepOverride,
            drawFrac,
          );
          cCtx.restore();
        }

        if (grainPct > 0) {
          cCtx.save();
          cCtx.globalAlpha = Math.min(0.14, (grainPct / 100) * 0.12);
          cCtx.globalCompositeOperation = 'overlay';
          cCtx.drawImage(paperCanvas, 0, 0);
          cCtx.restore();
        }
      }

      // Compute exact raw pencil tip, travel arc lift, velocity direction, and active palette swatch
      let rawTipX = plan.focalX;
      let rawTipY = plan.focalY;
      let rawVelX = 0;
      let rawVelY = 0;
      let gapLift = 0;
      let activePaletteIdx = 0;
      let activeBarrelHex = effectivePal.barrelHex;
      let leadRgb: [number, number, number] = leadOverride ?? effectivePal.leadRgb;

      if (hasActiveStroke) {
        const curStroke = plan.strokes[fullCount];
        activePaletteIdx = curStroke.paletteIdx;
        if (effectivePal.usesColor) {
          if (curStroke.kind === 5) {
            activeBarrelHex = '#f5f5f4';
            leadRgb = effectivePal.highlightRgb;
          } else {
            activeBarrelHex = plan.paletteHex[activePaletteIdx] ?? effectivePal.barrelHex;
            if (curStroke.kind === 0 || curStroke.kind === 4 || curStroke.kind === 6) {
              leadRgb = [
                Math.round(curStroke.r * 0.30 + 18),
                Math.round(curStroke.g * 0.30 + 18),
                Math.round(curStroke.b * 0.30 + 22),
              ];
            } else {
              leadRgb = [curStroke.r, curStroke.g, curStroke.b];
            }
          }
        } else if (curStroke.kind === 5) {
          leadRgb = effectivePal.highlightRgb;
        }

        if (isTraveling && fullCount > 0) {
          const prevStroke = plan.strokes[fullCount - 1];
          const px0 = prevStroke.pts[prevStroke.pts.length - 2];
          const py0 = prevStroke.pts[prevStroke.pts.length - 1];
          const sx = curStroke.pts[0];
          const sy = curStroke.pts[1];
          const uEase = travelU * travelU * (3 - 2 * travelU);
          rawTipX = px0 + (sx - px0) * uEase;
          rawTipY = py0 + (sy - py0) * uEase;
          const dLen = Math.hypot(sx - px0, sy - py0) || 1;
          rawVelX = ((sx - px0) / dLen) * 0.7;
          rawVelY = ((sy - py0) / dLen) * 0.7;
          const gap = planTiming.gapDist[fullCount];
          gapLift = Math.sin(travelU * Math.PI) * Math.min(1, gap * 3.5);
        } else {
          const sampled = sliceStrokePtsByFrac(curStroke.pts, drawFrac);
          rawTipX = sampled.tipX;
          rawTipY = sampled.tipY;
          rawVelX = sampled.dirX;
          rawVelY = sampled.dirY;
        }
      } else if (fullCount > 0) {
        const lastIdx = Math.min(plan.strokes.length - 1, fullCount - 1);
        const lastStroke = plan.strokes[lastIdx];
        const pts = lastStroke.pts;
        rawTipX = pts[pts.length - 2];
        rawTipY = pts[pts.length - 1];
        activePaletteIdx = lastStroke.paletteIdx;
        if (effectivePal.usesColor && lastStroke.kind !== 5) {
          activeBarrelHex = plan.paletteHex[activePaletteIdx] ?? effectivePal.barrelHex;
        }
        if (lastStroke.kind === 5) leadRgb = effectivePal.highlightRgb;
      }

      const endLift = rawP > 0.94 ? (rawP - 0.94) / 0.056 : 0;
      const rawLift = Math.min(1, Math.max(gapLift, endLift));

      // Keep tip position & lift locked 1:1 to exact drawn ink vertex (zero trailing lag ahead of the tip!).
      // Only damp barrel velocity/tilt inertia so hand motion stays silky and organic.
      smoothTipX = rawTipX;
      smoothTipY = rawTipY;
      smoothLift = rawLift;

      const isSeek =
        !tipInitialized ||
        lastTimeSec < 0 ||
        timeSec < lastTimeSec ||
        Math.abs(timeSec - lastTimeSec) > 0.35;
      if (isSeek) {
        smoothVelX = rawVelX;
        smoothVelY = rawVelY;
        tipInitialized = true;
      } else {
        const dt = Math.max(0.001, Math.min(0.1, timeSec - lastTimeSec));
        const kVel = 1 - Math.exp(-dt * 12);
        smoothVelX += (rawVelX - smoothVelX) * kVel;
        smoothVelY += (rawVelY - smoothVelY) * kVel;
      }
      lastTimeSec = timeSec;

      // Attenuate live graphite audio during lifted pen-up leaps
      activePenContactGain =
        smoothLift > 0.45
          ? 0.18
          : smoothLift > 0.15
            ? 1.0 - ((smoothLift - 0.15) / 0.30) * 0.82
            : 1.0;

      const speedNorm = hasActiveStroke ? Math.min(1, Math.hypot(smoothVelX, smoothVelY)) : 0;
      const leadHex = `#${leadRgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;

      if (isFlat) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = paperHex;
          ctx.fillRect(0, 0, w, h);
          const sAspect = compositeSheetCanvas.width / Math.max(1, compositeSheetCanvas.height);
          const cAspect = w / Math.max(1, h);
          let dw = w;
          let dh = h;
          if (sAspect > cAspect) {
            dh = w / sAspect;
          } else {
            dw = h * sAspect;
          }
          const ox = (w - dw) * 0.5;
          const oy = (h - dh) * 0.5;
          ctx.drawImage(compositeSheetCanvas, ox, oy, dw, dh);
          if (showPencil && !isPreview && rawP < 0.996 && (fullCount > 0 || hasActiveStroke)) {
            const penDown = Math.max(0, 1 - smoothLift * 1.45);
            const wobble =
              (Math.sin(timeSec * 14.5) * 0.016 + Math.cos(timeSec * 6.3) * 0.010) *
              penDown *
              speedNorm;
            drawFlatPencilCursor(
              ctx,
              ox + smoothTipX * dw,
              oy + smoothTipY * dh,
              Math.min(dw, dh),
              activeBarrelHex,
              leadHex,
              smoothLift,
              wobble,
            );
          }
        }
      } else {
        const s3d = ensureScene3D();
        s3d.render({
          targetCanvas: canvas,
          drawingCanvas: compositeSheetCanvas,
          drawingDirty,
          env,
          deskSurface,
          cameraMode,
          cameraZoom,
          bgOverrideHex: bgKey,
          paperHex,
          isDarkPaper: effectivePal.isDarkPaper,
          aspect,
          showProps,
          showPencil,
          hasStrokes: fullCount > 0 || hasActiveStroke,
          usesColor: effectivePal.usesColor,
          paletteHexes: effectivePal.usesColor ? plan.paletteHex : [],
          activePaletteIdx: effectivePal.usesColor ? activePaletteIdx : -1,
          pencilBarrelHex: activeBarrelHex,
          pencilLeadHex: leadHex,
          tipNormX: smoothTipX,
          tipNormY: smoothTipY,
          pencilLift: smoothLift,
          velX: smoothVelX,
          velY: smoothVelY,
          speedNorm,
          rawP,
          timeSec,
          isPreview,
        });
      }

      const displayCount = fullCount + (partialIdx >= 0 ? 1 : 0);
      const isReveal = rawP >= 0.999;
      const stageHeadline = isReveal
        ? 'SKETCH COMPLETE'
        : stageCode === 1
          ? 'HB GUIDE LINES'
          : stageCode === 2
            ? '2B BASE SHADING'
            : stageCode === 3
              ? '4B · 6B LAYERS'
              : 'BLEND & HIGHLIGHTS';

      return {
        eyebrowText: `${displayCount.toLocaleString('en-US')} STROKES · ${Math.round(rawP * 100)}%`,
        headlineText: stageHeadline,
        highlightHeadline: isReveal,
        milestonePop: isReveal ? Math.max(0, 1 - (timeSec - activeDur) * 2.8) : 0,
      };
    },
    onLiveAudioTick: ({ prevTime, curTime, durationSec, holdSec, soundVol }) => {
      if (!plan || soundVol <= 1) return;
      if (curTime < prevTime) lastAudioBucket = -1;
      const activeDur = Math.max(0.4, durationSec - holdSec);
      const rawP = curTime / activeDur;
      if (rawP >= 0.995) return;
      const bucket = Math.floor(curTime * 11.5);
      if (bucket !== lastAudioBucket) {
        if (playGraphiteScratch(rawP, soundVol * activePenContactGain)) {
          lastAudioBucket = bucket;
        }
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 261.63),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol }) =>
      renderOfflineGraphiteAudio({ durationSec, holdSec, soundVol }),
    dispose: () => {
      scene3d?.dispose();
      scene3d = null;
      plan = null;
      planTiming = null;
      cachedPlanRef = null;
      activePenContactGain = 1.0;
      tipInitialized = false;
      lastTimeSec = -1;
      if (paperAssets?.canvas) {
        paperAssets.canvas.width = 0;
        paperAssets.canvas.height = 0;
      }
      paperAssets = null;
      if (toneCanvas) {
        toneCanvas.width = 0;
        toneCanvas.height = 0;
      }
      toneCanvas = null;
      paperCanvas.width = 0;
      paperCanvas.height = 0;
      strokeCanvas.width = 0;
      strokeCanvas.height = 0;
      compositeSheetCanvas.width = 0;
      compositeSheetCanvas.height = 0;
      visitedMaskCanvas.width = 0;
      visitedMaskCanvas.height = 0;
      maskedToneCanvas.width = 0;
      maskedToneCanvas.height = 0;
    },
  };
}

const is3DEnv = (p: Record<string, unknown>) => String(p.environment ?? 'sketchbook_spiral') !== 'flat_sheet';

export const PENCIL_SKETCH_LAB: LabDefinition = {
  id: 'pencilsketch',
  studyId: 'pencilsketch',
  displayName: 'PencilSketch 3D',
  shortName: 'PencilSketch',
  badge: 'Cuaderno 3D · Grafito',
  accent: '#94a3b8',
  emptyTitle: 'Espacio de trabajo PencilSketch 3D',
  emptyDescription:
    'Dibujo natural a lápiz sobre un cuaderno espiral, hoja gigante o diario abierto en 3D con lápiz real, sombras suaves, papel prensado y audio ASMR.',
  generateLabel: 'Dibujar a lápiz 3D',
  compareRightTitle: 'FINAL SKETCH',
  exportPrefix: 'pencilsketch3d',
  subjectNoun: 'dibujo',
  defaultTopText: 'CAN YOU GUESS\nTHE SKETCH?',
  defaultWatermark: '@pencilsketch.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#f8f8f6',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: 'auto',
  defaultHoldSec: 3.5,
  defaultSoundVol: 70,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 460,
  rebuildKeys: ['technique', 'detailLevel', 'hatchDensity', 'contrast'],
  defaultParams: {
    environment: 'sketchbook_spiral',
    deskSurface: 'oak_wood',
    cameraMode: 'artist_macro',
    cameraZoom: 1.0,
    showProps: true,
    medium: 'graphite_white',
    technique: 'sketch_natural',
    activeDuration: 45,
    detailLevel: 1.15,
    hatchDensity: 1.10,
    contrast: 1.25,
    blendStrength: 26,
    paperGrain: 40,
    showPencil: true,
    showHighlights: true,
  },
  controls: [
    {
      kind: 'select',
      key: 'environment',
      label: 'Entorno 3D',
      options: [
        { value: 'sketchbook_spiral', label: 'Cuaderno espiral 3D' },
        { value: 'giant_poster', label: 'Hoja gigante / restirador 3D' },
        { value: 'open_journal', label: 'Cuaderno abierto (doble página)' },
        { value: 'clipboard_wood', label: 'Tabla de dibujo con pinza' },
        { value: 'flat_sheet', label: 'Hoja plana 2D (pantalla completa)' },
      ],
    },
    {
      kind: 'select',
      key: 'deskSurface',
      label: 'Superficie del escritorio',
      visibleWhen: is3DEnv,
      options: [
        { value: 'oak_wood', label: 'Madera de roble' },
        { value: 'dark_walnut', label: 'Nogal oscuro' },
        { value: 'studio_slate', label: 'Pizarra mate' },
        { value: 'white_marble', label: 'Mármol blanco' },
      ],
    },
    {
      kind: 'select',
      key: 'cameraMode',
      label: 'Cámara 3D',
      visibleWhen: is3DEnv,
      options: [
        { value: 'artist_macro', label: 'Acercamiento + hero final' },
        { value: 'overhead_desk', label: 'Cenital de estudio' },
        { value: 'hero_angle', label: 'Perspectiva 3/4' },
        { value: 'orbit_reveal', label: 'Órbita suave 3D' },
      ],
    },
    {
      kind: 'slider',
      key: 'cameraZoom',
      label: 'Zoom de cámara 3D',
      min: 0.65,
      max: 1.65,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
      visibleWhen: is3DEnv,
    },
    {
      kind: 'select',
      key: 'medium',
      label: 'Papel y técnica',
      options: [
        { value: 'graphite_white', label: 'Grafito limpio sobre blanco' },
        { value: 'graphite_cream', label: 'Grafito sobre papel crema' },
        { value: 'charcoal_kraft', label: 'Carboncillo y tiza (Kraft)' },
        { value: 'sanguine', label: 'Sanguina renacentista' },
        { value: 'blueprint_white', label: 'Tiza blanca sobre plano azul' },
        { value: 'night_chalk', label: 'Tiza blanca sobre negro' },
        { value: 'color_pencil', label: 'Lápiz de color y grafito' },
      ],
    },
    {
      kind: 'select',
      key: 'technique',
      label: 'Estilo de trazo',
      options: [
        { value: 'sketch_natural', label: 'Lápiz natural (estilo cuaderno)' },
        { value: 'crosshatch', label: 'Achurado cruzado realista' },
        { value: 'flow_contour', label: 'Flujo de contorno (grabado)' },
        { value: 'scribble', label: 'Boceto gestual (loops)' },
        { value: 'stipple', label: 'Punteado fino (puntillismo)' },
      ],
    },
    {
      kind: 'slider',
      key: 'activeDuration',
      label: 'Duración del dibujo',
      min: 12,
      max: 180,
      step: 1,
      format: (v) => `${Math.round(v)} s`,
    },
    {
      kind: 'slider',
      key: 'detailLevel',
      label: 'Detalle de contorno',
      min: 0.5,
      max: 1.6,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'hatchDensity',
      label: 'Densidad de sombreado',
      min: 0.6,
      max: 1.6,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'contrast',
      label: 'Contraste tonal',
      min: 0.75,
      max: 1.85,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'blendStrength',
      label: 'Difuminado (tortillón)',
      min: 0,
      max: 100,
      step: 2,
      format: (v) => `${Math.round(v)}%`,
    },
    {
      kind: 'slider',
      key: 'paperGrain',
      label: 'Grano del papel',
      min: 0,
      max: 100,
      step: 5,
      format: (v) => `${Math.round(v)}%`,
    },
    {
      kind: 'toggle',
      key: 'showPencil',
      label: 'Mostrar lápiz 3D animado',
    },
    {
      kind: 'toggle',
      key: 'showProps',
      label: 'Accesorios de escritorio (lápices / goma)',
      visibleWhen: is3DEnv,
    },
    {
      kind: 'toggle',
      key: 'showHighlights',
      label: 'Luces con goma / tiza blanca',
    },
  ],
  createRenderer: createPencilSketchRenderer,
};
