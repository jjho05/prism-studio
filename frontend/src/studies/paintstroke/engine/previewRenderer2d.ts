import { getPreviewRectInCanvas } from '../../../shared/imageFraming';
import { analyzeRgbaChroma } from '../../../shared/colorNeutrality';
import {
  drawCheckerboardRect,
  isLightHexBg,
  renderSideBySideCompare,
} from '../../../shared/previewCompare';
import type { ResolvedTheme } from '../../../shared/theme';
import type { StudioConfig } from '../types/paint';
import type { ProcessedImageResult } from './imageProcessor';

export interface PreviewBlockRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function getPreviewBlockRect(
  canvasW: number,
  canvasH: number,
  blockW: number,
  blockH: number,
): PreviewBlockRect {
  return getPreviewRectInCanvas(canvasW, canvasH, blockW, blockH, 0.82, 0.72);
}

const achromaticCache = new WeakMap<HTMLCanvasElement, boolean>();

function getIsAchromatic(canvas: HTMLCanvasElement): boolean {
  const hit = achromaticCache.get(canvas);
  if (hit !== undefined) return hit;
  const pCtx = canvas.getContext('2d', { willReadFrequently: true });
  const res = pCtx
    ? analyzeRgbaChroma(pCtx.getImageData(0, 0, canvas.width, canvas.height).data, null, 1200).isAchromatic
    : false;
  achromaticCache.set(canvas, res);
  return res;
}

export function renderOriginalOrPreviewFrame(params: {
  targetCanvas: HTMLCanvasElement;
  processed: ProcessedImageResult;
  mode: 'original' | 'preview';
  compareSplit: boolean;
  config: StudioConfig;
  finalPaintedCanvas?: HTMLCanvasElement | null;
  final3dCanvas?: HTMLCanvasElement | null;
  isUpdatingPreview?: boolean;
  resolvedTheme?: ResolvedTheme;
}): void {
  const {
    targetCanvas,
    processed,
    mode,
    compareSplit,
    config,
    finalPaintedCanvas = null,
    final3dCanvas = null,
    isUpdatingPreview = false,
    resolvedTheme = 'dark',
  } = params;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  const w = targetCanvas.width;
  const h = targetCanvas.height;

  const defaultBg = resolvedTheme === 'light' ? '#eef2f7' : '#12100e';
  const stageBg = config.sceneBgColor !== 'auto' ? config.sceneBgColor : defaultBg;
  const isLightBackdrop =
    config.sceneBgColor !== 'auto' ? isLightHexBg(config.sceneBgColor) : resolvedTheme === 'light';

  const styleLabels: Record<StudioConfig['paintStyle'], string> = {
    oil_impasto: 'Óleo Impasto',
    watercolor: 'Acuarela',
    acrylic_bold: 'Acrílico',
    charcoal_sketch: 'Carboncillo',
  };
  const ratioTxt = `${processed.canvasWorldW.toFixed(1)}×${processed.canvasWorldH.toFixed(1)}`;
  const isAchromatic = getIsAchromatic(processed.preparedCanvas);
  const paperBg = config.paintStyle === 'charcoal_sketch' ? '#f4efe4' : isAchromatic ? '#f6f6f7' : '#f5f2eb';

  if (mode === 'preview' && compareSplit) {
    const uiScale = Math.max(0.72, Math.min(1.4, Math.min(w, h) / 760));
    const caption =
      isUpdatingPreview && !finalPaintedCanvas && !final3dCanvas
        ? `Calculando vista previa (${styleLabels[config.paintStyle]})...`
        : `Resultado final 3D (${styleLabels[config.paintStyle]}) · Lienzo ${ratioTxt}`;
    renderSideBySideCompare({
      ctx,
      logicalW: w,
      logicalH: h,
      uiScale,
      canvasBg: stageBg,
      leftTitle: 'ORIGINAL',
      rightTitle: `PAINTSTROKE 3D · ${styleLabels[config.paintStyle].toUpperCase()}`,
      caption,
      contentAspect: final3dCanvas
        ? final3dCanvas.width / Math.max(1, final3dCanvas.height)
        : processed.width / Math.max(1, processed.height),
      topInset: Math.round(h * 0.045),
      drawLeft: (box) => {
        const srcAspect = processed.originalCanvas.width / Math.max(1, processed.originalCanvas.height);
        let dw = box.w;
        let dh = box.h;
        if (srcAspect > box.w / Math.max(1, box.h)) dh = box.w / srcAspect;
        else dw = box.h * srcAspect;
        const dx = box.x + (box.w - dw) * 0.5;
        const dy = box.y + (box.h - dh) * 0.5;
        drawCheckerboardRect(
          ctx,
          dx,
          dy,
          dw,
          dh,
          Math.max(10, Math.min(dw, dh) / 16),
          !isLightBackdrop,
        );
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(processed.originalCanvas, dx, dy, dw, dh);
        ctx.strokeStyle = isLightBackdrop ? 'rgba(15, 23, 42, 0.22)' : 'rgba(255, 255, 255, 0.24)';
        ctx.lineWidth = Math.max(1, uiScale);
        ctx.strokeRect(dx, dy, dw, dh);
      },
      drawRight: (box) => {
        ctx.fillStyle = paperBg;
        ctx.fillRect(box.x, box.y, box.w, box.h);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(final3dCanvas || finalPaintedCanvas || processed.preparedCanvas, box.x, box.y, box.w, box.h);
        ctx.strokeStyle = isLightBackdrop ? 'rgba(15, 23, 42, 0.22)' : 'rgba(255, 255, 255, 0.24)';
        ctx.lineWidth = Math.max(1, uiScale);
        ctx.strokeRect(box.x, box.y, box.w, box.h);
      },
    });
    return;
  }

  ctx.fillStyle = stageBg;
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.45, Math.max(w, h) * 0.7);
  grad.addColorStop(0, isLightBackdrop ? 'rgba(245, 158, 11, 0.08)' : 'rgba(245, 158, 11, 0.09)');
  grad.addColorStop(1, isLightBackdrop ? 'rgba(15, 23, 42, 0.06)' : 'rgba(0, 0, 0, 0.3)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const rect = getPreviewBlockRect(w, h, processed.width, processed.height);

  ctx.save();
  ctx.shadowColor = isLightBackdrop ? 'rgba(15, 23, 42, 0.22)' : 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  if (mode === 'original') {
    drawCheckerboardRect(ctx, rect.x, rect.y, rect.w, rect.h, 14, !isLightBackdrop);
  } else {
    ctx.fillStyle = paperBg;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  }
  ctx.restore();

  const drawFinalPaint = () => {
    if (finalPaintedCanvas) {
      ctx.drawImage(finalPaintedCanvas, rect.x, rect.y, rect.w, rect.h);
    } else {
      ctx.drawImage(processed.preparedCanvas, rect.x, rect.y, rect.w, rect.h);
    }
  };

  ctx.save();
  if (mode === 'original') {
    ctx.drawImage(processed.originalCanvas, rect.x, rect.y, rect.w, rect.h);
  } else {
    drawFinalPaint();
  }

  ctx.strokeStyle = isLightBackdrop ? 'rgba(15, 23, 42, 0.22)' : 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = isLightBackdrop ? 'rgba(15, 23, 42, 0.84)' : 'rgba(241, 245, 249, 0.84)';
  const capSize = Math.max(12, Math.round(w * 0.022));
  ctx.font = `600 ${capSize}px Inter, sans-serif`;
  const caption =
    mode === 'original'
      ? `Original encuadrada · Lienzo ${ratioTxt}`
      : isUpdatingPreview && !finalPaintedCanvas
        ? `Calculando vista previa (${styleLabels[config.paintStyle]})...`
        : `Resultado final (${styleLabels[config.paintStyle]}) · Lienzo ${ratioTxt}`;
  ctx.fillText(caption, w * 0.5, rect.y + rect.h + Math.max(22, Math.round(h * 0.036)), w * 0.92);
  ctx.restore();
}
