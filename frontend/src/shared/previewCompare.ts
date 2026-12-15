export interface ComparePanelBox {
  /** Fitted content box X inside panel */
  x: number;
  /** Fitted content box Y inside panel */
  y: number;
  /** Fitted content width inside panel */
  w: number;
  /** Fitted content height inside panel */
  h: number;
  /** Outer card rect X */
  rx: number;
  /** Outer card rect Y */
  ry: number;
  /** Outer card rect width */
  rw: number;
  /** Outer card rect height */
  rh: number;
}

export interface CompareSideBySideOptions {
  ctx: CanvasRenderingContext2D;
  logicalW: number;
  logicalH: number;
  uiScale: number;
  canvasBg: string;
  leftTitle?: string;
  rightTitle: string;
  caption?: string;
  /** Aspect ratio (width / height) of the target artwork/frame inside each compare panel */
  contentAspect: number;
  /** Optional top reserved inset (e.g. for floating stage controls) */
  topInset?: number;
  /** Optional explicit layout override; by default maximizes content area inside the stage */
  layout?: 'auto' | 'horizontal' | 'vertical';
  drawLeft: (box: ComparePanelBox) => void;
  drawRight: (box: ComparePanelBox) => void;
}

export function isLightHexBg(bg: string): boolean {
  const hex = (bg || '').trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return false;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 142;
}

export function drawCheckerboardRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tileSize: number,
  isDarkBg: boolean,
): void {
  const cA = isDarkBg ? '#181e2c' : '#f1f5f9';
  const cB = isDarkBg ? '#21283a' : '#e2e8f0';
  const s = Math.max(8, tileSize);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = cA;
  ctx.fillRect(x, y, w, h);

  ctx.fillStyle = cB;
  const cols = Math.ceil(w / s);
  const rows = Math.ceil(h / s);
  for (let r = 0; r < rows; r++) {
    for (let c = (r & 1); c < cols; c += 2) {
      ctx.fillRect(x + c * s, y + r * s, s, s);
    }
  }
  ctx.restore();
}

export function drawPreviewBadge(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  isDarkBg: boolean,
  uiScale: number,
  align: 'left' | 'center' = 'left',
  isAccent = false,
): void {
  const fontPx = Math.max(10, Math.round(12.5 * uiScale));
  ctx.save();
  ctx.font = `600 ${fontPx}px "Inter", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`;
  const textW = ctx.measureText(text).width;
  const padX = Math.max(9, 11 * uiScale);
  const pillW = textW + padX * 2;
  const pillH = fontPx + Math.max(9, 10 * uiScale);
  const drawX = align === 'center' ? x - pillW / 2 : x;

  ctx.fillStyle = isAccent
    ? isDarkBg
      ? 'rgba(10, 132, 255, 0.24)'
      : 'rgba(0, 122, 255, 0.14)'
    : isDarkBg
      ? 'rgba(15, 23, 42, 0.78)'
      : 'rgba(15, 23, 42, 0.08)';
  ctx.strokeStyle = isAccent
    ? 'rgba(56, 189, 248, 0.55)'
    : isDarkBg
      ? 'rgba(148, 163, 184, 0.28)'
      : 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = Math.max(1, uiScale);
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(drawX, y, pillW, pillH, pillH / 2);
  } else {
    ctx.rect(drawX, y, pillW, pillH);
  }
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isAccent ? (isDarkBg ? '#e0f2fe' : '#0369a1') : isDarkBg ? '#cbd5e1' : '#334155';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, drawX + pillW * 0.5, y + pillH * 0.5 + 0.5);
  ctx.restore();
}

function fitContentInsideCard(
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  uiScale: number,
  aspect: number,
): ComparePanelBox {
  const topReserved = Math.max(30, 36 * uiScale);
  const pad = Math.max(8, 12 * uiScale);
  const availW = Math.max(16, rw - pad * 2);
  const availH = Math.max(16, rh - topReserved - pad);
  const safeAspect = Number.isFinite(aspect) && aspect > 0.05 ? aspect : 1;

  let w = availW;
  let h = w / safeAspect;
  if (h > availH) {
    h = availH;
    w = h * safeAspect;
  }
  const x = rx + (rw - w) * 0.5;
  const y = ry + topReserved + (availH - h) * 0.5;
  return { x, y, w, h, rx, ry, rw, rh };
}

export function renderSideBySideCompare(opts: CompareSideBySideOptions): void {
  const {
    ctx,
    logicalW,
    logicalH,
    uiScale,
    canvasBg,
    leftTitle = 'ORIGINAL',
    rightTitle,
    caption,
    contentAspect,
    topInset = 0,
    layout = 'auto',
    drawLeft,
    drawRight,
  } = opts;

  const isDarkBg = !isLightHexBg(canvasBg);
  ctx.fillStyle = canvasBg;
  ctx.fillRect(0, 0, logicalW, logicalH);

  const outerPad = Math.max(14, Math.min(logicalW, logicalH) * 0.036);
  const topEdge = Math.max(outerPad, topInset);
  const footerReserve = caption ? Math.max(24, 28 * uiScale) : outerPad * 0.4;
  const availW = Math.max(40, logicalW - outerPad * 2);
  const availH = Math.max(40, logicalH - topEdge - footerReserve);
  const gap = Math.max(12, 16 * uiScale);

  const hSlotW = (availW - gap) * 0.5;
  const hSlotH = availH;
  const vSlotW = availW;
  const vSlotH = (availH - gap) * 0.5;

  const hFit = fitContentInsideCard(0, 0, hSlotW, hSlotH, uiScale, contentAspect);
  const vFit = fitContentInsideCard(0, 0, vSlotW, vSlotH, uiScale, contentAspect);

  const useHorizontal =
    layout === 'horizontal'
      ? true
      : layout === 'vertical'
        ? false
        : hFit.w * hFit.h >= vFit.w * vFit.h * 0.92;

  const leftRect = useHorizontal
    ? { rx: outerPad, ry: topEdge, rw: hSlotW, rh: hSlotH }
    : { rx: outerPad, ry: topEdge, rw: vSlotW, rh: vSlotH };
  const rightRect = useHorizontal
    ? { rx: outerPad + hSlotW + gap, ry: topEdge, rw: hSlotW, rh: hSlotH }
    : { rx: outerPad, ry: topEdge + vSlotH + gap, rw: vSlotW, rh: vSlotH };

  const leftBox = fitContentInsideCard(
    leftRect.rx,
    leftRect.ry,
    leftRect.rw,
    leftRect.rh,
    uiScale,
    contentAspect,
  );
  const rightBox = fitContentInsideCard(
    rightRect.rx,
    rightRect.ry,
    rightRect.rw,
    rightRect.rh,
    uiScale,
    contentAspect,
  );

  const cardRadius = Math.max(10, 12 * uiScale);
  const cardFill = isDarkBg ? 'rgba(255, 255, 255, 0.025)' : 'rgba(15, 23, 42, 0.025)';
  const cardStroke = isDarkBg ? 'rgba(148, 163, 184, 0.16)' : 'rgba(15, 23, 42, 0.12)';

  const renderPanel = (
    box: ComparePanelBox,
    title: string,
    isAccent: boolean,
    drawFn: (b: ComparePanelBox) => void,
  ) => {
    ctx.save();
    ctx.fillStyle = cardFill;
    ctx.strokeStyle = cardStroke;
    ctx.lineWidth = Math.max(1, uiScale);
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(box.rx, box.ry, box.rw, box.rh, cardRadius);
    } else {
      ctx.rect(box.rx, box.ry, box.rw, box.rh);
    }
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(box.rx, box.ry, box.rw, box.rh, cardRadius);
    } else {
      ctx.rect(box.rx, box.ry, box.rw, box.rh);
    }
    ctx.clip();
    drawFn(box);
    ctx.restore();

    drawPreviewBadge(
      ctx,
      title,
      box.rx + box.rw * 0.5,
      box.ry + Math.max(6, 7 * uiScale),
      isDarkBg,
      uiScale,
      'center',
      isAccent,
    );
  };

  renderPanel(leftBox, leftTitle, false, drawLeft);
  renderPanel(rightBox, rightTitle, true, drawRight);

  if (caption) {
    ctx.save();
    ctx.font = `600 ${Math.max(10, Math.round(12 * uiScale))}px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillStyle = isDarkBg ? 'rgba(226, 232, 240, 0.85)' : 'rgba(15, 23, 42, 0.82)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(caption, logicalW * 0.5, logicalH - footerReserve * 0.5, logicalW * 0.92);
    ctx.restore();
  }
}
