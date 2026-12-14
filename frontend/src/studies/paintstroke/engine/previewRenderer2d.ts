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
  const maxW = canvasW * 0.82;
  const maxH = canvasH * 0.72;
  const ratio = Math.max(0.4, Math.min(2.2, blockW / Math.max(1, blockH)));

  let w = maxW;
  let h = w / ratio;
  if (h > maxH) {
    h = maxH;
    w = h * ratio;
  }

  return {
    x: Math.round((canvasW - w) * 0.5),
    y: Math.round((canvasH - h) * 0.5),
    w: Math.round(w),
    h: Math.round(h),
  };
}

export function renderOriginalOrPreviewFrame(params: {
  targetCanvas: HTMLCanvasElement;
  processed: ProcessedImageResult;
  mode: 'original' | 'preview';
  compareSplit: boolean;
  config: StudioConfig;
  finalPaintedCanvas?: HTMLCanvasElement | null;
  isUpdatingPreview?: boolean;
}): void {
  const {
    targetCanvas,
    processed,
    mode,
    compareSplit,
    config,
    finalPaintedCanvas = null,
    isUpdatingPreview = false,
  } = params;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  const w = targetCanvas.width;
  const h = targetCanvas.height;

  ctx.fillStyle = config.sceneBgColor !== 'auto' ? config.sceneBgColor : '#12100e';
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.45, Math.max(w, h) * 0.7);
  grad.addColorStop(0, 'rgba(245, 158, 11, 0.08)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.3)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const rect = getPreviewBlockRect(w, h, processed.width, processed.height);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#f5f2eb';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.restore();

  const drawFinalPaint = () => {
    if (finalPaintedCanvas) {
      ctx.drawImage(finalPaintedCanvas, rect.x, rect.y, rect.w, rect.h);
      if (config.revealFinalPhoto) {
        ctx.drawImage(processed.preparedCanvas, rect.x, rect.y, rect.w, rect.h);
      }
    } else {
      ctx.drawImage(processed.preparedCanvas, rect.x, rect.y, rect.w, rect.h);
    }
  };

  ctx.save();
  if (mode === 'original') {
    ctx.drawImage(processed.originalCanvas, rect.x, rect.y, rect.w, rect.h);
  } else if (!compareSplit) {
    drawFinalPaint();
  } else {
    const half = Math.floor(rect.w / 2);
    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, half, rect.h);
    ctx.clip();
    ctx.drawImage(processed.originalCanvas, rect.x, rect.y, rect.w, rect.h);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.x + half, rect.y, rect.w - half, rect.h);
    ctx.clip();
    drawFinalPaint();
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rect.x + half, rect.y);
    ctx.lineTo(rect.x + half, rect.y + rect.h);
    ctx.stroke();

    ctx.font = '700 12px Inter, sans-serif';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.fillRect(rect.x + 8, rect.y + 8, 68, 22);
    ctx.fillRect(rect.x + rect.w - 106, rect.y + 8, 98, 22);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Original', rect.x + 42, rect.y + 19);
    ctx.fillText('Pintura Final', rect.x + rect.w - 57, rect.y + 19);
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
  ctx.restore();

  const styleLabels: Record<StudioConfig['paintStyle'], string> = {
    oil_impasto: 'Óleo Impasto',
    watercolor: 'Acuarela',
    acrylic_bold: 'Acrílico',
    charcoal_sketch: 'Carboncillo',
  };

  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(241, 245, 249, 0.82)';
  const capSize = Math.max(12, Math.round(w * 0.024));
  ctx.font = `600 ${capSize}px Inter, sans-serif`;
  const ratioTxt = `${processed.canvasWorldW.toFixed(1)}×${processed.canvasWorldH.toFixed(1)}`;
  const caption =
    mode === 'original'
      ? `Original encuadrada · Lienzo ${ratioTxt}`
      : isUpdatingPreview && !finalPaintedCanvas
        ? `Calculando vista previa (${styleLabels[config.paintStyle]})...`
        : `Resultado final (${styleLabels[config.paintStyle]}) · Lienzo ${ratioTxt}`;
  ctx.fillText(caption, w * 0.5, rect.y + rect.h + Math.max(22, Math.round(h * 0.036)));
  ctx.restore();
}
