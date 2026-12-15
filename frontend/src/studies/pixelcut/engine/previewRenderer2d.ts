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
  revealFinalPhoto: boolean,
): { canvas: HTMLCanvasElement; cols: number; rows: number } {
  const { cols, rows } = getFinalGridDimensions(maxPixelsTarget);
  const key = `${cols}x${rows}|${material}|${revealFinalPhoto ? 1 : 0}`;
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

  if (revealFinalPhoto) {
    ctx.drawImage(preparedCanvas, 0, 0, outW, outH);
    pixelPreviewCache.set(preparedCanvas, { key, canvas: out, cols, rows });
    return { canvas: out, cols, rows };
  }

  // Exact cell-by-cell color averaging matching PixelCut's final 3D slab mosaic
  const sw = preparedCanvas.width;
  const sh = preparedCanvas.height;
  const srcCtx = preparedCanvas.getContext('2d', { willReadFrequently: true })!;
  const srcData = srcCtx.getImageData(0, 0, sw, sh).data;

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

      if (material === 'soap_glossy') {
        mr = Math.min(255, mr * 1.03 + 6);
        mg = Math.min(255, mg * 1.03 + 6);
        mb = Math.min(255, mb * 1.03 + 8);
      } else if (material === 'marble_stone') {
        const avg = (mr + mg + mb) / 3;
        mr = mr * 0.88 + avg * 0.12;
        mg = mg * 0.88 + avg * 0.12;
        mb = mb * 0.88 + avg * 0.12;
      } else if (material === 'cake_velvet') {
        mr = mr * 0.94 + 240 * 0.06;
        mg = mg * 0.92 + 225 * 0.06;
        mb = mb * 0.92 + 215 * 0.06;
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
  const maxW = canvasW * 0.82;
  const maxH = canvasH * 0.72;
  const ratio = Math.max(0.32, Math.min(3.5, blockW / Math.max(1, blockH)));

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
}): void {
  const { targetCanvas, processed, mode, compareSplit, config } = params;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  const w = targetCanvas.width;
  const h = targetCanvas.height;

  ctx.fillStyle = config.sceneBgColor !== 'auto' ? config.sceneBgColor : '#0e1015';
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.45, Math.max(w, h) * 0.7);
  grad.addColorStop(0, 'rgba(77, 178, 255, 0.09)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const rect = getPreviewBlockRect(w, h, processed.width, processed.height);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#181b22';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.restore();

  const finalResult =
    mode === 'preview'
      ? getOrBuildPixelCutFinalCanvas(
          processed.preparedCanvas,
          config.maxPixelsTarget,
          config.material,
          config.revealFinalPhoto,
        )
      : null;

  ctx.save();
  if (mode === 'original' || !finalResult) {
    ctx.drawImage(processed.originalCanvas, rect.x, rect.y, rect.w, rect.h);
  } else if (!compareSplit) {
    ctx.drawImage(finalResult.canvas, rect.x, rect.y, rect.w, rect.h);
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
    ctx.drawImage(finalResult.canvas, rect.x, rect.y, rect.w, rect.h);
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
    ctx.fillRect(rect.x + rect.w - 118, rect.y + 8, 110, 22);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Original', rect.x + 42, rect.y + 19);
    ctx.fillText(`PixelCut ${finalResult.cols}×${finalResult.rows}`, rect.x + rect.w - 63, rect.y + 19);
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(241, 245, 249, 0.82)';
  const capSize = Math.max(12, Math.round(w * 0.024));
  ctx.font = `600 ${capSize}px Inter, sans-serif`;
  const ratioTxt = `${processed.slabWidth.toFixed(1)}×${processed.slabDepth.toFixed(1)}`;
  const caption =
    mode === 'original'
      ? `Original encuadrada · Bloque ${ratioTxt}`
      : `Resultado final (${finalResult!.cols}×${finalResult!.rows} · ${finalResult!.cols * finalResult!.rows} px) · Bloque ${ratioTxt}`;
  ctx.fillText(caption, w * 0.5, rect.y + rect.h + Math.max(22, Math.round(h * 0.036)));
  ctx.restore();
}
