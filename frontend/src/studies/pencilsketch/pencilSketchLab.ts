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
 * Balanced dual-band graphite friction across all 4 stages so HB guide lines
 * read clearly from t=0 (~-36 dBFS RMS at vol=70, continuous overlapping grains).
 */
function getGraphiteStageProfile(rawP: number, vol: number): GraphiteStageProfile {
  if (rawP < 0.22) {
    return {
      bodyHz: 2150,
      bodyQ: 1.35,
      bodyGain: vol * 0.34,
      gritHz: 3800,
      gritQ: 1.9,
      gritGain: vol * 0.14,
      durSec: 0.118,
    };
  }
  if (rawP < 0.48) {
    return {
      bodyHz: 1750,
      bodyQ: 1.25,
      bodyGain: vol * 0.36,
      gritHz: 3100,
      gritQ: 1.8,
      gritGain: vol * 0.11,
      durSec: 0.125,
    };
  }
  if (rawP < 0.84) {
    return {
      bodyHz: 1420,
      bodyQ: 1.15,
      bodyGain: vol * 0.38,
      gritHz: 2600,
      gritQ: 1.7,
      gritGain: vol * 0.09,
      durSec: 0.130,
    };
  }
  return {
    bodyHz: 980,
    bodyQ: 0.95,
    bodyGain: vol * 0.30,
    gritHz: 1950,
    gritQ: 1.4,
    gritGain: vol * 0.06,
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
  env.connect(ctx.destination);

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
  const activeDur = Math.max(0.4, total - Math.max(0.4, opts.holdSec));
  const noiseBuf = getNoiseBuffer(ctx);

  let idx = 0;
  const stepSec = 1 / 11.5;
  for (let t = 0.0; t < activeDur - 0.05; t += stepSec) {
    const p = t / activeDur;
    const profile = getGraphiteStageProfile(p, vol);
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
    env.connect(ctx.destination);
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

/**
 * Draws a stroke onto the sheet canvas. Contours (kind 0 & 4) taper smoothly from
 * fine entry -> bold hand-pressured body -> fine exit for unmistakable hand-inked character!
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
): void {
  if (s.kind === 5 && !showHighlights) return;
  const pts = s.pts;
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
      const uMid = (seg + 0.5) / segs;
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

function createPencilSketchRenderer(): LabRendererHandle {
  let plan: SketchPlan | null = null;
  let lastAudioBucket = -1;
  let scene3d: SketchScene3DController | null = null;

  // Offscreen high-res drawing texture fed to both 3D sheet mesh AND flat 2D mode
  const paperCanvas = document.createElement('canvas');
  const strokeCanvas = document.createElement('canvas');
  const compositeSheetCanvas = document.createElement('canvas');
  let paperAssets: PaperAssets | null = null;
  let toneCanvas: HTMLCanvasElement | null = null;

  let cachedPlanRef: SketchPlan | null = null;
  let cachedSheetW = 0;
  let cachedSheetH = 0;
  let cachedMedium: PencilMedium = 'graphite_cream';
  let cachedGrain = 55;
  let cachedHighlights = true;
  let cachedBgKey = 'auto';
  let cachedEnv = 'sketchbook_spiral';
  let cachedCount = -1;
  let lastToneAlpha = -1;

  const ensureScene3D = () => {
    if (!scene3d) scene3d = new SketchScene3DController();
    return scene3d;
  };

  const evaluateProgress = (rawP: number, curPlan: SketchPlan) => {
    const s1 = curPlan.stage1End;
    const s2 = curPlan.stage2End;
    const s3 = curPlan.stage3End;
    const total = curPlan.strokes.length;

    let targetCount = 0;
    let toneProgress = 0;
    let stageCode: 1 | 2 | 3 | 4 = 1;

    if (rawP < 0.22) {
      const u = Math.pow(Math.max(0, rawP / 0.22), 0.76);
      targetCount = Math.round(u * s1);
      toneProgress = 0;
      stageCode = 1;
    } else if (rawP < 0.48) {
      const u = (rawP - 0.22) / 0.26;
      targetCount = s1 + Math.round(u * (s2 - s1));
      toneProgress = u * 0.14;
      stageCode = 2;
    } else if (rawP < 0.84) {
      const u = (rawP - 0.48) / 0.36;
      targetCount = s2 + Math.round(u * (s3 - s2));
      toneProgress = 0.14 + u * 0.36;
      stageCode = 3;
    } else {
      const u = Math.min(1, (rawP - 0.84) / 0.16);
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
      const active = Math.max(12, Math.min(90, Number(params.activeDuration ?? 45)));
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
      cachedPlanRef = null;
      cachedCount = -1;
      lastToneAlpha = -1;
      lastAudioBucket = -1;
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, params, isPreview }) => {
      const w = canvas.width;
      const h = canvas.height;
      if (!plan) {
        return { eyebrowText: 'PENCILSKETCH 3D', headlineText: 'READY' };
      }

      const medium = ((params.medium as PencilMedium) || 'graphite_white') as PencilMedium;
      const basePal = MEDIUM_PALETTES[medium] ?? MEDIUM_PALETTES.graphite_white;
      const env = ((params.environment as SketchEnvironment3D) || 'sketchbook_spiral') as SketchEnvironment3D;
      const deskSurface = ((params.deskSurface as SketchDeskSurface) || 'oak_wood') as SketchDeskSurface;
      const cameraMode = ((params.cameraMode as SketchCameraMode) || 'artist_macro') as SketchCameraMode;
      const cameraZoom = Math.max(0.6, Math.min(1.8, Number(params.cameraZoom ?? 1.0)));
      const showProps = Boolean(params.showProps ?? true);
      const grainPct = Math.max(0, Math.min(100, Number(params.paperGrain ?? 42)));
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
      const maxTex = isFlat ? Math.max(w, h) : 1152;
      let texW = maxTex;
      let texH = Math.round(texW / aspect);
      if (texH > maxTex) {
        texH = maxTex;
        texW = Math.round(texH * aspect);
      }

      const activeDur = Math.max(0.4, durationSec - holdSec);
      const rawP = isPreview ? 1 : Math.max(0, Math.min(1, timeSec / activeDur));
      const { targetCount, toneProgress, stageCode } = evaluateProgress(rawP, plan);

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
        drawingDirty = true;
      }

      // Incremental stroke render: O(delta strokes) per frame!
      const sCtx = strokeCanvas.getContext('2d')!;
      const baseLineW = Math.max(1.1, Math.min(texW, texH) / 470);
      if (targetCount > cachedCount) {
        sCtx.save();
        sCtx.lineCap = 'round';
        sCtx.lineJoin = 'round';
        for (let i = cachedCount; i < targetCount; i++) {
          paintStrokeOnCtx(
            sCtx,
            plan.strokes[i],
            texW,
            texH,
            baseLineW,
            effectivePal,
            showHighlights,
            leadOverride,
            deepOverride,
          );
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

      if (drawingDirty) {
        const cCtx = compositeSheetCanvas.getContext('2d')!;
        cCtx.clearRect(0, 0, texW, texH);
        cCtx.drawImage(paperCanvas, 0, 0);

        if (toneCanvas && toneAlpha > 0.004) {
          cCtx.save();
          cCtx.globalAlpha = toneAlpha;
          cCtx.globalCompositeOperation = effectivePal.isDarkPaper ? 'screen' : 'multiply';
          cCtx.drawImage(toneCanvas, 0, 0, texW, texH);
          cCtx.restore();
        }

        cCtx.drawImage(strokeCanvas, 0, 0);

        if (grainPct > 0) {
          cCtx.save();
          cCtx.globalAlpha = Math.min(0.14, (grainPct / 100) * 0.12);
          cCtx.globalCompositeOperation = 'overlay';
          cCtx.drawImage(paperCanvas, 0, 0);
          cCtx.restore();
        }
      }

      // Active pencil tip tracking
      let tipNormX = 0.5;
      let tipNormY = 0.5;
      let leadRgb: [number, number, number] = leadOverride ?? effectivePal.leadRgb;
      if (targetCount > 0) {
        const lastIdx = Math.min(plan.strokes.length - 1, targetCount - 1);
        const lastStroke = plan.strokes[lastIdx];
        const pts = lastStroke.pts;
        tipNormX = pts[pts.length - 2];
        tipNormY = pts[pts.length - 1];
        if (lastStroke.kind === 5) leadRgb = effectivePal.highlightRgb;
      }
      const lift = rawP > 0.94 ? (rawP - 0.94) / 0.056 : 0;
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
          if (showPencil && !isPreview && rawP < 0.996 && targetCount > 0) {
            const wobble = Math.sin(timeSec * 14.5) * 0.032 + Math.cos(timeSec * 6.3) * 0.022;
            drawFlatPencilCursor(
              ctx,
              ox + tipNormX * dw,
              oy + tipNormY * dh,
              Math.min(dw, dh),
              effectivePal.barrelHex,
              leadHex,
              lift,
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
          hasStrokes: targetCount > 0,
          pencilBarrelHex: effectivePal.barrelHex,
          pencilLeadHex: leadHex,
          tipNormX,
          tipNormY,
          pencilLift: lift,
          rawP,
          timeSec,
          isPreview,
        });
      }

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
        eyebrowText: `${targetCount.toLocaleString('en-US')} STROKES · ${Math.round(rawP * 100)}%`,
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
        if (playGraphiteScratch(rawP, soundVol)) {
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
      cachedPlanRef = null;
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
      max: 90,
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
