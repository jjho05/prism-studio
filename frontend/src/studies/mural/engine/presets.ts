import type { PresetItem } from '../types/mural';

function makeCanvas(size = 768): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function createLuchadorCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(768);
  const cx = 384;

  // Transparent background so user sees hillside halo + houses around mask!
  ctx.clearRect(0, 0, 768, 768);

  // Outer mask silhouette
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, 62);
  ctx.bezierCurveTo(560, 62, 624, 195, 616, 358);
  ctx.bezierCurveTo(608, 520, 522, 668, cx, 712);
  ctx.bezierCurveTo(246, 668, 160, 520, 152, 358);
  ctx.bezierCurveTo(144, 195, 208, 62, cx, 62);
  ctx.closePath();
  const baseGrad = ctx.createLinearGradient(0, 62, 0, 712);
  baseGrad.addColorStop(0, '#e11d48');
  baseGrad.addColorStop(0.55, '#be123c');
  baseGrad.addColorStop(1, '#881337');
  ctx.fillStyle = baseGrad;
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#fbbf24';
  ctx.stroke();

  // Clip inside mask for crisp stripes & trims
  ctx.clip();

  // Center gold stripe
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(cx - 28, 55);
  ctx.lineTo(cx + 28, 55);
  ctx.lineTo(cx + 16, 420);
  ctx.lineTo(cx - 16, 420);
  ctx.closePath();
  ctx.fill();

  // Turquoise temple flames / wings
  const drawWing = (sign: number) => {
    ctx.save();
    ctx.translate(cx, 0);
    ctx.scale(sign, 1);

    ctx.fillStyle = '#06b6d4';
    ctx.beginPath();
    ctx.moveTo(32, 165);
    ctx.quadraticCurveTo(155, 110, 215, 225);
    ctx.lineTo(188, 285);
    ctx.quadraticCurveTo(130, 220, 42, 240);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 8;
    ctx.stroke();

    // Eye surround patch
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(36, 305);
    ctx.quadraticCurveTo(125, 250, 200, 315);
    ctx.quadraticCurveTo(165, 395, 72, 392);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 10;
    ctx.stroke();

    // Eye hole
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(115, 336, 44, 24, -0.14, 0, Math.PI * 2);
    ctx.fill();

    // Eye glint
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.ellipse(104, 330, 12, 6, -0.14, 0, Math.PI * 2);
    ctx.fill();

    // Cheek lightning chevron
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(95, 420);
    ctx.lineTo(222, 398);
    ctx.lineTo(205, 456);
    ctx.lineTo(118, 466);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  };
  drawWing(1);
  drawWing(-1);

  // Forehead emblem (Aztec diamond)
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.moveTo(cx, 128);
  ctx.lineTo(cx + 68, 198);
  ctx.lineTo(cx, 268);
  ctx.lineTo(cx - 68, 198);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(cx, 198, 22, 0, Math.PI * 2);
  ctx.fill();

  // Nose bridge diamond
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.moveTo(cx, 355);
  ctx.lineTo(cx + 38, 428);
  ctx.lineTo(cx, 446);
  ctx.lineTo(cx - 38, 428);
  ctx.closePath();
  ctx.fill();

  // Mouth surround + grin
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.ellipse(cx, 540, 118, 66, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 11;
  ctx.stroke();

  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.ellipse(cx, 542, 80, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  // Teeth band
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.roundRect(cx - 62, 520, 124, 18, 6);
  ctx.fill();
  ctx.restore();

  return canvas;
}

function createCatrinaCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(768);
  const cx = 384;
  ctx.clearRect(0, 0, 768, 768);

  // Marigold halo flowers around top
  const flowerCount = 9;
  for (let i = 0; i < flowerCount; i++) {
    const a = Math.PI + ((i + 0.5) / flowerCount) * Math.PI;
    const fx = cx + Math.cos(a) * 238;
    const fy = 262 + Math.sin(a) * 195;
    const col = i % 2 === 0 ? '#f97316' : '#facc15';
    ctx.fillStyle = col;
    for (let p = 0; p < 8; p++) {
      const pa = (p / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(fx + Math.cos(pa) * 22, fy + Math.sin(pa) * 22, 18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#be123c';
    ctx.beginPath();
    ctx.arc(fx, fy, 15, 0, Math.PI * 2);
    ctx.fill();
  }

  // Skull cranium
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#1e1b4b';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx, 315, 210, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Jaw
  ctx.beginPath();
  ctx.roundRect(cx - 122, 430, 244, 215, 58);
  ctx.fill();
  ctx.stroke();

  // Seamless join
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(cx - 114, 390, 228, 120);

  // Cobalt scalloped eye sockets
  for (const sign of [-1, 1]) {
    const ex = cx + sign * 86;
    const ey = 328;
    ctx.fillStyle = '#7c3aed';
    for (let p = 0; p < 12; p++) {
      const pa = (p / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(ex + Math.cos(pa) * 56, ey + Math.sin(pa) * 56, 17, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(ex, ey, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(ex, ey, 14, 0, Math.PI * 2);
    ctx.fill();
    // Cheek swirl
    ctx.strokeStyle = '#ec4899';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx + sign * 116, 448, 32, 0.3, Math.PI * 1.65);
    ctx.stroke();
  }

  // Forehead flower
  ctx.fillStyle = '#ec4899';
  for (let p = 0; p < 8; p++) {
    const pa = (p / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(pa) * 32, 186 + Math.sin(pa) * 32, 20, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(cx, 186, 19, 0, Math.PI * 2);
  ctx.fill();

  // Inverted heart nose
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(cx, 378);
  ctx.bezierCurveTo(cx + 36, 424, cx + 38, 464, cx, 452);
  ctx.bezierCurveTo(cx - 38, 464, cx - 36, 424, cx, 378);
  ctx.fill();

  // Painted smile & cross stitches
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 86, 540);
  ctx.quadraticCurveTo(cx, 566, cx + 86, 540);
  ctx.stroke();
  for (let x = -60; x <= 60; x += 24) {
    ctx.beginPath();
    ctx.moveTo(cx + x, 514);
    ctx.lineTo(cx + x, 578);
    ctx.stroke();
  }

  return canvas;
}

function createCosmicCatCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(768);
  const cx = 384;
  ctx.clearRect(0, 0, 768, 768);

  // Ears
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(175, 290);
  ctx.lineTo(132, 82);
  ctx.lineTo(318, 178);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(593, 290);
  ctx.lineTo(636, 82);
  ctx.lineTo(450, 178);
  ctx.closePath();
  ctx.fill();

  // Inner ears
  ctx.fillStyle = '#f472b6';
  ctx.beginPath();
  ctx.moveTo(195, 265);
  ctx.lineTo(166, 128);
  ctx.lineTo(290, 198);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(573, 265);
  ctx.lineTo(602, 128);
  ctx.lineTo(478, 198);
  ctx.closePath();
  ctx.fill();

  // Head fur base
  const furGrad = ctx.createRadialGradient(cx, 360, 40, cx, 400, 295);
  furGrad.addColorStop(0, '#f8fafc');
  furGrad.addColorStop(0.68, '#cbd5e1');
  furGrad.addColorStop(1, '#334155');
  ctx.fillStyle = furGrad;
  ctx.beginPath();
  ctx.ellipse(cx, 412, 268, 250, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#0f172a';
  ctx.stroke();

  // Forehead tabby stripes
  ctx.fillStyle = '#1e293b';
  for (const offset of [-52, 0, 52]) {
    ctx.beginPath();
    ctx.roundRect(cx + offset - 13, 195, 26, 86, 13);
    ctx.fill();
  }

  // Big bright amber eyes
  for (const sign of [-1, 1]) {
    const ex = cx + sign * 102;
    const ey = 382;
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 64, 68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();

    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.ellipse(ex, ey + 2, 34, 52, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 16, ey - 18, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + 14, ey + 18, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Nose
  ctx.fillStyle = '#fb7185';
  ctx.beginPath();
  ctx.moveTo(cx - 32, 466);
  ctx.lineTo(cx + 32, 466);
  ctx.quadraticCurveTo(cx, 506, cx - 32, 466);
  ctx.fill();

  // Mouth
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, 492);
  ctx.lineTo(cx, 528);
  ctx.moveTo(cx, 526);
  ctx.quadraticCurveTo(cx - 34, 558, cx - 64, 526);
  ctx.moveTo(cx, 526);
  ctx.quadraticCurveTo(cx + 34, 558, cx + 64, 526);
  ctx.stroke();

  // Whiskers
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#ffffff';
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + sign * 124, 488);
    ctx.lineTo(cx + sign * 290, 466);
    ctx.moveTo(cx + sign * 124, 514);
    ctx.lineTo(cx + sign * 298, 520);
    ctx.moveTo(cx + sign * 118, 540);
    ctx.lineTo(cx + sign * 276, 574);
    ctx.stroke();
  }

  return canvas;
}

function createAztecSunCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(768);
  const cx = 384;
  const cy = 384;
  ctx.clearRect(0, 0, 768, 768);

  // Outer triangular sun rays
  const rays = 16;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.fillStyle = i % 2 === 0 ? '#f59e0b' : '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-34, -206);
    ctx.lineTo(0, -340);
    ctx.lineTo(34, -206);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#fef08a';
    ctx.stroke();
    ctx.restore();
  }

  // Concentric stone rings
  const rings: Array<{ r: number; fill: string; stroke: string }> = [
    { r: 222, fill: '#b45309', stroke: '#fde047' },
    { r: 186, fill: '#0ea5e9', stroke: '#fef9c3' },
    { r: 146, fill: '#facc15', stroke: '#7c2d12' },
    { r: 112, fill: '#fef3c7', stroke: '#92400e' },
  ];
  for (const ring of rings) {
    ctx.fillStyle = ring.fill;
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = ring.stroke;
    ctx.stroke();
  }

  // Inner radial glyph dots
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 166, cy + Math.sin(a) * 166, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stylized bold sun face
  ctx.fillStyle = '#7c2d12';
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + sign * 42, cy - 22, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(cx + sign * 46, cy - 26, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7c2d12';
  }
  ctx.beginPath();
  ctx.arc(cx, cy + 28, 34, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#7c2d12';
  ctx.stroke();

  return canvas;
}

export const BUILTIN_PRESETS: ReadonlyArray<PresetItem> = [
  { id: 'luchador', label: 'Luchador', createCanvas: createLuchadorCanvas },
  { id: 'catrina', label: 'Catrina', createCanvas: createCatrinaCanvas },
  { id: 'gato_gigante', label: 'Gato', createCanvas: createCosmicCatCanvas },
  { id: 'sol_azteca', label: 'Sol Azteca', createCanvas: createAztecSunCanvas },
];
