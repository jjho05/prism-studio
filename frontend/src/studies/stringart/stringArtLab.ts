import { playPluckTone, playRevealChord, renderOfflineImpulseTrack } from '../../shared/lab/audioUtils';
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

function createStringArtRenderer(): LabRendererHandle {
  let plan: StringArtPlan | null = null;
  let lastPluckIdx = -1;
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
      lastPluckIdx = -1;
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
      // Smooth ease-out-in pacing so the early skeleton draws calmly then accelerates into detail
      const eased = rawP < 0.15 ? (rawP / 0.15) * 0.08 : 0.08 + ((rawP - 0.15) / 0.85) * 0.92;
      const total = plan.chords.length;
      const targetCount = Math.max(0, Math.min(total, Math.round(eased * total)));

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

      // Draw tiny brass nailheads crisp on top
      const isDark = plan.mode === 'white_on_black';
      ctx.fillStyle = isDark ? '#eab308' : '#785a2c';
      const nr = Math.max(1.4, minSide * 0.0034);
      for (let i = 0; i < plan.nails.length; i++) {
        const n = plan.nails[i];
        ctx.beginPath();
        ctx.arc(ox + n.x * scaleX, oy + n.y * scaleY, nr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Highlight active weaving chord when animating
      if (!isPreview && rawP < 0.995 && targetCount > 0 && targetCount < total) {
        const ch = plan.chords[targetCount - 1];
        const a = plan.nails[ch.from];
        const b = plan.nails[ch.to];
        ctx.save();
        ctx.strokeStyle = isDark ? '#facc15' : '#2563eb';
        ctx.lineWidth = Math.max(1.8, minSide / 340);
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.moveTo(ox + a.x * scaleX, oy + a.y * scaleY);
        ctx.lineTo(ox + b.x * scaleX, oy + b.y * scaleY);
        ctx.stroke();

        ctx.fillStyle = isDark ? '#fef08a' : '#60a5fa';
        ctx.beginPath();
        ctx.arc(ox + b.x * scaleX, oy + b.y * scaleY, nr * 2.4, 0, Math.PI * 2);
        ctx.fill();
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
    onLiveAudioTick: ({ curTime, durationSec, holdSec, soundVol }) => {
      if (!plan || soundVol <= 1) return;
      const activeDur = Math.max(0.2, durationSec - holdSec);
      const rawP = curTime / activeDur;
      if (rawP >= 1) return;
      const bucket = Math.floor(curTime * 9.5);
      if (bucket !== lastPluckIdx) {
        lastPluckIdx = bucket;
        const notes = [196, 220, 261.63, 293.66, 329.63, 392, 440, 523.25];
        const idx = (bucket * 7 + (plan.chords[Math.min(plan.chords.length - 1, Math.floor(rawP * plan.chords.length))]?.to ?? 0)) % notes.length;
        playPluckTone({
          freq: notes[idx],
          decaySec: 0.14,
          gain: (soundVol / 100) * 0.032,
        });
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 293.66),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol }) =>
      renderOfflineImpulseTrack({
        durationSec,
        holdSec,
        soundVol,
        baseHz: 261.63,
        eventDensityPerSec: 9.5,
        wave: 'triangle',
        chordBaseHz: 293.66,
      }),
    dispose: () => {
      prepareToken++;
      plan = null;
      cachedPlanRef = null;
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
