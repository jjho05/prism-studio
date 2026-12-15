import { getPreviewRectInCanvas } from '../../../shared/imageFraming';
import type { ResolvedTheme } from '../../../shared/theme';
import type { StudioConfig } from '../types/paint';
import type { ProcessedImageResult } from './imageProcessor';

export interface PreviewBlockRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function isLightHex(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return false;
  const v = parseInt(m[1], 16);
  const r = (v >> 16) & 255;
  const g = (v >> 8) & 255;
  const b = v & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
}

export function getPreviewBlockRect(
  canvasW: number,
  canvasH: number,
  blockW: number,
  blockH: number,
): PreviewBlockRect {
  return getPreviewRectInCanvas(canvasW, canvasH, blockW, blockH, 0.82, 0.72);
}

export function renderOriginalOrPreviewFrame(params: {
  targetCanvas: HTMLCanvasElement;
  processed: ProcessedImageResult;
  mode: 'original' | 'preview';
  compareSplit: boolean;
  config: StudioConfig;
  finalPaintedCanvas?: HTMLCanvasElement | null;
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
    config.sceneBgColor !== 'auto' ? isLightHex(config.sceneBgColor) : resolvedTheme === 'light';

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
    // Draw subtle checkerboard behind original so PNG/WebP transparency is visible
    const cell = 14;
    ctx.fillStyle = isLightBackdrop ? '#e2e8f0' : '#1f2937';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.fillStyle = isLightBackdrop ? '#f8fafc' : '#283548';
    ctx.beginPath();
    for (let y = 0; y < rect.h; y += cell) {
      const rowEven = ((y / cell) | 0) % 2 === 0;
      for (let x = 0; x < rect.w; x += cell) {
        if ((((x / cell) | 0) % 2 === 0) === rowEven) {
          ctx.rect(rect.x + x, rect.y + y, Math.min(cell, rect.w - x), Math.min(cell, rect.h - y));
        }
      }
    }
    ctx.fill();
  } else {
    ctx.fillStyle = '#f5f2eb';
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

    ctx.strokeStyle = isLightBackdrop ? 'rgba(15, 23, 42, 0.78)' : 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rect.x + half, rect.y);
    ctx.lineTo(rect.x + half, rect.y + rect.h);
    ctx.stroke();

    const tagFont = Math.max(12, Math.round(Math.min(w, h) * 0.017));
    const tagH = Math.max(24, Math.round(tagFont * 1.9));
    ctx.font = `700 ${tagFont}px Inter, sans-serif`;
    const leftW = Math.round(ctx.measureText('Original').width + 20);
    const rightW = Math.round(ctx.measureText('Pintura Final').width + 22);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.fillRect(rect.x + 8, rect.y + 8, leftW, tagH);
    ctx.fillRect(rect.x + rect.w - rightW - 8, rect.y + 8, rightW, tagH);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Original', rect.x + 8 + leftW / 2, rect.y + 8 + tagH / 2);
    ctx.fillText('Pintura Final', rect.x + rect.w - rightW / 2 - 8, rect.y + 8 + tagH / 2);
  }

  ctx.strokeStyle = isLightBackdrop ? 'rgba(15, 23, 42, 0.22)' : 'rgba(255, 255, 255, 0.25)';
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
  ctx.fillStyle = isLightBackdrop ? 'rgba(15, 23, 42, 0.84)' : 'rgba(241, 245, 249, 0.84)';
  const capSize = Math.max(12, Math.round(w * 0.022));
  ctx.font = `600 ${capSize}px Inter, sans-serif`;
  const ratioTxt = `${processed.canvasWorldW.toFixed(1)}×${processed.canvasWorldH.toFixed(1)}`;
  const caption =
    mode === 'original'
      ? `Original encuadrada · Lienzo ${ratioTxt}`
      : isUpdatingPreview && !finalPaintedCanvas
        ? `Calculando vista previa (${styleLabels[config.paintStyle]})...`
        : `Resultado final (${styleLabels[config.paintStyle]}) · Lienzo ${ratioTxt}`;
  ctx.fillText(caption, w * 0.5, rect.y + rect.h + Math.max(22, Math.round(h * 0.036)), w * 0.92);
  ctx.restore();
}
