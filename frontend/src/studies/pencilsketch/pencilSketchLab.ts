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

let cachedNoiseBuf: AudioBuffer | null = null;
let cachedNoiseSr = 0;

function getNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (cachedNoiseBuf && cachedNoiseSr === ctx.sampleRate && ctx instanceof AudioContext) {
    return cachedNoiseBuf;
  }
  const len = Math.floor(ctx.sampleRate * 1.2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  // Gently pink-tilted noise sounds far closer to dry graphite than harsh white static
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

function playGraphiteScratch(opts: {
  freqHz: number;
  q: number;
  durSec: number;
  gain: number;
}): void {
  const ctx = getLiveAudioContext();
  if (!ctx || opts.gain < 0.001) return;
  const now = ctx.currentTime;
  const buf = getNoiseBuffer(ctx);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const offset = Math.random() * Math.max(0.05, buf.duration - opts.durSec - 0.05);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(opts.freqHz, now);
  filter.frequency.linearRampToValueAtTime(opts.freqHz * (0.86 + Math.random() * 0.28), now + opts.durSec);
  filter.Q.setValueAtTime(opts.q, now);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(opts.gain, now + opts.durSec * 0.22);
  env.gain.exponentialRampToValueAtTime(0.0001, now + opts.durSec);

  src.connect(filter);
  filter.connect(env);
  env.connect(ctx.destination);
  src.start(now, offset, opts.durSec + 0.01);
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
  const activeDur = Math.max(0.4, total - Math.max(0.4, opts.holdSec));
  const noiseBuf = getNoiseBuffer(ctx);

  let idx = 0;
  for (let t = 0.04; t < activeDur - 0.08; ) {
    const p = t / activeDur;
    const isContour = p < 0.18;
    const isBlend = p >= 0.80;
    const dur = isBlend ? 0.18 : isContour ? 0.075 : 0.095 + ((idx * 13) % 5) * 0.015;
    const freq = isBlend ? 1250 : isContour ? 3250 : p < 0.44 ? 2450 : 1820;
    const q = isBlend ? 1.1 : isContour ? 3.2 : 2.1;

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(freq + ((idx * 193) % 420) - 210, t);
    filt.Q.setValueAtTime(q, t);

    const env = ctx.createGain();
    const peak = vol * (isBlend ? 0.042 : isContour ? 0.055 : 0.062);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + dur * 0.24);
    env.gain.exponentialRampToValueAtTime(0.0001, Math.min(total, t + dur));

    src.connect(filt);
    filt.connect(env);
    env.connect(ctx.destination);
    const off = ((idx * 0.17) % Math.max(0.1, noiseBuf.duration - dur - 0.02));
    src.start(t, off, Math.min(dur + 0.01, Math.max(0.02, total - t)));

    t += isBlend ? 0.14 : isContour ? 0.085 : 0.078 + ((idx * 7) % 4) * 0.018;
    idx++;
  }

  // Gentle completion chime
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
    env.connect(ctx.destination);
    osc.start(start);
    osc.stop(Math.min(total, start + 1.0));
  });

  return ctx.startRendering();
}

/** Smooth hexagonal graphite pencil rendered cleanly over the live drawing point. */
function drawPencilCursor(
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
  // Cast directional shadow onto the cotton sheet
  ctx.save();
  ctx.translate(tipX + halfW * 1.2 + liftOffset * 1.1, tipY + halfW * 1.8 + liftOffset * 1.35);
  ctx.rotate(angle);
  ctx.fillStyle = `rgba(0,0,0,${Math.max(0.08, 0.24 - liftFactor * 0.10).toFixed(3)})`;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(tipLen, -halfW);
  ctx.lineTo(len + ferruleLen + eraserLen, -halfW);
  ctx.lineTo(len + ferruleLen + eraserLen, halfW);
  ctx.lineTo(tipLen, halfW);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Pencil body elevated by liftOffset
  ctx.translate(tipX - liftOffset * 0.25, tipY - liftOffset);
  ctx.rotate(angle);

  // Shaved pale basswood cone
  ctx.fillStyle = '#e5cfa9';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(tipLen, -halfW);
  ctx.lineTo(tipLen, halfW);
  ctx.closePath();
  ctx.fill();
  // Wood cone underside shading
  ctx.fillStyle = 'rgba(110,72,32,0.28)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(tipLen, 0);
  ctx.lineTo(tipLen, halfW);
  ctx.closePath();
  ctx.fill();

  // Sharp graphite / chalk lead point
  ctx.fillStyle = leadHex;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(tipLen * 0.32, -halfW * 0.32);
  ctx.lineTo(tipLen * 0.32, halfW * 0.32);
  ctx.closePath();
  ctx.fill();

  // Hexagonal painted barrel (3 distinct value facets)
  const bodyLen = len - tipLen;
  // Top highlight facet
  ctx.fillStyle = barrelHex;
  ctx.fillRect(tipLen, -halfW, bodyLen, halfW * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.26)';
  ctx.fillRect(tipLen, -halfW, bodyLen, halfW * 0.62);
  // Bottom shadow facet
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  ctx.fillRect(tipLen, halfW * 0.38, bodyLen, halfW * 0.62);

  // Subtle crimped seam between wood and lacquer
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(tipLen - 0.8, -halfW, 1.4, halfW * 2);

  // Brass/silver ferrule collar
  const fStart = len;
  const gradF = ctx.createLinearGradient(0, -halfW, 0, halfW);
  gradF.addColorStop(0, '#f1f5f9');
  gradF.addColorStop(0.32, '#94a3b8');
  gradF.addColorStop(0.7, '#cbd5e1');
  gradF.addColorStop(1, '#475569');
  ctx.fillStyle = gradF;
  ctx.fillRect(fStart, -halfW * 1.03, ferruleLen, halfW * 2.06);

  // Crimped ferrule ribs
  ctx.fillStyle = 'rgba(15,23,42,0.32)';
  ctx.fillRect(fStart + ferruleLen * 0.25, -halfW * 1.03, halfW * 0.16, halfW * 2.06);
  ctx.fillRect(fStart + ferruleLen * 0.72, -halfW * 1.03, halfW * 0.16, halfW * 2.06);

  // Soft coral eraser cap
  const eStart = fStart + ferruleLen;
  ctx.fillStyle = '#e58c8a';
  ctx.beginPath();
  ctx.roundRect(eStart, -halfW * 0.94, eraserLen, halfW * 1.88, [0, halfW * 0.45, halfW * 0.45, 0]);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(eStart, -halfW * 0.94, eraserLen * 0.75, halfW * 0.48);

  ctx.restore();
}

function rgbStr(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha.toFixed(3)})`;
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
    // Graphite contours stay rich dark slate; shading strokes carry sampled colored-pencil pigment
    if (s.kind === 0 || s.kind === 4) {
      const darkRgb: [number, number, number] = [
        Math.round(s.r * 0.35 + 20),
        Math.round(s.g * 0.35 + 20),
        Math.round(s.b * 0.35 + 24),
      ];
      return rgbStr(darkRgb, s.alpha * (s.kind === 4 ? 0.95 : 0.85));
    }
    return rgbStr([s.r, s.g, s.b], Math.min(0.95, s.alpha * 1.65));
  }
  const baseLead = leadOverride ?? pal.leadRgb;
  const baseDeep = deepOverride ?? pal.deepRgb;
  if (s.kind === 3 || s.kind === 4) return rgbStr(baseDeep, s.alpha);
  return rgbStr(baseLead, s.alpha);
}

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
): void {
  if (s.kind === 5 && !showHighlights) return;
  const pts = s.pts;
  const count = pts.length / 2;
  if (count < 2) return;

  ctx.strokeStyle = strokeStyleFor(s, pal, leadOverride, deepOverride);
  ctx.lineWidth = Math.max(0.55, baseLineW * s.weight);
  ctx.beginPath();
  ctx.moveTo(pts[0] * drawW, pts[1] * drawH);
  if (count === 2) {
    ctx.lineTo(pts[2] * drawW, pts[3] * drawH);
  } else {
    for (let i = 1; i < count - 1; i++) {
      const mx = ((pts[i * 2] + pts[(i + 1) * 2]) * 0.5) * drawW;
      const my = ((pts[i * 2 + 1] + pts[(i + 1) * 2 + 1]) * 0.5) * drawH;
      ctx.quadraticCurveTo(pts[i * 2] * drawW, pts[i * 2 + 1] * drawH, mx, my);
    }
    const last = (count - 1) * 2;
    ctx.lineTo(pts[last] * drawW, pts[last + 1] * drawH);
  }
  ctx.stroke();
}

function drawDraftingTape(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, angle: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(232,220,192,0.34)';
  ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-w * 0.5, -h * 0.5, w, h);
  ctx.restore();
}

function createPencilSketchRenderer(): LabRendererHandle {
  let plan: SketchPlan | null = null;
  let lastAudioBucket = -1;

  // Cached offscreen assets to guarantee silky 60fps incremental playback
  const paperCanvas = document.createElement('canvas');
  const strokeCanvas = document.createElement('canvas');
  let paperAssets: PaperAssets | null = null;
  let toneCanvas: HTMLCanvasElement | null = null;

  let cachedPlanRef: SketchPlan | null = null;
  let cachedW = 0;
  let cachedH = 0;
  let cachedSheetW = 0;
  let cachedSheetH = 0;
  let cachedMedium: PencilMedium = 'graphite_cream';
  let cachedGrain = 55;
  let cachedHighlights = true;
  let cachedBgKey = 'auto';
  let cachedSheetMode = 'framed';
  let cachedCount = -1;

  const computeSheetMetrics = (
    w: number,
    h: number,
    curPlan: SketchPlan,
    sheetMode: string,
  ) => {
    const aspect = curPlan.gridW / Math.max(1, curPlan.gridH);
    if (sheetMode === 'full_bleed') {
      return { ox: 0, oy: 0, drawW: w, drawH: h, isFramed: false };
    }
    const maxW = w * 0.84;
    const maxH = h * 0.45;
    let drawW = maxW;
    let drawH = drawW / aspect;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * aspect;
    }
    drawW = Math.round(drawW);
    drawH = Math.round(drawH);
    const ox = Math.round((w - drawW) * 0.5);
    const oy = Math.round(h * 0.46 - drawH * 0.5);
    return { ox, oy, drawW, drawH, isFramed: true };
  };

  /** Maps normalized active progress [0..1] onto stroke count + tonal tortillón alpha. */
  const evaluateProgress = (rawP: number, curPlan: SketchPlan) => {
    const s1 = curPlan.stage1End;
    const s2 = curPlan.stage2End;
    const s3 = curPlan.stage3End;
    const total = curPlan.strokes.length;

    let targetCount = 0;
    let toneProgress = 0;
    let stageCode: 1 | 2 | 3 | 4 = 1;

    if (rawP < 0.20) {
      const u = rawP / 0.20;
      targetCount = Math.round(u * s1);
      toneProgress = 0;
      stageCode = 1;
    } else if (rawP < 0.46) {
      const u = (rawP - 0.20) / 0.26;
      targetCount = s1 + Math.round(u * (s2 - s1));
      toneProgress = u * 0.16;
      stageCode = 2;
    } else if (rawP < 0.82) {
      const u = (rawP - 0.46) / 0.36;
      targetCount = s2 + Math.round(u * (s3 - s2));
      toneProgress = 0.16 + u * 0.34;
      stageCode = 3;
    } else {
      const u = Math.min(1, (rawP - 0.82) / 0.18);
      const eased = u * u * (3 - 2 * u);
      targetCount = s3 + Math.round(eased * (total - s3));
      toneProgress = 0.50 + eased * 0.50;
      stageCode = 4;
    }
    return {
      targetCount: Math.max(0, Math.min(total, targetCount)),
      toneProgress: Math.max(0, Math.min(1, toneProgress)),
      stageCode,
    };
  };

  return {
    getBaseDurationSec: (params, holdSec) => {
      const active = Math.max(10, Math.min(60, Number(params.activeDuration ?? 24)));
      return active + holdSec;
    },
    getSummaryMeta: (params) => {
      const n = plan?.strokes.length ?? 0;
      const techMap: Record<string, string> = {
        crosshatch: 'Achurado',
        flow_contour: 'Flujo',
        scribble: 'Gestual',
        stipple: 'Punteado',
      };
      const t = techMap[String(params.technique ?? 'crosshatch')] ?? 'Achurado';
      return n > 0 ? `${t} · ${n.toLocaleString('en-US')} trazos` : t;
    },
    getPhaseLabel: (prog, isReveal) => {
      if (isReveal) return `Dibujo completado · ${plan?.strokes.length.toLocaleString('en-US') ?? 0} trazos`;
      if (prog < 0.20) return `Trazo guía HB · ${Math.round(prog * 100)}%`;
      if (prog < 0.46) return `Sombreado 2B · ${Math.round(prog * 100)}%`;
      if (prog < 0.82) return `Capas 4B/6B · ${Math.round(prog * 100)}%`;
      return `Difuminado y luces · ${Math.round(prog * 100)}%`;
    },
    prepare: async (ctx, params) => {
      plan = solvePencilSketch({
        sourceCanvas: ctx.processed.preparedCanvas,
        technique: (params.technique as PencilTechnique) || 'crosshatch',
        detailLevel: Number(params.detailLevel ?? 1.15),
        hatchDensity: Number(params.hatchDensity ?? 1.10),
        contrast: Number(params.contrast ?? 1.22),
        maxSide: 420,
      });
      cachedPlanRef = null;
      cachedCount = -1;
      lastAudioBucket = -1;
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, params, isPreview }) => {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      if (!ctx || !plan) {
        return { eyebrowText: 'PENCILSKETCH', headlineText: 'LISTO' };
      }

      const medium = ((params.medium as PencilMedium) || 'graphite_cream') as PencilMedium;
      const basePal = MEDIUM_PALETTES[medium] ?? MEDIUM_PALETTES.graphite_cream;
      const sheetMode = String(params.sheetMode ?? 'framed');
      const grainPct = Math.max(0, Math.min(100, Number(params.paperGrain ?? 55)));
      const blendPct = Math.max(0, Math.min(100, Number(params.blendStrength ?? 48)));
      const showPencil = Boolean(params.showPencil ?? true);
      const showHighlights = Boolean(params.showHighlights ?? true);
      const bgKey = config.sceneBgColor || 'auto';
      const hasCustomBg = bgKey !== 'auto';

      // When full-bleed AND custom bg hex is explicitly picked, tint paper & adapt lead polarity
      const paperHex = !sheetMode || sheetMode === 'framed' ? basePal.paperHex : hasCustomBg ? bgKey : basePal.paperHex;
      const effectiveDarkPaper = !sheetMode || sheetMode === 'framed' ? basePal.isDarkPaper : !isLightHex(paperHex);
      const leadOverride: [number, number, number] | undefined =
        sheetMode === 'full_bleed' && hasCustomBg && effectiveDarkPaper !== basePal.isDarkPaper
          ? effectiveDarkPaper
            ? [226, 232, 240]
            : [30, 32, 36]
          : undefined;
      const deepOverride: [number, number, number] | undefined =
        leadOverride ? (effectiveDarkPaper ? [252, 252, 255] : [12, 13, 16]) : undefined;
      const effectivePal: MediumPalette =
        effectiveDarkPaper === basePal.isDarkPaper
          ? basePal
          : { ...basePal, isDarkPaper: effectiveDarkPaper, paperHex };

      const { ox, oy, drawW, drawH, isFramed } = computeSheetMetrics(w, h, plan, sheetMode);

      const rebuildAll =
        cachedPlanRef !== plan ||
        cachedW !== w ||
        cachedH !== h ||
        cachedSheetW !== drawW ||
        cachedSheetH !== drawH ||
        cachedMedium !== medium ||
        cachedGrain !== grainPct ||
        cachedHighlights !== showHighlights ||
        cachedBgKey !== bgKey ||
        cachedSheetMode !== sheetMode;

      const activeDur = Math.max(0.4, durationSec - holdSec);
      const rawP = isPreview ? 1 : Math.max(0, Math.min(1, timeSec / activeDur));
      const { targetCount, toneProgress, stageCode } = evaluateProgress(rawP, plan);

      if (rebuildAll || targetCount < cachedCount || cachedCount < 0) {
        paperAssets = buildPaperAssets(drawW, drawH, paperHex, grainPct);
        paperCanvas.width = drawW;
        paperCanvas.height = drawH;
        const pCtx = paperCanvas.getContext('2d')!;
        pCtx.drawImage(paperAssets.canvas, 0, 0, drawW, drawH);

        // Subtle inner sheet edge vignette for tactile cotton feel
        const sv = pCtx.createRadialGradient(
          drawW * 0.5,
          drawH * 0.5,
          Math.min(drawW, drawH) * 0.25,
          drawW * 0.5,
          drawH * 0.5,
          Math.max(drawW, drawH) * 0.72,
        );
        sv.addColorStop(0, 'rgba(0,0,0,0)');
        sv.addColorStop(1, effectivePal.isDarkPaper ? 'rgba(0,0,0,0.28)' : 'rgba(62,48,30,0.10)');
        pCtx.fillStyle = sv;
        pCtx.fillRect(0, 0, drawW, drawH);

        toneCanvas = buildToothToneCanvas(plan, effectivePal, paperAssets, grainPct, leadOverride);

        strokeCanvas.width = drawW;
        strokeCanvas.height = drawH;
        const sCtx = strokeCanvas.getContext('2d')!;
        sCtx.clearRect(0, 0, drawW, drawH);

        cachedPlanRef = plan;
        cachedW = w;
        cachedH = h;
        cachedSheetW = drawW;
        cachedSheetH = drawH;
        cachedMedium = medium;
        cachedGrain = grainPct;
        cachedHighlights = showHighlights;
        cachedBgKey = bgKey;
        cachedSheetMode = sheetMode;
        cachedCount = 0;
      }

      // Incremental stroke draw: O(delta strokes) per frame!
      const sCtx = strokeCanvas.getContext('2d')!;
      const baseLineW = Math.max(0.75, Math.min(drawW, drawH) / 680);
      if (targetCount > cachedCount) {
        sCtx.save();
        sCtx.lineCap = 'round';
        sCtx.lineJoin = 'round';
        for (let i = cachedCount; i < targetCount; i++) {
          paintStrokeOnCtx(
            sCtx,
            plan.strokes[i],
            drawW,
            drawH,
            baseLineW,
            effectivePal,
            showHighlights,
            leadOverride,
            deepOverride,
          );
        }
        sCtx.restore();
        cachedCount = targetCount;
      }

      // --- Composite studio desk backdrop ---
      const deskHex = hasCustomBg ? bgKey : effectivePal.deskHex;
      ctx.fillStyle = deskHex;
      ctx.fillRect(0, 0, w, h);

      if (isFramed) {
        // Overhead studio lamp pool & soft vignette
        const lamp = ctx.createRadialGradient(
          w * 0.42,
          h * 0.34,
          Math.min(w, h) * 0.08,
          w * 0.5,
          h * 0.48,
          Math.max(w, h) * 0.78,
        );
        if (hasCustomBg) {
          lamp.addColorStop(0, 'rgba(255,255,255,0.06)');
          lamp.addColorStop(1, 'rgba(0,0,0,0.22)');
        } else {
          lamp.addColorStop(0, 'rgba(255,246,230,0.08)');
          lamp.addColorStop(1, 'rgba(0,0,0,0.52)');
        }
        ctx.fillStyle = lamp;
        ctx.fillRect(0, 0, w, h);

        // Soft cast shadow under cotton sheet
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.58)';
        ctx.shadowBlur = Math.max(20, Math.min(w, h) * 0.045);
        ctx.shadowOffsetX = Math.max(4, Math.min(w, h) * 0.008);
        ctx.shadowOffsetY = Math.max(8, Math.min(w, h) * 0.016);
        ctx.fillStyle = paperHex;
        ctx.fillRect(ox, oy, drawW, drawH);
        ctx.restore();
      }

      // Draw sheet paper substrate
      ctx.drawImage(paperCanvas, ox, oy, drawW, drawH);

      // Clip strokes + tonal blending neatly inside paper boundaries
      ctx.save();
      ctx.beginPath();
      ctx.rect(ox, oy, drawW, drawH);
      ctx.clip();

      // Gradual tooth-aware tortillón tonal shading pass underneath/blended with live strokes
      if (toneCanvas && blendPct > 0 && toneProgress > 0) {
        const effAlpha = (blendPct / 100) * toneProgress * (effectivePal.isDarkPaper ? 0.94 : 0.92);
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, effAlpha));
        ctx.globalCompositeOperation = effectivePal.isDarkPaper ? 'screen' : 'multiply';
        ctx.drawImage(toneCanvas, ox, oy, drawW, drawH);
        ctx.restore();
      }

      // Crisp incremental vector pencil strokes right on top of paper tooth
      ctx.drawImage(strokeCanvas, ox, oy, drawW, drawH);

      // Very subtle overlaid cotton tooth micro-relief so heavy 6B lines feel physically embedded
      if (grainPct > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.16, (grainPct / 100) * 0.14);
        ctx.globalCompositeOperation = 'overlay';
        ctx.drawImage(paperCanvas, ox, oy, drawW, drawH);
        ctx.restore();
      }

      ctx.restore();

      // Crisp archival sheet rim + tiny drafting-tape strips holding corners in framed mode
      if (isFramed) {
        ctx.strokeStyle = effectivePal.isDarkPaper ? 'rgba(255,255,255,0.12)' : 'rgba(60,48,32,0.22)';
        ctx.lineWidth = Math.max(1.2, Math.min(w, h) * 0.0022);
        ctx.strokeRect(ox, oy, drawW, drawH);

        const tapeW = Math.max(28, drawW * 0.088);
        const tapeH = Math.max(10, drawW * 0.025);
        drawDraftingTape(ctx, ox + tapeW * 0.18, oy + tapeH * 0.18, tapeW, tapeH, -0.78);
        drawDraftingTape(ctx, ox + drawW - tapeW * 0.18, oy + tapeH * 0.18, tapeW, tapeH, 0.78);
        drawDraftingTape(ctx, ox + tapeW * 0.18, oy + drawH - tapeH * 0.18, tapeW, tapeH, 0.78);
        drawDraftingTape(ctx, ox + drawW - tapeW * 0.18, oy + drawH - tapeH * 0.18, tapeW, tapeH, -0.78);
      }

      // Live animated wooden pencil cursor tracking current stroke endpoint!
      if (showPencil && !isPreview && rawP < 0.996 && targetCount > 0) {
        const lastIdx = Math.min(plan.strokes.length - 1, targetCount - 1);
        const lastStroke = plan.strokes[lastIdx];
        const pts = lastStroke.pts;
        const tipX = ox + pts[pts.length - 2] * drawW;
        const tipY = oy + pts[pts.length - 1] * drawH;
        const lift = rawP > 0.94 ? (rawP - 0.94) / 0.056 : 0;
        const leadRgb =
          lastStroke.kind === 5
            ? effectivePal.highlightRgb
            : leadOverride ?? effectivePal.leadRgb;
        const leadHex = `rgb(${leadRgb[0]},${leadRgb[1]},${leadRgb[2]})`;
        const wobble = Math.sin(timeSec * 14.5) * 0.032 + Math.cos(timeSec * 6.3) * 0.022;
        drawPencilCursor(ctx, tipX, tipY, Math.min(w, h), effectivePal.barrelHex, leadHex, lift, wobble);
      }

      const isReveal = rawP >= 0.999;
      const stageHeadline = isReveal
        ? 'DIBUJO COMPLETADO'
        : stageCode === 1
          ? 'TRAZO GUÍA HB'
          : stageCode === 2
            ? 'SOMBRA BASE 2B'
            : stageCode === 3
              ? 'CAPAS 4B · 6B'
              : 'DIFUMINADO Y LUCES';

      return {
        eyebrowText: `${targetCount.toLocaleString('en-US')} TRAZOS · ${Math.round(rawP * 100)}%`,
        headlineText: stageHeadline,
        highlightHeadline: isReveal,
        milestonePop: isReveal ? Math.max(0, 1 - (timeSec - activeDur) * 2.8) : 0,
      };
    },
    onLiveAudioTick: ({ curTime, durationSec, holdSec, soundVol }) => {
      if (!plan || soundVol <= 1) return;
      const activeDur = Math.max(0.4, durationSec - holdSec);
      const rawP = curTime / activeDur;
      if (rawP >= 0.995) return;
      const bucket = Math.floor(curTime * 11.5);
      if (bucket !== lastAudioBucket) {
        lastAudioBucket = bucket;
        const isContour = rawP < 0.20;
        const isBlend = rawP >= 0.82;
        playGraphiteScratch({
          freqHz: isBlend ? 1250 : isContour ? 3300 : rawP < 0.46 ? 2450 : 1850,
          q: isBlend ? 1.15 : isContour ? 3.2 : 2.1,
          durSec: isBlend ? 0.14 : isContour ? 0.075 : 0.095,
          gain: (soundVol / 100) * (isBlend ? 0.036 : 0.048),
        });
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 261.63),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol }) =>
      renderOfflineGraphiteAudio({ durationSec, holdSec, soundVol }),
    dispose: () => {
      plan = null;
      cachedPlanRef = null;
      paperAssets = null;
      toneCanvas = null;
      paperCanvas.width = 0;
      paperCanvas.height = 0;
      strokeCanvas.width = 0;
      strokeCanvas.height = 0;
    },
  };
}

export const PENCIL_SKETCH_LAB: LabDefinition = {
  id: 'pencilsketch',
  studyId: 'pencilsketch',
  displayName: 'PencilSketch',
  shortName: 'PencilSketch',
  badge: 'Grafito y Papel',
  accent: '#94a3b8',
  emptyTitle: 'Espacio de trabajo PencilSketch',
  emptyDescription:
    'Reconstruye cualquier foto como un dibujo real a lápiz paso a paso: trazo guía HB, achurado 2B/4B/6B, difuminado con tortillón y luces de tiza blanca sobre papel de algodón.',
  generateLabel: 'Dibujar a lápiz',
  compareRightTitle: 'DIBUJO FINAL',
  exportPrefix: 'pencilsketch',
  subjectNoun: 'dibujo',
  defaultTopText: '¿RECONOCES\nEL DIBUJO?',
  defaultWatermark: '@pencilsketch.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#f3ede0',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: 'auto',
  defaultHoldSec: 3.5,
  defaultSoundVol: 70,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 460,
  rebuildKeys: ['technique', 'detailLevel', 'hatchDensity', 'contrast'],
  previewInstantKeys: ['medium', 'sheetMode', 'activeDuration', 'blendStrength', 'paperGrain', 'showPencil', 'showHighlights'],
  defaultParams: {
    medium: 'graphite_cream',
    technique: 'crosshatch',
    sheetMode: 'framed',
    activeDuration: 24,
    detailLevel: 1.15,
    hatchDensity: 1.10,
    contrast: 1.22,
    blendStrength: 68,
    paperGrain: 55,
    showPencil: true,
    showHighlights: true,
  },
  controls: [
    {
      kind: 'select',
      key: 'medium',
      label: 'Papel y técnica',
      options: [
        { value: 'graphite_cream', label: 'Grafito sobre papel crema' },
        { value: 'graphite_white', label: 'Grafito clásico sobre blanco' },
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
        { value: 'crosshatch', label: 'Achurado cruzado (HB–6B)' },
        { value: 'flow_contour', label: 'Flujo de contorno (grabado)' },
        { value: 'scribble', label: 'Boceto gestual (loops)' },
        { value: 'stipple', label: 'Punteado fino (puntillismo)' },
      ],
    },
    {
      kind: 'select',
      key: 'sheetMode',
      label: 'Encuadre de hoja',
      options: [
        { value: 'framed', label: 'Hoja sobre escritorio' },
        { value: 'full_bleed', label: 'Papel a pantalla completa' },
      ],
    },
    {
      kind: 'slider',
      key: 'activeDuration',
      label: 'Duración del dibujo',
      min: 10,
      max: 60,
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
      label: 'Mostrar lápiz animado',
    },
    {
      kind: 'toggle',
      key: 'showHighlights',
      label: 'Luces con goma / tiza blanca',
    },
  ],
  createRenderer: createPencilSketchRenderer,
};
