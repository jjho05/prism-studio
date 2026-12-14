import type { LoadedImageSource } from '../types/fourier';
import { buildParametricPiCanvas } from './imageLoader';

export interface FourierPresetItem {
  id: string;
  label: string;
  buildSource: () => LoadedImageSource;
}

function makeCanvasSource(name: string, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): LoadedImageSource {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('No se pudo crear el lienzo para el ejemplo.');
  }
  ctx.fillStyle = '#07090e';
  ctx.fillRect(0, 0, w, h);
  draw(ctx, w, h);
  return {
    canvas,
    name,
    width: w,
    height: h,
    originType: 'parametric',
  };
}

export const FOURIER_PRESETS: FourierPresetItem[] = [
  {
    id: 'pi',
    label: 'Curva π',
    buildSource: () => buildParametricPiCanvas(),
  },
  {
    id: 'cat',
    label: 'Gato',
    buildSource: () =>
      makeCanvasSource('gato_fourier.png', (ctx, w, h) => {
        const cx = w * 0.5;
        const cy = h * 0.54;
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.ellipse(cx, cy, 240, 200, 0, 0, Math.PI * 2);
        ctx.fill();

        // Ears
        ctx.beginPath();
        ctx.moveTo(cx - 210, cy - 80);
        ctx.lineTo(cx - 230, cy - 290);
        ctx.lineTo(cx - 50, cy - 170);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(cx + 210, cy - 80);
        ctx.lineTo(cx + 230, cy - 290);
        ctx.lineTo(cx + 50, cy - 170);
        ctx.closePath();
        ctx.fill();

        // Eyes
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.ellipse(cx - 88, cy - 22, 34, 42, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + 88, cy - 22, 34, 42, 0, 0, Math.PI * 2);
        ctx.fill();

        // Nose
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(cx - 26, cy + 44);
        ctx.lineTo(cx + 26, cy + 44);
        ctx.lineTo(cx, cy + 78);
        ctx.closePath();
        ctx.fill();
      }),
  },
  {
    id: 'star',
    label: 'Estrella',
    buildSource: () =>
      makeCanvasSource('estrella_fourier.png', (ctx, w, h) => {
        const cx = w * 0.5;
        const cy = h * 0.5;
        const outerR = 340;
        const innerR = 148;
        ctx.strokeStyle = '#38bdf8';
        ctx.fillStyle = '#f8fafc';
        ctx.lineWidth = 20;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? outerR : innerR;
          const ang = -Math.PI / 2 + (i * Math.PI) / 5;
          const x = cx + Math.cos(ang) * r;
          const y = cy + Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }),
  },
  {
    id: 'heart',
    label: 'Corazón',
    buildSource: () =>
      makeCanvasSource('corazon_fourier.png', (ctx, w, h) => {
        const cx = w * 0.5;
        const cy = h * 0.45;
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.moveTo(cx, cy + 250);
        ctx.bezierCurveTo(cx - 380, cy + 40, cx - 320, cy - 260, cx, cy - 110);
        ctx.bezierCurveTo(cx + 320, cy - 260, cx + 380, cy + 40, cx, cy + 250);
        ctx.closePath();
        ctx.fill();
      }),
  },
];
