import type { PresetItem } from '../types/pixelcut';

function createSvgCanvas(svgMarkup: string, size = 512): Promise<HTMLCanvasElement> {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      resolve(canvas);
      return;
    }
    const img = new Image();
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      ctx.drawImage(img, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.src = url;
  });
}

// Synchronous rich vector-style canvas painters for instant zero-async startup
function paintFox(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#88b88a');
  grad.addColorStop(1, '#4c7a57');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Ears
  ctx.fillStyle = '#e86f2c';
  ctx.beginPath(); ctx.moveTo(110, 230); ctx.lineTo(135, 70); ctx.lineTo(225, 165); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(402, 230); ctx.lineTo(377, 70); ctx.lineTo(287, 165); ctx.closePath(); ctx.fill();

  ctx.fillStyle = '#2d1c15';
  ctx.beginPath(); ctx.moveTo(128, 200); ctx.lineTo(145, 98); ctx.lineTo(205, 162); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(384, 200); ctx.lineTo(367, 98); ctx.lineTo(307, 162); ctx.closePath(); ctx.fill();

  // Head
  ctx.fillStyle = '#f27d35';
  ctx.beginPath();
  ctx.ellipse(256, 278, 155, 130, 0, 0, Math.PI * 2);
  ctx.fill();

  // White cheeks
  ctx.fillStyle = '#f7f1e8';
  ctx.beginPath();
  ctx.moveTo(101, 275);
  ctx.quadraticCurveTo(185, 270, 256, 385);
  ctx.quadraticCurveTo(140, 395, 101, 275);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(411, 275);
  ctx.quadraticCurveTo(327, 270, 256, 385);
  ctx.quadraticCurveTo(372, 395, 411, 275);
  ctx.fill();

  // Eyes
  ctx.fillStyle = '#1d1614';
  ctx.beginPath(); ctx.arc(192, 252, 20, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(320, 252, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(186, 245, 6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(314, 245, 6, 0, Math.PI * 2); ctx.fill();

  // Nose
  ctx.fillStyle = '#1b1412';
  ctx.beginPath(); ctx.ellipse(256, 336, 26, 18, 0, 0, Math.PI * 2); ctx.fill();
  return c;
}

function paintCat(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#99a8b8');
  grad.addColorStop(1, '#59687a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Ears
  ctx.fillStyle = '#3c4048';
  ctx.beginPath(); ctx.moveTo(118, 220); ctx.lineTo(142, 82); ctx.lineTo(232, 164); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(394, 220); ctx.lineTo(370, 82); ctx.lineTo(280, 164); ctx.closePath(); ctx.fill();

  ctx.fillStyle = '#d99b9b';
  ctx.beginPath(); ctx.moveTo(138, 200); ctx.lineTo(154, 112); ctx.lineTo(212, 168); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(374, 200); ctx.lineTo(358, 112); ctx.lineTo(300, 168); ctx.closePath(); ctx.fill();

  // Head
  ctx.fillStyle = '#474c56';
  ctx.beginPath(); ctx.ellipse(256, 286, 150, 132, 0, 0, Math.PI * 2); ctx.fill();

  // Muzzle
  ctx.fillStyle = '#e8e4df';
  ctx.beginPath(); ctx.ellipse(256, 338, 72, 52, 0, 0, Math.PI * 2); ctx.fill();

  // Stripes
  ctx.fillStyle = '#2b2e35';
  ctx.fillRect(244, 160, 24, 52);
  ctx.fillRect(204, 174, 18, 38);
  ctx.fillRect(290, 174, 18, 38);

  // Eyes (bright amber/green)
  ctx.fillStyle = '#8fd44e';
  ctx.beginPath(); ctx.ellipse(194, 260, 28, 24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(318, 260, 28, 24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#121316';
  ctx.beginPath(); ctx.ellipse(194, 260, 10, 20, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(318, 260, 10, 20, 0, 0, Math.PI * 2); ctx.fill();

  // Nose
  ctx.fillStyle = '#e07a8a';
  ctx.beginPath(); ctx.moveTo(238, 314); ctx.lineTo(274, 314); ctx.lineTo(256, 334); ctx.closePath(); ctx.fill();
  return c;
}

function paintPanda(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#a6d49f');
  grad.addColorStop(1, '#588c5e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Ears
  ctx.fillStyle = '#1c1d21';
  ctx.beginPath(); ctx.arc(136, 148, 52, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(376, 148, 52, 0, Math.PI * 2); ctx.fill();

  // Head
  ctx.fillStyle = '#f8f7f4';
  ctx.beginPath(); ctx.ellipse(256, 276, 162, 142, 0, 0, Math.PI * 2); ctx.fill();

  // Eye patches
  ctx.fillStyle = '#1c1d21';
  ctx.beginPath(); ctx.ellipse(186, 256, 42, 52, -0.35, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(326, 256, 42, 52, 0.35, 0, Math.PI * 2); ctx.fill();

  // Eyes
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(192, 250, 14, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(320, 250, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#111111';
  ctx.beginPath(); ctx.arc(194, 250, 7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(318, 250, 7, 0, Math.PI * 2); ctx.fill();

  // Nose
  ctx.fillStyle = '#1c1d21';
  ctx.beginPath(); ctx.ellipse(256, 326, 28, 18, 0, 0, Math.PI * 2); ctx.fill();
  return c;
}

function paintWolf(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#3a4b5c');
  grad.addColorStop(1, '#1d2630');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Ears
  ctx.fillStyle = '#757d87';
  ctx.beginPath(); ctx.moveTo(124, 224); ctx.lineTo(148, 72); ctx.lineTo(228, 168); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(388, 224); ctx.lineTo(364, 72); ctx.lineTo(284, 168); ctx.closePath(); ctx.fill();

  // Head
  ctx.fillStyle = '#8c949e';
  ctx.beginPath(); ctx.ellipse(256, 282, 152, 134, 0, 0, Math.PI * 2); ctx.fill();

  // Snout / cheeks
  ctx.fillStyle = '#dce0e6';
  ctx.beginPath(); ctx.ellipse(256, 336, 98, 72, 0, 0, Math.PI * 2); ctx.fill();

  // Forehead dark fur
  ctx.fillStyle = '#535a63';
  ctx.beginPath(); ctx.moveTo(175, 195); ctx.lineTo(256, 150); ctx.lineTo(337, 195); ctx.lineTo(256, 268); ctx.closePath(); ctx.fill();

  // Eyes (icy blue)
  ctx.fillStyle = '#6ec8ff';
  ctx.beginPath(); ctx.ellipse(192, 256, 24, 18, 0.15, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(320, 256, 24, 18, -0.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#111418';
  ctx.beginPath(); ctx.arc(192, 256, 9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(320, 256, 9, 0, Math.PI * 2); ctx.fill();

  // Nose
  ctx.fillStyle = '#1c1f24';
  ctx.beginPath(); ctx.ellipse(256, 344, 26, 18, 0, 0, Math.PI * 2); ctx.fill();
  return c;
}

export const BUILTIN_PRESETS: PresetItem[] = [
  { id: 'cat', label: 'Gato Gris', topText: 'CAN YOU GUESS\nTHE ANIMAL?', renderToCanvas: paintCat },
  { id: 'fox', label: 'Zorro Naranja', topText: 'CAN YOU GUESS\nTHE ANIMAL?', renderToCanvas: paintFox },
  { id: 'panda', label: 'Oso Panda', topText: 'CAN YOU GUESS\nTHE ANIMAL?', renderToCanvas: paintPanda },
  { id: 'wolf', label: 'Lobo Ártico', topText: 'CAN YOU GUESS\nTHE ANIMAL?', renderToCanvas: paintWolf },
];

export { createSvgCanvas };
