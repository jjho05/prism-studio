import React, { useEffect, useRef } from 'react';
import type { StudyId } from '../config/brand';

interface StudyCardPreviewProps {
  studyId: StudyId;
  isLight: boolean;
}

/** Draw outlined TikTok/Reels style text matching the 3D scene overlay */
function drawOutlinedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  fill = '#ffffff',
  stroke = 'rgba(0,0,0,0.88)',
  lineWidth = 5,
): void {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** Render the iconic PixelCut "Gato Gris" source image offscreen for authentic sampling */
function buildPixelCutSourceSample(): ImageData | null {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Clay block base tint (matches PixelCut slate-blue block)
  ctx.fillStyle = '#8598ac';
  ctx.fillRect(0, 0, s, s);

  const cx = s * 0.5;
  const cy = s * 0.55;

  // Left & Right Ears
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.moveTo(cx - 18, cy - 4);
  ctx.lineTo(cx - 21, cy - 23);
  ctx.lineTo(cx - 4, cy - 13);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx + 18, cy - 4);
  ctx.lineTo(cx + 21, cy - 23);
  ctx.lineTo(cx + 4, cy - 13);
  ctx.closePath();
  ctx.fill();

  // Inner pink ears
  ctx.fillStyle = '#f2b5c6';
  ctx.beginPath();
  ctx.moveTo(cx - 15, cy - 6);
  ctx.lineTo(cx - 17, cy - 18);
  ctx.lineTo(cx - 7, cy - 12);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx + 15, cy - 6);
  ctx.lineTo(cx + 17, cy - 18);
  ctx.lineTo(cx + 7, cy - 12);
  ctx.closePath();
  ctx.fill();

  // Cat head
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.ellipse(cx, cy, 20, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Stripes
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(cx - 2, cy - 15, 4, 5);
  ctx.fillRect(cx - 9, cy - 13, 3, 4);
  ctx.fillRect(cx + 6, cy - 13, 3, 4);

  // Green eyes
  ctx.fillStyle = '#a3e635';
  ctx.beginPath();
  ctx.ellipse(cx - 8, cy - 2, 4.2, 3.6, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 8, cy - 2, 4.2, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pupils
  ctx.fillStyle = '#090d16';
  ctx.fillRect(cx - 9, cy - 4, 2, 4);
  ctx.fillRect(cx + 7, cy - 4, 2, 4);

  // Snout + pink nose
  ctx.fillStyle = '#f1f5f9';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 7, 9, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fb7185';
  ctx.beginPath();
  ctx.moveTo(cx - 2.5, cy + 4);
  ctx.lineTo(cx + 2.5, cy + 4);
  ctx.lineTo(cx, cy + 7);
  ctx.closePath();
  ctx.fill();

  return ctx.getImageData(0, 0, s, s);
}

interface DemoBrushStroke {
  nx: number;
  ny: number;
  len: number;
  thick: number;
  angle: number;
  color: string;
}

/** Precompute an ordered list of rich painterly strokes forming an alpine sunset/mountain scene */
function buildPaintStrokesList(): DemoBrushStroke[] {
  const strokes: DemoBrushStroke[] = [];
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Sample target color for our mini oil painting (sunset sky, turquoise ridge, golden reflection)
  const sampleArt = (nx: number, ny: number): string => {
    // Horizon mountain silhouette
    const ridge1 = 0.48 + 0.08 * Math.sin(nx * 5.2 + 0.4) - 0.14 * Math.exp(-Math.pow((nx - 0.62) / 0.22, 2));
    const ridge2 = 0.58 + 0.05 * Math.cos(nx * 6.5) - 0.09 * Math.exp(-Math.pow((nx - 0.32) / 0.2, 2));
    // Glowing sun
    const sunDist = Math.hypot(nx - 0.34, ny - 0.28);

    if (ny < ridge1) {
      if (sunDist < 0.09) return '#fef08a';
      if (sunDist < 0.17) return '#fdba74';
      if (ny < 0.22) return rand() > 0.5 ? '#1e3a5f' : '#26466d';
      if (ny < 0.36) return rand() > 0.4 ? '#c2410c' : '#ea580c';
      return rand() > 0.5 ? '#f59e0b' : '#fb923c';
    }
    if (ny < ridge2) {
      return nx > 0.56 && ny < ridge1 + 0.07 ? '#cbd5e1' : rand() > 0.4 ? '#334155' : '#1e293b';
    }
    if (ny < 0.72) {
      return rand() > 0.45 ? '#0f172a' : '#1e293b';
    }
    // Foreground water reflections
    if (Math.abs(nx - 0.34) < 0.12 && ny > 0.72) {
      return rand() > 0.35 ? '#fbbf24' : '#ea580c';
    }
    return rand() > 0.4 ? '#0f766e' : '#115e59';
  };

  // Pass 1: Broad underpainting base strokes (covers 100% of canvas background cleanly)
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 6; col++) {
      const nx = (col + 0.5) / 6;
      const ny = (row + 0.5) / 5;
      strokes.push({
        nx: nx + (rand() - 0.5) * 0.04,
        ny: ny + (rand() - 0.5) * 0.04,
        len: 0.24,
        thick: 24,
        angle: (rand() - 0.5) * 0.22,
        color: sampleArt(nx, ny),
      });
    }
  }

  // Pass 2: Medium impasto color blocks
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 11; col++) {
      const nx = (col + 0.5) / 11 + (rand() - 0.5) * 0.03;
      const ny = (row + 0.5) / 9 + (rand() - 0.5) * 0.03;
      strokes.push({
        nx,
        ny,
        len: 0.14,
        thick: 13,
        angle: (rand() - 0.5) * 0.45,
        color: sampleArt(nx, ny),
      });
    }
  }

  // Pass 3: Fine detail highlights (sun glow, snow cap, water shimmer)
  for (let i = 0; i < 65; i++) {
    const nx = 0.06 + rand() * 0.88;
    const ny = 0.08 + rand() * 0.84;
    strokes.push({
      nx,
      ny,
      len: 0.08,
      thick: 6.5,
      angle: (rand() - 0.5) * 0.5,
      color: sampleArt(nx, ny),
    });
  }

  return strokes;
}

export const StudyCardPreview: React.FC<StudyCardPreviewProps> = ({ studyId, isLight }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pixelCutSample = studyId === 'pixelcut' ? buildPixelCutSourceSample() : null;
    const paintStrokes = studyId === 'paintstroke' ? buildPaintStrokesList() : [];

    // Allocate offscreen paint buffer only for paintstroke (avoids 10 unused canvases per mount)
    const paintBuffer = studyId === 'paintstroke' ? document.createElement('canvas') : null;
    if (paintBuffer) {
      paintBuffer.width = 240;
      paintBuffer.height = 240;
    }
    const paintBufCtx = paintBuffer ? paintBuffer.getContext('2d') : null;
    let lastRenderedStrokes = -1;

    let rafId = 0;
    let startMs: number | null = null;
    const reduceMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    let isVisible = true;
    const logicalW = 680;
    const logicalH = 380;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = logicalW * dpr;
    canvas.height = logicalH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const drawFourierDemo = (tSec: number, w: number, h: number) => {
      ctx.fillStyle = isLight ? '#f0f2f7' : '#06080e';
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural dot grid matching Fourier canvas workspace
      ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.075)';
      for (let gx = 24; gx < w; gx += 32) {
        for (let gy = 20; gy < h; gy += 32) {
          ctx.fillRect(gx, gy, 1.5, 1.5);
        }
      }

      const cx = w * 0.5;
      const cy = h * 0.5;
      const scale = Math.min(w, h) / 190;
      const prog = ((tSec + 1.6) * 0.2) % 1;
      const freqs = [
        { k: 1, r: 46 * scale, ph: 0 },
        { k: -2, r: 20 * scale, ph: 0.45 },
        { k: 4, r: 10.5 * scale, ph: -0.6 },
        { k: -6, r: 6 * scale, ph: 1.1 },
      ];

      const evalPt = (theta: number) => {
        let px = cx;
        let py = cy;
        for (const f of freqs) {
          const ang = f.k * theta + f.ph;
          px += f.r * Math.cos(ang);
          py += f.r * Math.sin(ang);
        }
        return { x: px, y: py };
      };

      const steps = 200;
      const maxStep = Math.max(2, Math.floor(prog * steps));
      ctx.strokeStyle = isLight ? '#0c75db' : '#4db2ff';
      ctx.lineWidth = 3.2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= maxStep; i++) {
        const pt = evalPt((i / steps) * Math.PI * 2);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();

      const curTheta = prog * Math.PI * 2;
      let ax = cx;
      let ay = cy;
      for (let i = 0; i < freqs.length; i++) {
        const f = freqs[i];
        const nx = ax + f.r * Math.cos(f.k * curTheta + f.ph);
        const ny = ay + f.r * Math.sin(f.k * curTheta + f.ph);

        ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.18)' : 'rgba(248, 250, 252, 0.22)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(ax, ay, f.r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.55)' : 'rgba(248, 250, 252, 0.7)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        ax = nx;
        ay = ny;
      }

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(ax, ay, 5, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawPixelCutDemo = (tSec: number, w: number, h: number) => {
      // 1. Sunlit garden meadow backdrop (matches garden_table scene)
      const grassGrad = ctx.createLinearGradient(0, 0, 0, h);
      grassGrad.addColorStop(0, '#366921');
      grassGrad.addColorStop(1, '#274f17');
      ctx.fillStyle = grassGrad;
      ctx.fillRect(0, 0, w, h);

      // Tiny lawn daisies
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      for (let i = 0; i < 42; i++) {
        const dx = ((i * 97 + 19) % w);
        const dy = ((i * 53 + 11) % h);
        ctx.beginPath();
        ctx.arc(dx, dy, (i % 3 === 0 ? 2.2 : 1.4), 0, Math.PI * 2);
        ctx.fill();
      }

      // Background potted plants on upper table corners
      const drawPot = (px: number, py: number) => {
        ctx.fillStyle = '#a8512c';
        ctx.beginPath();
        ctx.moveTo(px - 16, py);
        ctx.lineTo(px + 16, py);
        ctx.lineTo(px + 12, py + 24);
        ctx.lineTo(px - 12, py + 24);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#2d6a22';
        ctx.beginPath();
        ctx.ellipse(px, py - 4, 20, 12, 0, 0, Math.PI * 2);
        ctx.fill();
      };
      drawPot(w * 0.24, h * 0.22);
      drawPot(w * 0.77, h * 0.22);

      // 2. Perspective birch/oak wooden tabletop
      const tTopY = h * 0.26;
      const tBotY = h * 0.86;
      const tTopW = w * 0.74;
      const tBotW = w * 0.9;
      ctx.fillStyle = '#19350f';
      ctx.fillRect(w * 0.14, tBotY, 16, h - tBotY);
      ctx.fillRect(w * 0.86 - 16, tBotY, 16, h - tBotY);

      const woodGrad = ctx.createLinearGradient(0, tTopY, 0, tBotY);
      woodGrad.addColorStop(0, '#cfa97c');
      woodGrad.addColorStop(1, '#dfc099');
      ctx.fillStyle = woodGrad;
      ctx.beginPath();
      ctx.moveTo((w - tTopW) * 0.5, tTopY);
      ctx.lineTo((w + tTopW) * 0.5, tTopY);
      ctx.lineTo((w + tBotW) * 0.5, tBotY);
      ctx.lineTo((w - tBotW) * 0.5, tBotY);
      ctx.closePath();
      ctx.fill();

      // Wood grain planks
      ctx.strokeStyle = 'rgba(120, 74, 34, 0.16)';
      ctx.lineWidth = 1.2;
      for (let i = 1; i <= 5; i++) {
        const y = tTopY + ((tBotY - tTopY) * i) / 6;
        const inset = ((y - tTopY) / (tBotY - tTopY)) * (tBotW - tTopW) * 0.5 + tTopW * 0.5;
        ctx.beginPath();
        ctx.moveTo(w * 0.5 - inset, y);
        ctx.lineTo(w * 0.5 + inset, y);
        ctx.stroke();
      }
      ctx.fillStyle = '#a77e52';
      ctx.fillRect((w - tBotW) * 0.5, tBotY, tBotW, 12);

      // 3. 3D clay slab geometry in perspective
      const sTopY = h * 0.29;
      const sBotY = h * 0.74;
      const sTopW = 216;
      const sBotW = 264;
      const slabH = 30;
      const botLeftX = (w - sBotW) * 0.5;

      // Cast shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.beginPath();
      ctx.moveTo(botLeftX - 10, sBotY + slabH + 6);
      ctx.lineTo(botLeftX + sBotW + 10, sBotY + slabH + 6);
      ctx.lineTo(botLeftX + sBotW + 18, sBotY + slabH - 14);
      ctx.lineTo(botLeftX - 2, sBotY + slabH - 14);
      ctx.closePath();
      ctx.fill();

      // Doubling levels: 2x2 (4 px) -> 4x4 (16 px) -> 8x8 (64 px) -> 16x16 (256 px) -> 32x32 (1024 px)
      const stages = [
        { cols: 2, rows: 2, cuts: 2 },
        { cols: 4, rows: 4, cuts: 6 },
        { cols: 8, rows: 8, cuts: 14 },
        { cols: 16, rows: 16, cuts: 30 },
        { cols: 32, rows: 32, cuts: 62 },
      ];
      const cycle = ((tSec + 2.8) * 0.72) % stages.length;
      const idx = Math.max(0, Math.min(stages.length - 1, Math.floor(cycle)));
      const frac = cycle - idx;
      const st = stages[idx];

      // Interpolate quad point for (u, v) in [0..1]
      const quadPt = (u: number, v: number) => {
        const rowY = sTopY + v * (sBotY - sTopY);
        const rowW = sTopW + v * (sBotW - sTopW);
        return {
          x: w * 0.5 - rowW * 0.5 + u * rowW,
          y: rowY,
        };
      };

      const data = pixelCutSample?.data;
      const sW = pixelCutSample?.width ?? 64;

      // Draw quantized cells inside perspective top surface
      for (let r = 0; r < st.rows; r++) {
        const v0 = r / st.rows;
        const v1 = (r + 1) / st.rows;
        for (let c = 0; c < st.cols; c++) {
          const u0 = c / st.cols;
          const u1 = (c + 1) / st.cols;
          const sx = Math.min(sW - 1, Math.floor(((c + 0.5) / st.cols) * sW));
          const sy = Math.min(sW - 1, Math.floor(((r + 0.5) / st.rows) * sW));
          const off = (sy * sW + sx) * 4;
          const fillCol = data
            ? `rgb(${data[off]}, ${data[off + 1]}, ${data[off + 2]})`
            : '#8598ac';

          const p00 = quadPt(u0, v0);
          const p10 = quadPt(u1, v0);
          const p11 = quadPt(u1, v1);
          const p01 = quadPt(u0, v1);

          ctx.fillStyle = fillCol;
          ctx.beginPath();
          ctx.moveTo(p00.x, p00.y);
          ctx.lineTo(p10.x, p10.y);
          ctx.lineTo(p11.x, p11.y);
          ctx.lineTo(p01.x, p01.y);
          ctx.closePath();
          ctx.fill();

          if (st.cols <= 16) {
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.34)';
            ctx.lineWidth = st.cols <= 4 ? 1.8 : st.cols <= 8 ? 1.2 : 0.7;
            ctx.stroke();
          }
        }
      }

      // Draw extruded 3D front face with vertical cut lines aligned to front edge
      const frontRow = st.rows - 1;
      for (let c = 0; c < st.cols; c++) {
        const u0 = c / st.cols;
        const u1 = (c + 1) / st.cols;
        const sx = Math.min(sW - 1, Math.floor(((c + 0.5) / st.cols) * sW));
        const sy = Math.min(sW - 1, Math.floor(((frontRow + 0.5) / st.rows) * sW));
        const off = (sy * sW + sx) * 4;
        const rC = data ? Math.max(0, data[off] - 32) : 95;
        const gC = data ? Math.max(0, data[off + 1] - 32) : 110;
        const bC = data ? Math.max(0, data[off + 2] - 32) : 128;

        const p0 = quadPt(u0, 1);
        const p1 = quadPt(u1, 1);
        ctx.fillStyle = `rgb(${rC}, ${gC}, ${bC})`;
        ctx.fillRect(p0.x, p0.y, Math.ceil(p1.x - p0.x), slabH);
        if (st.cols <= 16) {
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.32)';
          ctx.lineWidth = 0.9;
          ctx.strokeRect(p0.x, p0.y, p1.x - p0.x, slabH);
        }
      }

      // Animated 3D Kitchen Knife slicing smoothly down at an active cut
      const cutU = 0.25 + ((idx * 0.31 + frac * 0.6) % 0.6);
      const dip = Math.sin(Math.min(1, frac * 1.4) * Math.PI);
      const bladeTop = quadPt(cutU, 0.05);
      const bladeBot = quadPt(cutU, 0.92);
      const liftY = (1 - dip) * 26;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(bladeTop.x, bladeTop.y - 36 - liftY);
      ctx.lineTo(bladeBot.x + 12, bladeBot.y - 16 - liftY);
      ctx.lineTo(bladeBot.x + 12, bladeBot.y + 8 - liftY);
      ctx.lineTo(bladeTop.x, bladeTop.y - 6 - liftY);
      ctx.closePath();
      const steelGrad = ctx.createLinearGradient(bladeTop.x - 10, 0, bladeBot.x + 20, 0);
      steelGrad.addColorStop(0, '#e2e8f0');
      steelGrad.addColorStop(0.5, '#ffffff');
      steelGrad.addColorStop(1, '#94a3b8');
      ctx.fillStyle = steelGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Walnut knife handle
      ctx.strokeStyle = '#5c3317';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bladeBot.x + 12, bladeBot.y - 6 - liftY);
      ctx.lineTo(bladeBot.x + 48, bladeBot.y + 18 - liftY);
      ctx.stroke();
      ctx.restore();

      // Authentic HUD text matching PixelCut 3D overlay
      drawOutlinedText(ctx, 'CAN YOU GUESS WHAT THIS IS?', w * 0.5, 28, '700 18px Inter, -apple-system, sans-serif');
      drawOutlinedText(
        ctx,
        `${st.cuts} CUTS · ${st.cols * st.rows} PIXELS`,
        w * 0.5,
        h - 24,
        '700 15px "JetBrains Mono", monospace',
      );
    };

    const drawPaintStrokeDemo = (tSec: number, w: number, h: number) => {
      // 1. Dark olive/charcoal studio backdrop (matches PaintStroke 3D easel scene)
      const studioGrad = ctx.createRadialGradient(w * 0.5, h * 0.42, 20, w * 0.5, h * 0.5, w * 0.72);
      studioGrad.addColorStop(0, '#2d3129');
      studioGrad.addColorStop(1, '#1a1d17');
      ctx.fillStyle = studioGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Wooden Oak Easel (center mast, angled legs, lower shelf)
      const cw = 216;
      const ch = 216;
      const cx = (w - cw) * 0.5;
      const cy = (h - ch) * 0.48;

      // Center easel spine
      ctx.fillStyle = '#9b6b3e';
      ctx.fillRect(w * 0.5 - 12, 0, 24, h);
      // Lower A-frame angled legs
      ctx.strokeStyle = '#855830';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 50, cy + ch);
      ctx.lineTo(w * 0.5 - 98, h + 6);
      ctx.moveTo(w * 0.5 + 50, cy + ch);
      ctx.lineTo(w * 0.5 + 98, h + 6);
      ctx.stroke();
      // Top canvas clamp block
      ctx.fillStyle = '#b48252';
      ctx.fillRect(w * 0.5 - 24, cy - 16, 48, 16);

      // Stretched white canvas + shadow
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(cx + 6, cy + 6, cw, ch);
      ctx.fillStyle = '#f5f2eb';
      ctx.fillRect(cx, cy, cw, ch);

      // Animate progress smoothly with brief hold at 100%, starting mid-painting so the Hub looks alive immediately
      const total = paintStrokes.length || 1;
      const phaseT = ((tSec + 2.2) * 0.22) % 1.25;
      const rawProg = Math.max(0, Math.min(1, phaseT));
      const activeCount = Math.max(1, Math.min(total, Math.round(rawProg * total)));

      if (paintBuffer && paintBufCtx) {
        if (activeCount < lastRenderedStrokes || lastRenderedStrokes < 0) {
          paintBufCtx.fillStyle = '#f5f2eb';
          paintBufCtx.fillRect(0, 0, paintBuffer.width, paintBuffer.height);
          lastRenderedStrokes = 0;
        }
        const bw = paintBuffer.width;
        const bh = paintBuffer.height;
        for (let i = lastRenderedStrokes; i < activeCount; i++) {
          const s = paintStrokes[i];
          const px = s.nx * bw;
          const py = s.ny * bh;
          const halfL = s.len * bw * 0.5;
          const cosA = Math.cos(s.angle);
          const sinA = Math.sin(s.angle);
          paintBufCtx.save();
          paintBufCtx.strokeStyle = s.color;
          paintBufCtx.lineWidth = s.thick;
          paintBufCtx.lineCap = 'round';
          paintBufCtx.beginPath();
          paintBufCtx.moveTo(px - cosA * halfL, py - sinA * halfL);
          paintBufCtx.lineTo(px + cosA * halfL, py + sinA * halfL);
          paintBufCtx.stroke();
          paintBufCtx.restore();
        }
        lastRenderedStrokes = activeCount;
        ctx.drawImage(paintBuffer, cx, cy, cw, ch);
      }

      // Easel bottom horizontal tray ledge (in front of bottom edge of canvas)
      ctx.fillStyle = '#bd8b5a';
      ctx.fillRect(cx - 26, cy + ch - 4, cw + 52, 16);
      ctx.fillStyle = '#8b5e34';
      ctx.fillRect(cx - 26, cy + ch + 12, cw + 52, 5);

      // 3. Active 3D Artist Paintbrush sweeping on canvas when painting < 100%
      const curStroke = paintStrokes[Math.min(total - 1, activeCount - 1)];
      if (curStroke && rawProg < 0.98) {
        const tx = cx + curStroke.nx * cw;
        const ty = cy + curStroke.ny * ch;
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(-0.55);
        // Brush bristles tipped in active color
        ctx.fillStyle = curStroke.color;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-7, 16);
        ctx.lineTo(7, 16);
        ctx.closePath();
        ctx.fill();
        // Silver ferrule
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(-7.5, 16, 15, 16);
        // Wooden handle
        ctx.fillStyle = '#6b3e1f';
        ctx.fillRect(-5.5, 32, 11, 86);
        ctx.restore();
      }

      // Authentic HUD text matching PaintStroke 3D overlay
      const pct = Math.min(100, Math.round(rawProg * 100));
      drawOutlinedText(ctx, 'CAN YOU GUESS THE PAINTING?', w * 0.5, 24, '700 16px Inter, -apple-system, sans-serif');
      drawOutlinedText(
        ctx,
        pct >= 100 ? '100% · ARTWORK COMPLETE' : `${activeCount * 12} STROKES · ${pct}%`,
        w * 0.5,
        h - 22,
        '700 14px "JetBrains Mono", monospace',
        pct >= 100 ? '#facc15' : '#ffffff',
      );
    };

    const drawSoundFuncDemo = (tSec: number, w: number, h: number) => {
      const bg = isLight ? '#f2f2ef' : '#0d1317';
      const ink = isLight ? '#18181b' : '#ecfdf5';
      const bassInk = isLight ? '#18181b' : '#34d399';
      const axis = isLight ? 'rgba(24,24,27,0.72)' : 'rgba(203,213,225,0.6)';
      const grid = isLight ? 'rgba(15,23,42,0.06)' : 'rgba(52,211,153,0.07)';
      const pillBg = isLight ? '#18181b' : '#10b981';
      const pillText = isLight ? '#fafaf9' : '#04120d';

      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle gridlines
      ctx.strokeStyle = grid;
      ctx.lineWidth = 1;
      for (let gx = 40; gx < w; gx += 42) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 30; gy < h; gy += 36) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      // Header
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = ink;
      ctx.font = '700 14px Inter, -apple-system, sans-serif';
      ctx.fillText('math functions you can hear', w * 0.5, 11);
      ctx.fillStyle = isLight ? '#52525b' : '#94a3b8';
      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      ctx.fillText('93.9 BPM', w * 0.5, 29);

      const plotTop = 44;
      const plotBottom = h - 54;
      const ox = w * 0.5;
      const oy = (plotTop + plotBottom) * 0.52;

      // Cartesian axes
      ctx.strokeStyle = axis;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(22, oy);
      ctx.lineTo(w - 22, oy);
      ctx.moveTo(ox, plotBottom);
      ctx.lineTo(ox, plotTop + 4);
      ctx.stroke();

      // Animated progress cycle (0..1)
      const prog = ((tSec * 0.19) % 1.0 + 1.0) % 1.0;
      const totalNotes = 12;
      const curNoteF = prog * totalNotes;
      const curNoteIdx = Math.min(totalNotes - 1, Math.floor(curNoteF));
      const vFrac = curNoteF - curNoteIdx;
      const pattern = [9, 13, 16, 9, 13, 16, 9, 13, 18, 9, 13, 16];
      const bassPattern = [14, 14, 14, 19, 19, 19, 17, 17, 17, 12, 12, 12];

      const mapStepX = (s: number) => w * 0.12 + (s / totalNotes) * (w * 0.76);
      const mapMelY = (code: number) => oy - 12 - (code / 20) * (oy - plotTop - 16);
      const mapBasY = (code: number) => oy + 12 + (code / 22) * (plotBottom - oy - 18);

      // Draw melody plucks progressively
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let i = 0; i <= curNoteIdx; i++) {
        const endV = i < curNoteIdx ? 0.8 : Math.min(0.8, vFrac);
        const x0 = mapStepX(i);
        const x1 = mapStepX(i + endV);
        const baseY = mapMelY(pattern[i]);
        ctx.beginPath();
        for (let k = 0; k <= 10; k++) {
          const u = (k / 10) * endV;
          const px = x0 + (x1 - x0) * (k / 10);
          const py = baseY - 12 * Math.exp(-12 * u);
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      // Draw bass sweep
      ctx.strokeStyle = bassInk;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      let bassStarted = false;
      for (let s = 0; s <= curNoteF; s += 0.08) {
        const bi = Math.min(totalNotes - 1, Math.floor(s));
        const localT = (s % 3) * 0.8;
        const px = mapStepX(s);
        const targetY = mapBasY(bassPattern[bi]);
        const py = targetY - (targetY - oy + 6) * Math.exp(-7 * localT);
        if (!bassStarted) {
          ctx.moveTo(px, py);
          bassStarted = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();

      // Glowing dots at active playhead
      const dotX = mapStepX(curNoteF);
      const dotMelY = mapMelY(pattern[curNoteIdx]) - 12 * Math.exp(-12 * vFrac);
      const localBT = (curNoteF % 3) * 0.8;
      const tBasY = mapBasY(bassPattern[curNoteIdx]);
      const dotBasY = tBasY - (tBasY - oy + 6) * Math.exp(-7 * localBT);

      const drawDot = (dx: number, dy: number) => {
        ctx.beginPath();
        ctx.arc(dx, dy, 7, 0, Math.PI * 2);
        ctx.fillStyle = isLight ? 'rgba(24,24,27,0.2)' : 'rgba(52,211,153,0.28)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(dx, dy, 3, 0, Math.PI * 2);
        ctx.fillStyle = isLight ? '#18181b' : '#34d399';
        ctx.fill();
      };
      if (vFrac < 0.81) drawDot(dotX, dotMelY);
      drawDot(dotX, dotBasY);

      // Bottom formula preview bar with active inverted block
      ctx.font = '10.5px "Georgia", serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      const fY1 = h - 34;
      const fY2 = h - 16;
      const seg1 = 'y = piecewise(v < 0.81, ';
      const seg2 = 'M(k) - 0.858 + 1.1·exp(-18v)';
      const w1 = ctx.measureText(seg1).width;
      const w2 = ctx.measureText(seg2).width;
      const startX1 = w * 0.5 - (w1 + w2) * 0.5;
      ctx.fillStyle = ink;
      ctx.fillText(seg1, startX1, fY1);
      if (vFrac < 0.81) {
        ctx.fillStyle = pillBg;
        ctx.fillRect(startX1 + w1 - 2, fY1 - 7.5, w2 + 4, 15);
        ctx.fillStyle = pillText;
      }
      ctx.fillText(seg2, startX1 + w1, fY1);

      const mPre = 'M(i) = piecewise(i < 8, ';
      const cA = '91316091316';
      const mMid = ', ';
      const cB = '1809131609';
      const mEnd = ')';
      const mwPre = ctx.measureText(mPre).width;
      const mwA = ctx.measureText(cA).width;
      const mwMid = ctx.measureText(mMid).width;
      const mwB = ctx.measureText(cB).width;
      const mwTotal = mwPre + mwA + mwMid + mwB + ctx.measureText(mEnd).width;
      let mx = w * 0.5 - mwTotal * 0.5;
      ctx.fillStyle = ink;
      ctx.fillText(mPre, mx, fY2);
      mx += mwPre;
      if (curNoteIdx < 8) {
        ctx.fillStyle = pillBg;
        ctx.fillRect(mx - 2, fY2 - 7, mwA + 4, 14);
        ctx.fillStyle = pillText;
      } else {
        ctx.fillStyle = ink;
      }
      ctx.fillText(cA, mx, fY2);
      mx += mwA;
      ctx.fillStyle = ink;
      ctx.fillText(mMid, mx, fY2);
      mx += mwMid;
      if (curNoteIdx >= 8) {
        ctx.fillStyle = pillBg;
        ctx.fillRect(mx - 2, fY2 - 7, mwB + 4, 14);
        ctx.fillStyle = pillText;
      } else {
        ctx.fillStyle = ink;
      }
      ctx.fillText(cB, mx, fY2);
      mx += mwB;
      ctx.fillStyle = ink;
      ctx.fillText(mEnd, mx, fY2);
    };

    const drawMuralDemo = (tSec: number, w: number, h: number) => {
      const cycle = 7.6;
      const u = (tSec % cycle) / cycle;
      // 0..0.52 paint & align wave, 0.52..0.88 hold completed mural, 0.88..1 reset
      const paintP = u < 0.52 ? Math.min(1, u / 0.52) : u < 0.88 ? 1 : Math.max(0, 1 - (u - 0.88) / 0.12);
      const eased = paintP < 0.5 ? 4 * paintP * paintP * paintP : 1 - Math.pow(-2 * paintP + 2, 3) / 2;

      // Bright daylight sky gradient (Sierra de Guadalupe / CDMX)
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.55);
      if (isLight) {
        sky.addColorStop(0, '#3670ad');
        sky.addColorStop(0.55, '#7eb0d8');
        sky.addColorStop(1, '#dce9f4');
      } else {
        sky.addColorStop(0, '#1e3a5f');
        sky.addColorStop(0.58, '#46729c');
        sky.addColorStop(1, '#9abbd6');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Volcanic twin-peak hills silhouette
      ctx.fillStyle = isLight ? '#635343' : '#4a3d33';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.44);
      ctx.quadraticCurveTo(w * 0.14, h * 0.25, w * 0.25, h * 0.34);
      ctx.quadraticCurveTo(w * 0.39, h * 0.10, w * 0.55, h * 0.30);
      ctx.quadraticCurveTo(w * 0.72, h * 0.24, w * 0.88, h * 0.31);
      ctx.lineTo(w, h * 0.36);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Secondary sunlit ridge highlight on main volcanic dome
      ctx.fillStyle = isLight ? 'rgba(155, 134, 108, 0.28)' : 'rgba(130, 108, 86, 0.22)';
      ctx.beginPath();
      ctx.moveTo(w * 0.38, h * 0.20);
      ctx.quadraticCurveTo(w * 0.47, h * 0.24, w * 0.55, h * 0.38);
      ctx.lineTo(w * 0.33, h * 0.38);
      ctx.closePath();
      ctx.fill();

      // Dark valley ground beneath hillside houses
      ctx.fillStyle = isLight ? '#45433e' : '#242322';
      ctx.fillRect(0, h * 0.36, w, h * 0.64);

      // Procedural hillside houses mosaic
      const cols = 30;
      const rows = 15;
      const baseColors = ['#e8e8e5', '#d1d5d8', '#e5dfd1', '#c2ced6', '#d49d85', '#bcd0c8', '#b1b6bb'];
      const maskCx = w * 0.5;
      const maskCy = h * 0.57;

      // Subtle shift mimicking oblique-to-sweet-spot camera orbit alignment
      const skew = (1 - eased) * 14;

      for (let r = 0; r < rows; r++) {
        const y0 = h * 0.365 + r * ((h * 0.65) / rows);
        const houseH = (h * 0.65) / rows - 2;
        for (let c = 0; c < cols; c++) {
          const seed = ((r * 73 + c * 137) % 97) / 97;
          const streetGap = c % 6 === 0 ? 3.5 : 0;
          const x0 = (c / cols) * w + streetGap + (r - 6) * 0.4 + (seed - 0.5) * 2;
          const houseW = w / cols - 2.4 - (c % 6 === 0 ? 2 : 0);
          if (houseW <= 2) continue;

          const hx = x0 + houseW * 0.5;
          const hy = y0 + houseH * 0.5;
          const dx = (hx - maskCx) / (w * 0.145);
          const dy = (hy - maskCy) / (h * 0.25);
          const ell = Math.hypot(dx, dy);

          // Organic wave order from center outward
          const order = Math.min(0.95, Math.max(0.02, ell * 0.48 + seed * 0.14));
          const painted = eased > order;

          let fill = baseColors[(r * 13 + c * 7) % baseColors.length];
          if (painted) {
            // Giant luchador/mask silhouette right on the center hillside
            const mx = (hx - maskCx - skew * (1 - r / rows)) / (w * 0.13);
            const my = (hy - maskCy) / (h * 0.22);
            const inMask = mx * mx * 1.1 + my * my < 1.0 && Math.abs(mx) < 1.05;
            const inEye = Math.hypot(Math.abs(mx) - 0.38, my + 0.10) < 0.20;
            const inStripe = Math.abs(mx) < 0.16 && my < 0.45;
            const inMouth = Math.hypot(mx, my - 0.42) < 0.28;
            const inHalo = Math.hypot((hx - maskCx) / (w * 0.24), (hy - maskCy) / (h * 0.27)) < 1.0;

            if (inMask) {
              if (inEye) fill = '#111827';
              else if (inMouth) fill = my > 0.44 ? '#111827' : '#f8fafc';
              else if (inStripe) fill = '#fbbf24';
              else fill = Math.abs(mx) > 0.55 && my < -0.1 ? '#06b6d4' : '#e11d48';
            } else if (inHalo) {
              fill = '#2596e8';
            }
          }

          ctx.fillStyle = fill;
          ctx.fillRect(x0, y0, houseW, houseH);

          // Tiny shadow strip & window slit on each house facade
          ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
          ctx.fillRect(x0, y0 + houseH * 0.58, houseW, houseH * 0.42);
          ctx.fillStyle = 'rgba(10, 12, 18, 0.52)';
          ctx.fillRect(x0 + houseW * 0.25, y0 + houseH * 0.68, Math.max(1.5, houseW * 0.2), Math.max(1.5, houseH * 0.18));
        }
      }

      // Clean top/bottom subtle status badge matching other studio cards
      ctx.save();
      ctx.font = '700 11px Inter, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(0,0,0,0.78)';
      const topLabel = 'CAN YOU GUESS THE MURAL?';
      ctx.strokeText(topLabel, w * 0.5, 22);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(topLabel, w * 0.5, 22);

      const botLabel = eased >= 0.99 ? 'MURAL COMPLETE · 100%' : `ALIGNMENT ${Math.round(eased * 100)}%`;
      ctx.strokeText(botLabel, w * 0.5, h - 18);
      ctx.fillStyle = eased >= 0.99 ? '#fde047' : '#e9d5ff';
      ctx.fillText(botLabel, w * 0.5, h - 18);
      ctx.restore();
    };

    let stringArtCache: {
      w: number;
      h: number;
      nails: Array<[number, number]>;
      chords: Array<[number, number]>;
    } | null = null;

    const drawStringArtDemo = (tSec: number, w: number, h: number) => {
      // Matches real default: rectangular adapted board (rect_auto), black thread on warm paper + yellow active chord
      ctx.fillStyle = isLight ? '#e8e2d5' : '#181612';
      ctx.fillRect(0, 0, w, h);
      const bw = Math.round(w * 0.72);
      const bh = Math.round(h * 0.78);
      const ox = Math.round((w - bw) * 0.5);
      const oy = Math.round((h - bh) * 0.5);

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.34)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#f6f2e9';
      ctx.fillRect(ox - 5, oy - 5, bw + 10, bh + 10);
      ctx.restore();
      ctx.strokeStyle = 'rgba(120,90,44,0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ox - 5, oy - 5, bw + 10, bh + 10);

      const total = 260;
      if (!stringArtCache || stringArtCache.w !== w || stringArtCache.h !== h) {
        const nails: Array<[number, number]> = [];
        const nx = 26;
        const ny = 18;
        for (let i = 0; i < nx; i++) nails.push([ox + (i / nx) * bw, oy]);
        for (let i = 0; i < ny; i++) nails.push([ox + bw, oy + (i / ny) * bh]);
        for (let i = 0; i < nx; i++) nails.push([ox + bw - (i / nx) * bw, oy + bh]);
        for (let i = 0; i < ny; i++) nails.push([ox, oy + bh - (i / ny) * bh]);

        const cx = ox + bw * 0.5;
        const cy = oy + bh * 0.45;
        const chords: Array<[number, number]> = [];
        let cur = 0;
        for (let i = 0; i < total; i++) {
          let best = (cur + 31) % nails.length;
          let bestScore = -1e9;
          for (let step = 11; step < nails.length - 11; step += 5) {
            const cand = (cur + step + (i % 4)) % nails.length;
            const mx = (nails[cur][0] + nails[cand][0]) * 0.5;
            const my = (nails[cur][1] + nails[cand][1]) * 0.5;
            const dHead = Math.hypot((mx - cx) / (bw * 0.16), (my - (cy - bh * 0.05)) / (bh * 0.2));
            const dBody = Math.hypot((mx - cx) / (bw * 0.3), (my - (cy + bh * 0.38)) / (bh * 0.32));
            const score =
              (dHead < 1.15 && dHead > 0.45 ? 1.8 : 0) +
              (dBody < 1.0 ? 0.9 : 0) -
              Math.abs(dHead - 0.85) * 0.3 +
              Math.sin(i * 1.7 + cand * 0.5) * 0.4;
            if (score > bestScore) {
              bestScore = score;
              best = cand;
            }
          }
          chords.push([cur, best]);
          cur = best;
        }
        stringArtCache = { w, h, nails, chords };
      }

      const { nails, chords } = stringArtCache;
      const maxLines = Math.max(1, Math.floor((((tSec * 0.16) % 1.0) * 0.65 + 0.35) * chords.length));
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = 'rgba(18,18,22,0.28)';
      ctx.beginPath();
      for (let i = 0; i < maxLines; i++) {
        const [a, b] = chords[i];
        ctx.moveTo(nails[a][0], nails[a][1]);
        ctx.lineTo(nails[b][0], nails[b][1]);
      }
      ctx.stroke();

      const lastNext = chords[maxLines - 1][1];
      // Active golden chord
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(nails[(lastNext + 17) % nails.length][0], nails[(lastNext + 17) % nails.length][1]);
      ctx.lineTo(nails[lastNext][0], nails[lastNext][1]);
      ctx.stroke();

      ctx.fillStyle = '#785a2c';
      for (const [px, py] of nails) {
        ctx.beginPath();
        ctx.arc(px, py, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawDiceDemo = (tSec: number, w: number, h: number) => {
      // Matches real default: dual_bw (12-tone black + white dice) on slate #0c1214 in diagonal wave
      ctx.fillStyle = isLight ? '#d9e0e2' : '#0c1214';
      ctx.fillRect(0, 0, w, h);
      const cols = 22;
      const rows = 13;
      const size = Math.min((w * 0.84) / cols, (h * 0.80) / rows);
      const ox = (w - cols * size) * 0.5;
      const oy = (h - rows * size) * 0.5;
      const pipMap: Record<number, Array<[number, number]>> = {
        1: [[0.5, 0.5]],
        2: [[0.26, 0.26], [0.74, 0.74]],
        3: [[0.26, 0.26], [0.5, 0.5], [0.74, 0.74]],
        4: [[0.26, 0.26], [0.74, 0.26], [0.26, 0.74], [0.74, 0.74]],
        5: [[0.26, 0.26], [0.74, 0.26], [0.5, 0.5], [0.26, 0.74], [0.74, 0.74]],
        6: [[0.26, 0.20], [0.74, 0.20], [0.26, 0.5], [0.74, 0.5], [0.26, 0.80], [0.74, 0.80]],
      };
      const prog = ((tSec * 0.22) % 1.25);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const u = c / (cols - 1);
          const v = r / (rows - 1);
          const wave = u * 0.55 + v * 0.45;
          const settle = Math.max(0, Math.min(1, (prog * 1.45 - wave) / 0.35));
          // High-contrast portrait silhouette (light face/halo, dark hair/eyes/background)
          const head = Math.hypot((u - 0.5) / 0.21, (v - 0.40) / 0.29);
          const hair = Math.hypot((u - 0.5) / 0.25, (v - 0.34) / 0.26);
          const shoulder = Math.hypot((u - 0.5) / 0.40, (v - 0.92) / 0.36);
          const eyeL = Math.hypot((u - 0.43) / 0.055, (v - 0.41) / 0.045);
          const eyeR = Math.hypot((u - 0.57) / 0.055, (v - 0.41) / 0.045);
          let lum = 0.78 - v * 0.22;
          if (shoulder < 1.0) lum = 0.24;
          if (hair < 1.0) lum = 0.14;
          if (head < 0.92) lum = 0.88 - head * 0.24;
          if (eyeL < 0.9 || eyeR < 0.9) lum = 0.08;
          const level = Math.max(0, Math.min(11, Math.round(lum * 11)));
          const isLightDie = level >= 6;
          const pip = isLightDie ? 12 - level : level + 1;
          const x = ox + c * size;
          const y = oy + r * size;
          const flip = settle < 1 ? Math.max(0.25, Math.abs(Math.cos((1 - settle) * Math.PI * 1.2))) : 1;
          ctx.save();
          ctx.translate(x + size * 0.5, y + size * 0.5);
          ctx.scale(flip, 1);
          ctx.fillStyle = isLightDie ? '#f4f0e7' : '#101217';
          ctx.fillRect(-size * 0.47, -size * 0.47, size * 0.94, size * 0.94);
          ctx.fillStyle = isLightDie ? '#0c0e12' : '#f7f5f0';
          const pr = size * (pip === 6 ? 0.095 : 0.085);
          for (const [px, py] of pipMap[pip]) {
            ctx.beginPath();
            ctx.arc((px - 0.5) * size * 0.82, (py - 0.5) * size * 0.82, pr, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }
    };

    const drawRubikDemo = (tSec: number, w: number, h: number) => {
      // Single giant N×N×N self-solving cube isometric preview
      ctx.fillStyle = isLight ? '#eee9ec' : '#0f0d12';
      ctx.fillRect(0, 0, w, h);
      const n = 6;
      const cx = w * 0.5;
      const cy = h * 0.52;
      const s = Math.min(w, h) * 0.36;
      const twist = Math.sin(tSec * 1.15) * 0.08;
      const proj = (x: number, y: number, z: number): [number, number] => {
        const a = 0.62 + twist;
        const rx = x * Math.cos(a) + z * Math.sin(a);
        const rz = -x * Math.sin(a) + z * Math.cos(a);
        return [cx + rx * s, cy + (y * 0.88 - rz * 0.42) * s];
      };
      const pal = ['#1a1625', '#be185d', '#f472b6', '#fbbf24', '#f8fafc', '#ff5800'];
      const drawQuad = (pts: Array<[number, number]>, col: string) => {
        ctx.fillStyle = col;
        ctx.strokeStyle = '#09090d';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < 4; k++) ctx.lineTo(pts[k][0], pts[k][1]);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      };
      // Front face (+Z), Top face (+Y), Right face (+X)
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const u0 = -1 + (c / n) * 2;
          const u1 = -1 + ((c + 1) / n) * 2;
          const v0 = -1 + (r / n) * 2;
          const v1 = -1 + ((r + 1) / n) * 2;
          const topPalette = ['#f8fafc', '#ff5800', '#009b48', '#0046ad', '#ffd500', '#b71234'];
          const topIdx = (r * 3 + c * 5 + ((r + c) & 1)) % topPalette.length;
          drawQuad([proj(u0, -1, v0), proj(u1, -1, v0), proj(u1, -1, v1), proj(u0, -1, v1)], topPalette[topIdx]);
          drawQuad([proj(1, v0, u0), proj(1, v0, u1), proj(1, v1, u1), proj(1, v1, u0)], '#ff5800');
          const d = Math.hypot((u0 + u1) * 0.5, (v0 + v1) * 0.5);
          const fIdx = Math.min(4, Math.max(0, Math.floor((1 - d * 0.65) * 4.9)));
          drawQuad([proj(u0, v0, 1), proj(u1, v0, 1), proj(u1, v1, 1), proj(u0, v1, 1)], pal[fIdx]);
        }
      }
    };

    const drawDominoDemo = (tSec: number, w: number, h: number) => {
      // Matches real Hevesh5 3-act cascade: maple gym floor, curved starter chain, pyramid splitter, dense color field
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, isLight ? '#d8c29e' : '#c6a77c');
      grad.addColorStop(1, isLight ? '#c2a77d' : '#a8875b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle gym wood plank lines
      ctx.strokeStyle = 'rgba(84,56,28,0.16)';
      ctx.lineWidth = 1;
      for (let y = 0; y < h; y += 18) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      const prog = (tSec * 0.2) % 1.25;
      // Act 1: curved starter S-chain on left
      for (let i = 0; i < 16; i++) {
        const u = i / 15;
        const x = w * 0.08 + u * w * 0.2;
        const y = h * 0.5 + Math.sin(u * Math.PI * 1.4) * h * 0.18;
        const fallen = prog > u * 0.28;
        ctx.fillStyle = fallen ? '#e2e8f0' : '#f8fafc';
        ctx.strokeStyle = 'rgba(15,23,42,0.35)';
        ctx.lineWidth = 1;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(fallen ? 0.18 : 0);
        ctx.fillRect(fallen ? 0 : -2.5, -9, fallen ? 11 : 5, 18);
        ctx.restore();
      }

      // Act 2: pyramid fan splitter
      for (let tier = 0; tier < 6; tier++) {
        const cnt = tier + 1;
        for (let j = 0; j < cnt; j++) {
          const x = w * 0.29 + tier * (w * 0.032);
          const y = h * 0.5 + (j - (cnt - 1) * 0.5) * 20 * (1 + tier * 0.2);
          const fallen = prog > 0.25 + tier * 0.045;
          ctx.fillStyle = fallen ? '#6366f1' : '#eef2ff';
          ctx.fillRect(x, y - 4, fallen ? 10 : 4, 8);
        }
      }

      // Act 3: dense color mosaic domino field
      const cols = 22;
      const rows = 18;
      const fx = w * 0.5;
      const fw = w * 0.44;
      const fy = h * 0.14;
      const fh = h * 0.72;
      const cw = fw / cols;
      const ch = fh / rows;
      for (let c = 0; c < cols; c++) {
        const wave = 0.46 + (c / cols) * 0.58;
        const fallen = prog > wave;
        for (let r = 0; r < rows; r++) {
          const u = c / (cols - 1);
          const v = r / (rows - 1);
          const d = Math.hypot((u - 0.5) / 0.34, (v - 0.48) / 0.36);
          const col =
            d < 0.48 ? '#fde68a'
              : d < 0.78 ? '#6366f1'
                : d < 0.96 ? '#312e81'
                  : (r + c) % 2 === 0 ? '#1e293b' : '#334155';
          ctx.fillStyle = fallen ? col : '#f1f5f9';
          ctx.fillRect(fx + c * cw, fy + r * ch + (fallen ? 1 : 0), cw - 1, fallen ? ch - 1 : ch * 0.55);
        }
      }
    };

    const drawAsciiDemo = (tSec: number, w: number, h: number) => {
      // Matches real default: crisp classic ASCII characters (fxScanlines OFF) + 105 EFECTOS badge
      ctx.fillStyle = '#040a06';
      ctx.fillRect(0, 0, w, h);
      const glyphs = ' .:-=+*#%@';
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const cols = 48;
      const rows = 22;
      const prog = (tSec * 0.22) % 1.2;
      for (let r = 0; r < rows; r++) {
        const y = (r + 0.5) * (h / rows);
        for (let c = 0; c < cols; c++) {
          const x = (c + 0.5) * (w / cols);
          const u = c / (cols - 1);
          const v = r / (rows - 1);
          const head = Math.hypot((u - 0.5) / 0.20, (v - 0.42) / 0.28);
          const sh = Math.hypot((u - 0.5) / 0.34, (v - 0.92) / 0.32);
          const lum = head < 1 ? Math.max(0.12, 1 - head * 0.72) : sh < 1 ? 0.42 : Math.max(0, 0.2 - Math.hypot(u - 0.5, v - 0.5) * 0.25);
          const locked = prog > c / cols * 0.5 + r / rows * 0.4;
          const gi = locked
            ? Math.min(glyphs.length - 1, Math.floor(lum * (glyphs.length - 1)))
            : Math.floor((tSec * 11 + c * 7 + r * 3) % glyphs.length);
          const ch = glyphs[gi];
          if (ch === ' ') continue;
          ctx.fillStyle = locked
            ? `rgba(34,197,94,${(0.28 + lum * 0.72).toFixed(2)})`
            : `rgba(74,222,128,${(0.14 + (((c * 13 + r * 7) % 8) / 26)).toFixed(2)})`;
          ctx.fillText(ch, x, y);
        }
      }
      ctx.fillStyle = 'rgba(4,10,6,0.78)';
      ctx.fillRect(w - 134, 14, 120, 22);
      ctx.strokeStyle = 'rgba(34,197,94,0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(w - 134, 14, 120, 22);
      ctx.fillStyle = '#4ade80';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText('105 EFFECTS · CRT', w - 74, 25);
    };

    const drawFluidDemo = (tSec: number, w: number, h: number) => {
      // Matches real default: full-bleed PavelDoGreat chaotic HSV curl ribbons (no slow ctx.filter blur!)
      ctx.fillStyle = '#03050a';
      ctx.fillRect(0, 0, w, h);
      const ribbons = [
        { rgb: '6,182,212', amp: 95, freq: 2.3, ph: 0.0, y0: 0.36, lw: 38 },
        { rgb: '139,92,246', amp: 105, freq: 1.9, ph: 1.7, y0: 0.56, lw: 44 },
        { rgb: '244,63,94', amp: 85, freq: 2.6, ph: 3.2, y0: 0.44, lw: 34 },
        { rgb: '16,185,129', amp: 72, freq: 2.1, ph: 4.8, y0: 0.64, lw: 30 },
        { rgb: '250,204,21', amp: 60, freq: 3.1, ph: 2.3, y0: 0.32, lw: 22 },
      ];
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const r of ribbons) {
        ctx.beginPath();
        for (let i = 0; i <= 28; i++) {
          const u = i / 28;
          const x = u * w;
          const curl =
            Math.sin(u * Math.PI * r.freq + tSec * 0.85 + r.ph) * r.amp +
            Math.cos(u * Math.PI * 3.7 - tSec * 0.6 + r.ph) * (r.amp * 0.32);
          const y = h * r.y0 + curl * 0.55;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(${r.rgb},0.14)`;
        ctx.lineWidth = r.lw * 1.9;
        ctx.stroke();
        ctx.strokeStyle = `rgba(${r.rgb},0.26)`;
        ctx.lineWidth = r.lw * 1.05;
        ctx.stroke();
        ctx.strokeStyle = `rgba(${r.rgb},0.46)`;
        ctx.lineWidth = r.lw * 0.36;
        ctx.stroke();
      }
      ctx.restore();
      // Subtle specular bright core wisps
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(224,242,254,0.28)';
      ctx.lineWidth = 2;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        for (let i = 0; i <= 32; i++) {
          const u = i / 32;
          const x = u * w;
          const y =
            h * (0.35 + k * 0.14) +
            Math.sin(u * Math.PI * (2.4 + k * 0.5) + tSec * (0.9 + k * 0.15) + k * 2.1) * 44;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawPencilSketchDemo = (tSec: number, w: number, h: number) => {
      // Overhead warm oak desk + 3D spiral sketchbook sheet with animated cross-hatching & mini pencil
      ctx.fillStyle = '#3a2b1e';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(20,12,6,0.28)';
      ctx.lineWidth = 1;
      for (let py = 0; py < h; py += 26) {
        ctx.beginPath();
        ctx.moveTo(0, py);
        ctx.lineTo(w, py);
        ctx.stroke();
      }
      const pw = Math.min(w * 0.68, h * 0.80 * 1.15);
      const ph = Math.min(h * 0.78, pw / 1.15);
      const ox = (w - pw) * 0.5 + 4;
      const oy = (h - ph) * 0.5;

      // Hardcover backing peeking underneath
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.58)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = '#25262b';
      ctx.fillRect(ox - 8, oy - 5, pw + 14, ph + 10);
      ctx.restore();

      // Dedicated white binding gutter on the left + twin-wire spiral loops never touching the sketch
      ctx.fillStyle = '#f8f8f6';
      ctx.fillRect(ox - 10, oy, pw + 10, ph);

      // Black metal twin-wire spiral binding along outer left spine margin
      ctx.fillStyle = '#181a1f';
      for (let i = 0; i < 11; i++) {
        const sy = oy + 10 + (i / 10) * (ph - 20);
        ctx.fillRect(ox - 15, sy - 1.5, 10, 3);
      }

      // Subtle paper grain dots
      ctx.save();
      ctx.beginPath();
      ctx.rect(ox, oy, pw, ph);
      ctx.clip();
      for (let i = 0; i < 60; i++) {
        const gx = ox + ((i * 73) % 97) / 97 * pw;
        const gy = oy + ((i * 41) % 89) / 89 * ph;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(110,95,70,0.08)' : 'rgba(255,255,255,0.14)';
        ctx.fillRect(gx, gy, 2, 2);
      }

      // Stylized sphere/portrait study contour + progressive diagonal cross-hatching
      const cx = ox + pw * 0.5;
      const cy = oy + ph * 0.49;
      const rad = Math.min(pw, ph) * 0.34;
      const prog = 0.25 + 0.75 * ((Math.sin(tSec * 0.85 - 0.8) + 1) * 0.5);

      ctx.strokeStyle = 'rgba(30,32,38,0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2 * Math.min(1, prog * 1.4));
      ctx.stroke();

      // Cast shadow ellipse
      ctx.strokeStyle = 'rgba(40,42,48,0.22)';
      ctx.beginPath();
      ctx.ellipse(cx + rad * 0.22, cy + rad * 0.98, rad * 0.85, rad * 0.16, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Layer 1 diagonal hatching masked to shadowed crescent
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.clip();
      const lines = Math.floor(24 * prog);
      ctx.strokeStyle = 'rgba(32,34,40,0.34)';
      ctx.lineWidth = 1.05;
      for (let i = 0; i < lines; i++) {
        const yOff = -rad + (i / 24) * rad * 2.1;
        const startX = cx - rad * 0.35 + Math.sin(i * 0.24) * rad * 0.28;
        ctx.beginPath();
        ctx.moveTo(startX, cy + yOff + rad * 0.28);
        ctx.lineTo(cx + rad * 1.1, cy + yOff - rad * 0.55);
        ctx.stroke();
      }
      // Layer 2 tighter deep shadow cross-hatch
      if (prog > 0.45) {
        const lines2 = Math.floor(18 * ((prog - 0.45) / 0.55));
        ctx.strokeStyle = 'rgba(18,19,24,0.42)';
        for (let i = 0; i < lines2; i++) {
          const xOff = rad * 0.08 + (i / 18) * rad * 0.95;
          ctx.beginPath();
          ctx.moveTo(cx + xOff - rad * 0.25, cy - rad * 0.5);
          ctx.lineTo(cx + xOff + rad * 0.35, cy + rad * 1.05);
          ctx.stroke();
        }
      }
      ctx.restore();
      ctx.restore();

      // Corner drafting tape
      ctx.fillStyle = 'rgba(232,220,192,0.36)';
      ctx.save();
      ctx.translate(ox + 5, oy + 5);
      ctx.rotate(-0.78);
      ctx.fillRect(-10, -3.5, 20, 7);
      ctx.restore();
      ctx.save();
      ctx.translate(ox + pw - 5, oy + 5);
      ctx.rotate(0.78);
      ctx.fillRect(-10, -3.5, 20, 7);
      ctx.restore();

      // Mini animated wooden pencil
      const tipX = cx + Math.cos(tSec * 2.8) * rad * 0.45 + rad * 0.22;
      const tipY = cy + Math.sin(tSec * 3.7) * rad * 0.42 + rad * 0.08;
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(-0.72 + Math.sin(tSec * 5.2) * 0.05);
      ctx.fillStyle = '#e5cfa9';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(10, -3.5);
      ctx.lineTo(10, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1e2026';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(3.8, -1.3);
      ctx.lineTo(3.8, 1.3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#eab308';
      ctx.fillRect(10, -3.5, 36, 7);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(46, -3.6, 6, 7.2);
      ctx.fillStyle = '#e58c8a';
      ctx.fillRect(52, -3.3, 5, 6.6);
      ctx.restore();
    };

    const drawJellyCutDemo = (tSec: number, w: number, h: number) => {
      const bgGrad = ctx.createLinearGradient(0, 0, w, h);
      bgGrad.addColorStop(0, isLight ? '#fff5f5' : '#1b0d13');
      bgGrad.addColorStop(1, isLight ? '#e8f7f3' : '#121826');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h * 0.53;
      const plateW = Math.min(w * 0.72, h * 0.96);
      const plateH = plateW * 0.44;
      ctx.fillStyle = isLight ? 'rgba(255,255,255,0.92)' : 'rgba(30,36,52,0.92)';
      ctx.strokeStyle = isLight ? 'rgba(244,114,182,0.35)' : 'rgba(251,113,133,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy + plateH * 0.46, plateW * 0.52, plateH * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const phase = (tSec * 0.75) % 4;
      const split = Math.min(1, Math.max(0, phase - 0.5));
      const wobble = Math.sin(tSec * 9.5) * Math.exp(-split * 1.4) * 5.5;
      const cols = 4;
      const rows = 3;
      const palette = ['#fb7185', '#fda4af', '#fb923c', '#facc15', '#34d399', '#38bdf8'];
      const cell = Math.min(plateW * 0.19, h * 0.19);
      const gap = 2 + split * 4.5;
      const startX = cx - (cols * cell + (cols - 1) * gap) * 0.5;
      const startY = cy - (rows * cell * 0.68 + (rows - 1) * gap * 0.5) * 0.5;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const j = Math.sin(tSec * 8 + c * 1.1 + r * 0.9) * (1.8 + Math.abs(wobble) * 0.32);
          const x = startX + c * (cell + gap) + j * 0.45;
          const y = startY + r * (cell * 0.62 + gap * 0.5) - Math.abs(j) * 0.35;
          const col = palette[(c + r * 2) % palette.length];
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.roundRect(x, y, cell, cell * 0.85, 5);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.42)';
          ctx.beginPath();
          ctx.roundRect(x + 3, y + 3, cell * 0.46, cell * 0.22, 3);
          ctx.fill();
          ctx.fillStyle = 'rgba(0,0,0,0.14)';
          ctx.beginPath();
          ctx.roundRect(x, y + cell * 0.62, cell, cell * 0.23, [0, 0, 5, 5]);
          ctx.fill();
        }
      }

      // Glossy blade gliding over center split
      const bladeY = startY - 12 + Math.sin(tSec * 3.2) * 8 + (phase < 1.3 ? phase * 18 : 0);
      ctx.save();
      ctx.translate(cx - 10, Math.min(cy + 14, bladeY));
      ctx.rotate(-0.08);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-plateW * 0.36, -6, plateW * 0.52, 10);
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(plateW * 0.16, -7, plateW * 0.18, 9);
      ctx.restore();
    };

    const drawLaserEtchDemo = (tSec: number, w: number, h: number) => {
      ctx.fillStyle = isLight ? '#241e18' : '#0b0d12';
      ctx.fillRect(0, 0, w, h);
      const pw = Math.min(w * 0.72, h * 1.18);
      const ph = pw * 0.62;
      const px = (w - pw) * 0.5;
      const py = (h - ph) * 0.56;
      ctx.fillStyle = '#c4925e';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 5);
      ctx.fill();
      ctx.stroke();

      const prog = ((tSec * 0.24) % 1.0);
      const rows = 14;
      const curRow = Math.floor(prog * rows);
      const rowT = (prog * rows) % 1;
      for (let r = 0; r < rows; r++) {
        if (r > curRow) break;
        const ny = r / (rows - 1);
        const y = py + 12 + ny * (ph - 24);
        const endX = r < curRow ? pw - 18 : (r % 2 === 0 ? rowT * (pw - 18) : (pw - 18));
        const startX = r < curRow ? 18 : (r % 2 === 0 ? 18 : (1 - rowT) * (pw - 18));
        for (let sx = startX; sx < endX; sx += 7) {
          const nx = sx / pw - 0.5;
          const dist = Math.hypot(nx * 1.4, ny - 0.5);
          if (dist < 0.36 && Math.abs(Math.sin(nx * 16 + ny * 9)) > 0.2) {
            ctx.fillStyle = 'rgba(42,22,8,0.82)';
            ctx.fillRect(px + sx, y, 5, 4);
          }
        }
      }
      const headX = px + (curRow % 2 === 0 ? 18 + rowT * (pw - 36) : pw - 18 - rowT * (pw - 36));
      const headY = py + 12 + (curRow / (rows - 1)) * (ph - 24);
      ctx.fillStyle = '#475569';
      ctx.fillRect(px - 8, headY - 38, pw + 16, 7);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(headX - 10, headY - 46, 20, 22);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(headX, headY - 24);
      ctx.lineTo(headX, headY);
      ctx.stroke();
      const glow = ctx.createRadialGradient(headX, headY, 1, headX, headY, 14);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.3, '#fb923c');
      glow.addColorStop(1, 'rgba(251,146,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(headX, headY, 14, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawMarbleDropDemo = (tSec: number, w: number, h: number) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, isLight ? '#eef2f6' : '#0a0f18');
      bg.addColorStop(1, isLight ? '#d8e2ee' : '#111827');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      const bw = Math.min(w * 0.56, h * 0.9);
      const bh = h * 0.78;
      const bx = (w - bw) * 0.5;
      const by = (h - bh) * 0.5;
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 8);
      ctx.fill();
      ctx.stroke();

      const palette = ['#38bdf8', '#f472b6', '#facc15', '#34d399', '#fb923c', '#818cf8'];
      // Galton pegs
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 6 - (r % 2); c++) {
          const px = bx + 20 + (c + (r % 2) * 0.5) * ((bw - 40) / 5);
          const py = by + 22 + r * 20;
          ctx.fillStyle = '#cbd5e1';
          ctx.beginPath();
          ctx.arc(px, py, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const cols = 8;
      const rad = (bw - 18) / (cols * 2);
      const baseProg = (tSec * 0.4) % 1;
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < cols; c++) {
          const mx = bx + 9 + (c * 2 + 1) * rad;
          const restY = by + bh - 10 - r * rad * 1.95;
          const dropFrac = ((baseProg * 3 + c * 0.13 + r * 0.21) % 1);
          const my = r < 4 ? restY : by + 18 + dropFrac * (restY - by - 18);
          ctx.fillStyle = palette[(c + r) % palette.length];
          ctx.beginPath();
          ctx.arc(mx, my, rad * 0.9, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.6)';
          ctx.beginPath();
          ctx.arc(mx - rad * 0.28, my - rad * 0.28, rad * 0.28, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const drawBrickMosaicDemo = (tSec: number, w: number, h: number) => {
      ctx.fillStyle = isLight ? '#d8f0ed' : '#111822';
      ctx.fillRect(0, 0, w, h);
      const cols = 6;
      const rows = 4;
      const cell = Math.min(w * 0.11, h * 0.18);
      const sx = (w - cols * cell) * 0.5;
      const sy = (h - rows * cell) * 0.54;
      const colors = ['#ef4444', '#facc15', '#3b82f6', '#22c55e', '#f97316', '#ec4899'];
      const phase = (tSec * 0.8) % (cols * rows + 4);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          const drop = Math.max(0, Math.min(1, phase - idx * 0.35));
          const ox = sx + c * cell;
          const oy = sy + r * cell - (1 - drop) * 24;
          ctx.globalAlpha = Math.min(1, drop * 2);
          ctx.fillStyle = colors[(c * 2 + r) % colors.length];
          ctx.beginPath();
          ctx.roundRect(ox + 1.5, oy + 1.5, cell - 3, cell - 3, 3);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.beginPath();
          ctx.arc(ox + cell * 0.5, oy + cell * 0.5, cell * 0.26, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    const drawPinArtDemo = (tSec: number, w: number, h: number) => {
      ctx.fillStyle = isLight ? '#eef1f5' : '#090b10';
      ctx.fillRect(0, 0, w, h);
      const cols = 14;
      const rows = 8;
      const cell = Math.min(w * 0.055, h * 0.09);
      const sx = (w - cols * cell) * 0.5;
      const sy = (h - rows * cell) * 0.58;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const d = Math.hypot((c - cols * 0.5) / 5.5, (r - rows * 0.5) / 3.5);
          const wave = Math.max(0, 1 - d) * 22 + Math.sin(tSec * 3.5 - d * 4) * 5;
          const x = sx + c * cell + cell * 0.5;
          const y = sy + r * cell + cell * 0.5;
          ctx.strokeStyle = d < 0.7 ? '#a3e635' : '#64748b';
          ctx.lineWidth = Math.max(2.5, cell * 0.34);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y - Math.max(2, wave));
          ctx.stroke();
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.arc(x, y - Math.max(2, wave), Math.max(1.4, cell * 0.16), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const drawVoronoiGlassDemo = (tSec: number, w: number, h: number) => {
      ctx.fillStyle = '#090a10';
      ctx.fillRect(0, 0, w, h);
      const pts = [
        [0.18, 0.22, '#8b5cf6'], [0.46, 0.16, '#38bdf8'], [0.78, 0.25, '#ec4899'],
        [0.24, 0.56, '#f59e0b'], [0.54, 0.48, '#a855f7'], [0.82, 0.62, '#14b8a6'],
        [0.34, 0.84, '#6366f1'], [0.68, 0.82, '#fb7185'],
      ] as const;
      const anim = pts.map(([px, py, col], i) => ({
        x: (px + Math.sin(tSec * 0.9 + i * 1.4) * 0.04) * w,
        y: (py + Math.cos(tSec * 0.8 + i * 1.9) * 0.05) * h,
        col,
      }));
      const step = 3;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          let d1 = 1e9;
          let d2 = 1e9;
          let best = '#8b5cf6';
          for (const p of anim) {
            const d = (x - p.x) * (x - p.x) + (y - p.y) * (y - p.y);
            if (d < d1) {
              d2 = d1;
              d1 = d;
              best = p.col;
            } else if (d < d2) {
              d2 = d;
            }
          }
          ctx.fillStyle = Math.sqrt(d2) - Math.sqrt(d1) < 3.6 ? '#07080d' : best;
          ctx.fillRect(x, y, step + 0.5, step + 0.5);
        }
      }
    };

    const drawScratchBoardDemo = (tSec: number, w: number, h: number) => {
      ctx.fillStyle = isLight ? '#d8d3c9' : '#191714';
      ctx.fillRect(0, 0, w, h);
      const pw = Math.min(w * 0.72, h * 1.15);
      const ph = pw * 0.68;
      const px = (w - pw) * 0.5;
      const py = (h - ph) * 0.5;
      ctx.fillStyle = '#0e0e11';
      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 4);
      ctx.fill();
      ctx.stroke();

      const grad = ctx.createLinearGradient(px, py, px + pw, py + ph);
      grad.addColorStop(0, '#f43f5e');
      grad.addColorStop(0.35, '#facc15');
      grad.addColorStop(0.68, '#22d3ee');
      grad.addColorStop(1, '#a855f7');
      const prog = ((tSec * 0.35) % 1.2);
      const lines = 16;
      const show = Math.floor(Math.min(1, prog) * lines);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      for (let i = 0; i < show; i++) {
        const a = (i / lines) * Math.PI * 2;
        const r = ph * 0.34;
        const x1 = w * 0.5 + Math.cos(a) * r;
        const y1 = h * 0.5 + Math.sin(a) * r;
        const x2 = w * 0.5 + Math.cos(a + 1.4) * r * 0.68;
        const y2 = h * 0.5 + Math.sin(a + 1.4) * r * 0.68;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      const sa = (Math.min(1, prog) * Math.PI * 2);
      const sx = w * 0.5 + Math.cos(sa + 1.4) * ph * 0.23;
      const sy = h * 0.5 + Math.sin(sa + 1.4) * ph * 0.23;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(-0.6);
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(12, -3);
      ctx.lineTo(12, 3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(12, -3.5, 34, 7);
      ctx.restore();
    };

    const drawAt = (tSec: number) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (studyId === 'fourier') drawFourierDemo(tSec, logicalW, logicalH);
      else if (studyId === 'pixelcut') drawPixelCutDemo(tSec, logicalW, logicalH);
      else if (studyId === 'paintstroke') drawPaintStrokeDemo(tSec, logicalW, logicalH);
      else if (studyId === 'mural') drawMuralDemo(tSec, logicalW, logicalH);
      else if (studyId === 'stringart') drawStringArtDemo(tSec, logicalW, logicalH);
      else if (studyId === 'dicemosaic') drawDiceDemo(tSec, logicalW, logicalH);
      else if (studyId === 'rubikmosaic') drawRubikDemo(tSec, logicalW, logicalH);
      else if (studyId === 'dominomosaic') drawDominoDemo(tSec, logicalW, logicalH);
      else if (studyId === 'ascii') drawAsciiDemo(tSec, logicalW, logicalH);
      else if (studyId === 'fluid') drawFluidDemo(tSec, logicalW, logicalH);
      else if (studyId === 'pencilsketch') drawPencilSketchDemo(tSec, logicalW, logicalH);
      else if (studyId === 'jellycut') drawJellyCutDemo(tSec, logicalW, logicalH);
      else if (studyId === 'laseretch') drawLaserEtchDemo(tSec, logicalW, logicalH);
      else if (studyId === 'marbledrop') drawMarbleDropDemo(tSec, logicalW, logicalH);
      else if (studyId === 'brickmosaic') drawBrickMosaicDemo(tSec, logicalW, logicalH);
      else if (studyId === 'pinart') drawPinArtDemo(tSec, logicalW, logicalH);
      else if (studyId === 'voronoiglass') drawVoronoiGlassDemo(tSec, logicalW, logicalH);
      else if (studyId === 'scratchboard') drawScratchBoardDemo(tSec, logicalW, logicalH);
      else drawSoundFuncDemo(tSec, logicalW, logicalH);
      ctx.restore();
    };

    const render = (now: number) => {
      if (startMs === null) startMs = now;
      const tSec = reduceMotion ? 4.2 : Math.max(0, (now - startMs) / 1000);
      drawAt(tSec);
      if (!reduceMotion && isVisible) {
        rafId = requestAnimationFrame(render);
      } else {
        rafId = 0;
      }
    };

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          const vis = entries.some((e) => e.isIntersecting);
          isVisible = vis;
          if (vis && !reduceMotion && rafId === 0) {
            rafId = requestAnimationFrame(render);
          } else if (!vis && rafId !== 0) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
        },
        { threshold: 0.05 },
      );
      io.observe(canvas);
    }

    rafId = requestAnimationFrame(render);
    return () => {
      if (rafId !== 0) cancelAnimationFrame(rafId);
      io?.disconnect();
    };
  }, [isLight, studyId]);

  return (
    <canvas
      ref={canvasRef}
      width={680}
      height={380}
      className="hub-card-preview-canvas"
      aria-hidden="true"
    />
  );
};
