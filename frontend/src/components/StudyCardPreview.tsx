import React, { useEffect, useRef } from 'react';
import type { StudyId } from '../config/brand';

interface StudyCardPreviewProps {
  studyId: StudyId;
  isLight: boolean;
}

export const StudyCardPreview: React.FC<StudyCardPreviewProps> = ({ studyId, isLight }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const startMs = performance.now();

    const drawFourierDemo = (tSec: number, w: number, h: number) => {
      ctx.fillStyle = isLight ? '#edf2f9' : '#090d16';
      ctx.fillRect(0, 0, w, h);

      // Subtle grid
      ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(148, 163, 184, 0.07)';
      ctx.lineWidth = 1;
      for (let gx = 20; gx < w; gx += 28) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 20; gy < h; gy += 28) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      const cx = w * 0.5;
      const cy = h * 0.52;
      const prog = (tSec * 0.22) % 1;
      const freqs = [
        { k: 1, r: 44, ph: 0 },
        { k: -2, r: 19, ph: 0.4 },
        { k: 4, r: 10, ph: -0.6 },
        { k: -6, r: 5.5, ph: 1.1 },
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

      // Traced contour up to prog
      const steps = 160;
      const maxStep = Math.max(2, Math.floor(prog * steps));
      ctx.strokeStyle = isLight ? '#0c75db' : '#4db2ff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i <= maxStep; i++) {
        const pt = evalPt((i / steps) * Math.PI * 2);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();

      // Epicycles & radial arms at current theta
      const curTheta = prog * Math.PI * 2;
      let ax = cx;
      let ay = cy;
      for (let i = 0; i < freqs.length; i++) {
        const f = freqs[i];
        const nx = ax + f.r * Math.cos(f.k * curTheta + f.ph);
        const ny = ay + f.r * Math.sin(f.k * curTheta + f.ph);

        ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.2)' : 'rgba(248, 250, 252, 0.24)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ax, ay, f.r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.5)' : 'rgba(248, 250, 252, 0.65)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        ax = nx;
        ay = ny;
      }

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(ax, ay, 4, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawPixelCutDemo = (tSec: number, w: number, h: number) => {
      ctx.fillStyle = isLight ? '#e8eef0' : '#10151c';
      ctx.fillRect(0, 0, w, h);

      // Perspective wooden slab base
      const size = Math.min(w, h) * 0.64;
      const bx = (w - size) * 0.5;
      const by = (h - size) * 0.48;

      ctx.fillStyle = isLight ? '#d8b78e' : '#855836';
      ctx.fillRect(bx - 18, by + size * 0.55, size + 36, size * 0.58);

      // Progressive pixel doubling levels: 2 -> 4 -> 8 -> 16
      const cycle = (tSec * 0.45) % 4;
      const level = Math.floor(cycle);
      const gridN = [2, 4, 8, 16][level];
      const cell = size / gridN;

      for (let gy = 0; gy < gridN; gy++) {
        for (let gx = 0; gx < gridN; gx++) {
          const nx = (gx + 0.5) / gridN - 0.5;
          const ny = (gy + 0.5) / gridN - 0.5;
          const dist = Math.hypot(nx, ny);
          let col = '#64748b';
          if (dist < 0.34) {
            col = '#fb923c';
            if (Math.abs(nx + 0.12) < 0.06 && Math.abs(ny + 0.07) < 0.06) col = '#0f172a';
            else if (Math.abs(nx - 0.12) < 0.06 && Math.abs(ny + 0.07) < 0.06) col = '#0f172a';
            else if (ny > 0.05 && Math.abs(nx) < 0.14) col = '#fef3c7';
          } else {
            col = '#38bdf8';
          }
          ctx.fillStyle = col;
          ctx.fillRect(bx + gx * cell, by + gy * cell, Math.ceil(cell), Math.ceil(cell));
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
          ctx.lineWidth = Math.max(0.5, 1.4 - level * 0.25);
          ctx.strokeRect(bx + gx * cell, by + gy * cell, cell, cell);
        }
      }

      // Animated knife blade slicing across
      const frac = cycle - level;
      const sliceX = bx + ((frac * 1.15) % 1) * size;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sliceX, by - 14);
      ctx.lineTo(sliceX - 10, by + size + 12);
      ctx.stroke();

      ctx.fillStyle = isLight ? 'rgba(15,23,42,0.75)' : 'rgba(248,250,252,0.85)';
      ctx.font = '700 11px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${gridN * gridN} PIXELS`, w * 0.5, h - 14);
    };

    const drawPaintStrokeDemo = (tSec: number, w: number, h: number) => {
      ctx.fillStyle = isLight ? '#ece7df' : '#1b201e';
      ctx.fillRect(0, 0, w, h);

      // Easel wooden frame silhouette
      ctx.fillStyle = '#9c6b3d';
      ctx.fillRect(w * 0.47, 8, w * 0.06, h - 16);
      const cw = w * 0.62;
      const ch = h * 0.72;
      const cx = (w - cw) * 0.5;
      const cy = h * 0.12;

      ctx.fillStyle = '#f6f3ec';
      ctx.fillRect(cx, cy, cw, ch);
      ctx.fillStyle = '#b78352';
      ctx.fillRect(cx - 12, cy + ch, cw + 24, 9);

      // Progressive brushstrokes revealed 0 -> 100%
      const strokes = [
        { x0: 0.1, y0: 0.25, x1: 0.9, y1: 0.22, w: 28, c: '#38bdf8' },
        { x0: 0.15, y0: 0.52, x1: 0.88, y1: 0.48, w: 26, c: '#f59e0b' },
        { x0: 0.12, y0: 0.78, x1: 0.9, y1: 0.8, w: 26, c: '#0f766e' },
        { x0: 0.32, y0: 0.34, x1: 0.56, y1: 0.3, w: 18, c: '#fef08a' },
        { x0: 0.22, y0: 0.68, x1: 0.52, y1: 0.62, w: 12, c: '#1e293b' },
        { x0: 0.48, y0: 0.61, x1: 0.8, y1: 0.68, w: 12, c: '#334155' },
        { x0: 0.38, y0: 0.3, x1: 0.46, y1: 0.33, w: 7, c: '#ffffff' },
        { x0: 0.25, y0: 0.82, x1: 0.72, y1: 0.83, w: 6, c: '#fbbf24' },
      ];
      const prog = ((tSec * 0.32) % 1.15) / 1.0;
      const visCount = Math.min(strokes.length, Math.ceil(prog * strokes.length));

      ctx.save();
      ctx.beginPath();
      ctx.rect(cx, cy, cw, ch);
      ctx.clip();
      ctx.lineCap = 'round';
      for (let i = 0; i < visCount; i++) {
        const s = strokes[i];
        ctx.strokeStyle = s.c;
        ctx.lineWidth = s.w;
        ctx.beginPath();
        ctx.moveTo(cx + s.x0 * cw, cy + s.y0 * ch);
        ctx.quadraticCurveTo(
          cx + (s.x0 + s.x1) * 0.5 * cw,
          cy + ((s.y0 + s.y1) * 0.5 - 0.05) * ch,
          cx + s.x1 * cw,
          cy + s.y1 * ch,
        );
        ctx.stroke();
      }
      ctx.restore();

      const pct = Math.min(100, Math.round(prog * 100));
      ctx.fillStyle = isLight ? 'rgba(15,23,42,0.75)' : 'rgba(248,250,252,0.85)';
      ctx.font = '700 11px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${pct}% PAINTED`, w * 0.5, h - 10);
    };

    const render = (now: number) => {
      const tSec = (now - startMs) / 1000;
      const w = canvas.width;
      const h = canvas.height;
      if (studyId === 'fourier') drawFourierDemo(tSec, w, h);
      else if (studyId === 'pixelcut') drawPixelCutDemo(tSec, w, h);
      else drawPaintStrokeDemo(tSec, w, h);
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isLight, studyId]);

  return (
    <canvas
      ref={canvasRef}
      width={340}
      height={190}
      className="hub-card-preview-canvas"
      aria-hidden="true"
    />
  );
};
