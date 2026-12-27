import { getLiveAudioContext, playRevealChord } from '../../shared/lab/audioUtils';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';
import {
  solveStringArtAsync,
  type StringArtFrame,
  type StringArtMode,
  type StringArtPlan,
  type StringArtSolverMode,
} from './algorithm';
import { stringArtWorkerClient } from './stringArtWorker';

/**
 * Soft warm plucked-string synthesizer shared by live playback & offline MP4 export.
 */
function scheduleStringPluck(
  ctx: BaseAudioContext,
  when: number,
  freq: number,
  gain: number,
  decaySec = 0.16,
): void {
  if (gain <= 0.0004 || !Number.isFinite(freq)) return;
  const safeFreq = Math.max(165, Math.min(520, freq));
  const osc = ctx.createOscillator();
  const filt = ctx.createBiquadFilter();
  const env = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(safeFreq, when);
  filt.type = 'lowpass';
  filt.frequency.setValueAtTime(Math.min(2600, safeFreq * 3.6), when);
  filt.frequency.exponentialRampToValueAtTime(Math.max(240, safeFreq * 1.15), when + decaySec);

  env.gain.setValueAtTime(0.0001, when);
  env.gain.linearRampToValueAtTime(gain, when + 0.005);
  env.gain.exponentialRampToValueAtTime(0.0001, when + decaySec);

  osc.connect(filt);
  filt.connect(env);
  env.connect(ctx.destination);
  osc.onended = () => {
    try {
      osc.disconnect();
      filt.disconnect();
      env.disconnect();
    } catch {
      // ignore
    }
  };
  osc.start(when);
  osc.stop(when + decaySec + 0.03);
}

function evalStringArtEased(rawP: number): number {
  const c = Math.max(0, Math.min(1, rawP));
  // Smooth C∞ curve: calm skeleton weave early, fluid steady mid-pass, graceful settle at completion
  return 0.5 * c + 0.5 * (c * c * (3 - 2 * c));
}

function chordLengthToFreq(curPlan: StringArtPlan, chordIdx: number): number {
  const total = curPlan.chords.length;
  if (total === 0) return 261.63;
  const ch = curPlan.chords[Math.max(0, Math.min(total - 1, chordIdx))];
  const a = curPlan.nails[ch.from];
  const b = curPlan.nails[ch.to];
  if (!a || !b) return 261.63;
  const diag = Math.max(1, Math.hypot(curPlan.gridW, curPlan.gridH));
  const lenNorm = Math.max(0.18, Math.min(1.0, Math.hypot(b.x - a.x, b.y - a.y) / diag));
  return Math.max(185, Math.min(480, 145 + 62 / lenNorm));
}

async function renderOfflineStringArtAudio(opts: {
  durationSec: number;
  holdSec: number;
  soundVol: number;
  plan: StringArtPlan | null;
}): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === 'undefined' || !opts.plan) return null;
  const sr = 48000;
  const total = Math.max(1, opts.durationSec);
  const vol = Math.max(0, Math.min(1, opts.soundVol / 100));
  if (vol <= 0.005) return null;

  const ctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr);
  const activeDur = Math.max(0.5, total - Math.max(0.3, opts.holdSec));
  const gain = Math.min(0.03, vol * 0.022);
  let idx = 0;
  for (let t = 0.03; t < activeDur - 0.06; ) {
    const rawP = t / activeDur;
    const chordIdx = Math.floor(evalStringArtEased(rawP) * opts.plan.chords.length);
    const freq = chordLengthToFreq(opts.plan, chordIdx);
    scheduleStringPluck(ctx, t, freq, gain, 0.16);
    t += (1 / 8.5) * (0.80 + (((idx * 23 + 7) % 13) / 13) * 0.40);
    idx++;
  }

  const chordStart = Math.max(0.1, activeDur);
  [293.66, 293.66 * 1.25, 293.66 * 1.5, 293.66 * 2].forEach((f, ci) => {
    const start = chordStart + ci * 0.055;
    if (start >= total - 0.1) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(vol * 0.048, start + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, Math.min(total, start + 0.85));
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(start);
    osc.stop(Math.min(total, start + 0.9));
  });

  return ctx.startRendering();
}

function createStringArtRenderer(): LabRendererHandle {
  let plan: StringArtPlan | null = null;
  let lastPluckIdx = 0;
  let nextPluckTime = -1;
  let lastObservedAudioTime = -1;
  let prepareToken = 0;

  // Incremental offscreen cache so live 60fps animation runs in O(delta lines) instead of redrawing 3000 chords!
  const cacheCanvas = document.createElement('canvas');
  let cachedW = 0;
  let cachedH = 0;
  let cachedCount = -1;
  let cachedPlanRef: StringArtPlan | null = null;
  let cachedBgOverride = 'auto';

  const computeBoardMetrics = (w: number, h: number, curPlan: StringArtPlan) => {
    const maxW = w * 0.84;
    const maxH = h * 0.48;
    const planAspect = curPlan.gridW / Math.max(1, curPlan.gridH);
    let drawW = maxW;
    let drawH = drawW / planAspect;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * planAspect;
    }
    drawW = Math.round(drawW);
    drawH = Math.round(drawH);
    const ox = Math.round((w - drawW) * 0.5);
    const oy = Math.round(h * 0.45 - drawH * 0.5);
    return {
      ox,
      oy,
      drawW,
      drawH,
      scaleX: drawW / curPlan.gridW,
      scaleY: drawH / curPlan.gridH,
    };
  };

  const paintBaseBoard = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    curPlan: StringArtPlan,
    bgOverride: string,
  ) => {
    const isDark = curPlan.mode === 'white_on_black';
    const hasCustomBg = Boolean(bgOverride && bgOverride !== 'auto');
    ctx.fillStyle = hasCustomBg ? bgOverride : isDark ? '#07080b' : '#ebe6dc';
    ctx.fillRect(0, 0, w, h);

    // Keep explicit user background pure (very light vignette only) when manually locked
    const vg = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.12, w * 0.5, h * 0.48, Math.max(w, h) * 0.72);
    if (hasCustomBg) {
      vg.addColorStop(0, 'rgba(255,255,255,0.06)');
      vg.addColorStop(1, 'rgba(0,0,0,0.18)');
    } else {
      vg.addColorStop(0, isDark ? 'rgba(30,36,48,0.22)' : 'rgba(255,255,255,0.45)');
      vg.addColorStop(1, isDark ? 'rgba(0,0,0,0.65)' : 'rgba(130,115,92,0.22)');
    }
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

    const { ox, oy, drawW, drawH } = computeBoardMetrics(w, h, curPlan);
    const minSide = Math.min(drawW, drawH);

    // Backing wooden/paper board shadow & plate
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = Math.max(16, minSide * 0.05);
    ctx.shadowOffsetY = Math.max(6, minSide * 0.018);
    ctx.fillStyle = curPlan.bgHex;
    ctx.beginPath();
    if (curPlan.frame === 'circle') {
      ctx.arc(ox + drawW * 0.5, oy + drawH * 0.5, minSide * 0.505, 0, Math.PI * 2);
    } else {
      ctx.roundRect(ox - 8, oy - 8, drawW + 16, drawH + 16, 12);
    }
    ctx.fill();
    ctx.restore();

    // Subtle radial linen/wood board vignette for organic tactile depth
    ctx.save();
    ctx.beginPath();
    if (curPlan.frame === 'circle') {
      ctx.arc(ox + drawW * 0.5, oy + drawH * 0.5, minSide * 0.505, 0, Math.PI * 2);
    } else {
      ctx.roundRect(ox - 8, oy - 8, drawW + 16, drawH + 16, 12);
    }
    ctx.clip();
    const bvg = ctx.createRadialGradient(
      ox + drawW * 0.5,
      oy + drawH * 0.48,
      minSide * 0.14,
      ox + drawW * 0.5,
      oy + drawH * 0.5,
      Math.max(drawW, drawH) * 0.62,
    );
    bvg.addColorStop(0, isDark ? 'rgba(255,250,235,0.045)' : 'rgba(255,252,244,0.22)');
    bvg.addColorStop(1, isDark ? 'rgba(0,0,0,0.42)' : 'rgba(110,88,62,0.16)');
    ctx.fillStyle = bvg;
    ctx.fillRect(ox - 10, oy - 10, drawW + 20, drawH + 20);
    ctx.restore();

    // Subtle rim bevel
    ctx.strokeStyle = isDark ? 'rgba(234,179,8,0.34)' : 'rgba(72,58,42,0.28)';
    ctx.lineWidth = Math.max(2, minSide * 0.006);
    ctx.beginPath();
    if (curPlan.frame === 'circle') {
      ctx.arc(ox + drawW * 0.5, oy + drawH * 0.5, minSide * 0.505, 0, Math.PI * 2);
    } else {
      ctx.roundRect(ox - 8, oy - 8, drawW + 16, drawH + 16, 12);
    }
    ctx.stroke();
  };

  return {
    getBaseDurationSec: (params, holdSec) => Math.max(10, Math.min(90, Number(params.activeDuration ?? 28.5))) + holdSec,
    getSummaryMeta: (params) => {
      const n = plan?.chords.length ?? Number(params.lineCount || 2600);
      return `${params.nailCount} clavos · ${n} cuerdas`;
    },
    getPhaseLabel: (prog, isReveal) =>
      isReveal
        ? `Hilorama listo · ${plan?.chords.length ?? 0} cuerdas`
        : `Tejiendo ${Math.round(prog * 100)}%`,
    prepare: async (ctx, params) => {
      const token = ++prepareToken;
      stringArtWorkerClient.cancelActive();
      const nextPlan = await solveStringArtAsync({
        sourceCanvas: ctx.processed.preparedCanvas,
        nailCount: Number(params.nailCount ?? 280),
        lineCount: Number(params.lineCount ?? 4800),
        frame: (params.frame as StringArtFrame) || 'rect_auto',
        mode: (params.mode as StringArtMode) || 'black_on_white',
        solverMode: (params.solverMode as StringArtSolverMode) || 'avg',
        contrastBoost: Number(params.contrast ?? 1.28),
        threadOpacity: Number(params.threadOpacity ?? 0.24),
      });
      if (token !== prepareToken) return;
      plan = nextPlan;
      cachedPlanRef = null;
      cachedCount = -1;
      lastPluckIdx = 0;
      nextPluckTime = -1;
      lastObservedAudioTime = -1;
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, isPreview }) => {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      if (!ctx || !plan) {
        return { eyebrowText: 'STRINGART', headlineText: 'READY' };
      }

      const activeDur = Math.max(0.2, durationSec - holdSec);
      const rawP = isPreview ? 1 : Math.max(0, Math.min(1, timeSec / activeDur));
      const eased = evalStringArtEased(rawP);
      const total = plan.chords.length;
      const floatCount = eased * total;
      const targetCount = Math.max(0, Math.min(total, Math.floor(floatCount)));
      const chordFrac = Math.max(0, Math.min(1, floatCount - targetCount));

      const bgKey = config.sceneBgColor || 'auto';
      if (
        cachedPlanRef !== plan ||
        cachedW !== w ||
        cachedH !== h ||
        cachedBgOverride !== bgKey ||
        targetCount < cachedCount ||
        cachedCount < 0
      ) {
        cacheCanvas.width = w;
        cacheCanvas.height = h;
        const cCtx = cacheCanvas.getContext('2d')!;
        paintBaseBoard(cCtx, w, h, plan, bgKey);
        cachedPlanRef = plan;
        cachedW = w;
        cachedH = h;
        cachedBgOverride = bgKey;
        cachedCount = 0;
      }

      const { ox, oy, drawW, drawH, scaleX, scaleY } = computeBoardMetrics(w, h, plan);
      const minSide = Math.min(drawW, drawH);
      const cCtx = cacheCanvas.getContext('2d')!;

      if (targetCount > cachedCount) {
        cCtx.save();
        cCtx.lineWidth = Math.max(0.72, minSide / 820);
        cCtx.lineCap = 'round';
        // Subtractive CMYK passes must blend with multiply so Y/C/M never bleach black chords!
        if (plan.mode === 'color_rgb') {
          cCtx.globalCompositeOperation = 'multiply';
        }
        // Keep physical stroke alpha matched to solver alphaStep across canvas resolutions
        const coverageRatio = Math.min(1, cCtx.lineWidth / Math.max(0.5, scaleX));
        const alphaBoost = plan.mode === 'adaptive_color' && coverageRatio < 0.85
          ? Math.min(2.2, 0.12 / Math.max(0.03, coverageRatio * 0.226))
          : 1.0;
        for (let i = cachedCount; i < targetCount; i++) {
          const ch = plan.chords[i];
          const a = plan.nails[ch.from];
          const b = plan.nails[ch.to];
          cCtx.strokeStyle = ch.color;
          cCtx.globalAlpha = Math.min(0.85, ch.alpha * alphaBoost);
          cCtx.beginPath();
          cCtx.moveTo(ox + a.x * scaleX, oy + a.y * scaleY);
          cCtx.lineTo(ox + b.x * scaleX, oy + b.y * scaleY);
          cCtx.stroke();
        }
        cCtx.restore();
        cachedCount = targetCount;
      }

      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(cacheCanvas, 0, 0);

      // Draw brass nailheads with a tiny metallic specular dot on top
      const isDark = plan.mode === 'white_on_black';
      const nr = Math.max(1.4, minSide * 0.0034);
      ctx.fillStyle = isDark ? '#eab308' : '#785a2c';
      ctx.beginPath();
      for (let i = 0; i < plan.nails.length; i++) {
        const n = plan.nails[i];
        const px = ox + n.x * scaleX;
        const py = oy + n.y * scaleY;
        ctx.moveTo(px + nr, py);
        ctx.arc(px, py, nr, 0, Math.PI * 2);
      }
      ctx.fill();

      const sr = nr * 0.34;
      const sOff = nr * 0.3;
      ctx.fillStyle = isDark ? 'rgba(255,248,214,0.72)' : 'rgba(255,238,195,0.58)';
      ctx.beginPath();
      for (let i = 0; i < plan.nails.length; i++) {
        const n = plan.nails[i];
        const px = ox + n.x * scaleX - sOff;
        const py = oy + n.y * scaleY - sOff;
        ctx.moveTo(px + sr, py);
        ctx.arc(px, py, sr, 0, Math.PI * 2);
      }
      ctx.fill();

      // Active weaving chord rendered in its actual thread color with smooth partial tip travel!
      if (!isPreview && rawP < 0.995 && targetCount < total) {
        const ch = plan.chords[targetCount];
        const a = plan.nails[ch.from];
        const b = plan.nails[ch.to];
        const ax = ox + a.x * scaleX;
        const ay = oy + a.y * scaleY;
        const bx = ox + b.x * scaleX;
        const by = oy + b.y * scaleY;
        const tx = ax + (bx - ax) * chordFrac;
        const ty = ay + (by - ay) * chordFrac;

        ctx.save();
        ctx.lineCap = 'round';
        // Soft thread glow halo
        ctx.strokeStyle = ch.color;
        ctx.lineWidth = Math.max(2.6, minSide / 240);
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(tx, ty);
        ctx.stroke();

        // Crisp core thread traveling pin A -> pin B
        ctx.lineWidth = Math.max(1.1, minSide / 580);
        ctx.globalAlpha = 0.92;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(tx, ty);
        ctx.stroke();

        // Subtle traveling tip dot
        ctx.fillStyle = ch.color;
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.arc(tx, ty, Math.max(1.2, nr * 0.85), 0, Math.PI * 2);
        ctx.fill();

        // Neat pin ring around destination nail
        ctx.strokeStyle = ch.color;
        ctx.lineWidth = Math.max(1.0, minSide / 620);
        ctx.globalAlpha = 0.78;
        ctx.beginPath();
        ctx.arc(bx, by, nr * 1.65, 0, Math.PI * 2);
        ctx.stroke();

        // Subtle corner thread spool/bobbin badge when weaving in multi-color modes
        if (plan.mode === 'color_rgb' || plan.mode === 'adaptive_color') {
          const spoolW = Math.max(14, Math.min(24, minSide * 0.032));
          const spoolH = spoolW * 1.32;
          const sx = Math.min(w - spoolW - 10, ox + drawW + 10);
          const sy = Math.max(10, oy + 4);
          const flangeH = Math.max(3, spoolH * 0.16);
          ctx.globalAlpha = 0.92;
          ctx.fillStyle = 'rgba(15,18,24,0.68)';
          ctx.beginPath();
          ctx.roundRect(sx - 4, sy - 4, spoolW + 8, spoolH + 8, 6);
          ctx.fill();
          // Thread barrel tinted to active thread color
          ctx.fillStyle = ch.color;
          ctx.fillRect(sx + spoolW * 0.12, sy + flangeH, spoolW * 0.76, spoolH - flangeH * 2);
          ctx.strokeStyle = 'rgba(255,255,255,0.28)';
          ctx.lineWidth = 0.8;
          for (let ly = sy + flangeH + 2.5; ly < sy + spoolH - flangeH - 1; ly += 2.6) {
            ctx.beginPath();
            ctx.moveTo(sx + spoolW * 0.12, ly);
            ctx.lineTo(sx + spoolW * 0.88, ly);
            ctx.stroke();
          }
          // Wooden/brass top & bottom flanges
          ctx.fillStyle = '#d6b47c';
          ctx.fillRect(sx, sy, spoolW, flangeH);
          ctx.fillRect(sx, sy + spoolH - flangeH, spoolW, flangeH);
        }
        ctx.restore();
      }

      const isReveal = rawP >= 0.999;
      return {
        eyebrowText: `${targetCount.toLocaleString('en-US')} THREADS · ${Math.round(rawP * 100)}%`,
        headlineText: isReveal ? 'STRING ART COMPLETE' : `NAIL #${targetCount > 0 ? plan.chords[Math.min(targetCount - 1, total - 1)].to : 0}`,
        highlightHeadline: isReveal,
        milestonePop: isReveal ? Math.max(0, 1 - (timeSec - activeDur) * 2.8) : 0,
      };
    },
    onLiveAudioTick: ({ prevTime, curTime, durationSec, holdSec, soundVol }) => {
      if (!plan || soundVol <= 1) return;
      const activeDur = Math.max(0.2, durationSec - holdSec);
      if (curTime < prevTime || (lastObservedAudioTime >= 0 && curTime < lastObservedAudioTime - 0.05)) {
        lastPluckIdx = 0;
        nextPluckTime = -1;
      }
      lastObservedAudioTime = curTime;
      const rawP = curTime / activeDur;
      if (rawP >= 1 || curTime >= activeDur - 0.06) return;
      const ctx = getLiveAudioContext();
      if (!ctx) return;
      if (nextPluckTime < 0 || curTime >= nextPluckTime) {
        const chordIdx = Math.floor(evalStringArtEased(rawP) * plan.chords.length);
        const freq = chordLengthToFreq(plan, chordIdx);
        const gain = Math.min(0.03, (soundVol / 100) * 0.022);
        scheduleStringPluck(ctx, ctx.currentTime, freq, gain, 0.16);
        nextPluckTime = curTime + (1 / 8.5) * (0.80 + (((lastPluckIdx * 23 + 7) % 13) / 13) * 0.40);
        lastPluckIdx++;
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 293.66),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol }) =>
      renderOfflineStringArtAudio({ durationSec, holdSec, soundVol, plan }),
    dispose: () => {
      prepareToken++;
      plan = null;
      cachedPlanRef = null;
      lastPluckIdx = 0;
      nextPluckTime = -1;
      lastObservedAudioTime = -1;
      cacheCanvas.width = 0;
      cacheCanvas.height = 0;
      stringArtWorkerClient.dispose();
    },
  };
}

export const STRING_ART_LAB: LabDefinition = {
  id: 'stringart',
  studyId: 'stringart',
  displayName: 'StringArt',
  shortName: 'StringArt',
  badge: 'Hilorama Algorítmico',
  accent: '#eab308',
  emptyTitle: 'Espacio de trabajo StringArt',
  emptyDescription:
    'Un solo hilo continuo entre cientos de clavos recrea cualquier fotografía mediante optimización voraz. Arrastra una foto, pégala con Cmd/Ctrl+V o prueba un ejemplo.',
  generateLabel: 'Tejer hilorama',
  compareRightTitle: 'STRING ART',
  exportPrefix: 'stringart',
  subjectNoun: 'hilorama',
  defaultTopText: 'CAN YOU GUESS\nTHE PORTRAIT?',
  defaultWatermark: '@stringart.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#f6f2e9',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: 'auto',
  defaultHoldSec: 3.5,
  defaultSoundVol: 70,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 480,
  rebuildKeys: ['frame', 'mode', 'solverMode', 'nailCount', 'lineCount', 'contrast', 'threadOpacity'],
  defaultParams: {
    frame: 'rect_auto',
    mode: 'black_on_white',
    solverMode: 'avg',
    nailCount: 280,
    lineCount: 4800,
    activeDuration: 28,
    contrast: 1.25,
    threadOpacity: 0.22,
  },
  controls: [
    {
      kind: 'select',
      key: 'frame',
      label: 'Bastidor',
      options: [
        { value: 'rect_auto', label: 'Rectangular (adaptado a la imagen)' },
        { value: 'circle', label: 'Circular clásico' },
        { value: 'square', label: 'Cuadrado' },
      ],
    },
    {
      kind: 'select',
      key: 'mode',
      label: 'Técnica',
      options: [
        { value: 'black_on_white', label: 'Hilo negro / Papel' },
        { value: 'white_on_black', label: 'Hilo blanco / Oscuro' },
        { value: 'adaptive_color', label: 'Color adaptativo (Roy Hachnochi)' },
        { value: 'color_rgb', label: 'Multicolor CMYK' },
      ],
    },
    {
      kind: 'select',
      key: 'solverMode',
      label: 'Optimizador',
      options: [
        { value: 'avg', label: 'Promedio balanceado (retratos)' },
        { value: 'sum', label: 'Suma total (fjzll clamp 0–255)' },
      ],
    },
    {
      kind: 'slider',
      key: 'nailCount',
      label: 'Clavos',
      min: 120,
      max: 280,
      step: 10,
    },
    {
      kind: 'slider',
      key: 'lineCount',
      label: 'Cuerdas (hilos)',
      min: 800,
      max: 6800,
      step: 100,
    },
    {
      kind: 'slider',
      key: 'contrast',
      label: 'Contraste facial',
      min: 0.8,
      max: 1.9,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'threadOpacity',
      label: 'Grosor / Opacidad',
      min: 0.12,
      max: 0.40,
      step: 0.02,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      kind: 'slider',
      key: 'activeDuration',
      label: 'Duración animación',
      min: 10,
      max: 90,
      step: 1,
      unit: 's',
    },
  ],
  createRenderer: createStringArtRenderer,
};
