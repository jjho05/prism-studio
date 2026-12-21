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

export function renderOriginalOrPreviewFrame(params: {
  targetCanvas: HTMLCanvasElement;
  processed: ProcessedImageResult;
  mode: 'original' | 'preview';
  compareSplit: boolean;
  config: StudioConfig;
  resolvedTheme?: ResolvedTheme;
}): void {
  const {
    targetCanvas,
    processed,
    mode,
    compareSplit,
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
  const haloHex = config.haloEnabled ? config.haloColor : isLight ? '#cbd5e1' : '#2d3138';

  const drawHillBackdrop = (box: { x: number; y: number; w: number; h: number }) => {
    // Subtle stylized Mexican sky + volcanic hill silhouette behind the projected image
    const sky = ctx.createLinearGradient(box.x, box.y, box.x, box.y + box.h);
    if (config.environment === 'golden_sunset') {
      sky.addColorStop(0, '#2c3d6b');
      sky.addColorStop(0.42, '#c07a7a');
      sky.addColorStop(0.75, '#f2b880');
      sky.addColorStop(1, '#5d4336');
    } else if (config.environment === 'night_city') {
      sky.addColorStop(0, '#091124');
      sky.addColorStop(0.5, '#1a2c4a');
      sky.addColorStop(1, '#262934');
    } else if (config.environment === 'coastal_hill') {
      sky.addColorStop(0, '#1672b8');
      sky.addColorStop(0.45, '#59b0e3');
      sky.addColorStop(0.72, '#cfeaf8');
      sky.addColorStop(1, '#4c6b41');
    } else {
      sky.addColorStop(0, '#3a74ae');
      sky.addColorStop(0.46, '#84b4db');
      sky.addColorStop(0.72, '#d5e4f0');
      sky.addColorStop(1, '#685746');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(box.x, box.y, box.w, box.h);

    // Subtle colored halo behind subject (represents the painted backing zone)
    if (config.haloEnabled) {
      ctx.save();
      ctx.fillStyle = haloHex;
      ctx.globalAlpha = 0.34;
      ctx.beginPath();
      ctx.ellipse(box.x + box.w * 0.5, box.y + box.h * 0.52, box.w * 0.48, box.h * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  if (mode === 'preview' && compareSplit) {
    const uiScale = Math.max(0.72, Math.min(1.4, Math.min(w, h) / 760));
    renderSideBySideCompare({
      ctx,
      logicalW: w,
      logicalH: h,
      uiScale,
      canvasBg: stageBg,
      leftTitle: 'ORIGINAL',
      rightTitle: config.haloEnabled ? 'PROYECCIÓN + HALO' : 'PROYECCIÓN EN CERRO',
      caption: `Mural anamórfico · Escala ${Math.round(config.muralScale * 100)}% · ${ratioTxt}`,
      contentAspect: processed.width / Math.max(1, processed.height),
      topInset: Math.round(h * 0.045),
      drawLeft: (box) => {
        drawCheckerboardRect(ctx, box.x, box.y, box.w, box.h, Math.max(10, Math.min(box.w, box.h) / 16), !isLight);
        ctx.drawImage(processed.originalCanvas, box.x, box.y, box.w, box.h);
        ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.2)' : 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = Math.max(1, uiScale);
        ctx.strokeRect(box.x, box.y, box.w, box.h);
      },
      drawRight: (box) => {
        drawHillBackdrop(box);
        ctx.drawImage(processed.alphaMaskCanvas, box.x, box.y, box.w, box.h);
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
  if (mode === 'original') {
    drawCheckerboardRect(ctx, rect.x, rect.y, rect.w, rect.h, 14, !isLight);
  } else {
    drawHillBackdrop(rect);
  }
  ctx.restore();

  ctx.save();
  ctx.drawImage(
    mode === 'original' ? processed.originalCanvas : processed.alphaMaskCanvas,
    rect.x,
    rect.y,
    rect.w,
    rect.h,
  );
  // Subtle hillside grid lines over preview to communicate houses slicing through the mural
  if (mode === 'preview') {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.lineWidth = Math.max(1, rect.w / 420);
    const cols = 14;
    const rows = Math.max(8, Math.round(cols * (rect.h / Math.max(1, rect.w))));
    for (let i = 1; i < cols; i++) {
      const lx = rect.x + (rect.w * i) / cols;
      ctx.beginPath();
      ctx.moveTo(lx, rect.y);
      ctx.lineTo(lx, rect.y + rect.h);
      ctx.stroke();
    }
    for (let j = 1; j < rows; j++) {
      const ly = rect.y + (rect.h * j) / rows;
      ctx.beginPath();
      ctx.moveTo(rect.x, ly);
      ctx.lineTo(rect.x + rect.w, ly);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.22)' : 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.84)' : 'rgba(241, 245, 249, 0.86)';
  const capSize = Math.max(12, Math.round(w * 0.022));
  ctx.font = `600 ${capSize}px Inter, sans-serif`;
  const caption =
    mode === 'original'
      ? `Imagen original · ${ratioTxt}`
      : `Vista previa sobre cerro (${config.haloEnabled ? `halo ${config.haloColor}` : 'sin halo'}) · ${ratioTxt}`;
  ctx.fillText(caption, w * 0.5, rect.y + rect.h + Math.max(22, Math.round(h * 0.036)), w * 0.92);
  ctx.restore();
}
