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

    // Reusable offscreen paint canvas so painting accumulates fast at 60fps
    const paintBuffer = document.createElement('canvas');
    paintBuffer.width = 240;
    paintBuffer.height = 240;
    const paintBufCtx = paintBuffer.getContext('2d');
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
      drawOutlinedText(ctx, 'CAN YOU GUESS WHAT THIS IS?', w * 0.5, 28, '700 18px Geist, Inter, sans-serif');
      drawOutlinedText(
        ctx,
        `${st.cuts} CUTS · ${st.cols * st.rows} PIXELS`,
        w * 0.5,
        h - 24,
        '700 15px Geist Mono, monospace',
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

      if (paintBufCtx) {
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
      drawOutlinedText(ctx, 'CAN YOU GUESS THE PAINTING?', w * 0.5, 24, '700 16px Geist, Inter, sans-serif');
      drawOutlinedText(
        ctx,
        pct >= 100 ? '100% · OBRA TERMINADA' : `${activeCount * 12} STROKES · ${pct}%`,
        w * 0.5,
        h - 22,
        '700 14px Geist Mono, monospace',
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
      ctx.font = '700 14px Geist, Inter, sans-serif';
      ctx.fillText('math functions you can hear', w * 0.5, 11);
      ctx.fillStyle = isLight ? '#52525b' : '#94a3b8';
      ctx.font = '600 10.5px Geist Mono, monospace';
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
      const topLabel = '¿RECONOCES ESTE MURAL?';
      ctx.strokeText(topLabel, w * 0.5, 22);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(topLabel, w * 0.5, 22);

      const botLabel = eased >= 0.99 ? 'MURAL COMPLETADO · 100%' : `ALINEACIÓN ${Math.round(eased * 100)}%`;
      ctx.strokeText(botLabel, w * 0.5, h - 18);
      ctx.fillStyle = eased >= 0.99 ? '#fde047' : '#e9d5ff';
      ctx.fillText(botLabel, w * 0.5, h - 18);
      ctx.restore();
    };

    const drawStringArtDemo = (tSec: number, w: number, h: number) => {
      ctx.fillStyle = isLight ? '#f4f1ea' : '#0f0f13';
      ctx.fillRect(0, 0, w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;
      const r = Math.min(w, h) * 0.41;
      // Brass nail ring
      ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.22)' : 'rgba(234,179,8,0.34)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      const nails = 64;
      const pts: Array<[number, number]> = [];
      for (let i = 0; i < nails; i++) {
        const a = (i / nails) * Math.PI * 2;
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }

      const maxLines = Math.floor((((tSec * 0.25) % 1.0) * 0.72 + 0.28) * 140);
      ctx.lineWidth = 0.85;
      ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.26)' : 'rgba(253,224,71,0.28)';
      let cur = 0;
      for (let i = 0; i < maxLines; i++) {
        // Cardioid-like portrait weaving feel
        const next = (cur + 23 + ((i * 7) % 11) - 5 + nails) % nails;
        ctx.beginPath();
        ctx.moveTo(pts[cur][0], pts[cur][1]);
        ctx.lineTo(pts[next][0], pts[next][1]);
        ctx.stroke();
        cur = next;
      }
      ctx.fillStyle = '#eab308';
      for (const [nx, ny] of pts) {
        ctx.beginPath();
        ctx.arc(nx, ny, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawDiceDemo = (tSec: number, w: number, h: number) => {
      ctx.fillStyle = isLight ? '#d8e3e1' : '#0b1817';
      ctx.fillRect(0, 0, w, h);
      const cols = 14;
      const rows = 8;
      const size = Math.min(w * 0.78 / cols, h * 0.76 / rows);
      const ox = (w - cols * size) * 0.5;
      const oy = (h - rows * size) * 0.5;
      const pipMap: Record<number, Array<[number, number]>> = {
        1: [[0.5, 0.5]],
        2: [[0.28, 0.28], [0.72, 0.72]],
        3: [[0.28, 0.28], [0.5, 0.5], [0.72, 0.72]],
        4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
        5: [[0.28, 0.28], [0.72, 0.28], [0.5, 0.5], [0.28, 0.72], [0.72, 0.72]],
        6: [[0.28, 0.24], [0.72, 0.24], [0.28, 0.5], [0.72, 0.5], [0.28, 0.76], [0.72, 0.76]],
      };
      const prog = ((tSec * 0.22) % 1.0);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const dx = (c / (cols - 1) - 0.5) * 2;
          const dy = (r / (rows - 1) - 0.5) * 2;
          const dist = Math.hypot(dx, dy * 1.15);
          const settle = Math.max(0, Math.min(1, (prog * 1.5 - dist * 0.35)));
          const pip = Math.max(1, Math.min(6, Math.round(dist * 4.5 + 1)));
          const x = ox + c * size;
          const y = oy + r * size;
          const flip = settle < 1 ? Math.abs(Math.cos((1 - settle) * Math.PI * 1.5)) : 1;
          ctx.save();
          ctx.translate(x + size * 0.5, y + size * 0.5);
          ctx.scale(Math.max(0.2, flip), 1);
          ctx.fillStyle = '#f8f6ef';
          ctx.beginPath();
          ctx.roundRect(-size * 0.44, -size * 0.44, size * 0.88, size * 0.88, 5);
          ctx.fill();
          ctx.strokeStyle = 'rgba(20,184,166,0.35)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = '#111827';
          for (const [px, py] of pipMap[pip]) {
            ctx.beginPath();
            ctx.arc((px - 0.5) * size * 0.82, (py - 0.5) * size * 0.82, size * 0.085, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }
    };

    const drawRubikDemo = (tSec: number, w: number, h: number) => {
      ctx.fillStyle = isLight ? '#f2ebf0' : '#120a10';
      ctx.fillRect(0, 0, w, h);
      const pal = ['#ffffff', '#ffd500', '#b71234', '#ff5800', '#0046ad', '#009b48'];
      const cols = 15;
      const rows = 9;
      const size = Math.min(w * 0.82 / cols, h * 0.78 / rows);
      const ox = (w - cols * size) * 0.5;
      const oy = (h - rows * size) * 0.5;
      const prog = (tSec * 0.24) % 1.0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = ox + c * size;
          const cy = oy + r * size;
          const targetIdx = Math.abs(Math.floor(Math.hypot(c - 7, r - 4) * 1.1)) % 6;
          const randIdx = (r * 7 + c * 13) % 6;
          const wave = c / cols * 0.6 + r / rows * 0.4;
          const locked = prog > wave * 0.8;
          ctx.fillStyle = '#09090d';
          ctx.fillRect(cx + 1, cy + 1, size - 2, size - 2);
          ctx.fillStyle = pal[locked ? targetIdx : randIdx];
          ctx.beginPath();
          ctx.roundRect(cx + 3.5, cy + 3.5, size - 7, size - 7, 3.5);
          ctx.fill();
        }
      }
    };

    const drawDominoDemo = (tSec: number, w: number, h: number) => {
      ctx.fillStyle = isLight ? '#e4e6f0' : '#0c0e1c';
      ctx.fillRect(0, 0, w, h);
      const rows = 14;
      const prog = (tSec * 0.26) % 1.0;
      for (let i = 0; i < rows; i++) {
        const u = i / (rows - 1);
        const x = w * 0.1 + u * w * 0.8;
        const baseY = h * 0.74;
        const fall = Math.max(0, Math.min(1, (prog * 1.35 - u) * 3.5));
        const ang = fall * 1.18;
        ctx.save();
        ctx.translate(x, baseY);
        ctx.rotate(ang);
        ctx.fillStyle = fall > 0.45 ? (i % 3 === 0 ? '#818cf8' : i % 2 === 0 ? '#f8fafc' : '#6366f1') : '#e2e8f0';
        ctx.beginPath();
        ctx.roundRect(-9, -110, 18, 110, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(15,23,42,0.45)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(99,102,241,0.18)';
      ctx.fillRect(w * 0.06, h * 0.74, w * 0.88, 6);
    };

    const drawAsciiDemo = (tSec: number, w: number, h: number) => {
      ctx.fillStyle = '#040b06';
      ctx.fillRect(0, 0, w, h);
      const glyphs = ' .:-=+*#%@01アイウエオカキ';
      ctx.font = '700 13px Geist Mono, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const cols = 42;
      const rows = 20;
      const prog = ((tSec * 0.25) % 1.15);
      for (let r = 0; r < rows; r++) {
        const y = (r + 0.5) * (h / rows);
        for (let c = 0; c < cols; c++) {
          const x = (c + 0.5) * (w / cols);
          const nx = (c / (cols - 1) - 0.5) * 2;
          const ny = (r / (rows - 1) - 0.5) * 2;
          const lum = Math.max(0, 1 - Math.hypot(nx * 1.1, ny * 0.95));
          const waveLock = r / rows;
          const locked = prog > waveLock;
          const gi = locked
            ? Math.min(glyphs.length - 1, Math.floor(lum * 10))
            : Math.floor((tSec * 9 + c * 3 + r * 5) % glyphs.length);
          const ch = glyphs[gi];
          if (ch === ' ') continue;
          ctx.fillStyle = locked
            ? `rgba(34,197,94,${(0.25 + lum * 0.75).toFixed(2)})`
            : `rgba(74,222,128,${(0.18 + (((c * 13 + r * 7 + Math.floor(tSec * 8)) % 10) / 20)).toFixed(2)})`;
          ctx.fillText(ch, x, y);
        }
      }
      // Subtle scanlines
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1.5);
    };

    const drawFluidDemo = (tSec: number, w: number, h: number) => {
      ctx.fillStyle = '#05080f';
      ctx.fillRect(0, 0, w, h);
      const blobs = [
        { col: 'rgba(6,182,212,0.52)', ox: 0.34, oy: 0.45, ph: 0 },
        { col: 'rgba(168,85,247,0.46)', ox: 0.64, oy: 0.52, ph: 1.8 },
        { col: 'rgba(249,115,22,0.40)', ox: 0.5, oy: 0.36, ph: 3.1 },
        { col: 'rgba(16,185,129,0.42)', ox: 0.45, oy: 0.64, ph: 4.5 },
      ];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const b of blobs) {
        const bx = w * (b.ox + Math.sin(tSec * 0.75 + b.ph) * 0.14);
        const by = h * (b.oy + Math.cos(tSec * 0.6 + b.ph * 1.2) * 0.16);
        const rad = 120 + Math.sin(tSec * 0.9 + b.ph) * 28;
        const g = ctx.createRadialGradient(bx, by, 10, bx, by, rad);
        g.addColorStop(0, b.col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      // Subtle emerging ring silhouette
      const reveal = (Math.sin(tSec * 0.8) * 0.5 + 0.5) * 0.65;
      ctx.strokeStyle = `rgba(224,242,254,${reveal.toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, 72, 0, Math.PI * 2);
      ctx.stroke();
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
