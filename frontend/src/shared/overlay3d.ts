export interface Scene3dOverlayParams {
  topText: string;
  showCounters: boolean;
  eyebrowText: string;
  headlineText: string;
  highlightHeadline?: boolean;
  watermark: string;
  milestonePop?: number;
  /** Optional explicit colors; omitted/'auto' preserves default white text, black outline & yellow reveal accent. */
  textColor?: string;
  strokeColor?: string;
  accentColor?: string;
  watermarkColor?: string;
}

function resolveColorOr(raw: string | undefined, fallback: string): string {
  if (!raw || raw === 'auto') return fallback;
  return raw;
}

function withAlphaHex(color: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return color;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Draws adaptive top question title, bottom milestone counters, and outlined watermark
 * scaled safely for 9:16, 1:1, and 16:9 3D canvases.
 */
export function drawScene3dTextOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  params: Scene3dOverlayParams,
): void {
  const {
    topText,
    showCounters,
    eyebrowText,
    headlineText,
    highlightHeadline = false,
    watermark,
    milestonePop = 0,
  } = params;

  const textFill = resolveColorOr(params.textColor, '#ffffff');
  const outlineFill = resolveColorOr(params.strokeColor, 'rgba(0, 0, 0, 0.92)');
  const accentFill = resolveColorOr(params.accentColor, '#fde047');
  const popFill = resolveColorOr(params.accentColor, '#fef08a');
  const wmFill = resolveColorOr(
    params.watermarkColor,
    params.textColor && params.textColor !== 'auto'
      ? withAlphaHex(params.textColor, 0.88)
      : 'rgba(255, 255, 255, 0.88)',
  );
  const wmOutline =
    params.strokeColor && params.strokeColor !== 'auto'
      ? withAlphaHex(params.strokeColor, 0.78)
      : 'rgba(0, 0, 0, 0.72)';

  const isLandscape = w > h * 1.15;
  const isCompactHeight = h <= w * 1.15;
  const baseScale = Math.min(w, h) / 1080;
  const scale = isLandscape ? baseScale * 0.66 : isCompactHeight ? baseScale * 0.74 : baseScale;
  const maxTextWidth = w * 0.9;

  // Top title ("CAN YOU GUESS WHAT THIS IS?")
  const lines = (topText || '').split('\n').filter((l) => l.trim().length > 0);
  if (lines.length > 0) {
    ctx.save();
    const fontSize = Math.round((lines.length > 2 ? 60 : 70) * scale);
    ctx.font = `900 ${fontSize}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, Math.round(13 * scale));
    ctx.strokeStyle = outlineFill;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 14 * scale;
    ctx.shadowOffsetY = 3.5 * scale;

    const startY = isCompactHeight ? h * 0.085 : h * 0.14;
    const lineHeight = fontSize * 1.12;
    lines.forEach((line, i) => {
      const y = startY + i * lineHeight;
      ctx.strokeText(line, w / 2, y, maxTextWidth);
      ctx.fillStyle = textFill;
      ctx.fillText(line, w / 2, y, maxTextWidth);
    });
    ctx.restore();
  }

  // Bottom counters
  if (showCounters) {
    ctx.save();
    const popScale = 1 + milestonePop * 0.14;
    const eyebrowY = isCompactHeight ? h * 0.785 : h * 0.725;
    const headlineY = eyebrowY + Math.round(62 * scale);

    ctx.translate(w / 2, (eyebrowY + headlineY) * 0.5);
    ctx.scale(popScale, popScale);
    ctx.translate(-w / 2, -(eyebrowY + headlineY) * 0.5);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = outlineFill;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 12 * scale;
    ctx.shadowOffsetY = 3 * scale;

    const eyeFont = Math.round(42 * scale);
    ctx.font = `900 ${eyeFont}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.lineWidth = Math.max(3, Math.round(10 * scale));
    ctx.strokeText(eyebrowText, w / 2, eyebrowY, maxTextWidth);
    ctx.fillStyle = milestonePop > 0.25 ? popFill : textFill;
    ctx.fillText(eyebrowText, w / 2, eyebrowY, maxTextWidth);

    const mainFont = Math.round(60 * scale);
    ctx.font = `900 ${mainFont}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.lineWidth = Math.max(3.5, Math.round(12 * scale));
    ctx.strokeText(headlineText, w / 2, headlineY, maxTextWidth);
    ctx.fillStyle = highlightHeadline
      ? accentFill
      : milestonePop > 0.25
        ? popFill
        : textFill;
    ctx.fillText(headlineText, w / 2, headlineY, maxTextWidth);
    ctx.restore();
  }

  // Outlined watermark
  const wmText = watermark.trim();
  if (wmText.length > 0) {
    ctx.save();
    const wmFont = Math.round(32 * scale);
    ctx.font = `800 ${wmFont}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, Math.round(6 * scale));
    ctx.strokeStyle = wmOutline;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 10 * scale;
    ctx.shadowOffsetY = 2 * scale;
    const wmY = isCompactHeight ? h * 0.94 : h * 0.87;
    ctx.strokeText(wmText, w / 2, wmY, maxTextWidth);
    ctx.fillStyle = wmFill;
    ctx.fillText(wmText, w / 2, wmY, maxTextWidth);
    ctx.restore();
  }
}
