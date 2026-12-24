import { getPreviewRectInCanvas } from '../../../shared/imageFraming';
import { drawCheckerboardRect, renderSideBySideCompare } from '../../../shared/previewCompare';
import type { ResolvedTheme } from '../../../shared/theme';
import type { StudioConfig } from '../types/mural';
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

/**
 * Renders the Original tab or the side-by-side Compare view (Original vs REAL 3D Final MacroMural!).
 */
export function renderOriginalOrCompareFrame(params: {
  targetCanvas: HTMLCanvasElement;
  processed: ProcessedImageResult;
  mode: 'original' | 'compare';
  final3dCanvas?: HTMLCanvasElement | null;
  houseCount: number;
  config: StudioConfig;
  resolvedTheme?: ResolvedTheme;
}): void {
  const {
    targetCanvas,
    processed,
    mode,
    final3dCanvas = null,
    houseCount,
    config,
    resolvedTheme = 'dark',
  } = params;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  const w = targetCanvas.width;
  const h = targetCanvas.height;
  const isLight = resolvedTheme === 'light';
  const stageBg = isLight ? '#eef2f7' : '#101016';
  const ratioTxt = `${processed.width}×${processed.height}`;

  if (mode === 'compare' && final3dCanvas) {
    const uiScale = Math.max(0.72, Math.min(1.4, Math.min(w, h) / 760));
    const frameAspect = final3dCanvas.width / Math.max(1, final3dCanvas.height);
    renderSideBySideCompare({
      ctx,
      logicalW: w,
      logicalH: h,
      uiScale,
      canvasBg: stageBg,
      leftTitle: 'ORIGINAL',
      rightTitle: 'MACROMURAL 3D FINAL',
      caption: `${houseCount.toLocaleString('en-US')} casas · Escala ${Math.round(config.muralScale * 100)}% · Borde suave ${Math.round(config.edgeFeather * 100)}%`,
      contentAspect: frameAspect,
      topInset: Math.round(h * 0.045),
      drawLeft: (box) => {
        // Fit original nicely inside comparison frame without stretching
        const srcAspect = processed.originalCanvas.width / Math.max(1, processed.originalCanvas.height);
        let dw = box.w;
        let dh = box.h;
        if (srcAspect > box.w / Math.max(1, box.h)) {
          dh = box.w / srcAspect;
        } else {
          dw = box.h * srcAspect;
        }
        const dx = box.x + (box.w - dw) * 0.5;
        const dy = box.y + (box.h - dh) * 0.5;
        drawCheckerboardRect(ctx, dx, dy, dw, dh, Math.max(10, Math.min(dw, dh) / 16), !isLight);
        ctx.drawImage(processed.originalCanvas, dx, dy, dw, dh);
        ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.2)' : 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = Math.max(1, uiScale);
        ctx.strokeRect(dx, dy, dw, dh);
      },
      drawRight: (box) => {
        ctx.drawImage(final3dCanvas, box.x, box.y, box.w, box.h);
        ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.2)' : 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = Math.max(1, uiScale);
        ctx.strokeRect(box.x, box.y, box.w, box.h);
      },
    });
    return;
  }

  ctx.fillStyle = stageBg;
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.45, Math.max(w, h) * 0.7);
  grad.addColorStop(0, isLight ? 'rgba(124, 58, 237, 0.07)' : 'rgba(168, 85, 247, 0.11)');
  grad.addColorStop(1, isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(0, 0, 0, 0.34)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const rect = getPreviewBlockRect(w, h, processed.width, processed.height);

  ctx.save();
  ctx.shadowColor = isLight ? 'rgba(15, 23, 42, 0.22)' : 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  drawCheckerboardRect(ctx, rect.x, rect.y, rect.w, rect.h, 14, !isLight);
  ctx.restore();

  ctx.save();
  ctx.drawImage(processed.originalCanvas, rect.x, rect.y, rect.w, rect.h);
  ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.22)' : 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.84)' : 'rgba(241, 245, 249, 0.86)';
  const capSize = Math.max(12, Math.round(w * 0.022));
  ctx.font = `600 ${capSize}px Inter, sans-serif`;
  ctx.fillText(`Imagen original · ${ratioTxt}`, w * 0.5, rect.y + rect.h + Math.max(22, Math.round(h * 0.036)), w * 0.92);
  ctx.restore();
}
