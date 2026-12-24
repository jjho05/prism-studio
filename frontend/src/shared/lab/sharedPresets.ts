import type { LabPresetItem } from './types';

function makeCanvas(w = 512, h = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export const SHARED_LAB_PRESETS: ReadonlyArray<LabPresetItem> = [
  {
    id: 'cat',
    label: 'Gato',
    buildCanvas: () => {
      const [c, ctx] = makeCanvas(512, 512);
      ctx.fillStyle = '#f4f1ea';
      ctx.fillRect(0, 0, 512, 512);
      // Soft radial vignette
      const grad = ctx.createRadialGradient(256, 256, 60, 256, 256, 290);
      grad.addColorStop(0, '#fffdf9');
      grad.addColorStop(1, '#e6dfd3');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 512);
      // Ears
      ctx.fillStyle = '#2d3138';
      ctx.beginPath();
      ctx.moveTo(118, 224);
      ctx.lineTo(106, 74);
      ctx.lineTo(222, 152);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(394, 224);
      ctx.lineTo(406, 74);
      ctx.lineTo(290, 152);
      ctx.closePath();
      ctx.fill();
      // Inner ears
      ctx.fillStyle = '#e7a4b5';
      ctx.beginPath();
      ctx.moveTo(136, 198);
      ctx.lineTo(128, 108);
      ctx.lineTo(198, 158);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(376, 198);
      ctx.lineTo(384, 108);
      ctx.lineTo(314, 158);
      ctx.closePath();
      ctx.fill();
      // Head
      ctx.fillStyle = '#1f2329';
      ctx.beginPath();
      ctx.ellipse(256, 282, 156, 134, 0, 0, Math.PI * 2);
      ctx.fill();
      // Cheek highlight
      ctx.fillStyle = '#3f454f';
      ctx.beginPath();
      ctx.ellipse(256, 336, 98, 66, 0, 0, Math.PI * 2);
      ctx.fill();
      // Eyes
      ctx.fillStyle = '#a3e635';
      ctx.beginPath();
      ctx.ellipse(196, 260, 34, 28, -0.1, 0, Math.PI * 2);
      ctx.ellipse(316, 260, 34, 28, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090b10';
      ctx.beginPath();
      ctx.ellipse(196, 260, 12, 23, 0, 0, Math.PI * 2);
      ctx.ellipse(316, 260, 12, 23, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(204, 249, 6.5, 0, Math.PI * 2);
      ctx.arc(324, 249, 6.5, 0, Math.PI * 2);
      ctx.fill();
      // Nose
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.moveTo(234, 304);
      ctx.lineTo(278, 304);
      ctx.lineTo(256, 326);
      ctx.closePath();
      ctx.fill();
      // Whiskers
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(256 + s * 64, 316);
        ctx.lineTo(256 + s * 168, 300);
        ctx.moveTo(256 + s * 66, 330);
        ctx.lineTo(256 + s * 172, 334);
        ctx.moveTo(256 + s * 62, 344);
        ctx.lineTo(256 + s * 160, 366);
        ctx.stroke();
      }
      return c;
    },
  },
  {
    id: 'sunset',
    label: 'Montaña',
    buildCanvas: () => {
      const [c, ctx] = makeCanvas(512, 512);
      const sky = ctx.createLinearGradient(0, 0, 0, 320);
      sky.addColorStop(0, '#0f172a');
      sky.addColorStop(0.5, '#c2410c');
      sky.addColorStop(1, '#fbbf24');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 512, 512);
      // Sun
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(256, 200, 74, 0, Math.PI * 2);
      ctx.fill();
      // Peaks
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(0, 360);
      ctx.lineTo(138, 174);
      ctx.lineTo(256, 300);
      ctx.lineTo(366, 154);
      ctx.lineTo(512, 340);
      ctx.lineTo(512, 512);
      ctx.lineTo(0, 512);
      ctx.closePath();
      ctx.fill();
      // Snow cap
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(366, 154);
      ctx.lineTo(324, 212);
      ctx.lineTo(352, 204);
      ctx.lineTo(368, 226);
      ctx.lineTo(396, 198);
      ctx.closePath();
      ctx.fill();
      // Lake
      ctx.fillStyle = '#0f766e';
      ctx.fillRect(0, 356, 512, 156);
      ctx.fillStyle = '#fbbf24';
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(210 - i * 14, 376 + i * 20, 92 + i * 28, 7);
      }
      return c;
    },
  },
  {
    id: 'luchador',
    label: 'Máscara',
    buildCanvas: () => {
      const [c, ctx] = makeCanvas(512, 512);
      ctx.fillStyle = '#16213e';
      ctx.fillRect(0, 0, 512, 512);
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.ellipse(256, 266, 154, 198, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 18;
      ctx.stroke();
      // Forehead crest
      ctx.fillStyle = '#06b6d4';
      ctx.beginPath();
      ctx.arc(256, 174, 88, Math.PI * 1.12, Math.PI * 1.88);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(240, 74, 32, 194);
      // Eyes
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(186, 240, 48, 36, -0.18, 0, Math.PI * 2);
      ctx.ellipse(326, 240, 48, 36, 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(188, 240, 20, 0, Math.PI * 2);
      ctx.arc(324, 240, 20, 0, Math.PI * 2);
      ctx.fill();
      // Mouth
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(256, 364, 72, 46, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(256, 366, 52, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      return c;
    },
  },
  {
    id: 'prism',
    label: 'Prisma',
    buildCanvas: () => {
      const [c, ctx] = makeCanvas(512, 512);
      ctx.fillStyle = '#09090d';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(40, 286);
      ctx.lineTo(188, 232);
      ctx.stroke();
      const colors = ['#4db2ff', '#ff3b47', '#f97316', '#eab308', '#10b981', '#a855f7'];
      colors.forEach((col, i) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(310, 200 + i * 24);
        ctx.lineTo(486, 118 + i * 54);
        ctx.stroke();
      });
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(256, 92);
      ctx.lineTo(390, 384);
      ctx.lineTo(122, 384);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return c;
    },
  },
];
