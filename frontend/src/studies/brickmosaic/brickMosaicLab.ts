import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getLiveAudioContext, playRevealChord } from '../../shared/lab/audioUtils';
import { quantizeRgbPalette, type DitherMethod } from '../../shared/lab/dither';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';
import {
  applyPerspectiveCameraFraming,
  type CameraFramingPreset,
} from '../../shared/StudioCameraControl';
import { disposeSceneAndRenderer } from '../../shared/threeDispose';
import { wasmRubikKmeans } from '../../shared/wasm/prismCore';

type CraftStyle = 'lego_brick' | 'perler_bead' | 'diamond_drill';
type TabletopEnv = 'white_studio' | 'craft_mat' | 'warm_oak' | 'dark_slate';
type PaletteMode =
  | 'true_color'
  | 'adaptive_16'
  | 'adaptive_24'
  | 'adaptive_32'
  | 'classic_bricks';
type BrickDitherOption = 'none' | 'error_diffusion' | 'atkinson' | 'bayer_4';
type BuildOrder =
  | 'color_by_color'
  | 'row_by_row'
  | 'spiral_center'
  | 'diagonal_wave'
  | 'random_rain';

interface EnvSpec {
  bg: string;
  fog: string;
  tableRough: number;
  tableMetal: number;
  exposure: number;
  hemiSky: string;
  hemiGround: string;
  hemiInt: number;
  keyColor: string;
  keyInt: number;
  rimColor: string;
  rimInt: number;
  fillColor: string;
  fillInt: number;
  envInt: number;
  trayColor: string;
  trayRough: number;
  isDark: boolean;
}

const ENV_SPECS: Record<TabletopEnv, EnvSpec> = {
  white_studio: {
    bg: '#eef1f6',
    fog: '#eef1f6',
    tableRough: 0.72,
    tableMetal: 0.02,
    exposure: 1.0,
    hemiSky: '#ffffff',
    hemiGround: '#cfd6e0',
    hemiInt: 0.85,
    keyColor: '#fffcf5',
    keyInt: 1.95,
    rimColor: '#dbeafe',
    rimInt: 0.65,
    fillColor: '#f8fafc',
    fillInt: 0.45,
    envInt: 0.72,
    trayColor: '#1f2430',
    trayRough: 0.44,
    isDark: false,
  },
  craft_mat: {
    bg: '#103b3e',
    fog: '#103b3e',
    tableRough: 0.82,
    tableMetal: 0.01,
    exposure: 1.04,
    hemiSky: '#e8fbff',
    hemiGround: '#0d4042',
    hemiInt: 0.66,
    keyColor: '#fff7eb',
    keyInt: 2.05,
    rimColor: '#a5f3fc',
    rimInt: 0.78,
    fillColor: '#d1fae5',
    fillInt: 0.36,
    envInt: 0.76,
    trayColor: '#191d26',
    trayRough: 0.42,
    isDark: true,
  },
  warm_oak: {
    bg: '#38291f',
    fog: '#38291f',
    tableRough: 0.56,
    tableMetal: 0.02,
    exposure: 1.03,
    hemiSky: '#fff5e6',
    hemiGround: '#593e2a',
    hemiInt: 0.68,
    keyColor: '#fff0d6',
    keyInt: 2.1,
    rimColor: '#fed7aa',
    rimInt: 0.62,
    fillColor: '#fde68a',
    fillInt: 0.28,
    envInt: 0.74,
    trayColor: '#1b1e26',
    trayRough: 0.4,
    isDark: true,
  },
  dark_slate: {
    bg: '#11141c',
    fog: '#11141c',
    tableRough: 0.62,
    tableMetal: 0.06,
    exposure: 1.08,
    hemiSky: '#dbe7ff',
    hemiGround: '#10131a',
    hemiInt: 0.46,
    keyColor: '#fffaf0',
    keyInt: 2.25,
    rimColor: '#93c5fd',
    rimInt: 0.92,
    fillColor: '#f5d0fe',
    fillInt: 0.34,
    envInt: 0.88,
    trayColor: '#0e1118',
    trayRough: 0.36,
    isDark: true,
  },
};

const CLASSIC_BRICKS_HEX: ReadonlyArray<string> = [
  '#f4f5f7', // White
  '#c5ccd6', // Light Bluish Gray
  '#6c7582', // Dark Bluish Gray
  '#1b1e24', // Black
  '#c91a25', // Bright Red
  '#7c1623', // Dark Red
  '#f07119', // Bright Orange
  '#f6b289', // Coral / Light Nougat
  '#e2c99d', // Warm Tan
  '#9c8056', // Dark Tan
  '#f5cd2f', // Bright Yellow
  '#fbf0a8', // Pale Yellow
  '#84cc16', // Lime
  '#1f8a3c', // Bright Green
  '#144d2a', // Dark Green
  '#0d9488', // Teal / Dark Turquoise
  '#38bdf8', // Medium Azure
  '#0055bf', // Bright Blue
  '#102a5c', // Dark Blue
  '#6485a6', // Sand Blue
  '#b497d6', // Lavender
  '#6d28d9', // Purple
  '#f472b6', // Bright Pink
  '#6b3e26', // Reddish Brown
];

const DITHER_MAP: Record<BrickDitherOption, DitherMethod> = {
  none: 'closest',
  error_diffusion: 'error_diffusion',
  atkinson: 'atkinson',
  bayer_4: 'ordered',
};

const CAMERA_FRAMING_PRESETS: Record<'9:16' | '1:1' | '16:9', CameraFramingPreset> = {
  '9:16': { fov: 36, lookY: 0.08, offsetY: 13.8, offsetZ: 8.6 },
  '1:1': { fov: 36, lookY: 0.08, offsetY: 8.9, offsetZ: 5.7 },
  '16:9': { fov: 36, lookY: 0.08, offsetY: 8.6, offsetZ: 5.5 },
};

const BOARD_MAX_SPAN = 4.6;
const MAX_PIECES = 64 * 64;
const SPARKLE_COUNT = 26;
const PERLER_BUILD_END = 0.84;
const STANDARD_BUILD_END = 0.96;

interface PieceData {
  col: number;
  row: number;
  x: number;
  z: number;
  r: number;
  g: number;
  b: number;
  placeTime: number;
  fallWindow: number;
  meltCoord: number;
  colorGroup: number;
  dropH: number;
  tiltX: number;
  tiltZ: number;
  hash: number;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g).toString(16).padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const denom = edge1 - edge0;
  if (Math.abs(denom) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / denom));
  return t * t * (3 - 2 * t);
}

function smootherstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * c * (c * (c * 6 - 15) + 10);
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function extractAdaptivePalette(
  rgb: Float32Array,
  pixelCount: number,
  k: number,
): Array<[number, number, number]> {
  const wasmPal = wasmRubikKmeans(rgb, pixelCount, k);
  if (wasmPal && wasmPal.length > 0) {
    return wasmPal.map(([r, g, b]) => [
      Math.max(8, Math.min(248, Math.round(r))),
      Math.max(8, Math.min(248, Math.round(g))),
      Math.max(8, Math.min(248, Math.round(b))),
    ]);
  }

  // Deterministic k-means fallback when WASM core is not yet initialized
  const stride = Math.max(1, Math.floor(pixelCount / 1000));
  const samples: Array<[number, number, number]> = [];
  for (let i = 0; i < pixelCount; i += stride) {
    const o = i * 3;
    samples.push([rgb[o], rgb[o + 1], rgb[o + 2]]);
  }
  if (samples.length < k) {
    return CLASSIC_BRICKS_HEX.slice(0, k).map(hexToRgb);
  }

  let darkIdx = 0;
  let minLum = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const lum = 0.299 * samples[i][0] + 0.587 * samples[i][1] + 0.114 * samples[i][2];
    if (lum < minLum) {
      minLum = lum;
      darkIdx = i;
    }
  }
  const centroids: Array<[number, number, number]> = [[...samples[darkIdx]]];
  while (centroids.length < k) {
    let bestIdx = 0;
    let bestDist = -1;
    for (let i = 0; i < samples.length; i++) {
      const [r, g, b] = samples[i];
      let nearest = Infinity;
      for (let c = 0; c < centroids.length; c++) {
        const dr = r - centroids[c][0];
        const dg = g - centroids[c][1];
        const db = b - centroids[c][2];
        const d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
        if (d < nearest) nearest = d;
      }
      if (nearest > bestDist) {
        bestDist = nearest;
        bestIdx = i;
      }
    }
    centroids.push([...samples[bestIdx]]);
  }

  const sumR = new Float64Array(k);
  const sumG = new Float64Array(k);
  const sumB = new Float64Array(k);
  const cnt = new Int32Array(k);
  for (let iter = 0; iter < 12; iter++) {
    sumR.fill(0);
    sumG.fill(0);
    sumB.fill(0);
    cnt.fill(0);
    for (let s = 0; s < samples.length; s++) {
      const [r, g, b] = samples[s];
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const dr = r - centroids[c][0];
        const dg = g - centroids[c][1];
        const db = b - centroids[c][2];
        const d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      sumR[best] += r;
      sumG[best] += g;
      sumB[best] += b;
      cnt[best]++;
    }
    for (let c = 0; c < k; c++) {
      if (cnt[c] > 0) {
        centroids[c] = [sumR[c] / cnt[c], sumG[c] / cnt[c], sumB[c] / cnt[c]];
      }
    }
  }

  return centroids.map(([r, g, b]) => [
    Math.max(8, Math.min(248, Math.round(r))),
    Math.max(8, Math.min(248, Math.round(g))),
    Math.max(8, Math.min(248, Math.round(b))),
  ]);
}

// ─── Procedural Tabletop Textures ───
function createTabletopTexture(envId: TabletopEnv): THREE.CanvasTexture {
  const size = envId === 'craft_mat' ? 1024 : 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(envId === 'craft_mat' ? 101 : envId === 'warm_oak' ? 202 : envId === 'dark_slate' ? 303 : 404);

  if (envId === 'white_studio') {
    ctx.fillStyle = '#e5e9f0';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 650; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const rad = 14 + rng() * 44;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(180,192,208,0.12)';
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (envId === 'craft_mat') {
    ctx.fillStyle = '#0f6263';
    ctx.fillRect(0, 0, size, size);
    // Subtle self-healing matte PVC speckle
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.045)';
      ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }
    // Fine millimeter grid
    const subStep = size / 32;
    ctx.strokeStyle = 'rgba(196,246,242,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= 32; i++) {
      const p = i * subStep;
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
    }
    ctx.stroke();

    // Bold major 4-unit grid lines
    const majStep = size / 8;
    ctx.strokeStyle = 'rgba(218,252,248,0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) {
      const p = i * majStep;
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
    }
    ctx.stroke();

    // Subtle 45° guide diagonals across tile
    ctx.strokeStyle = 'rgba(196,246,242,0.12)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size, size);
    ctx.moveTo(size, 0);
    ctx.lineTo(0, size);
    ctx.stroke();
    ctx.setLineDash([]);

    // Crisp intersection crosshairs
    ctx.strokeStyle = 'rgba(230,255,252,0.42)';
    ctx.lineWidth = 2;
    for (let y = 0; y <= 8; y++) {
      for (let x = 0; x <= 8; x++) {
        const px = x * majStep;
        const py = y * majStep;
        ctx.beginPath();
        ctx.moveTo(px - 6, py);
        ctx.lineTo(px + 6, py);
        ctx.moveTo(px, py - 6);
        ctx.lineTo(px, py + 6);
        ctx.stroke();
      }
    }
  } else if (envId === 'warm_oak') {
    ctx.fillStyle = '#b98b5b';
    ctx.fillRect(0, 0, size, size);
    const planks = 6;
    const ph = size / planks;
    for (let p = 0; p < planks; p++) {
      const y = p * ph;
      const shade = (rng() - 0.5) * 0.14;
      ctx.fillStyle = shade >= 0 ? `rgba(255,235,205,${shade})` : `rgba(60,34,14,${-shade})`;
      ctx.fillRect(0, y, size, ph);
      for (let g = 0; g < 24; g++) {
        const gy = y + ((g + 0.5) / 24) * ph;
        ctx.strokeStyle = g % 3 === 0 ? 'rgba(84,48,20,0.22)' : 'rgba(242,208,166,0.14)';
        ctx.lineWidth = 0.8 + rng() * 1.4;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(
          size * 0.33,
          gy + (rng() - 0.5) * 5,
          size * 0.66,
          gy + (rng() - 0.5) * 5,
          size,
          gy,
        );
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(54,32,14,0.42)';
      ctx.fillRect(0, y, size, 1.5);
      const jx = Math.floor(((p * 173 + 96) % size));
      ctx.fillRect(jx, y, 1.5, ph);
    }
  } else {
    // dark_slate
    ctx.fillStyle = '#181c26';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 900; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const rad = 10 + rng() * 38;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(65,78,104,0.09)' : 'rgba(6,8,12,0.14)';
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(8,10,16,0.46)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      const p = (i * size) / 4;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  const rep = envId === 'craft_mat' ? 6 : 10;
  tex.repeat.set(rep, rep);
  tex.anisotropy = 4;
  return tex;
}

function createBoardBackingTexture(craftStyle: CraftStyle, cols: number, rows: number): THREE.CanvasTexture {
  const cellPx = Math.max(8, Math.min(24, Math.floor(1024 / Math.max(cols, rows))));
  const c = document.createElement('canvas');
  c.width = cols * cellPx;
  c.height = rows * cellPx;
  const ctx = c.getContext('2d')!;

  if (craftStyle === 'lego_brick') {
    ctx.fillStyle = '#1b1f28';
    ctx.fillRect(0, 0, c.width, c.height);
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const cx = (col + 0.5) * cellPx;
        const cy = (r + 0.5) * cellPx;
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.lineWidth = 1;
        ctx.strokeRect(col * cellPx + 0.5, r * cellPx + 0.5, cellPx - 1, cellPx - 1);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.beginPath();
        ctx.arc(cx, cy, cellPx * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.arc(cx, cy, cellPx * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (craftStyle === 'perler_bead') {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, c.width, c.height);
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const cx = (col + 0.5) * cellPx;
        const cy = (r + 0.5) * cellPx;
        ctx.strokeStyle = 'rgba(100,116,139,0.22)';
        ctx.lineWidth = 1;
        ctx.strokeRect(col * cellPx + 0.5, r * cellPx + 0.5, cellPx - 1, cellPx - 1);
        ctx.fillStyle = 'rgba(100,116,139,0.26)';
        ctx.beginPath();
        ctx.arc(cx, cy, cellPx * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // diamond_drill adhesive dark chart canvas
    ctx.fillStyle = '#0e1118';
    ctx.fillRect(0, 0, c.width, c.height);
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const x = col * cellPx;
        const y = r * cellPx;
        ctx.strokeStyle = 'rgba(148,163,184,0.20)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, cellPx - 1, cellPx - 1);
        // Subtle tiny registration dot inside empty cell
        ctx.fillStyle = 'rgba(203,213,225,0.16)';
        ctx.beginPath();
        ctx.arc(x + cellPx * 0.5, y + cellPx * 0.5, Math.max(1, cellPx * 0.08), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Bold 10×10 guide grid
    ctx.strokeStyle = 'rgba(226,232,240,0.34)';
    ctx.lineWidth = 1.5;
    for (let r = 0; r <= rows; r += 10) {
      ctx.beginPath();
      ctx.moveTo(0, r * cellPx);
      ctx.lineTo(c.width, r * cellPx);
      ctx.stroke();
    }
    for (let col = 0; col <= cols; col += 10) {
      ctx.beginPath();
      ctx.moveTo(col * cellPx, 0);
      ctx.lineTo(col * cellPx, c.height);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createHeatBarTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, 'rgba(255,237,213,0.0)');
  grad.addColorStop(0.32, 'rgba(255,244,228,0.52)');
  grad.addColorStop(0.48, 'rgba(251,146,60,0.85)');
  grad.addColorStop(0.52, 'rgba(255,250,240,0.95)');
  grad.addColorStop(0.58, 'rgba(249,115,22,0.72)');
  grad.addColorStop(0.82, 'rgba(255,237,213,0.28)');
  grad.addColorStop(1.0, 'rgba(255,237,213,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSparkleStarTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const half = s * 0.5;
  ctx.clearRect(0, 0, s, s);

  const glow = ctx.createRadialGradient(half, half, 0, half, half, half * 0.6);
  glow.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  glow.addColorStop(0.22, 'rgba(235,248,255,0.75)');
  glow.addColorStop(0.6, 'rgba(186,230,253,0.18)');
  glow.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, s, s);

  // Crisp 4-point diamond flare rays
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate((i * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(0, -half * 0.94);
    ctx.quadraticCurveTo(3.5, -4, 7, 0);
    ctx.quadraticCurveTo(3.5, 4, 0, half * 0.94);
    ctx.quadraticCurveTo(-3.5, 4, -7, 0);
    ctx.quadraticCurveTo(-3.5, -4, 0, -half * 0.94);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ─── Tactile 3D Piece Geometries (normalized cell = 1.0, base seated at y = 0) ───
function createRoundedSquareShape(half: number, cornerR: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-half + cornerR, -half);
  s.lineTo(half - cornerR, -half);
  s.quadraticCurveTo(half, -half, half, -half + cornerR);
  s.lineTo(half, half - cornerR);
  s.quadraticCurveTo(half, half, half - cornerR, half);
  s.lineTo(-half + cornerR, half);
  s.quadraticCurveTo(-half, half, -half, half - cornerR);
  s.lineTo(-half, -half + cornerR);
  s.quadraticCurveTo(-half, -half, -half + cornerR, -half);
  return s;
}

function createLegoBaseTileGeometry(): THREE.BufferGeometry {
  const shape = createRoundedSquareShape(0.455, 0.065);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.355,
    steps: 1,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 5,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  const minY = geo.boundingBox!.min.y;
  geo.translate(0, -minY, 0);
  geo.computeVertexNormals();
  return geo;
}

function createLegoStudGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.312, 0.0),
    new THREE.Vector2(0.308, 0.182),
    new THREE.Vector2(0.285, 0.212),
    new THREE.Vector2(0.252, 0.222),
    new THREE.Vector2(0.0, 0.222),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  // Sit flush atop Lego base tile (~0.415)
  geo.translate(0, 0.408, 0);
  geo.computeVertexNormals();
  return geo;
}

function createPerlerRawBeadGeometry(): THREE.BufferGeometry {
  const outer = new THREE.Shape();
  outer.absarc(0, 0, 0.458, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.215, 0, Math.PI * 2, true);
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.66,
    steps: 1,
    bevelEnabled: true,
    bevelThickness: 0.042,
    bevelSize: 0.026,
    bevelSegments: 2,
    curveSegments: 18,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox!.min.y, 0);
  geo.computeVertexNormals();
  return geo;
}

function createPerlerFusedTileGeometry(): THREE.BufferGeometry {
  const shape = createRoundedSquareShape(0.475, 0.135);
  const pinhole = new THREE.Path();
  pinhole.absarc(0, 0, 0.068, 0, Math.PI * 2, true);
  shape.holes.push(pinhole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.295,
    steps: 1,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox!.min.y, 0);
  geo.computeVertexNormals();
  return geo;
}

function createPerlerPegGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.088, 0.102, 0.46, 6);
  geo.translate(0, 0.23, 0);
  return geo;
}

function createDiamondDrillGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.32, 0.48, 0.30, 8);
  geo.translate(0, 0.15, 0);
  geo.computeVertexNormals();
  return geo;
}

// ─── Web Audio ASMR Tactile Clicks (Live + Offline 48 kHz) ───
let cachedBrickNoise: AudioBuffer | null = null;
let cachedBrickNoiseSr = 0;

function getBrickNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (cachedBrickNoise && cachedBrickNoiseSr === ctx.sampleRate && ctx instanceof AudioContext) {
    return cachedBrickNoise;
  }
  const len = Math.floor(ctx.sampleRate * 0.24);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    ch[i] = Math.random() * 2 - 1;
  }
  if (ctx instanceof AudioContext) {
    cachedBrickNoise = buf;
    cachedBrickNoiseSr = ctx.sampleRate;
  }
  return buf;
}

function scheduleCraftSnapSound(
  ctx: BaseAudioContext,
  noiseBuf: AudioBuffer,
  when: number,
  gain: number,
  jitter: number,
  craftStyle: CraftStyle,
): void {
  if (gain <= 0.0005) return;

  if (craftStyle === 'diamond_drill') {
    // Crisp crystalline gem tick + glassy shimmer transient
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(4400 * jitter, when);
    bp.Q.setValueAtTime(4.8, when);
    const nEnv = ctx.createGain();
    nEnv.gain.setValueAtTime(0.0001, when);
    nEnv.gain.linearRampToValueAtTime(gain * 0.65, when + 0.0008);
    nEnv.gain.exponentialRampToValueAtTime(0.0001, when + 0.011);
    src.connect(bp);
    bp.connect(nEnv);
    nEnv.connect(ctx.destination);

    const osc = ctx.createOscillator();
    const oEnv = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2450 * jitter, when);
    osc.frequency.exponentialRampToValueAtTime(1680 * jitter, when + 0.022);
    oEnv.gain.setValueAtTime(0.0001, when);
    oEnv.gain.linearRampToValueAtTime(gain * 0.42, when + 0.0012);
    oEnv.gain.exponentialRampToValueAtTime(0.0001, when + 0.028);
    osc.connect(oEnv);
    oEnv.connect(ctx.destination);

    if (ctx instanceof AudioContext) {
      src.onended = () => {
        try {
          src.disconnect();
          bp.disconnect();
          nEnv.disconnect();
        } catch {
          // ignore
        }
      };
      osc.onended = () => {
        try {
          osc.disconnect();
          oEnv.disconnect();
        } catch {
          // ignore
        }
      };
    }
    const off = Math.abs(Math.sin(jitter * 53.7)) * Math.max(0.02, noiseBuf.duration - 0.03);
    src.start(when, off, 0.015);
    osc.start(when);
    osc.stop(when + 0.032);
    return;
  }

  // ABS brick snap or lighter hollow Perler bead tap
  const isPerler = craftStyle === 'perler_bead';
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime((isPerler ? 2350 : 3250) * jitter, when);
  bp.Q.setValueAtTime(isPerler ? 2.8 : 4.1, when);
  const nEnv = ctx.createGain();
  nEnv.gain.setValueAtTime(0.0001, when);
  nEnv.gain.linearRampToValueAtTime(gain * (isPerler ? 0.62 : 0.92), when + 0.0009);
  nEnv.gain.exponentialRampToValueAtTime(0.0001, when + (isPerler ? 0.010 : 0.012));
  src.connect(bp);
  bp.connect(nEnv);
  nEnv.connect(ctx.destination);

  const osc = ctx.createOscillator();
  const oEnv = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime((isPerler ? 1620 : 1220) * jitter, when);
  osc.frequency.exponentialRampToValueAtTime((isPerler ? 760 : 420) * jitter, when + 0.019);
  oEnv.gain.setValueAtTime(0.0001, when);
  oEnv.gain.linearRampToValueAtTime(gain * (isPerler ? 0.48 : 0.72), when + 0.0012);
  oEnv.gain.exponentialRampToValueAtTime(0.0001, when + 0.024);
  osc.connect(oEnv);
  oEnv.connect(ctx.destination);

  if (ctx instanceof AudioContext) {
    src.onended = () => {
      try {
        src.disconnect();
        bp.disconnect();
        nEnv.disconnect();
      } catch {
        // ignore
      }
    };
    osc.onended = () => {
      try {
        osc.disconnect();
        oEnv.disconnect();
      } catch {
        // ignore
      }
    };
  }
  const off = Math.abs(Math.sin(jitter * 79.3)) * Math.max(0.02, noiseBuf.duration - 0.03);
  src.start(when, off, 0.016);
  osc.start(when);
  osc.stop(when + 0.029);
}

function scheduleIronHissPulse(
  ctx: BaseAudioContext,
  noiseBuf: AudioBuffer,
  when: number,
  durSec: number,
  gain: number,
): void {
  if (gain <= 0.0005 || durSec <= 0.05) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1600, when);
  bp.frequency.linearRampToValueAtTime(2400, when + durSec * 0.5);
  bp.frequency.linearRampToValueAtTime(1400, when + durSec);
  bp.Q.setValueAtTime(1.1, when);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, when);
  env.gain.linearRampToValueAtTime(gain, when + Math.min(0.18, durSec * 0.15));
  env.gain.setValueAtTime(gain * 0.88, Math.max(when + 0.18, when + durSec - 0.25));
  env.gain.exponentialRampToValueAtTime(0.0001, when + durSec);
  src.connect(bp);
  bp.connect(env);
  env.connect(ctx.destination);
  if (ctx instanceof AudioContext) {
    src.onended = () => {
      try {
        src.disconnect();
        bp.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };
  }
  src.start(when);
  src.stop(when + durSec + 0.03);
}

async function renderOfflineBrickAudio(opts: {
  durationSec: number;
  holdSec: number;
  soundVol: number;
  craftStyle: CraftStyle;
  pieceCount: number;
}): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const sr = 48000;
  const total = Math.max(1, opts.durationSec);
  const vol = Math.max(0, Math.min(1, opts.soundVol / 100));
  if (vol <= 0.005) return null;

  const ctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr);
  const noiseBuf = getBrickNoiseBuffer(ctx);
  const activeDur = Math.max(0.5, total - Math.max(0.3, opts.holdSec));
  const buildEnd = opts.craftStyle === 'perler_bead' ? PERLER_BUILD_END : STANDARD_BUILD_END;
  const buildDur = activeDur * buildEnd;
  const gain = Math.min(0.095, vol * 0.075);

  const maxRate = opts.craftStyle === 'diamond_drill' ? 16 : 19;
  const desiredRate = Math.min(maxRate, Math.max(7, opts.pieceCount / Math.max(1, buildDur) * 0.45));
  let idx = 0;
  for (let t = 0.03; t < buildDur - 0.04; ) {
    const jit = 0.86 + (((idx * 41 + 7) % 19) / 19) * 0.30;
    scheduleCraftSnapSound(ctx, noiseBuf, t, gain, jit, opts.craftStyle);
    t += Math.max(0.042, (1 / desiredRate) * (0.78 + (((idx * 23) % 11) / 11) * 0.44));
    idx++;
  }

  if (opts.craftStyle === 'perler_bead') {
    const meltDur = activeDur * (1 - PERLER_BUILD_END);
    if (meltDur > 0.15) {
      scheduleIronHissPulse(ctx, noiseBuf, buildDur, meltDur, vol * 0.032);
    }
  }

  const baseHz =
    opts.craftStyle === 'diamond_drill'
      ? 523.25
      : opts.craftStyle === 'perler_bead'
        ? 392.0
        : 329.63;
  const chordStart = Math.max(0.1, activeDur);
  [1, 1.25, 1.5, 2].forEach((r, ci) => {
    const start = chordStart + ci * 0.055;
    if (start >= total - 0.1) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseHz * r, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(vol * 0.055, start + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, Math.min(total, start + 0.9));
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(start);
    osc.stop(Math.min(total, start + 0.95));
  });

  return ctx.startRendering();
}

// ─── Renderer Factory ───
function createBrickMosaicRenderer(): LabRendererHandle {
  let renderer: THREE.WebGLRenderer | null = null;
  let pmrem: THREE.PMREMGenerator | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;

  let hemiLight: THREE.HemisphereLight | null = null;
  let keyLight: THREE.DirectionalLight | null = null;
  let rimLight: THREE.DirectionalLight | null = null;
  let fillLight: THREE.DirectionalLight | null = null;
  let heatLight: THREE.PointLight | null = null;

  let tableMesh: THREE.Mesh | null = null;
  let tableTex: THREE.CanvasTexture | null = null;
  let curEnvId: TabletopEnv | null = null;

  let trayGroup: THREE.Group | null = null;
  let backingMesh: THREE.Mesh | null = null;
  let backingTex: THREE.CanvasTexture | null = null;
  let trayFrameMat: THREE.MeshStandardMaterial | null = null;
  let pegMesh: THREE.InstancedMesh | null = null;
  let pegGeo: THREE.BufferGeometry | null = null;
  let pegMat: THREE.MeshStandardMaterial | null = null;

  let primaryMesh: THREE.InstancedMesh | null = null;
  let secondaryMesh: THREE.InstancedMesh | null = null;
  let primaryGeo: THREE.BufferGeometry | null = null;
  let secondaryGeo: THREE.BufferGeometry | null = null;
  let primaryMat: THREE.MeshPhysicalMaterial | null = null;
  let secondaryMat: THREE.MeshPhysicalMaterial | null = null;

  let heatBarMesh: THREE.Mesh | null = null;
  let heatBarTex: THREE.CanvasTexture | null = null;
  let heatBarMat: THREE.MeshBasicMaterial | null = null;

  let sparkleGroup: THREE.Group | null = null;
  let sparkleTex: THREE.CanvasTexture | null = null;
  let sparkleSprites: THREE.Sprite[] = [];
  let sparkleAnchors: Array<{ x: number; z: number; phase: number; speed: number; tint: THREE.Color }> = [];

  let revealMesh: THREE.Mesh | null = null;
  let revealMat: THREE.MeshBasicMaterial | null = null;
  let revealTex: THREE.CanvasTexture | null = null;
  let preparedSourceCanvas: HTMLCanvasElement | null = null;

  const uSparkleTime = { value: 0 };
  const uCellSize = { value: 0.12 };

  let pieces: PieceData[] = [];
  let activeStyle: CraftStyle = 'lego_brick';
  let activeBuildOrder: BuildOrder = 'color_by_color';
  let gridCols = 40;
  let gridRows = 40;
  let cellSize = 0.115;
  let boardW = BOARD_MAX_SPAN;
  let boardD = BOARD_MAX_SPAN;
  let paletteColorCount = 24;
  let meshCraftKey = '';

  let nextLiveTickTime = -1;
  let liveTickIdx = 0;
  let liveHissActiveUntil = -1;
  let lastObservedAudioTime = -1;
  let pegMeshDirty = false;

  const dummy = new THREE.Object3D();
  const dummy2 = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  const bgScratch = new THREE.Color();

  const clearBoardMeshes = () => {
    if (scene) {
      if (trayGroup) scene.remove(trayGroup);
      if (primaryMesh) scene.remove(primaryMesh);
      if (secondaryMesh) scene.remove(secondaryMesh);
      if (pegMesh) scene.remove(pegMesh);
      if (heatBarMesh) scene.remove(heatBarMesh);
      if (sparkleGroup) scene.remove(sparkleGroup);
      if (revealMesh) scene.remove(revealMesh);
    }

    if (trayGroup) {
      trayGroup.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else if (m.material) m.material.dispose();
      });
      trayGroup = null;
    }
    backingMesh = null;
    trayFrameMat = null;
    backingTex?.dispose();
    backingTex = null;

    pegMesh?.dispose();
    pegMesh = null;
    pegGeo?.dispose();
    pegGeo = null;
    pegMat?.dispose();
    pegMat = null;

    primaryMesh?.dispose();
    primaryMesh = null;
    secondaryMesh?.dispose();
    secondaryMesh = null;
    primaryGeo?.dispose();
    primaryGeo = null;
    secondaryGeo?.dispose();
    secondaryGeo = null;
    primaryMat?.dispose();
    primaryMat = null;
    secondaryMat?.dispose();
    secondaryMat = null;

    if (heatBarMesh) {
      heatBarMesh.geometry.dispose();
      heatBarMesh = null;
    }
    heatBarMat?.dispose();
    heatBarMat = null;
    heatBarTex?.dispose();
    heatBarTex = null;

    if (sparkleGroup) {
      for (const sp of sparkleSprites) {
        sp.material.dispose();
      }
      sparkleGroup = null;
    }
    sparkleSprites = [];
    sparkleTex?.dispose();
    sparkleTex = null;

    if (revealMesh) {
      revealMesh.geometry.dispose();
      revealMesh = null;
    }
    revealMat?.dispose();
    revealMat = null;
    revealTex?.dispose();
    revealTex = null;

    meshCraftKey = '';
  };

  const ensureScene = (w: number, h: number, envId: TabletopEnv) => {
    const spec = ENV_SPECS[envId];
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = spec.exposure;
    }
    if (renderer.domElement.width !== w || renderer.domElement.height !== h) {
      renderer.setSize(w, h, false);
    }
    renderer.setPixelRatio(1);

    if (!scene) {
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(36, w / Math.max(1, h), 0.1, 160);

      pmrem = new THREE.PMREMGenerator(renderer);
      envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = spec.envInt;

      hemiLight = new THREE.HemisphereLight(spec.hemiSky, spec.hemiGround, spec.hemiInt);
      scene.add(hemiLight);

      keyLight = new THREE.DirectionalLight(spec.keyColor, spec.keyInt);
      keyLight.position.set(7.5, 13.5, 8.2);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.left = -4.2;
      keyLight.shadow.camera.right = 4.2;
      keyLight.shadow.camera.top = 4.2;
      keyLight.shadow.camera.bottom = -4.2;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 36;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.018;
      scene.add(keyLight);

      rimLight = new THREE.DirectionalLight(spec.rimColor, spec.rimInt);
      rimLight.position.set(-9, 7.5, -8.5);
      scene.add(rimLight);

      fillLight = new THREE.DirectionalLight(spec.fillColor, spec.fillInt);
      fillLight.position.set(0, 5.5, -10.5);
      scene.add(fillLight);

      heatLight = new THREE.PointLight('#fb923c', 0, 6.5, 1.8);
      heatLight.position.set(0, 0.85, 0);
      scene.add(heatLight);

      const tGeo = new THREE.PlaneGeometry(140, 140);
      tGeo.rotateX(-Math.PI / 2);
      const tMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: spec.tableRough,
        metalness: spec.tableMetal,
      });
      tableMesh = new THREE.Mesh(tGeo, tMat);
      tableMesh.position.y = -0.14;
      tableMesh.receiveShadow = true;
      scene.add(tableMesh);
    }

    if (curEnvId !== envId) {
      tableTex?.dispose();
      tableTex = createTabletopTexture(envId);
      if (tableMesh) {
        const tm = tableMesh.material as THREE.MeshStandardMaterial;
        tm.map = tableTex;
        tm.roughness = spec.tableRough;
        tm.metalness = spec.tableMetal;
        tm.needsUpdate = true;
      }
      renderer.toneMappingExposure = spec.exposure;
      scene.background = new THREE.Color(spec.bg);
      scene.fog = new THREE.Fog(spec.fog, 32, 96);
      scene.environmentIntensity = spec.envInt;
      if (hemiLight) {
        hemiLight.color.set(spec.hemiSky);
        hemiLight.groundColor.set(spec.hemiGround);
        hemiLight.intensity = spec.hemiInt;
      }
      if (keyLight) {
        keyLight.color.set(spec.keyColor);
        keyLight.intensity = spec.keyInt;
      }
      if (rimLight) {
        rimLight.color.set(spec.rimColor);
        rimLight.intensity = spec.rimInt;
      }
      if (fillLight) {
        fillLight.color.set(spec.fillColor);
        fillLight.intensity = spec.fillInt;
      }
      if (trayFrameMat) {
        trayFrameMat.color.set(spec.trayColor);
        trayFrameMat.roughness = spec.trayRough;
      }
      curEnvId = envId;
    }

    if (camera) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }
  };

  const applySceneBackgroundOverride = (envId: TabletopEnv, sceneBgColor: string) => {
    if (!scene) return;
    const spec = ENV_SPECS[envId];
    const override = sceneBgColor && sceneBgColor !== 'auto' ? sceneBgColor : spec.bg;
    if (scene.background instanceof THREE.Color) {
      scene.background.set(override);
    } else {
      bgScratch.set(override);
      scene.background = bgScratch;
    }
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.set(override);
    }
  };

  const rebuildBoardMeshes = (envId: TabletopEnv) => {
    if (!scene || pieces.length === 0) return;
    const key = `${activeStyle}|${gridCols}x${gridRows}|${pieces.length}`;
    if (meshCraftKey === key && primaryMesh) return;

    clearBoardMeshes();
    const spec = ENV_SPECS[envId];
    uCellSize.value = cellSize;

    // 1. Framed tray & patterned baseplate / pegboard / adhesive chart
    trayGroup = new THREE.Group();
    const rimPad = 0.20;
    const trayW = boardW + rimPad * 2;
    const trayD = boardD + rimPad * 2;
    trayFrameMat = new THREE.MeshStandardMaterial({
      color: spec.trayColor,
      roughness: spec.trayRough,
      metalness: 0.08,
    });

    const trayBase = new THREE.Mesh(new THREE.BoxGeometry(trayW, 0.14, trayD), trayFrameMat);
    trayBase.position.y = -0.072;
    trayBase.castShadow = true;
    trayBase.receiveShadow = true;
    trayGroup.add(trayBase);

    const lipH = activeStyle === 'diamond_drill' ? 0.05 : 0.08;
    const lipT = 0.095;
    const lipY = lipH * 0.5 - 0.005;
    const lipN = new THREE.Mesh(new THREE.BoxGeometry(trayW, lipH, lipT), trayFrameMat);
    lipN.position.set(0, lipY, -(boardD + lipT) * 0.5 - 0.015);
    lipN.castShadow = true;
    lipN.receiveShadow = true;
    trayGroup.add(lipN);
    const lipS = new THREE.Mesh(new THREE.BoxGeometry(trayW, lipH, lipT), trayFrameMat);
    lipS.position.set(0, lipY, (boardD + lipT) * 0.5 + 0.015);
    lipS.castShadow = true;
    lipS.receiveShadow = true;
    trayGroup.add(lipS);
    const lipW = new THREE.Mesh(new THREE.BoxGeometry(lipT, lipH, boardD + lipT * 2 + 0.03), trayFrameMat);
    lipW.position.set(-(boardW + lipT) * 0.5 - 0.015, lipY, 0);
    lipW.castShadow = true;
    lipW.receiveShadow = true;
    trayGroup.add(lipW);
    const lipE = new THREE.Mesh(new THREE.BoxGeometry(lipT, lipH, boardD + lipT * 2 + 0.03), trayFrameMat);
    lipE.position.set((boardW + lipT) * 0.5 + 0.015, lipY, 0);
    lipE.castShadow = true;
    lipE.receiveShadow = true;
    trayGroup.add(lipE);

    backingTex = createBoardBackingTexture(activeStyle, gridCols, gridRows);
    const backingMat =
      activeStyle === 'perler_bead'
        ? new THREE.MeshPhysicalMaterial({
            map: backingTex,
            color: 0xffffff,
            roughness: 0.34,
            metalness: 0.02,
            clearcoat: 0.35,
            clearcoatRoughness: 0.24,
            transparent: true,
            opacity: 0.94,
          })
        : new THREE.MeshPhysicalMaterial({
            map: backingTex,
            color: 0xffffff,
            roughness: activeStyle === 'diamond_drill' ? 0.22 : 0.48,
            metalness: 0.04,
            clearcoat: activeStyle === 'diamond_drill' ? 0.65 : 0.2,
            clearcoatRoughness: 0.16,
          });
    const backingGeo = new THREE.PlaneGeometry(boardW, boardD);
    backingGeo.rotateX(-Math.PI / 2);
    backingMesh = new THREE.Mesh(backingGeo, backingMat);
    backingMesh.position.y = 0.001;
    backingMesh.receiveShadow = true;
    trayGroup.add(backingMesh);
    scene.add(trayGroup);

    const total = pieces.length;

    // 2. Finish-specific InstancedMesh layers
    if (activeStyle === 'lego_brick') {
      primaryGeo = createLegoBaseTileGeometry();
      secondaryGeo = createLegoStudGeometry();
      primaryMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.21,
        metalness: 0.02,
        clearcoat: 0.92,
        clearcoatRoughness: 0.11,
        envMapIntensity: 0.92,
      });
      secondaryMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.18,
        metalness: 0.02,
        clearcoat: 0.96,
        clearcoatRoughness: 0.09,
        envMapIntensity: 1.0,
      });

      primaryMesh = new THREE.InstancedMesh(primaryGeo, primaryMat, total);
      secondaryMesh = new THREE.InstancedMesh(secondaryGeo, secondaryMat, total);
      primaryMesh.castShadow = total <= 3000;
      primaryMesh.receiveShadow = true;
      secondaryMesh.castShadow = false;
      secondaryMesh.receiveShadow = true;

      for (let i = 0; i < total; i++) {
        const p = pieces[i];
        colorTmp.setRGB(p.r / 255, p.g / 255, p.b / 255, THREE.SRGBColorSpace);
        primaryMesh.setColorAt(i, colorTmp);
        secondaryMesh.setColorAt(i, colorTmp);
      }
      if (primaryMesh.instanceColor) primaryMesh.instanceColor.needsUpdate = true;
      if (secondaryMesh.instanceColor) secondaryMesh.instanceColor.needsUpdate = true;
      scene.add(primaryMesh);
      scene.add(secondaryMesh);
    } else if (activeStyle === 'perler_bead') {
      // Translucent pegboard spikes
      pegGeo = createPerlerPegGeometry();
      pegMat = new THREE.MeshStandardMaterial({
        color: 0xeef2f6,
        roughness: 0.42,
        metalness: 0.02,
        transparent: true,
        opacity: 0.72,
      });
      pegMesh = new THREE.InstancedMesh(pegGeo, pegMat, total);
      pegMesh.receiveShadow = true;
      for (let i = 0; i < total; i++) {
        const p = pieces[i];
        dummy.position.set(p.x, 0, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(cellSize, cellSize, cellSize);
        dummy.updateMatrix();
        pegMesh.setMatrixAt(i, dummy.matrix);
      }
      pegMesh.instanceMatrix.needsUpdate = true;
      scene.add(pegMesh);

      // Raw hollow cylindrical Perler beads + ironed-flat fused LDPE tiles
      primaryGeo = createPerlerRawBeadGeometry();
      secondaryGeo = createPerlerFusedTileGeometry();
      primaryMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.34,
        metalness: 0.01,
        clearcoat: 0.48,
        clearcoatRoughness: 0.24,
        envMapIntensity: 0.85,
      });
      secondaryMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.42,
        metalness: 0.0,
        clearcoat: 0.28,
        clearcoatRoughness: 0.32,
        envMapIntensity: 0.65,
      });

      primaryMesh = new THREE.InstancedMesh(primaryGeo, primaryMat, total);
      secondaryMesh = new THREE.InstancedMesh(secondaryGeo, secondaryMat, total);
      primaryMesh.castShadow = total <= 3000;
      primaryMesh.receiveShadow = true;
      secondaryMesh.castShadow = false;
      secondaryMesh.receiveShadow = true;

      for (let i = 0; i < total; i++) {
        const p = pieces[i];
        colorTmp.setRGB(p.r / 255, p.g / 255, p.b / 255, THREE.SRGBColorSpace);
        primaryMesh.setColorAt(i, colorTmp);
        secondaryMesh.setColorAt(i, colorTmp);
      }
      if (primaryMesh.instanceColor) primaryMesh.instanceColor.needsUpdate = true;
      if (secondaryMesh.instanceColor) secondaryMesh.instanceColor.needsUpdate = true;
      scene.add(primaryMesh);
      scene.add(secondaryMesh);

      // Moving parchment heat-bar strip for the final 16% iron-melt sweep
      heatBarTex = createHeatBarTexture();
      heatBarMat = new THREE.MeshBasicMaterial({
        map: heatBarTex,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const hbGeo = new THREE.PlaneGeometry(1.15, Math.hypot(boardW, boardD) * 1.18);
      hbGeo.rotateX(-Math.PI / 2);
      heatBarMesh = new THREE.Mesh(hbGeo, heatBarMat);
      heatBarMesh.rotation.y = -Math.atan2(0.48 / Math.max(0.01, boardD), 0.52 / Math.max(0.01, boardW));
      heatBarMesh.position.y = cellSize * 0.85;
      heatBarMesh.visible = false;
      scene.add(heatBarMesh);
      pegMeshDirty = false;
    } else {
      // diamond_drill: faceted octagonal gems with animated prismatic facet sparkles
      primaryGeo = createDiamondDrillGeometry();
      primaryMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        flatShading: true,
        roughness: 0.09,
        metalness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.42,
      });
      primaryMat.customProgramCacheKey = () => 'brickmosaic-diamond-sparkle-v1';
      primaryMat.onBeforeCompile = (shader) => {
        shader.uniforms.uSparkleTime = uSparkleTime;
        shader.uniforms.uCellSize = uCellSize;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nvarying vec3 vGemWorldPos;\nvarying vec3 vGemLocalNorm;',
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vGemLocalNorm = normal;
            #ifdef USE_INSTANCING
              vec4 gemWp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
            #else
              vec4 gemWp = modelMatrix * vec4(transformed, 1.0);
            #endif
            vGemWorldPos = gemWp.xyz;`,
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform float uSparkleTime;
            uniform float uCellSize;
            varying vec3 vGemWorldPos;
            varying vec3 vGemLocalNorm;`,
          )
          .replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
            vec2 gId = floor(vGemWorldPos.xz / max(0.01, uCellSize) + 0.5);
            float h = fract(sin(dot(gId, vec2(127.1, 311.7))) * 43758.5453123);
            float sweep = sin(dot(vGemWorldPos.xz, vec2(1.45, 0.95)) - uSparkleTime * 2.6);
            float tw = sin(uSparkleTime * (2.8 + h * 2.6) + h * 62.83);
            float glint = pow(max(0.0, sweep * 0.55 + tw * 0.45), 18.0);
            float facetMask = smoothstep(0.12, 0.65, abs(vGemLocalNorm.x) + abs(vGemLocalNorm.z) + vGemLocalNorm.y * 0.7);
            vec3 prism = 0.5 + 0.5 * cos(vec3(0.0, 2.094, 4.188) + h * 6.283 + uSparkleTime * 1.8);
            totalEmissiveRadiance += mix(vec3(1.0), prism, 0.45) * glint * facetMask * 1.15;`,
          );
      };

      primaryMesh = new THREE.InstancedMesh(primaryGeo, primaryMat, total);
      primaryMesh.castShadow = total <= 3000;
      primaryMesh.receiveShadow = true;

      for (let i = 0; i < total; i++) {
        const p = pieces[i];
        colorTmp.setRGB(p.r / 255, p.g / 255, p.b / 255, THREE.SRGBColorSpace);
        primaryMesh.setColorAt(i, colorTmp);
      }
      if (primaryMesh.instanceColor) primaryMesh.instanceColor.needsUpdate = true;
      scene.add(primaryMesh);

      // Subtle floating 4-point star flares gliding across bright placed gems
      sparkleTex = createSparkleStarTexture();
      sparkleGroup = new THREE.Group();
      sparkleAnchors = [];
      sparkleSprites = [];
      const candidates = pieces
        .map((p, idx) => ({
          idx,
          lum: 0.299 * p.r + 0.587 * p.g + 0.114 * p.b,
          x: p.x,
          z: p.z,
          hash: p.hash,
          r: p.r,
          g: p.g,
          b: p.b,
        }))
        .sort((a, b) => b.lum - a.lum);
      const rng = makeRng(gridCols * 919 + gridRows * 37 + 55);
      const topPool = Math.min(candidates.length, Math.max(SPARKLE_COUNT * 4, Math.floor(candidates.length * 0.25)));
      for (let i = 0; i < SPARKLE_COUNT && topPool > 0; i++) {
        const cPick = candidates[Math.floor(rng() * topPool)];
        const mat = new THREE.SpriteMaterial({
          map: sparkleTex,
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const sp = new THREE.Sprite(mat);
        sp.position.set(cPick.x, cellSize * 0.42, cPick.z);
        sparkleGroup.add(sp);
        sparkleSprites.push(sp);
        sparkleAnchors.push({
          x: cPick.x,
          z: cPick.z,
          phase: rng() * Math.PI * 2,
          speed: 1.4 + rng() * 1.6,
          tint: new THREE.Color().setRGB(
            Math.min(1, 0.72 + (cPick.r / 255) * 0.28),
            Math.min(1, 0.76 + (cPick.g / 255) * 0.24),
            Math.min(1, 0.85 + (cPick.b / 255) * 0.15),
            THREE.SRGBColorSpace,
          ),
        });
      }
      scene.add(sparkleGroup);
    }

    // 3. Optional HD photo reveal overlay plane (cross-fades strictly during hold when enabled)
    if (preparedSourceCanvas) {
      revealTex = new THREE.CanvasTexture(preparedSourceCanvas);
      revealTex.colorSpace = THREE.SRGBColorSpace;
      revealTex.anisotropy = 4;
      revealMat = new THREE.MeshBasicMaterial({
        map: revealTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const rGeo = new THREE.PlaneGeometry(boardW, boardD);
      rGeo.rotateX(-Math.PI / 2);
      revealMesh = new THREE.Mesh(rGeo, revealMat);
      const topH =
        activeStyle === 'lego_brick'
          ? cellSize * 0.65
          : activeStyle === 'perler_bead'
            ? cellSize * 0.40
            : cellSize * 0.34;
      revealMesh.position.y = topH;
      revealMesh.visible = false;
      scene.add(revealMesh);
    }

    meshCraftKey = key;
  };

  return {
    getBaseDurationSec: (params, holdSec) =>
      Math.max(12, Math.min(120, Number(params.activeDuration ?? 40))) + holdSec,

    getSummaryMeta: (params) => {
      const style = (params.craftStyle as CraftStyle) || activeStyle;
      const sz = pieces.length > 0 ? `${gridCols}×${gridRows}` : `${params.gridSize ?? 40}×${params.gridSize ?? 40}`;
      const count = pieces.length > 0 ? pieces.length : Number(params.gridSize ?? 40) ** 2;
      const unit =
        style === 'perler_bead'
          ? 'cuentas Perler'
          : style === 'diamond_drill'
            ? 'gemas'
            : 'ladrillos';
      return `${sz} · ${count.toLocaleString('en-US')} ${unit}`;
    },

    getPhaseLabel: (progress, isReveal, params) => {
      const style = (params.craftStyle as CraftStyle) || activeStyle;
      const unit =
        style === 'perler_bead'
          ? 'cuentas'
          : style === 'diamond_drill'
            ? 'gemas'
            : 'piezas';
      if (isReveal) {
        return style === 'perler_bead'
          ? `${pieces.length.toLocaleString('en-US')} cuentas fundidas · 100%`
          : `${pieces.length.toLocaleString('en-US')} ${unit} colocadas · 100%`;
      }
      if (style === 'perler_bead' && progress >= PERLER_BUILD_END) {
        const meltPct = Math.round(((progress - PERLER_BUILD_END) / (1 - PERLER_BUILD_END)) * 100);
        return `Planchado térmico ${Math.max(0, Math.min(100, meltPct))}%`;
      }
      const buildEnd = style === 'perler_bead' ? PERLER_BUILD_END : STANDARD_BUILD_END;
      const buildPct = Math.round(Math.min(1, progress / buildEnd) * 100);
      return `Colocando ${unit} · ${buildPct}%`;
    },

    prepare: (ctx, params) => {
      activeStyle = (params.craftStyle as CraftStyle) || 'lego_brick';
      const envId = (params.environment as TabletopEnv) || 'craft_mat';
      const palMode = (params.paletteMode as PaletteMode) || 'adaptive_24';
      const ditherOpt = (params.ditherMethod as BrickDitherOption) || 'error_diffusion';
      activeBuildOrder = (params.buildOrder as BuildOrder) || 'color_by_color';
      const rawGrid = Math.round(Number(params.gridSize ?? 40));
      const baseGrid = Math.max(24, Math.min(64, rawGrid));

      preparedSourceCanvas = ctx.processed.preparedCanvas;
      const srcW = Math.max(1, preparedSourceCanvas.width);
      const srcH = Math.max(1, preparedSourceCanvas.height);
      const aspect = Math.max(0.5, Math.min(2.0, srcW / srcH));

      if (aspect >= 1) {
        gridCols = baseGrid;
        gridRows = Math.max(16, Math.min(64, Math.round(baseGrid / aspect)));
      } else {
        gridRows = baseGrid;
        gridCols = Math.max(16, Math.min(64, Math.round(baseGrid * aspect)));
      }
      // Guarantee total <= MAX_PIECES
      while (gridCols * gridRows > MAX_PIECES) {
        if (gridCols >= gridRows) gridCols--;
        else gridRows--;
      }

      cellSize = Math.min(BOARD_MAX_SPAN / gridCols, BOARD_MAX_SPAN / gridRows);
      boardW = gridCols * cellSize;
      boardD = gridRows * cellSize;

      // Sample source canvas at exact piece resolution
      const tmp = document.createElement('canvas');
      tmp.width = gridCols;
      tmp.height = gridRows;
      const tCtx = tmp.getContext('2d', { willReadFrequently: true })!;
      tCtx.imageSmoothingEnabled = true;
      tCtx.imageSmoothingQuality = 'high';
      tCtx.drawImage(preparedSourceCanvas, 0, 0, gridCols, gridRows);
      const rgba = tCtx.getImageData(0, 0, gridCols, gridRows).data;
      tmp.width = 0;
      tmp.height = 0;

      const total = gridCols * gridRows;
      const rgb = new Float32Array(total * 3);
      for (let i = 0; i < total; i++) {
        const o = i * 4;
        const r = rgba[o];
        const g = rgba[o + 1];
        const b = rgba[o + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        // Subtle plastic/gem vibrancy lift so colors read crisp under ACES Filmic
        rgb[i * 3] = Math.max(0, Math.min(255, lum + (r - lum) * 1.07));
        rgb[i * 3 + 1] = Math.max(0, Math.min(255, lum + (g - lum) * 1.07));
        rgb[i * 3 + 2] = Math.max(0, Math.min(255, lum + (b - lum) * 1.07));
      }

      const outRgb = new Uint8Array(total * 3);
      const outColorIdx = new Int32Array(total);
      if (palMode === 'true_color') {
        for (let i = 0; i < total; i++) {
          const r = Math.round(rgb[i * 3]);
          const g = Math.round(rgb[i * 3 + 1]);
          const b = Math.round(rgb[i * 3 + 2]);
          outRgb[i * 3] = r;
          outRgb[i * 3 + 1] = g;
          outRgb[i * 3 + 2] = b;
          const [hh, ss, ll] = rgbToHsl(r, g, b);
          // 24 semantic color buckets for viral color-by-color choreography even in true color
          outColorIdx[i] = ss < 0.14 ? Math.min(3, Math.floor(ll * 4)) : 4 + Math.min(19, Math.floor(hh * 20));
        }
        paletteColorCount = 24;
      } else {
        const palette =
          palMode === 'classic_bricks'
            ? CLASSIC_BRICKS_HEX.map(hexToRgb)
            : extractAdaptivePalette(
                rgb,
                total,
                palMode === 'adaptive_16' ? 16 : palMode === 'adaptive_32' ? 32 : 24,
              );
        const method = DITHER_MAP[ditherOpt];
        const quantized = quantizeRgbPalette({
          rgb,
          width: gridCols,
          height: gridRows,
          palette,
          method,
          grainStrength: 0.44,
        });
        for (let i = 0; i < total; i++) {
          const cIdx = quantized[i];
          const [pr, pg, pb] = palette[cIdx];
          outRgb[i * 3] = pr;
          outRgb[i * 3 + 1] = pg;
          outRgb[i * 3 + 2] = pb;
          outColorIdx[i] = cIdx;
        }
        paletteColorCount = palette.length;
      }

      // Compute deterministic build order
      const indices = new Int32Array(total);
      for (let i = 0; i < total; i++) indices[i] = i;

      if (activeBuildOrder === 'color_by_color') {
        const groupCounts = new Int32Array(paletteColorCount);
        const groupLum = new Float64Array(paletteColorCount);
        const groupSat = new Float64Array(paletteColorCount);
        const groupHue = new Float64Array(paletteColorCount);
        for (let i = 0; i < total; i++) {
          const gi = outColorIdx[i];
          const r = outRgb[i * 3];
          const g = outRgb[i * 3 + 1];
          const b = outRgb[i * 3 + 2];
          const [h, s, l] = rgbToHsl(r, g, b);
          groupCounts[gi]++;
          groupLum[gi] += l;
          groupSat[gi] += s;
          groupHue[gi] += h;
        }
        // Order groups so neutral/background tones lay down first and vivid accent hues pop last
        const groupOrderRank = new Float64Array(paletteColorCount);
        for (let g = 0; g < paletteColorCount; g++) {
          const cnt = Math.max(1, groupCounts[g]);
          const avgS = groupSat[g] / cnt;
          const avgL = groupLum[g] / cnt;
          const avgH = groupHue[g] / cnt;
          groupOrderRank[g] = avgS * 2.2 + avgH * 0.4 + avgL * 0.25;
        }
        indices.sort((a, b) => {
          const ga = outColorIdx[a];
          const gb = outColorIdx[b];
          if (ga !== gb) return groupOrderRank[ga] - groupOrderRank[gb];
          const ra = Math.floor(a / gridCols);
          const ca = a % gridCols;
          const rb = Math.floor(b / gridCols);
          const cb = b % gridCols;
          return ra * 0.8 + ca * 0.35 - (rb * 0.8 + cb * 0.35);
        });
      } else if (activeBuildOrder === 'row_by_row') {
        indices.sort((a, b) => {
          const ra = Math.floor(a / gridCols);
          const ca = a % gridCols;
          const rb = Math.floor(b / gridCols);
          const cb = b % gridCols;
          if (ra !== rb) return ra - rb;
          return (ra & 1) === 1 ? cb - ca : ca - cb;
        });
      } else if (activeBuildOrder === 'spiral_center') {
        const cx = (gridCols - 1) * 0.5;
        const cz = (gridRows - 1) * 0.5;
        const score = new Float32Array(total);
        for (let i = 0; i < total; i++) {
          const r = Math.floor(i / gridCols);
          const c = i % gridCols;
          const dx = c - cx;
          const dz = r - cz;
          const ring = Math.max(Math.abs(dx), Math.abs(dz));
          const angle = (Math.atan2(dz, dx) + Math.PI) / (Math.PI * 2);
          score[i] = ring * 1.0 + angle * 0.99;
        }
        indices.sort((a, b) => score[a] - score[b]);
      } else if (activeBuildOrder === 'diagonal_wave') {
        indices.sort((a, b) => {
          const ra = Math.floor(a / gridCols);
          const ca = a % gridCols;
          const rb = Math.floor(b / gridCols);
          const cb = b % gridCols;
          const da = ra + ca;
          const db = rb + cb;
          if (da !== db) return da - db;
          return ca - cb;
        });
      } else {
        // random_rain deterministic Fisher-Yates shuffle
        const rng = makeRng(gridCols * 7919 + gridRows * 104729 + 2026);
        for (let i = total - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          const t = indices[i];
          indices[i] = indices[j];
          indices[j] = t;
        }
      }

      const buildEnd = activeStyle === 'perler_bead' ? PERLER_BUILD_END : STANDARD_BUILD_END;
      const fallWindow = Math.min(0.06, Math.max(0.022, 0.95 / Math.sqrt(total)));
      const maxPlace = Math.max(0.2, buildEnd - fallWindow);
      const pieceRng = makeRng(gridCols * 313 + gridRows * 547 + 91);

      pieces = new Array<PieceData>(total);
      for (let rank = 0; rank < total; rank++) {
        const i = indices[rank];
        const row = Math.floor(i / gridCols);
        const col = i % gridCols;
        const x = (col + 0.5) * cellSize - boardW * 0.5;
        const z = (row + 0.5) * cellSize - boardD * 0.5;
        const meltCoord =
          ((col / Math.max(1, gridCols - 1)) * 0.52 + (row / Math.max(1, gridRows - 1)) * 0.48);
        pieces[rank] = {
          col,
          row,
          x,
          z,
          r: outRgb[i * 3],
          g: outRgb[i * 3 + 1],
          b: outRgb[i * 3 + 2],
          placeTime: (rank / Math.max(1, total - 1)) * maxPlace,
          fallWindow,
          meltCoord,
          colorGroup: outColorIdx[i],
          dropH: (activeStyle === 'diamond_drill' ? 1.15 : 1.55) + pieceRng() * 0.45,
          tiltX: (pieceRng() - 0.5) * 0.42,
          tiltZ: (pieceRng() - 0.5) * 0.42,
          hash: pieceRng(),
        };
      }

      nextLiveTickTime = -1;
      liveTickIdx = 0;
      liveHissActiveUntil = -1;
      lastObservedAudioTime = -1;

      ensureScene(ctx.width, ctx.height, envId);
      meshCraftKey = '';
      rebuildBoardMeshes(envId);
    },

    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, params, isPreview }) => {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      if (!ctx || pieces.length === 0) {
        return { eyebrowText: 'BRICKMOSAIC 3D', headlineText: 'READY' };
      }

      const envId = (params.environment as TabletopEnv) || 'craft_mat';
      ensureScene(w, h, envId);
      applySceneBackgroundOverride(envId, config.sceneBgColor || 'auto');
      rebuildBoardMeshes(envId);

      const activeDur = Math.max(0.2, durationSec - holdSec);
      const rawP = isPreview ? 1 : Math.max(0, Math.min(1, timeSec / activeDur));
      const buildEnd = activeStyle === 'perler_bead' ? PERLER_BUILD_END : STANDARD_BUILD_END;
      const isPerlerMelting =
        !isPreview && activeStyle === 'perler_bead' && rawP >= PERLER_BUILD_END && rawP < 0.999;
      const meltHead =
        activeStyle === 'perler_bead'
          ? isPreview
            ? -1.0
            : rawP < PERLER_BUILD_END
              ? -1.0
              : rawP >= 0.999
                ? 2.0
                : THREE.MathUtils.lerp(-0.12, 1.18, (rawP - PERLER_BUILD_END) / (1 - PERLER_BUILD_END))
          : -1.0;

      // Update sparkle time deterministically from timeSec
      uSparkleTime.value = isPreview ? 1.85 : timeSec;

      // Update all InstancedMesh transforms deterministically for any scrubbed timeSec
      let placedCount = 0;
      let latestHex = '#ef4444';
      let latestGroupIdx = -1;
      const total = pieces.length;

      if (primaryMesh) {
        primaryMesh.count = total;
        if (secondaryMesh) secondaryMesh.count = total;

        for (let i = 0; i < total; i++) {
          const p = pieces[i];
          const u = isPreview ? 1 : (rawP - p.placeTime) / p.fallWindow;

          if (u <= 0) {
            dummy.position.set(p.x, -5, p.z);
            dummy.scale.set(0, 0, 0);
            dummy.updateMatrix();
            primaryMesh.setMatrixAt(i, dummy.matrix);
            if (secondaryMesh) secondaryMesh.setMatrixAt(i, dummy.matrix);
            continue;
          }

          placedCount++;
          latestHex = rgbToHex(p.r, p.g, p.b);
          latestGroupIdx = p.colorGroup;

          let py = 0;
          let rx = 0;
          let rz = 0;
          let sxz = cellSize;
          let sy = cellSize;

          if (u < 0.72) {
            const fp = u / 0.72;
            const inv = 1 - fp;
            py = p.dropH * (inv * inv);
            const entryTilt = inv * inv;
            rx = p.tiltX * entryTilt;
            rz = p.tiltZ * entryTilt;
            const popS = 0.68 + 0.32 * fp;
            sxz = cellSize * popS;
            sy = cellSize * popS;
          } else if (u < 1.0) {
            const bp = (u - 0.72) / 0.28;
            const env = Math.exp(-bp * 6.2);
            const bounce = Math.sin(bp * Math.PI * 2.2) * env;
            py = Math.max(0, bounce * 0.14 * cellSize);
            sy = cellSize * Math.max(0.76, 1 - bounce * 0.16);
            sxz = cellSize * (1 + bounce * 0.08);
          }

          if (activeStyle === 'perler_bead') {
            // Raw hollow beads remain visible in preview; during simulation final 16%, melt wave fuses into flat pillow tiles!
            const melt =
              isPreview || rawP < PERLER_BUILD_END
                ? 0
                : rawP >= 0.999
                  ? 1
                  : smoothstep(meltHead + 0.06, meltHead - 0.09, p.meltCoord);

            const rawVis = Math.max(0, 1 - smoothstep(0.62, 0.94, melt));
            if (rawVis > 0.01) {
              const rawSy = sy * (1 - melt * 0.56);
              const rawSxz = sxz * (1 + melt * 0.085);
              dummy.position.set(p.x, py, p.z);
              dummy.rotation.set(rx, 0, rz);
              dummy.scale.set(rawSxz, rawSy, rawSxz);
              dummy.updateMatrix();
              primaryMesh.setMatrixAt(i, dummy.matrix);
            } else {
              dummy.position.set(p.x, -5, p.z);
              dummy.scale.set(0, 0, 0);
              dummy.updateMatrix();
              primaryMesh.setMatrixAt(i, dummy.matrix);
            }

            if (secondaryMesh) {
              if (melt > 0.02) {
                const fusedSxz = sxz * THREE.MathUtils.lerp(0.92, 1.02, melt);
                const fusedSy = sy * THREE.MathUtils.lerp(0.15, 1.0, melt);
                dummy2.position.set(p.x, py, p.z);
                dummy2.rotation.set(0, 0, 0);
                dummy2.scale.set(fusedSxz, fusedSy, fusedSxz);
                dummy2.updateMatrix();
                secondaryMesh.setMatrixAt(i, dummy2.matrix);
              } else {
                dummy2.position.set(p.x, -5, p.z);
                dummy2.scale.set(0, 0, 0);
                dummy2.updateMatrix();
                secondaryMesh.setMatrixAt(i, dummy2.matrix);
              }
            }
          } else {
            dummy.position.set(p.x, py, p.z);
            dummy.rotation.set(rx, 0, rz);
            dummy.scale.set(sxz, sy, sxz);
            dummy.updateMatrix();
            primaryMesh.setMatrixAt(i, dummy.matrix);
            if (secondaryMesh) secondaryMesh.setMatrixAt(i, dummy.matrix);
          }
        }
        primaryMesh.instanceMatrix.needsUpdate = true;
        if (secondaryMesh) secondaryMesh.instanceMatrix.needsUpdate = true;
      }

      // Shrink/hide pegboard spikes as iron melts beads together; restore cleanly on backward scrub or preview
      if (pegMesh && activeStyle === 'perler_bead') {
        const anyMelting = !isPreview && rawP >= PERLER_BUILD_END;
        if (anyMelting) {
          for (let i = 0; i < total; i++) {
            const p = pieces[i];
            const melt =
              rawP >= 0.999
                ? 1
                : smoothstep(meltHead + 0.06, meltHead - 0.09, p.meltCoord);
            const pegH = cellSize * Math.max(0.01, 1 - melt * 0.95);
            dummy.position.set(p.x, 0, p.z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(cellSize * (1 - melt * 0.35), pegH, cellSize * (1 - melt * 0.35));
            dummy.updateMatrix();
            pegMesh.setMatrixAt(i, dummy.matrix);
          }
          pegMesh.instanceMatrix.needsUpdate = true;
          pegMesh.visible = rawP < 0.999;
          pegMeshDirty = true;
        } else {
          if (pegMeshDirty) {
            for (let i = 0; i < total; i++) {
              const p = pieces[i];
              dummy.position.set(p.x, 0, p.z);
              dummy.rotation.set(0, 0, 0);
              dummy.scale.set(cellSize, cellSize, cellSize);
              dummy.updateMatrix();
              pegMesh.setMatrixAt(i, dummy.matrix);
            }
            pegMesh.instanceMatrix.needsUpdate = true;
            pegMeshDirty = false;
          }
          pegMesh.visible = true;
        }
      }

      // Passing warm heat-bar shimmer + warm point light on iron-melt wave
      if (heatBarMesh && heatLight) {
        if (isPerlerMelting) {
          const hx = (meltHead - 0.5) * boardW;
          const hz = (meltHead - 0.5) * boardD;
          heatBarMesh.visible = true;
          heatBarMesh.position.set(hx, cellSize * 0.88, hz);
          heatLight.position.set(hx, 0.92, hz);
          heatLight.intensity = 3.2;
        } else {
          heatBarMesh.visible = false;
          heatLight.intensity = 0;
        }
      }

      // Diamond painting floating star-burst flares on placed bright gems
      if (sparkleGroup && activeStyle === 'diamond_drill') {
        const tS = isPreview ? 1.85 : timeSec;
        for (let i = 0; i < sparkleSprites.length; i++) {
          const sp = sparkleSprites[i];
          const anc = sparkleAnchors[i];
          const showFactor = isPreview ? 0.8 : smoothstep(0.25, 0.95, rawP);
          const wave = Math.sin(tS * anc.speed + anc.phase);
          const flash = Math.pow(Math.max(0, wave), 14.0) * showFactor;
          sp.material.opacity = flash * 0.92;
          sp.material.color.copy(anc.tint);
          const sz = (0.18 + flash * 0.28) * Math.max(0.65, cellSize * 7.8);
          sp.scale.set(sz, sz, 1);
          sp.position.set(anc.x, cellSize * 0.42, anc.z);
        }
      }

      // Optional HD photo reveal cross-fade strictly during hold phase
      const revealPhotoEnabled = Boolean(params.revealFinalPhoto);
      if (revealMesh && revealMat) {
        if (!isPreview && revealPhotoEnabled && timeSec > activeDur) {
          const fadeT = smoothstep(0.05, Math.min(1.5, Math.max(0.5, holdSec * 0.55)), timeSec - activeDur);
          revealMesh.visible = fadeT > 0.01;
          revealMat.opacity = fadeT * 0.92;
        } else {
          revealMesh.visible = false;
          revealMat.opacity = 0;
        }
      }

      // Generous aspect-safe camera framing across 9:16, 1:1, and 16:9
      const cameraZoom = Math.max(0.75, Math.min(1.45, Number(params.cameraZoom ?? 1.0)));
      const aspectKey: '9:16' | '1:1' | '16:9' =
        h > w * 1.15 ? '9:16' : w > h * 1.15 ? '16:9' : '1:1';
      camera!.aspect = w / Math.max(1, h);
      const preset = CAMERA_FRAMING_PRESETS[aspectKey];
      const baseScale = Math.max(
        (boardW + 0.44) / (aspectKey === '9:16' ? 4.4 : 5.0),
        (boardD + 0.44) / 4.85,
      );
      applyPerspectiveCameraFraming(camera!, preset, baseScale, cameraZoom);

      const basePosY = camera!.position.y - preset.lookY;
      const basePosZ = camera!.position.z;
      const baseDist = Math.hypot(basePosY, basePosZ);

      let yaw = 0.08;
      let elev = Math.atan2(basePosY, basePosZ);
      let dist = baseDist;

      if (isPreview) {
        yaw = 0.22;
        elev = activeStyle === 'lego_brick' ? 1.02 : 1.06;
        dist = baseDist * 1.03;
      } else {
        const u = Math.min(1, rawP / 0.94);
        const orbitYaw = Math.sin(u * Math.PI * 1.1 - 0.55) * 0.24;
        const orbitElev = THREE.MathUtils.lerp(0.92, 1.24, smootherstep01(u));
        const orbitDist = THREE.MathUtils.lerp(baseDist * 0.94, baseDist * 1.0, smootherstep01(u));
        const settle = smootherstep01((rawP - 0.72) / 0.26);
        yaw = THREE.MathUtils.lerp(orbitYaw, isPerlerMelting ? 0.16 : 0.05, settle);
        elev = THREE.MathUtils.lerp(orbitElev, isPerlerMelting ? 1.14 : 1.26, settle);
        dist = THREE.MathUtils.lerp(orbitDist, baseDist * 0.98, settle);
      }

      const cx = Math.sin(yaw) * Math.cos(elev) * dist;
      const cy = preset.lookY + Math.sin(elev) * dist;
      const cz = Math.cos(yaw) * Math.cos(elev) * dist;
      camera!.position.set(cx, cy, cz);
      camera!.lookAt(0, preset.lookY, 0);

      renderer!.render(scene!, camera!);
      ctx.drawImage(renderer!.domElement, 0, 0, w, h);

      const isReveal = rawP >= 0.999;
      const pct = Math.round(Math.min(1, rawP / buildEnd) * 100);
      const eyebrowText =
        activeBuildOrder === 'color_by_color' && !isReveal && latestGroupIdx >= 0
          ? `${placedCount.toLocaleString('en-US')} / ${total.toLocaleString('en-US')} · ${latestHex.toUpperCase()}`
          : `${placedCount.toLocaleString('en-US')} / ${total.toLocaleString('en-US')} PIECES`;

      let headlineText = `${pct}% BUILT`;
      if (isReveal) {
        headlineText =
          activeStyle === 'perler_bead'
            ? 'IRONED & FUSED'
            : activeStyle === 'diamond_drill'
              ? 'CRYSTAL COMPLETE'
              : 'BUILD COMPLETE';
      } else if (isPerlerMelting) {
        const meltPct = Math.round(((rawP - PERLER_BUILD_END) / (1 - PERLER_BUILD_END)) * 100);
        headlineText = `MELTING ${Math.max(0, Math.min(100, meltPct))}%`;
      }

      return {
        eyebrowText,
        headlineText,
        highlightHeadline: isReveal,
        milestonePop: isReveal ? Math.max(0, 1 - (timeSec - activeDur) * 2.8) : 0,
      };
    },

    onLiveAudioTick: ({ prevTime, curTime, durationSec, holdSec, soundVol, params }) => {
      if (soundVol <= 1 || pieces.length === 0) return;
      const activeDur = Math.max(0.2, durationSec - holdSec);
      const style = (params.craftStyle as CraftStyle) || activeStyle;
      const buildEnd = style === 'perler_bead' ? PERLER_BUILD_END : STANDARD_BUILD_END;
      const buildDur = activeDur * buildEnd;

      if (curTime < prevTime || (lastObservedAudioTime >= 0 && curTime < lastObservedAudioTime - 0.05)) {
        nextLiveTickTime = -1;
        liveTickIdx = 0;
        liveHissActiveUntil = -1;
      }
      lastObservedAudioTime = curTime;

      if (curTime >= activeDur - 0.04) return;
      const ctx = getLiveAudioContext();
      if (!ctx) return;
      const noiseBuf = getBrickNoiseBuffer(ctx);
      const vol = soundVol / 100;

      if (style === 'perler_bead' && curTime >= buildDur) {
        if (curTime >= liveHissActiveUntil) {
          const remain = Math.min(0.65, Math.max(0.18, activeDur - curTime));
          scheduleIronHissPulse(ctx, noiseBuf, ctx.currentTime, remain, vol * 0.032);
          liveHissActiveUntil = curTime + remain * 0.85;
        }
        return;
      }

      if (nextLiveTickTime < 0 || curTime >= nextLiveTickTime) {
        const gain = Math.min(0.095, vol * 0.075);
        const jit = 0.86 + (((liveTickIdx * 41 + 7) % 19) / 19) * 0.30;
        scheduleCraftSnapSound(ctx, noiseBuf, ctx.currentTime, gain, jit, style);
        const maxRate = style === 'diamond_drill' ? 16 : 19;
        const rate = Math.min(maxRate, Math.max(7, pieces.length / Math.max(1, buildDur) * 0.45));
        const stepDt = Math.max(0.042, (1 / rate) * (0.78 + (((liveTickIdx * 23) % 11) / 11) * 0.44));
        nextLiveTickTime = curTime + stepDt;
        liveTickIdx++;
      }
    },

    playRevealChime: (soundVol, params) => {
      const style = (params.craftStyle as CraftStyle) || activeStyle;
      const baseHz =
        style === 'diamond_drill' ? 523.25 : style === 'perler_bead' ? 392.0 : 329.63;
      playRevealChord(soundVol, baseHz);
    },

    renderOfflineAudio: ({ durationSec, holdSec, soundVol, params }) => {
      const style = (params.craftStyle as CraftStyle) || activeStyle;
      const pieceCount = pieces.length || Math.round(Number(params.gridSize ?? 40)) ** 2;
      return renderOfflineBrickAudio({
        durationSec,
        holdSec,
        soundVol,
        craftStyle: style,
        pieceCount,
      });
    },

    dispose: () => {
      clearBoardMeshes();
      if (scene && renderer) {
        disposeSceneAndRenderer({
          scene,
          renderer,
          sharedTextures: tableTex ? [tableTex] : [],
        });
      }
      envRT?.dispose();
      pmrem?.dispose();
      envRT = null;
      pmrem = null;
      renderer = null;
      scene = null;
      camera = null;
      hemiLight = null;
      keyLight = null;
      rimLight = null;
      fillLight = null;
      heatLight = null;
      tableMesh = null;
      tableTex = null;
      curEnvId = null;
      pieces = [];
      preparedSourceCanvas = null;
      sparkleAnchors = [];
      nextLiveTickTime = -1;
      liveTickIdx = 0;
      liveHissActiveUntil = -1;
      lastObservedAudioTime = -1;
      pegMeshDirty = false;
    },
  };
}

export const BRICK_MOSAIC_LAB: LabDefinition = {
  id: 'brickmosaic',
  studyId: 'brickmosaic',
  displayName: 'BrickMosaic 3D',
  shortName: 'BrickMosaic',
  badge: 'Bricks · Perler · Diamond',
  accent: '#ef4444',
  emptyTitle: 'Espacio de trabajo BrickMosaic 3D',
  emptyDescription:
    'Mosaico táctil 3D en tres acabados físicos: ladrillos ABS con stud brillante, cuentas Perler huecas con ola de planchado térmico y gemas octogonales de Diamond Painting con destellos prismáticos.',
  generateLabel: 'Construir mosaico 3D',
  compareRightTitle: 'BRICK MOSAIC',
  exportPrefix: 'brickmosaic3d',
  subjectNoun: 'mosaico táctil',
  defaultTopText: 'CAN YOU GUESS\nTHE BUILD?',
  defaultWatermark: '@brickmosaic.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#171920',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: '1:1',
  defaultHoldSec: 4.0,
  defaultSoundVol: 72,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 640,
  rebuildKeys: ['craftStyle', 'gridSize', 'paletteMode', 'ditherMethod', 'buildOrder'],
  defaultParams: {
    craftStyle: 'lego_brick',
    environment: 'craft_mat',
    gridSize: '40',
    paletteMode: 'adaptive_24',
    ditherMethod: 'error_diffusion',
    buildOrder: 'color_by_color',
    activeDuration: 40,
    cameraZoom: 1.0,
    revealFinalPhoto: false,
  },
  controls: [
    {
      kind: 'select',
      key: 'craftStyle',
      label: 'Acabado táctil 3D',
      options: [
        { value: 'lego_brick', label: 'Ladrillos ABS (1×1 con stud)' },
        { value: 'perler_bead', label: 'Cuentas Perler (fundibles + plancha)' },
        { value: 'diamond_drill', label: 'Diamond Painting (gemas 3D)' },
      ],
    },
    {
      kind: 'select',
      key: 'environment',
      label: 'Escenario de mesa',
      options: [
        { value: 'craft_mat', label: 'Tapete de corte (cuadrícula verde azulado)' },
        { value: 'white_studio', label: 'Estudio blanco minimalista' },
        { value: 'warm_oak', label: 'Mesa de roble cálido' },
        { value: 'dark_slate', label: 'Pizarra oscura premium' },
      ],
    },
    {
      kind: 'select',
      key: 'gridSize',
      label: 'Resolución del mosaico',
      options: [
        { value: '24', label: '24×24 (576 piezas)' },
        { value: '32', label: '32×32 (1,024 piezas)' },
        { value: '40', label: '40×40 (1,600 piezas)' },
        { value: '48', label: '48×48 (2,304 piezas)' },
        { value: '56', label: '56×56 (3,136 piezas)' },
        { value: '64', label: '64×64 (4,096 piezas)' },
      ],
    },
    {
      kind: 'select',
      key: 'paletteMode',
      label: 'Paleta de colores',
      options: [
        { value: 'true_color', label: 'Color real de la foto' },
        { value: 'adaptive_16', label: 'Adaptativa (16 colores · k-means)' },
        { value: 'adaptive_24', label: 'Adaptativa (24 colores · k-means)' },
        { value: 'adaptive_32', label: 'Adaptativa (32 colores · k-means)' },
        { value: 'classic_bricks', label: 'Ladrillos clásicos (24 ABS)' },
      ],
    },
    {
      kind: 'select',
      key: 'ditherMethod',
      label: 'Algoritmo de tramado',
      options: [
        { value: 'none', label: 'Sin tramado (color más cercano)' },
        { value: 'error_diffusion', label: 'Floyd–Steinberg (difusión de error)' },
        { value: 'atkinson', label: 'Atkinson (puntada limpia)' },
        { value: 'bayer_4', label: 'Ordered Bayer 4×4' },
      ],
      visibleWhen: (p) => p.paletteMode !== 'true_color',
    },
    {
      kind: 'select',
      key: 'buildOrder',
      label: 'Orden de armado',
      options: [
        { value: 'color_by_color', label: 'Por color (estilo viral)' },
        { value: 'row_by_row', label: 'Fila por fila (serpiente)' },
        { value: 'spiral_center', label: 'Espiral desde el centro' },
        { value: 'diagonal_wave', label: 'Ola diagonal' },
        { value: 'random_rain', label: 'Lluvia aleatoria' },
      ],
    },
    {
      kind: 'slider',
      key: 'activeDuration',
      label: 'Duración animación',
      min: 12,
      max: 120,
      step: 1,
      unit: 's',
    },
    {
      kind: 'slider',
      key: 'cameraZoom',
      label: 'Zoom de cámara',
      min: 0.75,
      max: 1.45,
      step: 0.01,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'toggle',
      key: 'revealFinalPhoto',
      label: 'Difuminar foto final HD',
    },
  ],
  createRenderer: createBrickMosaicRenderer,
};
