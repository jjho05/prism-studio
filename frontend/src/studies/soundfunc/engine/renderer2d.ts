import type { ResolvedTheme } from '../../../shared/theme';
import type {
  CompiledFormulaModel,
  FormulaEvalState,
  FormulaLine,
  SoundFuncConfig,
  SoundFuncTheme,
} from '../types/soundfunc';

interface ThemePalette {
  bg: string;
  grid: string;
  axis: string;
  axisLabel: string;
  curveMelody: string;
  curveBass: string;
  curveDrum: string;
  dotCore: string;
  dotHalo: string;
  titleColor: string;
  bpmColor: string;
  formulaInk: string;
  highlightBg: string;
  highlightText: string;
  watermark: string;
}

const PALETTES: Record<Exclude<SoundFuncTheme, 'auto'>, ThemePalette> = {
  paper: {
    bg: '#f2f2ef',
    grid: 'rgba(15, 23, 42, 0.055)',
    axis: '#2c2c2c',
    axisLabel: '#1f2937',
    curveMelody: '#18181b',
    curveBass: '#18181b',
    curveDrum: 'rgba(24, 24, 27, 0.82)',
    dotCore: '#111111',
    dotHalo: 'rgba(17, 17, 17, 0.20)',
    titleColor: '#141414',
    bpmColor: '#4b5563',
    formulaInk: '#18181b',
    highlightBg: '#161618',
    highlightText: '#fafaf9',
    watermark: 'rgba(24, 24, 27, 0.36)',
  },
  cream: {
    bg: '#f8f2e4',
    grid: 'rgba(92, 68, 42, 0.06)',
    axis: '#3e2d1d',
    axisLabel: '#3b2817',
    curveMelody: '#1f160e',
    curveBass: '#10b981',
    curveDrum: 'rgba(31, 22, 14, 0.78)',
    dotCore: '#1f160e',
    dotHalo: 'rgba(16, 185, 129, 0.28)',
    titleColor: '#1c140c',
    bpmColor: '#6d5742',
    formulaInk: '#23180f',
    highlightBg: '#1c140c',
    highlightText: '#faf3e4',
    watermark: 'rgba(31, 22, 14, 0.34)',
  },
  dark: {
    bg: '#0c0f16',
    grid: 'rgba(148, 163, 184, 0.075)',
    axis: '#cbd5e1',
    axisLabel: '#e2e8f0',
    curveMelody: '#f8fafc',
    curveBass: '#34d399',
    curveDrum: 'rgba(248, 250, 252, 0.72)',
    dotCore: '#34d399',
    dotHalo: 'rgba(52, 211, 153, 0.28)',
    titleColor: '#f8fafc',
    bpmColor: '#94a3b8',
    formulaInk: '#e2e8f0',
    highlightBg: '#10b981',
    highlightText: '#04120d',
    watermark: 'rgba(226, 232, 240, 0.30)',
  },
  slate: {
    bg: '#131b26',
    grid: 'rgba(148, 197, 255, 0.065)',
    axis: '#94a3b8',
    axisLabel: '#e2e8f0',
    curveMelody: '#7dd3fc',
    curveBass: '#34d399',
    curveDrum: 'rgba(226, 232, 240, 0.72)',
    dotCore: '#f8fafc',
    dotHalo: 'rgba(56, 189, 248, 0.28)',
    titleColor: '#f1f5f9',
    bpmColor: '#94a3b8',
    formulaInk: '#e2e8f0',
    highlightBg: '#e2e8f0',
    highlightText: '#0f172a',
    watermark: 'rgba(226, 232, 240, 0.30)',
  },
};

function hexToRgba(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function resolvePalette(
  theme: SoundFuncTheme,
  appTheme: ResolvedTheme,
  config: SoundFuncConfig,
): ThemePalette {
  const base =
    theme === 'auto'
      ? appTheme === 'dark'
        ? PALETTES.dark
        : PALETTES.paper
      : PALETTES[theme] || PALETTES.paper;

  const hasBg = Boolean(config.canvasBgColor && config.canvasBgColor !== 'auto');
  const hasText = Boolean(config.textColor && config.textColor !== 'auto');
  const hasAccent = Boolean(config.accentColor && config.accentColor !== 'auto');
  if (!hasBg && !hasText && !hasAccent) return base;

  return {
    ...base,
    bg: hasBg ? config.canvasBgColor : base.bg,
    titleColor: hasText ? config.textColor : base.titleColor,
    formulaInk: hasText ? config.textColor : base.formulaInk,
    axisLabel: hasText ? config.textColor : base.axisLabel,
    bpmColor: hasText ? hexToRgba(config.textColor, 0.72) : base.bpmColor,
    watermark: hasText ? hexToRgba(config.textColor, 0.38) : base.watermark,
    curveMelody: hasText ? config.textColor : base.curveMelody,
    curveBass: hasAccent ? config.accentColor : base.curveBass,
    dotCore: hasAccent ? config.accentColor : base.dotCore,
    dotHalo: hasAccent ? hexToRgba(config.accentColor, 0.28) : base.dotHalo,
    highlightBg: hasAccent ? config.accentColor : base.highlightBg,
    highlightText: hasAccent
      ? (() => {
          const m = /^#([0-9a-f]{6})$/i.exec(config.accentColor.trim());
          if (!m) return base.highlightText;
          const n = parseInt(m[1], 16);
          const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
          return lum > 145 ? '#0b0d12' : '#f8fafc';
        })()
      : base.highlightText,
  };
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawAxisArrow(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  angleRad: number,
  size: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.rotate(angleRad);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size * 1.45, -size * 0.52);
  ctx.lineTo(-size * 1.15, 0);
  ctx.lineTo(-size * 1.45, size * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

interface MeasuredChunk {
  text: string;
  active: boolean;
  width: number;
}

function drawFormulaSheet(params: {
  ctx: CanvasRenderingContext2D;
  lines: FormulaLine[];
  evalState: FormulaEvalState;
  centerX: number;
  topY: number;
  maxWidth: number;
  maxHeight: number;
  baseFontPx: number;
  palette: ThemePalette;
}): void {
  const { ctx, lines, evalState, centerX, topY, maxWidth, maxHeight, baseFontPx, palette } = params;
  const fontStack = `"Cambria Math", "STIX Two Math", "Georgia", "Times New Roman", serif`;

  const layoutAtFontSize = (fontPx: number) => {
    ctx.font = `${fontPx}px ${fontStack}`;
    const lineSpacing = fontPx * 1.42;
    const padX = fontPx * 0.14;
    const activeGap = fontPx * 0.04;
    const activeExtraW = padX * 2 + activeGap;
    const visualRows: MeasuredChunk[][] = [];

    for (const line of lines) {
      const subParts: Array<{ text: string; active: boolean }> = [];
      for (const tok of line.tokens) {
        const isAct = tok.isActive(evalState);
        if (tok.text.length <= 24) {
          subParts.push({ text: tok.text, active: isAct });
        } else {
          const splitPieces = tok.text.split(/(?<=, )|(?<= [+\-*/=] )/);
          for (const p of splitPieces) {
            if (p) subParts.push({ text: p, active: isAct });
          }
        }
      }

      let currentRow: MeasuredChunk[] = [];
      let currentRowW = 0;

      for (const part of subParts) {
        const w = ctx.measureText(part.text).width;
        const padExtra = part.active ? activeExtraW : 0;
        if (currentRow.length > 0 && currentRowW + w + padExtra > maxWidth) {
          visualRows.push(currentRow);
          currentRow = [];
          currentRowW = 0;
        }
        currentRow.push({ text: part.text, active: part.active, width: w });
        currentRowW += w + padExtra;
      }
      if (currentRow.length > 0) {
        visualRows.push(currentRow);
      }
    }

    return { visualRows, lineSpacing, padX, activeGap, activeExtraW };
  };

  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  let fontPx = baseFontPx;
  let layout = layoutAtFontSize(fontPx);
  const minFontPx = Math.max(9.5, baseFontPx * 0.68);
  while (layout.visualRows.length * layout.lineSpacing > maxHeight && fontPx > minFontPx) {
    fontPx = Math.max(minFontPx, fontPx * 0.88);
    layout = layoutAtFontSize(fontPx);
    if (fontPx <= minFontPx) break;
  }

  const maxVisibleRows = Math.max(3, Math.floor(maxHeight / layout.lineSpacing));
  const drawnRows = layout.visualRows.slice(0, maxVisibleRows);

  drawnRows.forEach((row, rIdx) => {
    const rowY = topY + rIdx * layout.lineSpacing + layout.lineSpacing * 0.45;
    let totalW = 0;
    for (const seg of row) {
      totalW += seg.width + (seg.active ? layout.activeExtraW : 0);
    }
    let cursorX = centerX - totalW * 0.5;

    for (const seg of row) {
      if (seg.active) {
        const boxW = seg.width + layout.padX * 2;
        const boxH = fontPx * 1.18;
        ctx.fillStyle = palette.highlightBg;
        roundRectPath(ctx, cursorX, rowY - boxH * 0.5, boxW, boxH, fontPx * 0.18);
        ctx.fill();

        ctx.fillStyle = palette.highlightText;
        ctx.fillText(seg.text, cursorX + layout.padX, rowY);
        cursorX += boxW + layout.activeGap;
      } else {
        ctx.fillStyle = palette.formulaInk;
        ctx.fillText(seg.text, cursorX, rowY);
        cursorX += seg.width;
      }
    }
  });

  ctx.restore();
}

export function renderSoundFuncFrame(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  model: CompiledFormulaModel;
  config: SoundFuncConfig;
  currentTimeSec: number;
  resolvedAppTheme: ResolvedTheme;
}): void {
  const { ctx, width, height, model, config, currentTimeSec, resolvedAppTheme } = params;
  const palette = resolvePalette(config.graphTheme, resolvedAppTheme, config);
  const { score } = model;

  ctx.save();
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  const isWide = width > height * 1.2;
  const isSquare = !isWide && width / height > 0.85;
  const unit = Math.min(width, height);

  // 1. Header zone
  const topPad = isWide ? height * 0.06 : height * 0.055;
  let cursorY = topPad;

  const titleText = (config.topTitle || '').trim();
  if (titleText) {
    const titleLines = titleText.split('\n').slice(0, 2);
    const titlePx = Math.round(unit * (isWide ? 0.048 : isSquare ? 0.048 : 0.052));
    ctx.font = `700 ${titlePx}px "Inter", system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = palette.titleColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const line of titleLines) {
      ctx.fillText(line, width * 0.5, cursorY, width * 0.9);
      cursorY += titlePx * 1.15;
    }
  }

  if (config.showBpm) {
    const bpmPx = Math.round(unit * (isWide ? 0.025 : 0.027));
    ctx.font = `600 ${bpmPx}px "Inter", system-ui, sans-serif`;
    ctx.fillStyle = palette.bpmColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const effBpm = (score.bpm * Math.max(0.25, config.playbackSpeed)).toFixed(1).replace(/\.0$/, '');
    const span = model.kind === 'formula' ? model.halfSpanX : 8;
    const subReadout = model.kind === 'formula' ? `${effBpm} BPM · x ∈ [-${span}, ${span}]` : `${effBpm} BPM`;
    ctx.fillText(subReadout, width * 0.5, cursorY + unit * 0.012);
    cursorY += bpmPx * 1.65;
  } else {
    cursorY += unit * 0.015;
  }

  // 2. Formula footer allocation
  const bottomReserve = config.showFormulas
    ? isWide
      ? height * 0.255
      : isSquare
        ? height * 0.24
        : height * 0.255
    : height * 0.06;

  const plotLeft = width * (isWide ? 0.06 : 0.055);
  const plotRight = width * (isWide ? 0.94 : 0.945);
  const plotTop = cursorY + height * 0.015;
  const plotBottom = height - bottomReserve - height * 0.015;
  const plotW = Math.max(120, plotRight - plotLeft);
  const plotH = Math.max(120, plotBottom - plotTop);

  const curX = model.timeToX(currentTimeSec);
  const evalState = model.evalStateAt(curX);

  const halfSpan = model.halfSpanX;
  const zoom = Math.max(0.65, Math.min(1.6, config.cameraZoom || 1));
  let xMin: number;
  let xMax: number;

  if (config.cameraMode === 'scroll') {
    const visibleHalfX = (isWide ? 7.2 : 4.8) / zoom;
    const center = Math.max(
      -halfSpan + visibleHalfX * 0.72,
      Math.min(halfSpan - visibleHalfX * 0.28, curX + visibleHalfX * 0.12),
    );
    xMin = center - visibleHalfX;
    xMax = center + visibleHalfX;
  } else {
    const spanPad = Math.max(halfSpan, isWide ? 8.6 : 7.6) * 1.08;
    const visibleHalf = spanPad / zoom;
    xMin = -visibleHalf;
    xMax = visibleHalf;
  }

  const yRangeHalf = 4.6 / Math.sqrt(zoom);
  const yMin = -yRangeHalf;
  const yMax = yRangeHalf;

  const mapX = (xVal: number): number =>
    plotLeft + ((xVal - xMin) / Math.max(0.001, xMax - xMin)) * plotW;
  const mapY = (yVal: number): number =>
    plotBottom - ((yVal - yMin) / Math.max(0.001, yMax - yMin)) * plotH;

  ctx.save();
  ctx.beginPath();
  ctx.rect(plotLeft, plotTop, plotW, plotH);
  ctx.clip();

  // Mathematical gridlines
  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = Math.max(1, unit * 0.0014);
  for (let gx = Math.ceil(xMin); gx <= Math.floor(xMax); gx++) {
    if (gx === 0) continue;
    const sx = mapX(gx);
    ctx.beginPath();
    ctx.moveTo(sx, plotTop);
    ctx.lineTo(sx, plotBottom);
    ctx.stroke();
  }
  for (let gy = Math.ceil(yMin); gy <= Math.floor(yMax); gy++) {
    if (gy === 0) continue;
    const sy = mapY(gy);
    ctx.beginPath();
    ctx.moveTo(plotLeft, sy);
    ctx.lineTo(plotRight, sy);
    ctx.stroke();
  }

  // X & Y Cartesian axes + arrowheads
  const originX = mapX(0);
  const originY = mapY(0);
  const axisWidth = Math.max(1.4, unit * 0.0024);
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = axisWidth;

  if (originY >= plotTop && originY <= plotBottom) {
    ctx.beginPath();
    ctx.moveTo(plotLeft + 4, originY);
    ctx.lineTo(plotRight - 6, originY);
    ctx.stroke();
    drawAxisArrow(ctx, plotRight - 3, originY, 0, Math.max(6, unit * 0.011), palette.axis);
  }
  if (originX >= plotLeft && originX <= plotRight) {
    ctx.beginPath();
    ctx.moveTo(originX, plotBottom - 4);
    ctx.lineTo(originX, plotTop + 8);
    ctx.stroke();
    drawAxisArrow(ctx, originX, plotTop + 5, -Math.PI * 0.5, Math.max(6, unit * 0.011), palette.axis);

    const axisFontPx = Math.round(unit * 0.029);
    ctx.font = `italic 600 ${axisFontPx}px "Cambria Math", "Georgia", serif`;
    ctx.fillStyle = palette.axisLabel;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('y', originX - unit * 0.016, plotTop + unit * 0.01);
  }

  if (config.showWatermark && config.watermark.trim()) {
    const wmPx = Math.round(unit * 0.023);
    ctx.font = `500 ${wmPx}px "Inter", system-ui, sans-serif`;
    ctx.fillStyle = palette.watermark;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    const wmY = originY >= plotTop + 30 && originY <= plotBottom - 20 ? originY - unit * 0.012 : plotBottom - unit * 0.012;
    ctx.fillText(config.watermark.trim(), plotRight - unit * 0.018, wmY);
  }

  const drawStart = Math.max(-halfSpan, xMin);
  const drawEnd = Math.min(curX, xMax);

  if (drawEnd > drawStart) {
    const sampleCount =
      model.kind === 'formula'
        ? Math.max(3600, Math.round(plotW * 3.5))
        : Math.max(900, Math.round(plotW * 2.2), score.totalSteps * 32);
    const dx = (drawEnd - drawStart) / sampleCount;

    const traceCurve = (
      fn: (x: number) => number | null,
      strokeColor: string,
      lineWidth: number,
      breakOnStep: boolean,
    ) => {
      ctx.save();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();

      let inPath = false;
      let prevStep = -9999;
      let prevYVal = 0;

      for (let i = 0; i <= sampleCount; i++) {
        const xVal = drawStart + i * dx;
        const yVal = fn(xVal);
        if (yVal === null || !Number.isFinite(yVal)) {
          inPath = false;
          continue;
        }
        // Prevent canvas extreme coordinate artifacts and vertical asymptote cross-lines (e.g. tan(x^3/20))
        if (inPath && Math.abs(yVal - prevYVal) > 5.2 && ((yVal > 0 && prevYVal < 0) || (yVal < 0 && prevYVal > 0))) {
          inPath = false;
        }
        const curStepFloor = Math.floor(score.stepsPerBeat * (xVal + halfSpan));
        if (breakOnStep && inPath && curStepFloor !== prevStep) {
          inPath = false;
        }

        const clampedY = Math.max(yMin - 3.5, Math.min(yMax + 3.5, yVal));
        const sx = mapX(xVal);
        const sy = mapY(clampedY);
        if (!inPath) {
          ctx.moveTo(sx, sy);
          inPath = true;
        } else {
          ctx.lineTo(sx, sy);
        }
        prevStep = curStepFloor;
        prevYVal = yVal;
      }

      ctx.stroke();
      ctx.restore();
    };

    const curveLineW = Math.max(1.8, unit * 0.0033);
    if (model.evalDrumY) {
      traceCurve(model.evalDrumY, palette.curveDrum, curveLineW * 0.9, true);
    }
    traceCurve(model.evalY, palette.curveMelody, curveLineW, model.kind === 'score');
    traceCurve(model.evalY2, palette.curveBass, curveLineW * 0.96, false);
  }

  const curSX = mapX(curX);
  // Crisp subtle vertical playhead line spanning the plot window
  if (curSX >= plotLeft && curSX <= plotRight) {
    const bgHex = /^#([0-9a-f]{6})$/i.exec(palette.bg.trim());
    const bgIsDark = bgHex
      ? (() => {
          const n = parseInt(bgHex[1], 16);
          return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 128;
        })()
      : false;
    ctx.save();
    ctx.strokeStyle = palette.dotCore;
    ctx.globalAlpha = bgIsDark ? 0.26 : 0.17;
    ctx.lineWidth = Math.max(1.2, unit * 0.002);
    ctx.beginPath();
    ctx.moveTo(curSX, plotTop);
    ctx.lineTo(curSX, plotBottom);
    ctx.stroke();
    ctx.restore();
  }

  const findTrailingFadeDot = (
    fn: (x: number) => number | null,
    lookbackSpanX: number,
  ): { yVal: number; fade: number } | null => {
    const samples = 8;
    for (let i = 1; i <= samples; i++) {
      const frac = i / samples;
      const sampleX = curX - frac * lookbackSpanX;
      if (sampleX < -halfSpan) break;
      const y = fn(sampleX);
      if (y !== null && Number.isFinite(y) && Math.abs(y) <= yMax * 1.45) {
        const inv = 1 - frac;
        return { yVal: y, fade: inv * inv };
      }
    }
    return null;
  };

  const drawTracerDot = (
    fn: (x: number) => number | null,
    active: boolean,
    onsetAge01: number,
    lookbackSpanX: number,
  ) => {
    if (curSX < plotLeft - 20 || curSX > plotRight + 20) return;

    const liveY = fn(curX);
    let yVal: number | null = liveY;
    let dotOpacity = 1.0;

    if (yVal === null || !Number.isFinite(yVal) || Math.abs(yVal) > yMax * 1.45) {
      // Gently fade out tracer dot across brief null rests instead of vanishing in 1 frame
      const trail = findTrailingFadeDot(fn, lookbackSpanX);
      if (!trail) return;
      yVal = trail.yVal;
      dotOpacity = trail.fade * 0.72;
    }

    const curSY = mapY(yVal);
    const haloBase = active ? Math.max(12, unit * 0.024) : Math.max(9, unit * 0.018);
    const coreBase = active ? Math.max(4.5, unit * 0.0085) : Math.max(3.5, unit * 0.0065);
    const scaleFactor = liveY !== null ? 1.0 : 0.72 + 0.28 * dotOpacity;
    const haloR = haloBase * scaleFactor;
    const coreR = coreBase * scaleFactor;

    ctx.save();
    // Expanding note-onset ripple ring behind active tracer dot
    if (liveY !== null && active && onsetAge01 >= 0 && onsetAge01 < 0.78) {
      const rp = onsetAge01 / 0.78;
      const eased = 1 - (1 - rp) * (1 - rp);
      const rippleR = coreR + eased * Math.max(24, unit * 0.052);
      const rippleAlpha = (1 - rp) * (1 - rp) * 0.5;
      ctx.beginPath();
      ctx.arc(curSX, curSY, rippleR, 0, Math.PI * 2);
      ctx.strokeStyle = palette.dotCore;
      ctx.globalAlpha = rippleAlpha;
      ctx.lineWidth = Math.max(1.4, unit * 0.0026);
      ctx.stroke();
    }

    ctx.globalAlpha = dotOpacity;
    ctx.beginPath();
    ctx.arc(curSX, curSY, haloR, 0, Math.PI * 2);
    ctx.fillStyle = palette.dotHalo;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(curSX, curSY, coreR, 0, Math.PI * 2);
    ctx.fillStyle = palette.dotCore;
    ctx.fill();
    ctx.restore();
  };

  const lookbackX = model.kind === 'score' ? 0.24 / Math.max(1, score.stepsPerBeat) : 0.08;
  const formulaPulseAge = (currentTimeSec * 2.1) % 1;
  const melodyAge = model.kind === 'score' ? evalState.v : formulaPulseAge;
  let bassAge = formulaPulseAge;
  if (model.kind === 'score' && evalState.bassSpanIndex >= 0) {
    const sp = score.bassSpans[evalState.bassSpanIndex];
    const spanLen = Math.max(0.5, Math.min(2.0, sp.endStep - sp.startStep));
    bassAge = Math.max(0, (evalState.stepPos - sp.startStep) / spanLen);
  }

  drawTracerDot(model.evalY, evalState.melodyActive, melodyAge, lookbackX);
  drawTracerDot(model.evalY2, evalState.bassActive, bassAge, lookbackX);
  if (model.evalDrumY) {
    drawTracerDot(model.evalDrumY, true, evalState.v, lookbackX * 0.7);
  }

  ctx.restore();

  // 3. Bottom Live Formula Sheet
  if (config.showFormulas) {
    const lines = model.getFormulaLinesAt(evalState);
    const formulaTopY = plotBottom + height * 0.016;
    const formulaMaxH = Math.max(48, height - formulaTopY - height * 0.02);
    const formulaBasePx = Math.round(
      Math.max(11, Math.min(isWide ? 24 : 26, unit * (isWide ? 0.021 : isSquare ? 0.02 : 0.0215))),
    );
    drawFormulaSheet({
      ctx,
      lines,
      evalState,
      centerX: width * 0.5,
      topY: formulaTopY,
      maxWidth: width * (isWide ? 0.88 : 0.9),
      maxHeight: formulaMaxH,
      baseFontPx: formulaBasePx,
      palette,
    });
  }

  ctx.restore();
}
