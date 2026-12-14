import type { PresetItem } from '../types/paint';

function paintFox(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 560;
  c.height = 560;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 560, 560);
  grad.addColorStop(0, '#96c298');
  grad.addColorStop(1, '#4f7d5b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 560, 560);

  ctx.fillStyle = '#e86f2c';
  ctx.beginPath(); ctx.moveTo(120, 252); ctx.lineTo(148, 76); ctx.lineTo(246, 180); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(440, 252); ctx.lineTo(412, 76); ctx.lineTo(314, 180); ctx.closePath(); ctx.fill();

  ctx.fillStyle = '#2d1c15';
  ctx.beginPath(); ctx.moveTo(140, 218); ctx.lineTo(158, 108); ctx.lineTo(224, 178); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(420, 218); ctx.lineTo(402, 108); ctx.lineTo(336, 178); ctx.closePath(); ctx.fill();

  ctx.fillStyle = '#f27d35';
  ctx.beginPath(); ctx.ellipse(280, 304, 170, 142, 0, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#f7f1e8';
  ctx.beginPath(); ctx.moveTo(110, 300); ctx.quadraticCurveTo(202, 295, 280, 420); ctx.quadraticCurveTo(154, 432, 110, 300); ctx.fill();
  ctx.beginPath(); ctx.moveTo(450, 300); ctx.quadraticCurveTo(358, 295, 280, 420); ctx.quadraticCurveTo(406, 432, 450, 300); ctx.fill();

  ctx.fillStyle = '#1d1614';
  ctx.beginPath(); ctx.arc(210, 276, 22, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(350, 276, 22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(204, 268, 7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(344, 268, 7, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#1b1412';
  ctx.beginPath(); ctx.ellipse(280, 368, 28, 20, 0, 0, Math.PI * 2); ctx.fill();
  return c;
}

function paintTiger(): HTMLCanvasElement {
  // White tiger in studio (nod to the reference painting!)
  const c = document.createElement('canvas');
  c.width = 560;
  c.height = 560;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 560);
  grad.addColorStop(0, '#c8d6dc');
  grad.addColorStop(1, '#7c96a4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 560, 560);

  // Ears
  ctx.fillStyle = '#ebe8e1';
  ctx.beginPath(); ctx.arc(145, 160, 54, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(415, 160, 54, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#334155';
  ctx.beginPath(); ctx.arc(145, 160, 30, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(415, 160, 30, 0, Math.PI * 2); ctx.fill();

  // Head
  ctx.fillStyle = '#f3f1ec';
  ctx.beginPath(); ctx.ellipse(280, 295, 175, 155, 0, 0, Math.PI * 2); ctx.fill();

  // Blue-charcoal tiger stripes (nod to reference sketch!)
  ctx.fillStyle = '#1e3a5f';
  ctx.fillRect(268, 148, 24, 56);
  ctx.fillRect(216, 164, 20, 48);
  ctx.fillRect(324, 164, 20, 48);
  ctx.beginPath(); ctx.moveTo(116, 275); ctx.lineTo(188, 288); ctx.lineTo(178, 306); ctx.lineTo(112, 296); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(444, 275); ctx.lineTo(372, 288); ctx.lineTo(382, 306); ctx.lineTo(448, 296); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(126, 330); ctx.lineTo(192, 336); ctx.lineTo(186, 352); ctx.lineTo(124, 348); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(434, 330); ctx.lineTo(368, 336); ctx.lineTo(374, 352); ctx.lineTo(436, 348); ctx.closePath(); ctx.fill();

  // Eyes
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath(); ctx.ellipse(212, 266, 28, 22, 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(348, 266, 28, 22, -0.1, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath(); ctx.arc(212, 266, 11, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(348, 266, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(206, 260, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(342, 260, 4.5, 0, Math.PI * 2); ctx.fill();

  // Nose & Muzzle
  ctx.fillStyle = '#d98b96';
  ctx.beginPath(); ctx.moveTo(254, 326); ctx.lineTo(306, 326); ctx.lineTo(280, 354); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(280, 354); ctx.lineTo(280, 382); ctx.stroke();
  return c;
}

function paintSunflowers(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 560;
  c.height = 560;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 560, 560);
  grad.addColorStop(0, '#1e3a5f');
  grad.addColorStop(1, '#3b82f6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 560, 560);

  // Vase
  ctx.fillStyle = '#d97706';
  ctx.beginPath(); ctx.ellipse(280, 445, 92, 105, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b45309';
  ctx.fillRect(235, 325, 90, 45);

  const drawFlower = (cx: number, cy: number, r: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 16; i++) {
      ctx.rotate((Math.PI * 2) / 16);
      ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#eab308';
      ctx.beginPath(); ctx.ellipse(0, -r * 0.85, r * 0.22, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#451a03';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };

  drawFlower(280, 210, 74);
  drawFlower(175, 255, 58);
  drawFlower(385, 255, 58);
  return c;
}

function paintCat(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 560;
  c.height = 560;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 560);
  grad.addColorStop(0, '#99a8b8');
  grad.addColorStop(1, '#59687a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 560, 560);

  ctx.fillStyle = '#3c4048';
  ctx.beginPath(); ctx.moveTo(130, 240); ctx.lineTo(156, 90); ctx.lineTo(254, 180); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(430, 240); ctx.lineTo(404, 90); ctx.lineTo(306, 180); ctx.closePath(); ctx.fill();

  ctx.fillStyle = '#d99b9b';
  ctx.beginPath(); ctx.moveTo(152, 218); ctx.lineTo(168, 122); ctx.lineTo(232, 184); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(408, 218); ctx.lineTo(392, 122); ctx.lineTo(328, 184); ctx.closePath(); ctx.fill();

  ctx.fillStyle = '#474c56';
  ctx.beginPath(); ctx.ellipse(280, 312, 164, 144, 0, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#e8e4df';
  ctx.beginPath(); ctx.ellipse(280, 368, 78, 56, 0, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#8fd44e';
  ctx.beginPath(); ctx.ellipse(212, 284, 30, 26, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(348, 284, 30, 26, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#121316';
  ctx.beginPath(); ctx.ellipse(212, 284, 11, 22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(348, 284, 11, 22, 0, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#e07a8a';
  ctx.beginPath(); ctx.moveTo(260, 344); ctx.lineTo(300, 344); ctx.lineTo(280, 366); ctx.closePath(); ctx.fill();
  return c;
}

export const BUILTIN_PRESETS: PresetItem[] = [
  { id: 'tiger', label: 'Tigre Blanco', topText: 'CAN YOU GUESS\nTHE PAINTING?', renderToCanvas: paintTiger },
  { id: 'fox', label: 'Zorro Óleo', topText: 'CAN YOU GUESS\nTHE PAINTING?', renderToCanvas: paintFox },
  { id: 'sunflowers', label: 'Girasoles', topText: 'CAN YOU GUESS\nTHE PAINTING?', renderToCanvas: paintSunflowers },
  { id: 'cat', label: 'Gato Gris', topText: 'CAN YOU GUESS\nTHE ANIMAL?', renderToCanvas: paintCat },
];
