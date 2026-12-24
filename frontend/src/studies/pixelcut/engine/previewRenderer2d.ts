import { getPreviewRectInCanvas } from '../../../shared/imageFraming';
import { analyzeRgbaChroma, lumaByte } from '../../../shared/colorNeutrality';
import {
  drawCheckerboardRect,
  isLightHexBg,
  renderSideBySideCompare,
} from '../../../shared/previewCompare';
import type { ResolvedTheme } from '../../../shared/theme';
import type { BlockMaterial, StudioConfig } from '../types/pixelcut';
import type { ProcessedImageResult } from './imageProcessor';

export interface PreviewBlockRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const pixelPreviewCache = new WeakMap<
  HTMLCanvasElement,
  { key: string; canvas: HTMLCanvasElement; cols: number; rows: number }
>();

export function getFinalGridDimensions(maxPixelsTarget: number): { cols: number; rows: number } {
  const clamped = Math.max(16, Math.min(16384, maxPixelsTarget));
  const rounds = Math.max(1, Math.min(14, Math.round(Math.log2(clamped))));
  return {
    cols: 1 << Math.ceil(rounds / 2),
    rows: 1 << Math.floor(rounds / 2),
  };
}

function getOrBuildPixelCutFinalCanvas(
  preparedCanvas: HTMLCanvasElement,
  maxPixelsTarget: number,
  material: BlockMaterial,
): { canvas: HTMLCanvasElement; cols: number; rows: number } {
  const { cols, rows } = getFinalGridDimensions(maxPixelsTarget);
  const key = `${cols}x${rows}|${material}`;
  const cached = pixelPreviewCache.get(preparedCanvas);
  if (cached && cached.key === key) {
    return { canvas: cached.canvas, cols: cached.cols, rows: cached.rows };
  }

  const scaleUp = Math.max(1, 560 / Math.max(1, preparedCanvas.width, preparedCanvas.height));
  const outW = Math.round(preparedCanvas.width * scaleUp);
  const outH = Math.round(preparedCanvas.height * scaleUp);
  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d')!;

  // Exact cell-by-cell color averaging matching PixelCut's final 3D slab mosaic
  const sw = preparedCanvas.width;
  const sh = preparedCanvas.height;
  const srcCtx = preparedCanvas.getContext('2d', { willReadFrequently: true })!;
  const srcData = srcCtx.getImageData(0, 0, sw, sh).data;
  const isAchromatic = analyzeRgbaChroma(srcData, null, 1800).isAchromatic;

  const cellW = outW / cols;
  const cellH = outH / rows;

  for (let r = 0; r < rows; r++) {
    const y0 = Math.floor((r / rows) * sh);
    const y1 = Math.max(y0 + 1, Math.floor(((r + 1) / rows) * sh));
    const stepY = Math.max(1, Math.floor((y1 - y0) / 8));
    for (let c = 0; c < cols; c++) {
      const x0 = Math.floor((c / cols) * sw);
      const x1 = Math.max(x0 + 1, Math.floor(((c + 1) / cols) * sw));
      const stepX = Math.max(1, Math.floor((x1 - x0) / 8));

      let sr = 0;
      let sg = 0;
      let sb = 0;
      let cnt = 0;
      for (let py = y0; py < y1; py += stepY) {
        const rowOff = py * sw * 4;
        for (let px = x0; px < x1; px += stepX) {
          const idx = rowOff + px * 4;
          sr += srcData[idx];
          sg += srcData[idx + 1];
          sb += srcData[idx + 2];
          cnt++;
        }
      }
      let mr = cnt > 0 ? sr / cnt : 128;
      let mg = cnt > 0 ? sg / cnt : 128;
      let mb = cnt > 0 ? sb / cnt : 128;

      if (isAchromatic) {
        const lum = lumaByte(mr, mg, mb);
        mr = lum;
        mg = lum;
        mb = lum;
      }

      if (material === 'soap_glossy') {
        mr = Math.min(255, mr * 1.02 + 4);
        mg = Math.min(255, mg * 1.02 + 4);
        mb = Math.min(255, mb * 1.02 + (isAchromatic ? 4 : 6));
      } else if (material === 'marble_stone') {
        const avg = (mr + mg + mb) / 3;
        mr = mr * 0.88 + avg * 0.12;
        mg = mg * 0.88 + avg * 0.12;
        mb = mb * 0.88 + avg * 0.12;
      } else if (material === 'cake_velvet') {
        const avg = (mr + mg + mb) / 3;
        if (isAchromatic) {
          mr = mr * 0.94 + avg * 0.06;
          mg = mr;
          mb = mr;
        } else {
          mr = mr * 0.95 + avg * 0.05;
          mg = mg * 0.95 + avg * 0.05;
          mb = mb * 0.95 + avg * 0.05;
        }
      }

      ctx.fillStyle = `rgb(${Math.round(mr)},${Math.round(mg)},${Math.round(mb)})`;
      ctx.fillRect(
        Math.floor(c * cellW),
        Math.floor(r * cellH),
        Math.ceil(cellW) + 1,
        Math.ceil(cellH) + 1,
      );
    }
  }

  // Subtle knife cut seams so pixel blocks read like physical cut cubes even at high density
  const grooveAlpha = cols <= 32 ? 0.24 : cols <= 64 ? 0.18 : 0.12;
  ctx.strokeStyle = `rgba(12, 14, 18, ${grooveAlpha})`;
  ctx.lineWidth = cols >= 96 ? 0.65 : 1;
  ctx.beginPath();
  for (let c = 1; c < cols; c++) {
    const x = Math.round(c * cellW) + 0.5;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, outH);
  }
  for (let r = 1; r < rows; r++) {
    const y = Math.round(r * cellH) + 0.5;
    ctx.moveTo(0, y);
    ctx.lineTo(outW, y);
  }
  ctx.stroke();

  pixelPreviewCache.set(preparedCanvas, { key, canvas: out, cols, rows });
  return { canvas: out, cols, rows };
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
  final3dCanvas?: HTMLCanvasElement | null;
  resolvedTheme?: ResolvedTheme;
}): void {
  const { targetCanvas, processed, mode, compareSplit, config, final3dCanvas = null, resolvedTheme = 'dark' } = params;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  const w = targetCanvas.width;
  const h = targetCanvas.height;

  const defaultBg = resolvedTheme === 'light' ? '#eef2f7' : '#0e1015';
  const stageBg = config.sceneBgColor !== 'auto' ? config.sceneBgColor : defaultBg;
  const isLightBackdrop = config.sceneBgColor !== 'auto' ? isLightHexBg(config.sceneBgColor) : resolvedTheme === 'light';

  const finalResult =
    mode === 'preview'
      ? getOrBuildPixelCutFinalCanvas(
          processed.preparedCanvas,
          config.maxPixelsTarget,
          config.material,
        )
      : null;
  const ratioTxt = `${processed.slabWidth.toFixed(1)}×${processed.slabDepth.toFixed(1)}`;

  if (mode === 'preview' && compareSplit && (final3dCanvas || finalResult)) {
    const uiScale = Math.max(0.72, Math.min(1.4, Math.min(w, h) / 760));
    const rightSrc = final3dCanvas || finalResult!.canvas;
    const caption = finalResult
      ? `Resultado final 3D (${finalResult.cols}×${finalResult.rows} · ${finalResult.cols * finalResult.rows} px) · Bloque ${ratioTxt}`
      : `Resultado final 3D · Bloque ${ratioTxt}`;
    renderSideBySideCompare({
      ctx,
      logicalW: w,
      logicalH: h,
      uiScale,
      canvasBg: stageBg,
      leftTitle: 'ORIGINAL',
      rightTitle: finalResult ? `PIXELCUT 3D · ${finalResult.cols}×${finalResult.rows}` : 'PIXELCUT 3D FINAL',
      caption,
      contentAspect: final3dCanvas ? final3dCanvas.width / Math.max(1, final3dCanvas.height) : processed.width / Math.max(1, processed.height),
      topInset: Math.round(h * 0.045),
      drawLeft: (box) => {
        const srcAspect = processed.originalCanvas.width / Math.max(1, processed.originalCanvas.height);
        let dw = box.w;
        let dh = box.h;
        if (srcAspect > box.w / Math.max(1, box.h)) dh = box.w / srcAspect;
        else dw = box.h * srcAspect;
        const dx = box.x + (box.w - dw) * 0.5;
        const dy = box.y + (box.h - dh) * 0.5;
        drawCheckerboardRect(ctx, dx, dy, dw, dh, Math.max(10, Math.min(dw, dh) / 16), !isLightBackdrop);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(processed.originalCanvas, dx, dy, dw, dh);
        ctx.strokeStyle = isLightBackdrop ? 'rgba(15, 23, 42, 0.22)' : 'rgba(255, 255, 255, 0.24)';
        ctx.lineWidth = Math.max(1, uiScale);
        ctx.strokeRect(dx, dy, dw, dh);
      },
      drawRight: (box) => {
        ctx.fillStyle = isLightBackdrop ? '#ffffff' : '#181b22';
        ctx.fillRect(box.x, box.y, box.w, box.h);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(rightSrc, box.x, box.y, box.w, box.h);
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
  grad.addColorStop(0, isLightBackdrop ? 'rgba(38, 142, 245, 0.08)' : 'rgba(77, 178, 255, 0.09)');
  grad.addColorStop(1, isLightBackdrop ? 'rgba(15, 23, 42, 0.06)' : 'rgba(0, 0, 0, 0.25)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const rect = getPreviewBlockRect(w, h, processed.width, processed.height);

  ctx.save();
  ctx.shadowColor = isLightBackdrop ? 'rgba(15, 23, 42, 0.22)' : 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = isLightBackdrop ? '#ffffff' : '#181b22';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.restore();

  ctx.save();
  if (mode === 'original' || !finalResult) {
    drawCheckerboardRect(ctx, rect.x, rect.y, rect.w, rect.h, 14, !isLightBackdrop);
    ctx.drawImage(processed.originalCanvas, rect.x, rect.y, rect.w, rect.h);
  } else {
    ctx.drawImage(finalResult.canvas, rect.x, rect.y, rect.w, rect.h);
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
      ? `Original encuadrada · Bloque ${ratioTxt}`
      : `Resultado final (${finalResult!.cols}×${finalResult!.rows} · ${finalResult!.cols * finalResult!.rows} px) · Bloque ${ratioTxt}`;
  ctx.fillText(caption, w * 0.5, rect.y + rect.h + Math.max(22, Math.round(h * 0.036)), w * 0.92);
  ctx.restore();
}
