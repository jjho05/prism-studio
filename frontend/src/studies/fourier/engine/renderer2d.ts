import type {
  ArmSnapshot,
  BridgeStyle,
  CanvasBgMode,
  ExactPointSample,
  ExtractionResult,
  FourierStage,
  Point2D,
  RenderMode,
  StageTab,
  VertexMeta,
} from '../types/fourier';
import {
  buildFigureFormulaTelemetry,
  computeStageTopPad,
  isNoFillRenderMode,
  parseCssHexLum,
  resolveSegmentStrokeColor,
  type FigureFormulaTelemetry,
} from './fourierMath';
import { renderSideBySideCompare } from '../../../shared/previewCompare';

export interface StageLayout {
  pw: number;
  ph: number;
  toScale: number;
  offX: number;
  offY: number;
}

export interface MaskViewLayout {
  pw: number;
  ph: number;
  sc: number;
  ox: number;
  oy: number;
  logicalW: number;
  logicalH: number;
}

export interface TimelineCursor {
  stageIndex: number;
  stepIndex: number;
}

export interface ResolvedTimeline {
  stageIndex: number;
  stageCount: number;
  stage: FourierStage;
  localProg: number;
  localStep: number;
  holdProg: number;
  isHolding: boolean;
}

export interface TimelineScheduleEntry {
  stageIndex: number;
  stage: FourierStage;
  drawSec: number;
  pauseSec: number;
  startProg: number;
  drawEndProg: number;
  endProg: number;
}

export interface ComputedTimelineSchedule {
  totalDurationSec: number;
  entries: TimelineScheduleEntry[];
}

export interface EpicycleVisualBudget {
  maxVisual: number;
  minAmpJoint: number;
  minAmpCircle: number;
  ringAlphaScale: number;
  spokeAlphaScale: number;
  tipRadius: number;
}

/** Calcula presupuesto visual de epiciclos para evitar saturación en modos de 1 o múltiples brazos. */
export function getEpicycleVisualBudget(
  armIndex: number,
  armCount: number,
  epicycleCount: number,
  maxAcAmp: number,
  uiScale: number,
): EpicycleVisualBudget {
  if (armCount <= 1) {
    return {
      maxVisual: Math.min(epicycleCount, 40),
      minAmpJoint: Math.max(1.4 * uiScale, maxAcAmp * 0.005),
      minAmpCircle: Math.max(2.2 * uiScale, maxAcAmp * 0.008),
      ringAlphaScale: 1.0,
      spokeAlphaScale: 1.0,
      tipRadius: 4.8 * uiScale,
    };
  }
  if (armIndex === 0) {
    return {
      maxVisual: Math.min(epicycleCount, armCount <= 3 ? 28 : 22),
      minAmpJoint: Math.max(1.6 * uiScale, maxAcAmp * 0.007),
      minAmpCircle: Math.max(2.6 * uiScale, maxAcAmp * 0.011),
      ringAlphaScale: 1.0,
      spokeAlphaScale: 1.0,
      tipRadius: 4.6 * uiScale,
    };
  }
  return {
    maxVisual: Math.min(epicycleCount, armCount <= 3 ? 16 : armCount <= 6 ? 11 : 7),
    minAmpJoint: Math.max((1.9 + Math.min(1.8, armCount * 0.14)) * uiScale, maxAcAmp * 0.013),
    minAmpCircle: Math.max((2.8 + Math.min(2.2, armCount * 0.22)) * uiScale, maxAcAmp * 0.019),
    ringAlphaScale: Math.max(0.5, 0.9 / Math.sqrt(armCount)),
    spokeAlphaScale: Math.max(0.6, 0.96 / Math.sqrt(armCount)),
    tipRadius: (armCount <= 4 ? 4.0 : 3.4) * uiScale,
  };
}

export function getUiScale(logicalW: number, logicalH: number): number {
  return Math.min(logicalW / 720, logicalH / 1280);
}

export function isLightCanvasBg(canvasBg: string): boolean {
  return parseCssHexLum(canvasBg) >= 128;
}

export function computeTimelineSchedule(
  timelineStages: ReadonlyArray<FourierStage>,
  speed = 1.0,
): ComputedTimelineSchedule {
  const safeSpeed = Math.max(0.15, speed);
  if (!timelineStages || timelineStages.length === 0) {
    return {
      totalDurationSec: 0,
      entries: [],
    };
  }

  const rawEntries = timelineStages.map((st) => {
    const fallbackDraw = st.isFinal ? (timelineStages.length > 1 ? 8.6 : 15.5) : 4.2;
    const drawSec = Math.max(0.6, (st.baseDrawSec > 0 ? st.baseDrawSec : fallbackDraw) / safeSpeed);
    const pauseSec = Math.max(0, typeof st.pauseSec === 'number' ? st.pauseSec : 1.0);
    return { stage: st, drawSec, pauseSec };
  });

  const totalDurationSec = rawEntries.reduce((acc, r) => acc + r.drawSec + r.pauseSec, 0) || 1;
  let accSec = 0;
  const entries: TimelineScheduleEntry[] = rawEntries.map((r, idx) => {
    const startProg = accSec / totalDurationSec;
    const drawEndProg = (accSec + r.drawSec) / totalDurationSec;
    accSec += r.drawSec + r.pauseSec;
    const endProg = idx === rawEntries.length - 1 ? 1.0 : accSec / totalDurationSec;
    return {
      stageIndex: idx,
      stage: r.stage,
      drawSec: r.drawSec,
      pauseSec: r.pauseSec,
      startProg,
      drawEndProg,
      endProg,
    };
  });

  return { totalDurationSec, entries };
}

export function getTotalAnimDurationSec(
  stagesOrCount: ReadonlyArray<FourierStage> | number,
  speed: number,
): number {
  const safeSpeed = Math.max(0.15, speed);
  if (typeof stagesOrCount === 'number') {
    if (stagesOrCount <= 1) return Math.max(3.0, Math.min(55.0, 15.5 / safeSpeed)) + 1.0;
    const baseSec = 8.6 + (stagesOrCount - 1) * 4.45;
    return Math.max(5.0, Math.min(72.0, baseSec / safeSpeed)) + stagesOrCount * 1.0;
  }
  return computeTimelineSchedule(stagesOrCount, safeSpeed).totalDurationSec;
}

export function resolveTimelineAt(
  timelineStages: ReadonlyArray<FourierStage>,
  globalProg: number,
  speed = 1.0,
): ResolvedTimeline | null {
  if (!timelineStages || timelineStages.length === 0) return null;
  const { entries } = computeTimelineSchedule(timelineStages, speed);
  const g = Math.max(0, Math.min(1, globalProg));

  let chosenIdx = entries.length - 1;
  for (let i = 0; i < entries.length; i++) {
    if (g <= entries[i].endProg || i === entries.length - 1) {
      chosenIdx = i;
      break;
    }
  }

  const entry = entries[chosenIdx];
  const st = entry.stage;
  const isFinalStage = chosenIdx === entries.length - 1;

  let localProg: number;
  let holdProg = 0;
  let isHolding = false;

  if (g >= entry.drawEndProg) {
    localProg = 1.0;
    isHolding = true;
    const pauseSpan = Math.max(1e-6, entry.endProg - entry.drawEndProg);
    holdProg =
      isFinalStage && g >= 0.9999
        ? 1.0
        : Math.max(0, Math.min(1, (g - entry.drawEndProg) / pauseSpan));
  } else {
    const drawSpan = Math.max(1e-6, entry.drawEndProg - entry.startProg);
    localProg = Math.max(0, Math.min(1, (g - entry.startProg) / drawSpan));
  }

  const localStep = Math.min(st.steps - 1, Math.floor(localProg * (st.steps - 1)));
  return {
    stageIndex: chosenIdx,
    stageCount: entries.length,
    stage: st,
    localProg,
    localStep,
    holdProg,
    isHolding,
  };
}

export function drawPosterLayerTo(
  targetCtx: CanvasRenderingContext2D,
  bufW: number,
  bufH: number,
  scale: number,
  extraction: ExtractionResult | null,
  layout: StageLayout | null,
): void {
  targetCtx.save();
  targetCtx.setTransform(1, 0, 0, 1, 0, 0);
  targetCtx.clearRect(0, 0, bufW, bufH);
  if (extraction && extraction.posterCanvas && layout) {
    targetCtx.setTransform(scale, 0, 0, scale, 0, 0);
    targetCtx.imageSmoothingEnabled = true;
    targetCtx.imageSmoothingQuality = 'high';
    targetCtx.drawImage(
      extraction.posterCanvas,
      layout.offX,
      layout.offY,
      layout.pw * layout.toScale,
      layout.ph * layout.toScale,
    );
  }
  targetCtx.restore();
}

export function strokeExtractionVectorsTo(
  tCtx: CanvasRenderingContext2D,
  extraction: ExtractionResult,
  sc: number,
  ox: number,
  oy: number,
  colorPref: string,
  renderMode: RenderMode,
  bgHex: string,
  effFillAlpha: number,
): void {
  const { filledShapes = [], polylines = [] } = extraction;
  tCtx.lineCap = 'round';
  tCtx.lineJoin = 'round';

  const strokeClosedLoop = (pts: Point2D[], metas: VertexMeta[] | null | undefined) => {
    if (!pts || pts.length < 2) return;
    let runColor = resolveSegmentStrokeColor(
      metas && metas[0]
        ? metas[0]
        : { kind: 1, localLum: 128, fgMeanLum: 128, bgFrac: 0.3, imgColor: '#e2e8f0' },
      colorPref,
      renderMode,
      bgHex,
      effFillAlpha,
    );
    tCtx.beginPath();
    tCtx.moveTo(pts[0].x * sc + ox, pts[0].y * sc + oy);
    for (let k = 1; k < pts.length; k++) {
      const c =
        metas && metas[k]
          ? resolveSegmentStrokeColor(metas[k], colorPref, renderMode, bgHex, effFillAlpha)
          : runColor;
      if (c !== runColor) {
        if (runColor !== 'none') {
          tCtx.strokeStyle = runColor;
          tCtx.stroke();
        }
        tCtx.beginPath();
        tCtx.moveTo(pts[k - 1].x * sc + ox, pts[k - 1].y * sc + oy);
        runColor = c;
      }
      tCtx.lineTo(pts[k].x * sc + ox, pts[k].y * sc + oy);
    }
    if (runColor !== 'none') {
      tCtx.strokeStyle = runColor;
      tCtx.stroke();
    }
  };

  for (let s = 0; s < filledShapes.length; s++) {
    const sh = filledShapes[s];
    strokeClosedLoop(sh.outerLoop, sh.outerMeta);
    for (let h = 0; h < sh.holes.length; h++) {
      strokeClosedLoop(sh.holes[h], sh.holesMeta ? sh.holesMeta[h] : null);
    }
  }

  for (let i = 0; i < polylines.length; i++) {
    const seg = polylines[i];
    const col = resolveSegmentStrokeColor(seg, colorPref, renderMode, bgHex, effFillAlpha);
    if (col === 'none') continue;
    tCtx.strokeStyle = col;
    tCtx.beginPath();
    for (let k = 0; k < seg.pts.length; k++) {
      const x = seg.pts[k].x * sc + ox;
      const y = seg.pts[k].y * sc + oy;
      if (k === 0) tCtx.moveTo(x, y);
      else tCtx.lineTo(x, y);
    }
    tCtx.stroke();
  }
}

function stampStageStepToTargets(
  stage: FourierStage,
  linesCtx: CanvasRenderingContext2D,
  step: number,
  strokeWidth: number,
  bridgeStyle: BridgeStyle,
  canvasBg: string,
  logicalW: number,
  logicalH: number,
): void {
  if (!stage || step <= 0 || step >= stage.steps) return;
  const uiScale = Math.min(logicalW / 720, logicalH / 760);
  const jumpThresh = Math.max(48 * uiScale, Math.min(logicalW, logicalH) * 0.14);

  linesCtx.lineCap = 'round';
  linesCtx.lineJoin = 'round';

  const arms = stage.arms;
  for (let a = 0; a < arms.length; a++) {
    const pts = arms[a].exactPoints;
    const pPrev = pts[step - 1];
    const pCurr = pts[step];
    const d = Math.hypot(pCurr.x - pPrev.x, pCurr.y - pPrev.y);
    if (d > jumpThresh) continue;

    if (!stage.isFinal) {
      linesCtx.strokeStyle = isLightCanvasBg(canvasBg) ? '#0284c7' : '#38bdf8';
      linesCtx.lineWidth = Math.max(1.6 * uiScale, strokeWidth * 1.05 * uiScale);
      linesCtx.beginPath();
      linesCtx.moveTo(pPrev.x, pPrev.y);
      linesCtx.lineTo(pCurr.x, pCurr.y);
      linesCtx.stroke();
      continue;
    }

    if (pCurr.penDown) {
      if (pCurr.color === 'none') continue;
      if (!pPrev.penDown && pPrev.isBridge && bridgeStyle === 'hidden') continue;
      const startX = pPrev.x;
      const startY = pPrev.y;
      linesCtx.strokeStyle = pCurr.color;
      linesCtx.lineWidth = strokeWidth * uiScale;
      linesCtx.beginPath();
      linesCtx.moveTo(startX, startY);
      linesCtx.lineTo(pCurr.x, pCurr.y);
      // Close final loop sample cleanly back to first point when pen stays down
      if (step === stage.steps - 1 && pts.length > 2 && pts[0].penDown) {
        const dClose = Math.hypot(pts[0].x - pCurr.x, pts[0].y - pCurr.y);
        if (dClose > 0.25 && dClose <= jumpThresh) {
          linesCtx.lineTo(pts[0].x, pts[0].y);
        }
      }
      linesCtx.stroke();
    } else if (pCurr.isBridge && bridgeStyle !== 'hidden') {
      if (pCurr.color === 'none') continue;
      linesCtx.save();
      linesCtx.strokeStyle = pCurr.color;
      if (bridgeStyle === 'faint') {
        linesCtx.globalAlpha = 0.22;
        linesCtx.lineWidth = Math.max(0.85 * uiScale, strokeWidth * 0.55 * uiScale);
      } else {
        linesCtx.lineWidth = strokeWidth * uiScale;
      }
      linesCtx.beginPath();
      linesCtx.moveTo(pPrev.x, pPrev.y);
      linesCtx.lineTo(pCurr.x, pCurr.y);
      linesCtx.stroke();
      linesCtx.restore();
    }
  }
}

export function advanceCursorToTimeline(
  timelineStages: ReadonlyArray<FourierStage>,
  cursor: TimelineCursor,
  globalProg: number,
  linesCtx: CanvasRenderingContext2D,
  strokeW: number,
  bridgeStyle: BridgeStyle,
  canvasBg: string,
  scale: number,
  logicalW: number,
  logicalH: number,
  speed = 1.0,
): ResolvedTimeline | null {
  const resolved = resolveTimelineAt(timelineStages, globalProg, speed);
  if (!resolved) return null;
  const { stageIndex, stage, localStep } = resolved;

  if (cursor.stageIndex !== stageIndex) {
    linesCtx.save();
    linesCtx.setTransform(1, 0, 0, 1, 0, 0);
    linesCtx.clearRect(0, 0, linesCtx.canvas.width, linesCtx.canvas.height);
    linesCtx.restore();

    cursor.stageIndex = stageIndex;
    cursor.stepIndex = -1;
  }
  if (localStep > cursor.stepIndex) {
    linesCtx.save();
    linesCtx.setTransform(scale, 0, 0, scale, 0, 0);
    try {
      for (let s = Math.max(1, cursor.stepIndex + 1); s <= localStep; s++) {
        stampStageStepToTargets(stage, linesCtx, s, strokeW, bridgeStyle, canvasBg, logicalW, logicalH);
      }
    } finally {
      linesCtx.restore();
    }
    cursor.stepIndex = localStep;
  }
  return resolved;
}

interface BannerPalette {
  fg: string;
  muted: string;
  accent: string;
  pillBg: string;
  pillBorder: string;
  trackBg: string;
}

function getBannerPalette(isLightBg: boolean): BannerPalette {
  if (isLightBg) {
    return {
      fg: '#1d1d1f',
      muted: '#6e6e73',
      accent: '#268ef5',
      pillBg: 'rgba(255, 255, 255, 0.88)',
      pillBorder: 'rgba(0, 0, 0, 0.08)',
      trackBg: 'rgba(0, 0, 0, 0.09)',
    };
  }
  return {
    fg: '#f5f5f7',
    muted: '#98989d',
    accent: '#4db2ff',
    pillBg: 'rgba(22, 22, 26, 0.76)',
    pillBorder: 'rgba(255, 255, 255, 0.09)',
    trackBg: 'rgba(255, 255, 255, 0.12)',
  };
}

function drawCleanFourierEquation(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  maxWidth: number,
  telemetry: FigureFormulaTelemetry,
  pal: BannerPalette,
): number {
  const serifItalic = `italic ${Math.round(48 * s)}px Georgia, "Times New Roman", serif`;
  const serifRegular = `400 ${Math.round(48 * s)}px Georgia, "Times New Roman", serif`;
  const sigmaFont = `400 ${Math.round(56 * s)}px Georgia, "Times New Roman", serif`;
  const subFont = `italic ${Math.round(26 * s)}px Georgia, "Times New Roman", serif`;
  const supFont = `italic ${Math.round(26 * s)}px Georgia, "Times New Roman", serif`;
  const limFont = `600 ${Math.round(18.5 * s)}px "JetBrains Mono", ui-monospace, Menlo, monospace`;

  const M = telemetry.totalAc > 0 ? telemetry.totalAc.toLocaleString() : 'N';
  const topLim = M;
  const botLim = 'n = 1';

  ctx.font = serifItalic;
  const wZ = ctx.measureText('z').width;
  ctx.font = serifRegular;
  const wOpen = ctx.measureText('(').width;
  ctx.font = serifItalic;
  const wT = ctx.measureText('t').width;
  ctx.font = serifRegular;
  const wEq = ctx.measureText(') = ').width;

  ctx.font = sigmaFont;
  const wSigmaGlyph = ctx.measureText('∑').width;
  ctx.font = limFont;
  const wTopLim = ctx.measureText(topLim).width;
  const wBotLim = ctx.measureText(botLim).width;
  const wSigmaCol = Math.max(wSigmaGlyph, wTopLim, wBotLim) + 18 * s;

  ctx.font = serifItalic;
  const wC = ctx.measureText(' c').width;
  ctx.font = subFont;
  const wSubN = ctx.measureText('n').width;
  ctx.font = serifItalic;
  const wE = ctx.measureText(' e').width;
  ctx.font = supFont;
  const wSup = ctx.measureText('i kₙ t').width;

  const totalW = wZ + wOpen + wT + wEq + wSigmaCol + wC + wSubN + wE + wSup + 6 * s;
  const fit = Math.min(1, maxWidth / Math.max(1, totalW));

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(fit, fit);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  let x = -totalW / 2;

  ctx.fillStyle = pal.fg;
  ctx.font = serifItalic;
  ctx.fillText('z', x, 0);
  x += wZ;

  ctx.fillStyle = pal.muted;
  ctx.font = serifRegular;
  ctx.fillText('(', x, 0);
  x += wOpen;

  ctx.fillStyle = pal.accent;
  ctx.font = serifItalic;
  ctx.fillText('t', x, 0);
  x += wT;

  ctx.fillStyle = pal.muted;
  ctx.font = serifRegular;
  ctx.fillText(') = ', x, 0);
  x += wEq;

  const sigmaCx = x + wSigmaCol / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = pal.accent;
  ctx.font = limFont;
  ctx.fillText(topLim, sigmaCx, -35 * s);
  ctx.fillStyle = pal.fg;
  ctx.font = sigmaFont;
  ctx.fillText('∑', sigmaCx, 1 * s);
  ctx.fillStyle = pal.muted;
  ctx.font = limFont;
  ctx.fillText(botLim, sigmaCx, 36 * s);
  x += wSigmaCol;

  ctx.textAlign = 'left';
  ctx.fillStyle = pal.fg;
  ctx.font = serifItalic;
  ctx.fillText(' c', x, 0);
  x += wC;

  ctx.fillStyle = pal.muted;
  ctx.font = subFont;
  ctx.fillText('n', x + 1 * s, 10 * s);
  x += wSubN;

  ctx.fillStyle = pal.fg;
  ctx.font = serifItalic;
  ctx.fillText(' e', x + 2 * s, 0);
  x += wE + 2 * s;

  ctx.fillStyle = pal.accent;
  ctx.font = supFont;
  ctx.fillText('i kₙ t', x + 2 * s, -16 * s);

  ctx.restore();
  return totalW * fit;
}

export function drawFormulaBannerTo(
  targetCtx: CanvasRenderingContext2D,
  width: number,
  height: number,
  canvasBg: CanvasBgMode | string,
  showFormula: boolean,
  stageInfo: ResolvedTimeline | null,
  fallbackArms: ReadonlyArray<ArmSnapshot>,
  energyPct = 0,
): void {
  const isProgressive = !!(stageInfo && stageInfo.stageCount > 1);
  if (!showFormula && !isProgressive) return;

  const isLightBg = isLightCanvasBg(canvasBg);
  const pal = getBannerPalette(isLightBg);
  const isTallPortrait = height / Math.max(1, width) >= 1.25;
  const s = isTallPortrait
    ? (width / 1080) * 1.14
    : Math.min(width / 1080, height / 1080) * 1.02;

  targetCtx.save();
  const cx = width / 2;
  const activeArms = stageInfo ? stageInfo.stage.arms : fallbackArms;
  const telemetry = buildFigureFormulaTelemetry(activeArms, 3);
  const localProg = Math.max(0, Math.min(1, stageInfo ? stageInfo.localProg : 1));
  const stageFidelity =
    stageInfo && typeof stageInfo.stage.similarityPct === 'number'
      ? stageInfo.stage.similarityPct
      : stageInfo && typeof stageInfo.stage.energyPct === 'number'
        ? stageInfo.stage.energyPct
        : energyPct;

  const stepText =
    isProgressive && stageInfo
      ? `Iteration ${stageInfo.stageIndex + 1} of ${stageInfo.stageCount}`
      : telemetry.armCount > 1
        ? `${telemetry.armCount} simultaneous traces`
        : 'Fourier series';
  const countText = `${telemetry.totalAc.toLocaleString()} epicycles`;
  const precisionText = stageFidelity > 0 ? `${stageFidelity.toFixed(stageFidelity >= 99.9 ? 0 : 1)}% fidelity` : '';
  const metaLine = [stepText, countText, precisionText].filter(Boolean).join('  ·  ');

  if (showFormula) {
    const metaFont = `600 ${Math.round(22 * s)}px -apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, sans-serif`;
    targetCtx.font = metaFont;
    const metaW = targetCtx.measureText(metaLine).width;

    const maxCardW = isTallPortrait ? width * 0.92 : width * 0.8;
    const cardW = Math.min(maxCardW, Math.max(metaW + 96 * s, 640 * s));
    const cardH = 194 * s;
    const bx = cx - cardW / 2;
    const by = (isTallPortrait ? 26 : 18) * s;
    const radius = 20 * s;

    // Cápsula translúcida minimalista (sin divisiones internas ni bordes brillantes)
    targetCtx.fillStyle = pal.pillBg;
    targetCtx.strokeStyle = pal.pillBorder;
    targetCtx.lineWidth = Math.max(1, 1.2 * s);
    targetCtx.beginPath();
    if (typeof targetCtx.roundRect === 'function') targetCtx.roundRect(bx, by, cardW, cardH, radius);
    else targetCtx.rect(bx, by, cardW, cardH);
    targetCtx.fill();
    targetCtx.stroke();

    // Nivel 1: Puntos de etapa + telemetría limpia en una sola línea serena
    const headerY = by + 34 * s;
    const dotsCount = isProgressive && stageInfo ? stageInfo.stageCount : 0;
    const dotR = 4.6 * s;
    const dotGap = 15 * s;
    const dotsTotalW = dotsCount > 0 ? (dotsCount - 1) * dotGap + dotR * 2 + 16 * s : 0;
    const totalHeaderW = dotsTotalW + metaW;
    const headerScale = Math.min(1, (cardW - 44 * s) / Math.max(1, totalHeaderW));

    targetCtx.save();
    targetCtx.translate(cx, headerY);
    targetCtx.scale(headerScale, headerScale);
    let hx = -totalHeaderW / 2;

    if (dotsCount > 0 && stageInfo) {
      for (let d = 0; d < dotsCount; d++) {
        const dx = hx + dotR + d * dotGap;
        targetCtx.beginPath();
        targetCtx.arc(dx, 0, d === stageInfo.stageIndex ? dotR * 1.2 : dotR, 0, Math.PI * 2);
        targetCtx.fillStyle =
          d === stageInfo.stageIndex
            ? pal.accent
            : d < stageInfo.stageIndex
              ? pal.fg
              : pal.trackBg;
        targetCtx.fill();
      }
      hx += dotsTotalW;
    }

    targetCtx.textAlign = 'left';
    targetCtx.textBaseline = 'middle';
    targetCtx.fillStyle = pal.muted;
    targetCtx.font = metaFont;
    targetCtx.fillText(metaLine, hx, 0.5 * s);
    targetCtx.restore();

    // Nivel 2: Ecuación limpia y protagonista
    drawCleanFourierEquation(targetCtx, cx, by + 118 * s, s, cardW - 52 * s, telemetry, pal);

    // Nivel 3: Barra minimalista de progreso del ciclo t ∈ [0, 2π]
    const barMarginX = 28 * s;
    const barW = cardW - barMarginX * 2;
    const barH = Math.max(2.5, 3.5 * s);
    const barX = bx + barMarginX;
    const barY = by + cardH - 16 * s;

    targetCtx.fillStyle = pal.trackBg;
    targetCtx.beginPath();
    if (typeof targetCtx.roundRect === 'function') targetCtx.roundRect(barX, barY, barW, barH, 999);
    else targetCtx.rect(barX, barY, barW, barH);
    targetCtx.fill();

    if (localProg > 0.002) {
      targetCtx.fillStyle = pal.accent;
      targetCtx.beginPath();
      if (typeof targetCtx.roundRect === 'function') {
        targetCtx.roundRect(barX, barY, Math.max(barH, barW * localProg), barH, 999);
      } else {
        targetCtx.rect(barX, barY, Math.max(barH, barW * localProg), barH);
      }
      targetCtx.fill();
    }
  } else if (isProgressive && stageInfo) {
    const pillFont = `600 ${Math.round(23.5 * s)}px -apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, sans-serif`;
    targetCtx.font = pillFont;
    const tw = Math.min(width * 0.9, targetCtx.measureText(metaLine).width + 54 * s);
    const bh = 54 * s;
    const bx = cx - tw / 2;
    const cyPill = (isTallPortrait ? 50 : 38) * s;
    const by = cyPill - bh / 2;

    targetCtx.fillStyle = pal.pillBg;
    targetCtx.strokeStyle = pal.pillBorder;
    targetCtx.lineWidth = Math.max(1, 1 * s);
    targetCtx.beginPath();
    if (typeof targetCtx.roundRect === 'function') targetCtx.roundRect(bx, by, tw, bh, 999);
    else targetCtx.rect(bx, by, tw, bh);
    targetCtx.fill();
    targetCtx.stroke();

    targetCtx.textAlign = 'center';
    targetCtx.textBaseline = 'middle';
    targetCtx.fillStyle = pal.fg;
    targetCtx.fillText(metaLine, cx, cyPill + 0.5 * s, tw - 24 * s);
  }
  targetCtx.restore();
}

function appendShapeLoopSubpath(
  cctx: CanvasRenderingContext2D,
  exactPts: ReadonlyArray<ExactPointSample> | null,
  startIdx: number,
  endIdx: number,
  fallbackPts: ReadonlyArray<Point2D>,
): void {
  if (exactPts && startIdx >= 0 && endIdx - startIdx >= 2) {
    cctx.moveTo(exactPts[startIdx].x, exactPts[startIdx].y);
    for (let i = startIdx + 1; i <= endIdx; i++) {
      cctx.lineTo(exactPts[i].x, exactPts[i].y);
    }
    cctx.closePath();
    return;
  }
  if (fallbackPts && fallbackPts.length >= 3) {
    cctx.moveTo(fallbackPts[0].x, fallbackPts[0].y);
    for (let i = 1; i < fallbackPts.length; i++) {
      cctx.lineTo(fallbackPts[i].x, fallbackPts[i].y);
    }
    cctx.closePath();
  }
}

function traceShapePath(
  ctx: CanvasRenderingContext2D,
  sh: FourierStage['vectorShapes'][number],
  armPts: ReadonlyArray<ExactPointSample> | null,
): void {
  ctx.beginPath();
  appendShapeLoopSubpath(ctx, armPts, sh.outerStart, sh.outerEnd, sh.fallbackOuter);
  for (let h = 0; h < sh.holeRanges.length; h++) {
    const hr = sh.holeRanges[h];
    appendShapeLoopSubpath(ctx, armPts, hr.start, hr.end, hr.fallback);
  }
}

function drawCompletedFourierShapesTo(
  targetCtx: CanvasRenderingContext2D,
  stage: FourierStage | null,
  stageLocalProg: number,
  fillAlpha: number,
  renderMode: RenderMode,
  sharpCanvas: HTMLCanvasElement,
  compCanvas: HTMLCanvasElement,
  compCtx: CanvasRenderingContext2D,
  bufW: number,
  bufH: number,
  scale: number,
): void {
  if (isNoFillRenderMode(renderMode) || fillAlpha <= 0) return;
  const vectorShapes = stage && stage.vectorShapes ? stage.vectorShapes : null;
  if (!vectorShapes || vectorShapes.length === 0) {
    if (stage?.isFinal && stageLocalProg > 0.12) {
      const fade = Math.min(1, (stageLocalProg - 0.12) / 0.25);
      targetCtx.save();
      targetCtx.globalAlpha = fillAlpha * fade;
      targetCtx.drawImage(sharpCanvas, 0, 0);
      targetCtx.restore();
    }
    return;
  }
  const arms = stage!.arms;

  if (renderMode === 'photo_exact') {
    compCtx.save();
    compCtx.setTransform(1, 0, 0, 1, 0, 0);
    compCtx.clearRect(0, 0, bufW, bufH);
    compCtx.setTransform(scale, 0, 0, scale, 0, 0);

    let hasAny = false;
    for (let i = 0; i < vectorShapes.length; i++) {
      const sh = vectorShapes[i];
      const armPts = arms[sh.armIndex] ? arms[sh.armIndex].exactPoints : null;

      if (stageLocalProg < sh.closeProg) {
        // Ocultar regiones internas que aún no terminan de trazarse para que el padre no revele toda la foto de golpe
        if (hasAny && sh.depth > 0) {
          compCtx.globalCompositeOperation = 'destination-out';
          traceShapePath(compCtx, sh, armPts);
          compCtx.fillStyle = 'rgba(255, 255, 255, 1)';
          compCtx.fill('evenodd');
          compCtx.globalCompositeOperation = 'source-over';
        }
        continue;
      }

      hasAny = true;
      const bloomSpan = 0.055;
      const fade = Math.min(1.0, Math.max(0.0, (stageLocalProg - sh.closeProg) / bloomSpan));

      if (sh.depth > 0 && fade < 0.999) {
        compCtx.globalCompositeOperation = 'destination-out';
        traceShapePath(compCtx, sh, armPts);
        compCtx.fillStyle = 'rgba(255, 255, 255, 1)';
        compCtx.fill('evenodd');
        compCtx.globalCompositeOperation = 'source-over';
      }

      traceShapePath(compCtx, sh, armPts);
      compCtx.fillStyle = `rgba(255, 255, 255, ${fade.toFixed(3)})`;
      compCtx.fill('evenodd');
    }

    if (hasAny) {
      compCtx.setTransform(1, 0, 0, 1, 0, 0);
      compCtx.globalCompositeOperation = 'source-in';
      compCtx.drawImage(sharpCanvas, 0, 0);
      compCtx.globalCompositeOperation = 'source-over';
    }
    compCtx.restore();

    if (hasAny) {
      targetCtx.save();
      targetCtx.globalAlpha = fillAlpha;
      targetCtx.drawImage(compCanvas, 0, 0);
      if (stage?.isFinal && stageLocalProg > 0.94) {
        const fullBlend = Math.min(1, (stageLocalProg - 0.94) / 0.055);
        targetCtx.globalAlpha = fillAlpha * fullBlend;
        targetCtx.drawImage(sharpCanvas, 0, 0);
      }
      targetCtx.restore();
    }
    return;
  }

  targetCtx.save();
  targetCtx.setTransform(scale, 0, 0, scale, 0, 0);
  for (let i = 0; i < vectorShapes.length; i++) {
    const sh = vectorShapes[i];
    if (stageLocalProg < sh.closeProg) continue;
    const bloomSpan = 0.055;
    const fade = Math.min(1.0, Math.max(0.0, (stageLocalProg - sh.closeProg) / bloomSpan));
    const armPts = arms[sh.armIndex] ? arms[sh.armIndex].exactPoints : null;

    traceShapePath(targetCtx, sh, armPts);
    targetCtx.globalAlpha = fillAlpha * fade;
    targetCtx.fillStyle = sh.fillColor;
    targetCtx.fill('evenodd');
  }
  targetCtx.restore();
}

export interface CompositeFrameOptions {
  targetCtx: CanvasRenderingContext2D;
  linesCanvas: HTMLCanvasElement;
  sharpCanvas: HTMLCanvasElement;
  compCanvas: HTMLCanvasElement;
  compCtx: CanvasRenderingContext2D;
  bufW: number;
  bufH: number;
  logicalW: number;
  logicalH: number;
  scale: number;
  progress: number;
  fillAlpha: number;
  circleAlpha: number;
  strokeWidthPx?: number;
  bridgeStyle?: BridgeStyle;
  renderMode: RenderMode;
  canvasBg: string;
  showGhost: boolean;
  showFormula: boolean;
  topText?: string;
  watermark?: string;
  stageInfo: ResolvedTimeline | null;
  fallbackArms: ReadonlyArray<ArmSnapshot>;
  energyPct: number;
}

function smoothstep01(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

export function renderCompositeFrame(opts: CompositeFrameOptions): void {
  const {
    targetCtx,
    linesCanvas,
    sharpCanvas,
    compCanvas,
    compCtx,
    bufW,
    bufH,
    logicalW,
    logicalH,
    scale,
    progress,
    fillAlpha,
    circleAlpha,
    strokeWidthPx = 2.0,
    bridgeStyle = 'hidden',
    renderMode,
    canvasBg,
    showGhost,
    showFormula,
    topText = '',
    watermark = '',
    stageInfo,
    fallbackArms,
    energyPct,
  } = opts;

  const st = stageInfo ? stageInfo.stage : null;
  const stageLocalProg = stageInfo ? stageInfo.localProg : progress;
  const isFinalStage = !st || st.isFinal;
  const activeArms = st ? st.arms : fallbackArms;
  const uiScale = Math.min(logicalW / 720, logicalH / 760);

  targetCtx.save();
  targetCtx.setTransform(1, 0, 0, 1, 0, 0);
  targetCtx.fillStyle = canvasBg;
  targetCtx.fillRect(0, 0, bufW, bufH);

  if (showGhost && isFinalStage && !isNoFillRenderMode(renderMode)) {
    targetCtx.save();
    targetCtx.globalAlpha = 0.28;
    targetCtx.drawImage(sharpCanvas, 0, 0);
    targetCtx.restore();
  }

  if (isFinalStage && !isNoFillRenderMode(renderMode) && fillAlpha > 0) {
    drawCompletedFourierShapesTo(
      targetCtx,
      st,
      stageLocalProg,
      fillAlpha,
      renderMode,
      sharpCanvas,
      compCanvas,
      compCtx,
      bufW,
      bufH,
      scale,
    );
  }

  const linesAlpha =
    !isFinalStage && stageInfo?.isHolding && stageInfo.holdProg > 0.82
      ? Math.max(0.12, 1 - (stageInfo.holdProg - 0.82) / 0.18)
      : 1.0;
  if (linesAlpha < 0.999) {
    targetCtx.save();
    targetCtx.globalAlpha = linesAlpha;
    targetCtx.drawImage(linesCanvas, 0, 0);
    targetCtx.restore();
  } else {
    targetCtx.drawImage(linesCanvas, 0, 0);
  }
  targetCtx.restore();

  targetCtx.save();
  targetCtx.setTransform(scale, 0, 0, scale, 0, 0);

  const isLightBg = isLightCanvasBg(canvasBg);
  // Widened smoothstep tail fade prevents abrupt snap at 0.996 even at 4x playback speed
  const fadeAtEnd = stageInfo?.isHolding
    ? 1 - smoothstep01(stageInfo.holdProg / 0.35)
    : !isFinalStage
      ? 1.0
      : 1 - smoothstep01((stageLocalProg - 0.92) / 0.08);

  const shouldDrawPartialTail = Boolean(
    stageInfo &&
      !stageInfo.isHolding &&
      stageLocalProg < 0.9999 &&
      stageInfo.localStep >= 0 &&
      stageInfo.localStep < (activeArms[0]?.exactPoints.length ?? 0) - 1,
  );
  const drawEpicycles = circleAlpha > 0 && fadeAtEnd > 0.01;

  if ((drawEpicycles || shouldDrawPartialTail) && activeArms.length > 0) {
    const t = stageLocalProg * 2 * Math.PI;
    targetCtx.save();
    const strokeRgb = isLightBg ? '15, 23, 42' : '240, 248, 255';
    const armCount = activeArms.length;
    const jumpThresh = Math.max(48 * uiScale, Math.min(logicalW, logicalH) * 0.14);

    for (let a = 0; a < armCount; a++) {
      const arm = activeArms[a];
      const maxAcAmp = arm.epicycles.length > 1 ? arm.epicycles[1].amp : 0;
      const budget = getEpicycleVisualBudget(a, armCount, arm.epicycles.length, maxAcAmp, uiScale);
      let x = 0;
      let y = 0;
      const joints: Array<{ prevX: number; prevY: number; x: number; y: number; amp: number }> = [];

      for (let i = 0; i < arm.epicycles.length; i++) {
        const e = arm.epicycles[i];
        const prevX = x;
        const prevY = y;
        const ang = e.freq * t + e.phase;
        x += e.amp * Math.cos(ang);
        y += e.amp * Math.sin(ang);
        if (drawEpicycles && i > 0 && i < budget.maxVisual && e.amp > budget.minAmpJoint) {
          joints.push({ prevX, prevY, x, y, amp: e.amp });
        }
      }

      // Interpolate partial ink segment from last stamped integer step to exact continuous epicycle tip
      if (stageInfo && !stageInfo.isHolding && stageLocalProg < 0.9999) {
        const localStep = stageInfo.localStep;
        const pts = arm.exactPoints;
        if (localStep >= 0 && localStep < pts.length - 1) {
          const pPrev = pts[localStep];
          const pNext = pts[localStep + 1];
          const stepDist = Math.hypot(pNext.x - pPrev.x, pNext.y - pPrev.y);
          const tipDist = Math.hypot(x - pPrev.x, y - pPrev.y);
          if (stepDist <= jumpThresh && tipDist <= jumpThresh && tipDist > 0.05) {
            targetCtx.save();
            targetCtx.lineCap = 'round';
            targetCtx.lineJoin = 'round';
            if (!isFinalStage) {
              targetCtx.strokeStyle = isLightBg ? '#0284c7' : '#38bdf8';
              targetCtx.lineWidth = Math.max(1.6 * uiScale, strokeWidthPx * 1.05 * uiScale);
              targetCtx.beginPath();
              targetCtx.moveTo(pPrev.x, pPrev.y);
              targetCtx.lineTo(x, y);
              targetCtx.stroke();
            } else if (
              pNext.penDown &&
              pNext.color !== 'none' &&
              !(!pPrev.penDown && pPrev.isBridge && bridgeStyle === 'hidden')
            ) {
              targetCtx.strokeStyle = pNext.color;
              targetCtx.lineWidth = strokeWidthPx * uiScale;
              targetCtx.beginPath();
              targetCtx.moveTo(pPrev.x, pPrev.y);
              targetCtx.lineTo(x, y);
              targetCtx.stroke();
            } else if (pNext.isBridge && bridgeStyle !== 'hidden' && pNext.color !== 'none') {
              targetCtx.strokeStyle = pNext.color;
              if (bridgeStyle === 'faint') {
                targetCtx.globalAlpha = 0.22;
                targetCtx.lineWidth = Math.max(0.85 * uiScale, strokeWidthPx * 0.55 * uiScale);
              } else {
                targetCtx.lineWidth = strokeWidthPx * uiScale;
              }
              targetCtx.beginPath();
              targetCtx.moveTo(pPrev.x, pPrev.y);
              targetCtx.lineTo(x, y);
              targetCtx.stroke();
            }
            targetCtx.restore();
          }
        }
      }

      if (!drawEpicycles) continue;

      const ringAlpha = Math.min(0.95, circleAlpha * 0.62) * fadeAtEnd * budget.ringAlphaScale;
      targetCtx.strokeStyle = `rgba(${strokeRgb}, ${ringAlpha.toFixed(3)})`;
      targetCtx.lineWidth = (a === 0 ? 1.95 : 1.45) * uiScale;
      for (let i = 0; i < joints.length; i++) {
        const j = joints[i];
        if (j.amp > budget.minAmpCircle) {
          targetCtx.beginPath();
          targetCtx.arc(j.prevX, j.prevY, j.amp, 0, Math.PI * 2);
          targetCtx.stroke();
        }
      }

      const spokeAlpha = Math.min(0.98, circleAlpha * 0.92) * fadeAtEnd * budget.spokeAlphaScale;
      targetCtx.strokeStyle = `rgba(${strokeRgb}, ${spokeAlpha.toFixed(3)})`;
      targetCtx.lineWidth = (a === 0 ? 2.15 : 1.65) * uiScale;
      targetCtx.beginPath();
      for (let i = 0; i < joints.length; i++) {
        targetCtx.moveTo(joints[i].prevX, joints[i].prevY);
        targetCtx.lineTo(joints[i].x, joints[i].y);
      }
      targetCtx.stroke();

      const dotAlpha = Math.min(0.98, circleAlpha * 0.96) * fadeAtEnd * budget.spokeAlphaScale;
      targetCtx.fillStyle = `rgba(${strokeRgb}, ${dotAlpha.toFixed(3)})`;
      const maxDots = Math.min(joints.length, a === 0 ? 9 : 5);
      for (let i = 0; i < maxDots; i++) {
        targetCtx.beginPath();
        targetCtx.arc(joints[i].x, joints[i].y, (a === 0 ? 2.8 : 2.3) * uiScale, 0, Math.PI * 2);
        targetCtx.fill();
      }

      targetCtx.save();
      targetCtx.globalAlpha = fadeAtEnd;
      targetCtx.fillStyle = arm.tipColor;
      targetCtx.beginPath();
      targetCtx.arc(x, y, budget.tipRadius, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.restore();
    }
    targetCtx.restore();
  }

  drawFormulaBannerTo(targetCtx, logicalW, logicalH, canvasBg, showFormula, stageInfo, fallbackArms, energyPct);
  drawFourierTextOverlaysTo(targetCtx, logicalW, logicalH, canvasBg, showFormula, topText, watermark);
  targetCtx.restore();
}

function drawFourierTextOverlaysTo(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  canvasBg: CanvasBgMode | string,
  showFormula: boolean,
  topText: string,
  watermark: string,
): void {
  const s = Math.min(w, h) / 1080;
  const isLight = isLightCanvasBg(canvasBg);
  const titleLines = (topText || '').split('\n').filter((l) => l.trim().length > 0);
  if (titleLines.length > 0) {
    ctx.save();
    const isPortrait = h / Math.max(1, w) >= 1.25;
    const fontSize = Math.round((isPortrait ? 56 : 50) * s);
    ctx.font = `900 ${fontSize}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4, Math.round(12 * s));
    ctx.strokeStyle = isLight ? 'rgba(255, 255, 255, 0.92)' : 'rgba(0, 0, 0, 0.9)';
    ctx.fillStyle = isLight ? '#0f172a' : '#ffffff';
    const startY = showFormula ? (isPortrait ? h * 0.165 : h * 0.242) : isPortrait ? h * 0.08 : h * 0.085;
    const lh = fontSize * 1.1;
    const maxW = w * 0.88;
    titleLines.forEach((line, i) => {
      const y = startY + i * lh;
      ctx.strokeText(line, w / 2, y, maxW);
      ctx.fillText(line, w / 2, y, maxW);
    });
    ctx.restore();
  }

  const wm = (watermark || '').trim();
  if (wm.length > 0) {
    ctx.save();
    const wmSize = Math.round(28 * s);
    ctx.font = `800 ${wmSize}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, Math.round(6 * s));
    ctx.strokeStyle = isLight ? 'rgba(255, 255, 255, 0.85)' : 'rgba(0, 0, 0, 0.78)';
    ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.85)' : 'rgba(255, 255, 255, 0.88)';
    ctx.strokeText(wm, w / 2, h * 0.955, w * 0.88);
    ctx.fillText(wm, w / 2, h * 0.955, w * 0.88);
    ctx.restore();
  }
}

const fgMaskCheckerCache = new WeakMap<Uint8Array, HTMLCanvasElement>();

function getOrBuildMaskExteriorChecker(
  fgMask: Uint8Array,
  pw: number,
  ph: number,
  isDarkBg: boolean,
): HTMLCanvasElement {
  const existing = fgMaskCheckerCache.get(fgMask);
  if (existing && existing.width === pw && existing.height === ph && existing.dataset.dark === (isDarkBg ? '1' : '0')) {
    return existing;
  }
  const c = document.createElement('canvas');
  c.width = pw;
  c.height = ph;
  c.dataset.dark = isDarkBg ? '1' : '0';
  const cctx = c.getContext('2d')!;
  const img = cctx.createImageData(pw, ph);
  const d = img.data;
  const tile = Math.max(8, Math.round(Math.min(pw, ph) / 24));
  const cA = isDarkBg ? [28, 30, 36] : [241, 245, 249];
  const cB = isDarkBg ? [38, 41, 50] : [226, 232, 240];
  for (let y = 0; y < ph; y++) {
    const ry = Math.floor(y / tile);
    for (let x = 0; x < pw; x++) {
      const idx = y * pw + x;
      if (fgMask[idx]) continue;
      const o = idx * 4;
      const useA = (((x / tile) | 0) + ry) % 2 === 0;
      const col = useA ? cA : cB;
      d[o] = col[0];
      d[o + 1] = col[1];
      d[o + 2] = col[2];
      d[o + 3] = 255;
    }
  }
  cctx.putImageData(img, 0, 0);
  fgMaskCheckerCache.set(fgMask, c);
  return c;
}

function drawPreviewStageShapesAndArms(
  ctx: CanvasRenderingContext2D,
  stage: FourierStage,
  ox: number,
  oy: number,
  sc: number,
  uiScale: number,
  renderMode: RenderMode,
  colorPref: string,
  fillAlpha: number,
  strokeW: number,
  bridgeStyle: BridgeStyle,
): void {
  const noFill = isNoFillRenderMode(renderMode);
  const arms = stage.arms;
  if (!noFill && renderMode === 'tiktok_exact' && stage.vectorShapes.length > 0 && fillAlpha > 0) {
    ctx.save();
    ctx.globalAlpha = fillAlpha;
    for (let i = 0; i < stage.vectorShapes.length; i++) {
      const sh = stage.vectorShapes[i];
      const armPts = arms[sh.armIndex] ? arms[sh.armIndex].exactPoints : null;
      ctx.beginPath();
      const appendLoop = (startIdx: number, endIdx: number, fb: ReadonlyArray<Point2D>) => {
        if (armPts && startIdx >= 0 && endIdx - startIdx >= 2) {
          ctx.moveTo(armPts[startIdx].x * sc + ox, armPts[startIdx].y * sc + oy);
          for (let k = startIdx + 1; k <= endIdx; k++) {
            ctx.lineTo(armPts[k].x * sc + ox, armPts[k].y * sc + oy);
          }
          ctx.closePath();
        } else if (fb && fb.length >= 3) {
          ctx.moveTo(fb[0].x * sc + ox, fb[0].y * sc + oy);
          for (let k = 1; k < fb.length; k++) {
            ctx.lineTo(fb[k].x * sc + ox, fb[k].y * sc + oy);
          }
          ctx.closePath();
        }
      };
      appendLoop(sh.outerStart, sh.outerEnd, sh.fallbackOuter);
      for (let h = 0; h < sh.holeRanges.length; h++) {
        const hr = sh.holeRanges[h];
        appendLoop(hr.start, hr.end, hr.fallback);
      }
      ctx.fillStyle = sh.fillColor;
      ctx.fill('evenodd');
    }
    ctx.restore();
  }

  const hideStroke = !noFill && colorPref === 'none';
  if (hideStroke) return;

  const boxW = ctx.canvas.width / Math.max(0.1, uiScale);
  const boxH = ctx.canvas.height / Math.max(0.1, uiScale);
  const jumpThresh = Math.max(48, Math.min(boxW, boxH) * 0.14) * uiScale;
  const baseLw = Math.max(0.9 * uiScale, strokeW * uiScale);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let a = 0; a < arms.length; a++) {
    const pts = arms[a].exactPoints;
    if (pts.length < 2) continue;

    for (let step = 1; step < pts.length; step++) {
      const pPrev = pts[step - 1];
      const pCurr = pts[step];
      const x0 = pPrev.x * sc + ox;
      const y0 = pPrev.y * sc + oy;
      const x1 = pCurr.x * sc + ox;
      const y1 = pCurr.y * sc + oy;
      if (Math.hypot(x1 - x0, y1 - y0) > jumpThresh) continue;

      if (pCurr.penDown) {
        if (pCurr.color === 'none') continue;
        if (!pPrev.penDown && pPrev.isBridge && bridgeStyle === 'hidden') continue;
        ctx.strokeStyle = pCurr.color;
        ctx.lineWidth = baseLw;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        if (step === pts.length - 1 && pts[0].penDown) {
          const sx = pts[0].x * sc + ox;
          const sy = pts[0].y * sc + oy;
          const dClose = Math.hypot(sx - x1, sy - y1);
          if (dClose > 0.25 && dClose <= jumpThresh) ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      } else if (pCurr.isBridge && bridgeStyle !== 'hidden') {
        if (pCurr.color === 'none') continue;
        ctx.save();
        ctx.strokeStyle = pCurr.color;
        if (bridgeStyle === 'faint') {
          ctx.globalAlpha = 0.22;
          ctx.lineWidth = Math.max(0.85 * uiScale, strokeW * 0.55 * uiScale);
        } else {
          ctx.lineWidth = baseLw;
        }
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

function drawExtractedFinalPreview(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  sc: number,
  boxW: number,
  boxH: number,
  uiScale: number,
  extraction: ExtractionResult,
  renderMode: RenderMode,
  colorPref: string,
  canvasBg: string,
  fillAlpha: number,
  strokeW: number,
  previewStage: FourierStage | null = null,
  bridgeStyle: BridgeStyle = 'hidden',
): void {
  const isDarkBg = !isLightCanvasBg(canvasBg);
  const { posterCanvas, filledShapes = [], fgMask, hasMaskCut, pw, ph } = extraction;
  const noFill = isNoFillRenderMode(renderMode);

  // Solo mostrar damero estrictamente en píxeles de fondo recortados/transparentes, jamás bajo relleno vacío
  if (hasMaskCut && fgMask) {
    const maskChecker = getOrBuildMaskExteriorChecker(fgMask, pw, ph, isDarkBg);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(maskChecker, ox, oy, boxW, boxH);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = isDarkBg ? 'rgba(148, 163, 184, 0.22)' : 'rgba(15, 23, 42, 0.16)';
    ctx.lineWidth = Math.max(1, uiScale);
    ctx.setLineDash([6 * uiScale, 5 * uiScale]);
    ctx.strokeRect(ox, oy, boxW, boxH);
    ctx.restore();
  }

  // En foto HD el relleno raster subyacente coincide con sharpCanvas final
  if (renderMode === 'photo_exact' && posterCanvas && fillAlpha > 0) {
    ctx.save();
    ctx.globalAlpha = fillAlpha;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(posterCanvas, ox, oy, boxW, boxH);
    ctx.restore();
  }

  if (previewStage) {
    drawPreviewStageShapesAndArms(
      ctx,
      previewStage,
      ox,
      oy,
      sc,
      uiScale,
      renderMode,
      colorPref,
      fillAlpha,
      strokeW,
      bridgeStyle,
    );
    return;
  }

  // Fallback rápido antes de que termine el primer frame FFT de vista previa
  if (!noFill && renderMode === 'tiktok_exact' && filledShapes.length > 0 && fillAlpha > 0) {
    ctx.save();
    const sorted = filledShapes.slice().sort((a, b) => a.depth - b.depth || b.area - a.area || a.id - b.id);
    ctx.globalAlpha = fillAlpha;
    for (let i = 0; i < sorted.length; i++) {
      const sh = sorted[i];
      if (!sh.outerLoop || sh.outerLoop.length < 3) continue;
      ctx.beginPath();
      for (let k = 0; k < sh.outerLoop.length; k++) {
        const px = sh.outerLoop[k].x * sc + ox;
        const py = sh.outerLoop[k].y * sc + oy;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      for (let h = 0; h < sh.holes.length; h++) {
        const hole = sh.holes[h];
        if (!hole || hole.length < 3) continue;
        for (let k = 0; k < hole.length; k++) {
          const px = hole[k].x * sc + ox;
          const py = hole[k].y * sc + oy;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      }
      ctx.fillStyle = sh.fillColor;
      ctx.fill('evenodd');
    }
    ctx.restore();
  } else if (!noFill && posterCanvas && fillAlpha > 0 && renderMode !== 'photo_exact') {
    ctx.save();
    ctx.globalAlpha = fillAlpha;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(posterCanvas, ox, oy, boxW, boxH);
    ctx.restore();
  }

  const hideStroke = !noFill && colorPref === 'none';
  if (!hideStroke) {
    ctx.save();
    ctx.lineWidth = Math.max(0.9 * uiScale, strokeW * uiScale);
    strokeExtractionVectorsTo(
      ctx,
      extraction,
      sc,
      ox,
      oy,
      colorPref,
      renderMode,
      canvasBg,
      fillAlpha,
    );
    ctx.restore();
  }
}

export function renderSourcePreviewTab(
  targetCtx: CanvasRenderingContext2D,
  bufW: number,
  bufH: number,
  logicalW: number,
  logicalH: number,
  scale: number,
  viewTab: StageTab,
  isComparingOriginal: boolean,
  sourceCanvas: HTMLCanvasElement | null,
  extraction: ExtractionResult | null,
  canvasBg: string,
  revealMode: string,
  showFormula: boolean,
  renderMode: RenderMode,
  colorPref: string,
  fillAlpha: number,
  strokeW: number,
  previewStage: FourierStage | null = null,
  bridgeStyle: BridgeStyle = 'hidden',
): MaskViewLayout | null {
  targetCtx.save();
  targetCtx.setTransform(1, 0, 0, 1, 0, 0);
  targetCtx.fillStyle = canvasBg;
  targetCtx.fillRect(0, 0, bufW, bufH);
  targetCtx.restore();
  if (!sourceCanvas) return null;

  targetCtx.save();
  targetCtx.setTransform(scale, 0, 0, scale, 0, 0);

  const baseTop = computeStageTopPad(logicalW, logicalH, revealMode, showFormula);
  const topPad = viewTab === 'mask' ? Math.max(baseTop, logicalH * 0.065) : baseTop;
  const availW = logicalW * 0.9;
  const availH = logicalH - topPad - logicalH * 0.065;
  const uiScale = getUiScale(logicalW, logicalH);

  if (viewTab === 'mask' && isComparingOriginal && extraction) {
    const { pw, ph } = extraction;
    let outLayout: MaskViewLayout | null = null;
    renderSideBySideCompare({
      ctx: targetCtx,
      logicalW,
      logicalH,
      uiScale,
      canvasBg,
      leftTitle: 'ORIGINAL',
      rightTitle: 'FOURIER FINAL',
      topInset: topPad,
      contentAspect: pw / Math.max(1, ph),
      drawLeft: (box) => {
        const sw = sourceCanvas.width;
        const sh = sourceCanvas.height;
        const scOrig = Math.min(box.w / sw, box.h / sh);
        const dw = sw * scOrig;
        const dh = sh * scOrig;
        const dx = box.x + (box.w - dw) * 0.5;
        const dy = box.y + (box.h - dh) * 0.5;
        targetCtx.save();
        targetCtx.imageSmoothingEnabled = true;
        targetCtx.imageSmoothingQuality = 'high';
        targetCtx.drawImage(sourceCanvas, dx, dy, dw, dh);
        targetCtx.restore();
      },
      drawRight: (box) => {
        const scPreview = Math.min(box.w / pw, box.h / ph);
        const pwBox = pw * scPreview;
        const phBox = ph * scPreview;
        const oxPrev = box.x + (box.w - pwBox) * 0.5;
        const oyPrev = box.y + (box.h - phBox) * 0.5;
        outLayout = { pw, ph, sc: scPreview, ox: oxPrev, oy: oyPrev, logicalW, logicalH };
        drawExtractedFinalPreview(
          targetCtx,
          oxPrev,
          oyPrev,
          scPreview,
          pwBox,
          phBox,
          uiScale,
          extraction,
          renderMode,
          colorPref,
          canvasBg,
          fillAlpha,
          strokeW,
          previewStage,
          bridgeStyle,
        );
      },
    });
    targetCtx.restore();
    return outLayout;
  }

  let maskLayout: MaskViewLayout | null = null;
  if (extraction) {
    const { pw, ph } = extraction;
    const sc = Math.min(availW / pw, availH / ph);
    maskLayout = {
      pw,
      ph,
      sc,
      ox: (logicalW - pw * sc) / 2,
      oy: topPad + (availH - ph * sc) / 2,
      logicalW,
      logicalH,
    };
  }

  if (viewTab === 'original' || !extraction) {
    const sw = sourceCanvas.width;
    const sh = sourceCanvas.height;
    const sc = Math.min(availW / sw, availH / sh);
    const ox = (logicalW - sw * sc) / 2;
    const oy = topPad + (availH - sh * sc) / 2;
    targetCtx.imageSmoothingEnabled = true;
    targetCtx.imageSmoothingQuality = 'high';
    targetCtx.drawImage(sourceCanvas, ox, oy, sw * sc, sh * sc);
    targetCtx.restore();
    return maskLayout || { pw: sw, ph: sh, sc, ox, oy, logicalW, logicalH };
  }

  const { pw, ph } = extraction;
  const sc = Math.min(availW / pw, availH / ph);
  const ox = (logicalW - pw * sc) / 2;
  const oy = topPad + (availH - ph * sc) / 2;
  maskLayout = { pw, ph, sc, ox, oy, logicalW, logicalH };

  drawExtractedFinalPreview(
    targetCtx,
    ox,
    oy,
    sc,
    pw * sc,
    ph * sc,
    uiScale,
    extraction,
    renderMode,
    colorPref,
    canvasBg,
    fillAlpha,
    strokeW,
    previewStage,
    bridgeStyle,
  );

  targetCtx.restore();
  return maskLayout;
}
