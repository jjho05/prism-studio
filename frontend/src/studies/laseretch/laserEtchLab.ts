import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getLiveAudioContext, playRevealChord } from '../../shared/lab/audioUtils';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';
import {
  applyPerspectiveCameraFraming,
  type CameraFramingPreset,
} from '../../shared/StudioCameraControl';
import { disposeObject3DTree, disposeSceneAndRenderer } from '../../shared/threeDispose';
import { initPrismCore, wasmPaintGradientField } from '../../shared/wasm/prismCore';

type MaterialId = 'oak_wood' | 'dark_walnut' | 'saddle_leather' | 'anodized_black';
type EngraveMode = 'boustrophedon_raster' | 'halftone_pwm' | 'contour_scan';
type BeamColorId = 'blue_uv' | 'amber_co2' | 'green_diode';

interface MaterialSpec {
  baseRgb: [number, number, number];
  grainDark: [number, number, number];
  grainLight: [number, number, number];
  burnMid: [number, number, number];
  burnDark: [number, number, number];
  sideHex: string;
  bottomHex: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  envIntensity: number;
  isAblation: boolean;
  emberCore: string;
  emberMid: string;
  emberTail: string;
  emberDecay: number;
  smokeRgb: string;
  smokeOpacity: number;
  sparkCore: string;
  sparkTail: string;
  contourHex: string;
  audioFreqHz: number;
  audioQ: number;
}

interface BeamSpec {
  hex: string;
  core: string;
  glow: string;
  shield: string;
}

const MATERIAL_SPECS: Record<MaterialId, MaterialSpec> = {
  oak_wood: {
    baseRgb: [204, 165, 114],
    grainDark: [152, 108, 62],
    grainLight: [224, 190, 142],
    burnMid: [108, 58, 24],
    burnDark: [26, 12, 5],
    sideHex: '#8d6238',
    bottomHex: '#6c4827',
    roughness: 0.78,
    metalness: 0.02,
    clearcoat: 0.08,
    clearcoatRoughness: 0.52,
    envIntensity: 0.42,
    isAblation: false,
    emberCore: 'rgba(255, 248, 198, 1)',
    emberMid: 'rgba(255, 128, 24, 0.92)',
    emberTail: 'rgba(164, 24, 14, 0)',
    emberDecay: 3.7,
    smokeRgb: '218, 206, 192',
    smokeOpacity: 0.34,
    sparkCore: '#fff6b8',
    sparkTail: '#ff7b1c',
    contourHex: 'rgba(32, 14, 6, 0.86)',
    audioFreqHz: 3350,
    audioQ: 1.55,
  },
  dark_walnut: {
    baseRgb: [108, 74, 48],
    grainDark: [62, 38, 22],
    grainLight: [134, 93, 62],
    burnMid: [42, 22, 11],
    burnDark: [12, 5, 3],
    sideHex: '#3f2616',
    bottomHex: '#2a180d',
    roughness: 0.66,
    metalness: 0.04,
    clearcoat: 0.18,
    clearcoatRoughness: 0.38,
    envIntensity: 0.48,
    isAblation: false,
    emberCore: 'rgba(255, 244, 186, 1)',
    emberMid: 'rgba(255, 112, 18, 0.95)',
    emberTail: 'rgba(150, 20, 12, 0)',
    emberDecay: 3.4,
    smokeRgb: '204, 194, 184',
    smokeOpacity: 0.38,
    sparkCore: '#fff3ad',
    sparkTail: '#ff6e14',
    contourHex: 'rgba(14, 6, 3, 0.92)',
    audioFreqHz: 3050,
    audioQ: 1.45,
  },
  saddle_leather: {
    baseRgb: [168, 102, 54],
    grainDark: [122, 66, 30],
    grainLight: [194, 128, 76],
    burnMid: [78, 36, 14],
    burnDark: [28, 12, 5],
    sideHex: '#5a2d14',
    bottomHex: '#3d1e0d',
    roughness: 0.62,
    metalness: 0.03,
    clearcoat: 0.24,
    clearcoatRoughness: 0.34,
    envIntensity: 0.52,
    isAblation: false,
    emberCore: 'rgba(255, 238, 178, 1)',
    emberMid: 'rgba(255, 104, 22, 0.92)',
    emberTail: 'rgba(130, 20, 12, 0)',
    emberDecay: 4.1,
    smokeRgb: '198, 188, 178',
    smokeOpacity: 0.30,
    sparkCore: '#ffeaa8',
    sparkTail: '#f97316',
    contourHex: 'rgba(30, 12, 5, 0.88)',
    audioFreqHz: 3700,
    audioQ: 1.85,
  },
  anodized_black: {
    baseRgb: [22, 25, 31],
    grainDark: [14, 16, 21],
    grainLight: [34, 39, 48],
    burnMid: [152, 163, 178],
    burnDark: [241, 245, 249],
    sideHex: '#232832',
    bottomHex: '#101218',
    roughness: 0.34,
    metalness: 0.84,
    clearcoat: 0.34,
    clearcoatRoughness: 0.22,
    envIntensity: 0.78,
    isAblation: true,
    emberCore: 'rgba(255, 255, 255, 1)',
    emberMid: 'rgba(186, 230, 253, 0.88)',
    emberTail: 'rgba(56, 189, 248, 0)',
    emberDecay: 6.8,
    smokeRgb: '216, 229, 244',
    smokeOpacity: 0.16,
    sparkCore: '#ffffff',
    sparkTail: '#7dd3fc',
    contourHex: 'rgba(238, 244, 250, 0.92)',
    audioFreqHz: 5400,
    audioQ: 2.35,
  },
};

const BEAM_SPECS: Record<BeamColorId, BeamSpec> = {
  blue_uv: { hex: '#38bdf8', core: '#f0f9ff', glow: '#0ea5e9', shield: '#d97706' },
  amber_co2: { hex: '#fb923c', core: '#fff7ed', glow: '#f97316', shield: '#0e7490' },
  green_diode: { hex: '#4ade80', core: '#f0fdf4', glow: '#22c55e', shield: '#b45309' },
};

const LASER_CAMERA_PRESETS: Record<'9:16' | '1:1' | '16:9', CameraFramingPreset> = {
  '9:16': { fov: 42, lookY: 0.18, offsetY: 9.2, offsetZ: 7.4 },
  '1:1': { fov: 40, lookY: 0.18, offsetY: 6.5, offsetZ: 5.35 },
  '16:9': { fov: 40, lookY: 0.18, offsetY: 5.75, offsetZ: 4.85 },
};

const PIECE_BOTTOM_Y = 0.04;
const PIECE_HEIGHT = 0.14;
const PIECE_TOP_Y = PIECE_BOTTOM_Y + PIECE_HEIGHT; // 0.18
const NOZZLE_TIP_Y = PIECE_TOP_Y + 0.38; // 0.56
const CONTOUR_PASS_FRAC = 0.30;
const SPARK_COUNT = 32;
const SMOKE_COUNT = 14;
const MAX_CONTOUR_SEGMENTS = 6500;
const DEFAULT_BG_HEX = '#12100e';

const SUMMARY_MODE_LABELS: Record<EngraveMode, string> = {
  boustrophedon_raster: 'Barrido raster CNC',
  halftone_pwm: 'Semitono PWM',
  contour_scan: 'Contorno + relleno',
};

const SUMMARY_MAT_LABELS: Record<MaterialId, string> = {
  oak_wood: 'Roble',
  dark_walnut: 'Nogal',
  saddle_leather: 'Cuero',
  anodized_black: 'Aluminio',
};

// ─── Deterministic PRNG & Helpers ───
function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / Math.max(1e-6, e1 - e0));
  return t * t * (3 - 2 * t);
}

function isMaterialId(v: unknown): v is MaterialId {
  return v === 'oak_wood' || v === 'dark_walnut' || v === 'saddle_leather' || v === 'anodized_black';
}

function isEngraveMode(v: unknown): v is EngraveMode {
  return v === 'boustrophedon_raster' || v === 'halftone_pwm' || v === 'contour_scan';
}

function isBeamColorId(v: unknown): v is BeamColorId {
  return v === 'blue_uv' || v === 'amber_co2' || v === 'green_diode';
}

function parseResolution(v: unknown): number {
  const n = Math.round(Number(v ?? 128));
  if (n === 64 || n === 96 || n === 128 || n === 160) return n;
  return 128;
}

function parseContrast(v: unknown): number {
  const n = Number(v ?? 1.2);
  if (!Number.isFinite(n)) return 1.2;
  return Math.max(0.7, Math.min(1.8, n));
}

function configureCanvasTexture(
  tex: THREE.CanvasTexture,
  renderer: THREE.WebGLRenderer,
  opts?: { repeat?: [number, number]; isSrgb?: boolean; forceLinear?: boolean },
): THREE.CanvasTexture {
  const img = tex.image as { width?: number; height?: number } | undefined;
  const w = Math.max(1, img?.width ?? 1);
  const h = Math.max(1, img?.height ?? 1);
  const isPow2 = (w & (w - 1)) === 0 && (h & (h - 1)) === 0;
  const canMipmap = !opts?.forceLinear && (Boolean(renderer.capabilities.isWebGL2) || isPow2);
  tex.generateMipmaps = canMipmap;
  tex.minFilter = canMipmap ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);
  if (opts?.isSrgb !== false) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  if (opts?.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

// ─── Procedural Environment Textures ───
function makeWorkbenchTexture(): HTMLCanvasElement {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b1d22';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1800; i++) {
    const rx = hash1(i * 1.37) * size;
    const ry = hash1(i * 2.91 + 7.3) * size;
    const rad = 5 + hash1(i * 4.13) * 28;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(42, 46, 54, 0.08)' : 'rgba(10, 11, 14, 0.12)';
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  // Subtle micro-scratches & workshop grid hairlines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
  ctx.lineWidth = 1;
  for (let g = 0; g < size; g += 64) {
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(size, g);
    ctx.moveTo(g, 0);
    ctx.lineTo(g, size);
    ctx.stroke();
  }
  return c;
}

function makeHoneycombTexture(): HTMLCanvasElement {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090a0d';
  ctx.fillRect(0, 0, size, size);

  const r = 12;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);
  const rows = Math.ceil(size / dy) + 2;
  const cols = Math.ceil(size / dx) + 2;

  ctx.lineWidth = 2.0;
  for (let col = -1; col < cols; col++) {
    const cx = col * dx;
    const yOff = (col & 1) !== 0 ? dy * 0.5 : 0;
    for (let row = -1; row < rows; row++) {
      const cy = row * dy + yOff;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI / 3) * k;
        const px = cx + Math.cos(ang) * (r - 0.6);
        const py = cy + Math.sin(ang) * (r - 0.6);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      const shade = 14 + Math.round(hash2(col, row) * 14);
      ctx.fillStyle = `rgb(${shade}, ${shade + 1}, ${shade + 3})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(138, 146, 158, 0.58)';
      ctx.stroke();
    }
  }
  return c;
}

function makeSmokeSpriteCanvas(): HTMLCanvasElement {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const lobes: Array<[number, number, number, number]> = [
    [64, 64, 52, 0.44],
    [48, 56, 36, 0.30],
    [82, 60, 34, 0.28],
    [62, 46, 32, 0.26],
    [68, 78, 34, 0.24],
  ];
  for (const [lx, ly, rad, a] of lobes) {
    const grad = ctx.createRadialGradient(lx, ly, 2, lx, ly, rad);
    grad.addColorStop(0, `rgba(255,255,255,${a})`);
    grad.addColorStop(0.55, `rgba(255,255,255,${a * 0.48})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(lx, ly, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

function makeSpotGlowCanvas(): HTMLCanvasElement {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 1, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.16, 'rgba(255,250,220,0.92)');
  grad.addColorStop(0.38, 'rgba(255,190,110,0.45)');
  grad.addColorStop(0.7, 'rgba(255,120,40,0.14)');
  grad.addColorStop(1, 'rgba(255,80,20,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function makeRulerScaleTexture(): HTMLCanvasElement {
  const w = 512;
  const h = 32;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#20242c';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.52)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i <= 40; i++) {
    const x = 16 + (i / 40) * (w - 32);
    const tickH = i % 5 === 0 ? 13 : 7;
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x, h - tickH);
    ctx.stroke();
  }
  return c;
}

// ─── Material Base & Pre-Burned Surface Generation ───
function drawBaseMaterialCanvas(
  canvas: HTMLCanvasElement,
  material: MaterialId,
  w: number,
  h: number,
): Uint8ClampedArray {
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const spec = MATERIAL_SPECS[material];

  for (let y = 0; y < h; y++) {
    const ny = y / Math.max(1, h - 1);
    for (let x = 0; x < w; x++) {
      const nx = x / Math.max(1, w - 1);
      let shade = 0.5;
      let grainFine = 0;

      if (material === 'oak_wood' || material === 'dark_walnut') {
        const freq = material === 'oak_wood' ? 14.5 : 19.0;
        const warp =
          Math.sin(nx * 5.2 + ny * 2.1) * 0.65 +
          Math.cos(nx * 11.4 - ny * 3.8) * 0.25 +
          Math.sin(ny * 7.5 + nx * 1.4) * 0.18;
        const ring = Math.sin((ny * freq + warp * 1.45) * Math.PI * 2);
        const softRing = 0.5 + 0.5 * ring;
        const streak =
          0.5 + 0.5 * Math.sin((ny * freq * 3.4 + nx * 2.2 + warp * 2.1) * Math.PI);
        const pore = hash2(Math.floor(x * 0.35), y) * 0.12 - 0.06;
        // Subtle plank tone variation across 3 wide boards on oak
        const plank =
          material === 'oak_wood'
            ? (hash1(Math.floor(ny * 3) + 1.7) - 0.5) * 0.09
            : (hash1(Math.floor(ny * 2) + 4.3) - 0.5) * 0.07;
        shade = clamp01(softRing * 0.58 + streak * 0.34 + 0.08 + pore + plank);
        grainFine = pore;
      } else if (material === 'saddle_leather') {
        // Pebbled cellular grain + warm pull-up patina
        const cellA = Math.sin(nx * 126 + Math.sin(ny * 42) * 1.6) * Math.cos(ny * 124 + Math.cos(nx * 39) * 1.6);
        const cellB = Math.sin((nx * 88 - ny * 76) + Math.sin(nx * 24) * 1.4);
        const mottling =
          0.5 + 0.5 * Math.sin(nx * 6.4 + Math.cos(ny * 5.8) * 1.2) * Math.cos(ny * 7.2 - nx * 2.4);
        const speck = hash2(x, y) * 0.08 - 0.04;
        shade = clamp01(0.42 + cellA * 0.13 + cellB * 0.07 + mottling * 0.24 + speck);
        grainFine = cellA * 0.08;
      } else {
        // Fine brushed anodized black aluminum micro-striations
        const brush = (hash1(y * 1.73 + 11.4) - 0.5) * 0.22;
        const longStreak = (hash2(Math.floor(x * 0.04), y) - 0.5) * 0.16;
        const sheen = 0.5 + 0.25 * Math.sin((nx * 1.3 + ny * 0.6) * Math.PI);
        shade = clamp01(sheen + brush + longStreak);
        grainFine = brush;
      }

      // Gentle edge vignette simulating natural material warmth/wear
      const edgeDist = Math.hypot((nx - 0.5) * 1.85, (ny - 0.5) * 1.85);
      const vig = 1 - smoothstep(0.62, 1.38, edgeDist) * (material === 'anodized_black' ? 0.12 : 0.08);

      let r: number;
      let g: number;
      let b: number;
      if (shade < 0.5) {
        const t = shade * 2;
        r = lerp(spec.grainDark[0], spec.baseRgb[0], t);
        g = lerp(spec.grainDark[1], spec.baseRgb[1], t);
        b = lerp(spec.grainDark[2], spec.baseRgb[2], t);
      } else {
        const t = (shade - 0.5) * 2;
        r = lerp(spec.baseRgb[0], spec.grainLight[0], t);
        g = lerp(spec.baseRgb[1], spec.grainLight[1], t);
        b = lerp(spec.baseRgb[2], spec.grainLight[2], t);
      }

      const off = (y * w + x) * 4;
      data[off] = Math.max(0, Math.min(255, Math.round((r + grainFine * 14) * vig)));
      data[off + 1] = Math.max(0, Math.min(255, Math.round((g + grainFine * 12) * vig)));
      data[off + 2] = Math.max(0, Math.min(255, Math.round((b + grainFine * 10) * vig)));
      data[off + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  if (material === 'saddle_leather') {
    // Subtle saddle-stitch border groove near perimeter
    const pad = Math.max(10, Math.round(Math.min(w, h) * 0.025));
    ctx.save();
    ctx.strokeStyle = 'rgba(62, 28, 10, 0.34)';
    ctx.lineWidth = Math.max(1.5, Math.min(w, h) * 0.003);
    ctx.setLineDash([Math.max(5, Math.round(w * 0.012)), Math.max(4, Math.round(w * 0.008))]);
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    ctx.restore();
  }

  return ctx.getImageData(0, 0, w, h).data;
}

function buildBurnedCanvas(
  canvas: HTMLCanvasElement,
  basePixels: Uint8ClampedArray,
  material: MaterialId,
  texW: number,
  texH: number,
  burnField: Float32Array,
  burnW: number,
  burnH: number,
  mode: EngraveMode,
  enhance: boolean,
): void {
  canvas.width = texW;
  canvas.height = texH;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(texW, texH);
  const out = img.data;
  const spec = MATERIAL_SPECS[material];
  const lineFreq = Math.max(40, burnH);

  for (let y = 0; y < texH; y++) {
    const gy = (y / Math.max(1, texH - 1)) * (burnH - 1);
    const y0 = Math.floor(gy);
    const y1 = Math.min(burnH - 1, y0 + 1);
    const fy = gy - y0;

    // Faint authentic CNC horizontal scanline micro-texture in raster modes
    const scanStripe =
      mode === 'halftone_pwm'
        ? 1.0
        : 0.94 + 0.06 * Math.cos(((y / Math.max(1, texH - 1)) * lineFreq - 0.5) * Math.PI * 2);

    for (let x = 0; x < texW; x++) {
      const gx = (x / Math.max(1, texW - 1)) * (burnW - 1);
      const x0 = Math.floor(gx);
      const x1 = Math.min(burnW - 1, x0 + 1);
      const fx = gx - x0;

      const b00 = burnField[y0 * burnW + x0];
      const b10 = burnField[y0 * burnW + x1];
      const b01 = burnField[y1 * burnW + x0];
      const b11 = burnField[y1 * burnW + x1];
      const bTop = b00 + (b10 - b00) * fx;
      const bBot = b01 + (b11 - b01) * fx;
      let burn = clamp01((bTop + (bBot - bTop) * fy) * scanStripe);

      if (enhance) {
        // Gentle reveal contrast punch without altering composition
        burn = clamp01(Math.pow(burn, 0.88) * 1.12);
      }

      const off = (y * texW + x) * 4;
      const br = basePixels[off];
      const bg = basePixels[off + 1];
      const bb = basePixels[off + 2];

      if (burn < 0.015) {
        out[off] = br;
        out[off + 1] = bg;
        out[off + 2] = bb;
        out[off + 3] = 255;
        continue;
      }

      // Slight organic modulation from underlying wood/leather density
      const grainFactor = spec.isAblation
        ? 0.94 + 0.06 * (br / 255)
        : 0.92 + 0.14 * (1 - (br * 0.299 + bg * 0.587 + bb * 0.114) / 255);
      const eff = clamp01(burn * grainFactor);

      let tr: number;
      let tg: number;
      let tb: number;
      if (eff < 0.52) {
        const t = eff / 0.52;
        tr = lerp(br, spec.burnMid[0], t);
        tg = lerp(bg, spec.burnMid[1], t);
        tb = lerp(bb, spec.burnMid[2], t);
      } else {
        const t = (eff - 0.52) / 0.48;
        tr = lerp(spec.burnMid[0], spec.burnDark[0], t);
        tg = lerp(spec.burnMid[1], spec.burnDark[1], t);
        tb = lerp(spec.burnMid[2], spec.burnDark[2], t);
      }

      out[off] = Math.max(0, Math.min(255, Math.round(tr)));
      out[off + 1] = Math.max(0, Math.min(255, Math.round(tg)));
      out[off + 2] = Math.max(0, Math.min(255, Math.round(tb)));
      out[off + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
}

// ─── Sobel Gradient Fallback + Contour Extraction ───
function computeSobelFallback(
  lum: Float32Array,
  w: number,
  h: number,
): { gradMag: Float32Array; tangentAngle: Float32Array } {
  const n = w * h;
  const gradMag = new Float32Array(n);
  const tangentAngle = new Float32Array(n);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx =
        -lum[i - w - 1] +
        lum[i - w + 1] -
        2 * lum[i - 1] +
        2 * lum[i + 1] -
        lum[i + w - 1] +
        lum[i + w + 1];
      const gy =
        -lum[i - w - 1] -
        2 * lum[i - w] -
        lum[i - w + 1] +
        lum[i + w - 1] +
        2 * lum[i + w] +
        lum[i + w + 1];
      gradMag[i] = Math.hypot(gx, gy);
      tangentAngle[i] = Math.atan2(gx, -gy);
    }
  }
  return { gradMag, tangentAngle };
}

interface ContourStroke {
  /** Interleaved normalized [x0, y0, x1, y1, ...] in [0..1] */
  pts: Float32Array;
  strength: number;
  length: number;
}

interface ContourSegmentFlat {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  strength: number;
  cumStart: number;
  cumEnd: number;
}

function extractContourSegments(
  sourceCanvas: HTMLCanvasElement,
  contrast: number,
): {
  strokes: ContourStroke[];
  segments: ContourSegmentFlat[];
  totalLen: number;
} {
  const srcW = Math.max(1, sourceCanvas.width);
  const srcH = Math.max(1, sourceCanvas.height);
  const aspect = srcW / srcH;
  const maxC = 196;
  const cw = aspect >= 1 ? maxC : Math.max(48, Math.round(maxC * aspect));
  const ch = aspect >= 1 ? Math.max(48, Math.round(maxC / aspect)) : maxC;

  const tmp = document.createElement('canvas');
  tmp.width = cw;
  tmp.height = ch;
  const tctx = tmp.getContext('2d')!;
  tctx.drawImage(sourceCanvas, 0, 0, cw, ch);
  const rgba = tctx.getImageData(0, 0, cw, ch).data;

  const lum = new Float32Array(cw * ch);
  for (let i = 0; i < cw * ch; i++) {
    const raw = (rgba[i * 4] * 0.299 + rgba[i * 4 + 1] * 0.587 + rgba[i * 4 + 2] * 0.114) / 255;
    lum[i] = clamp01((raw - 0.5) * contrast + 0.5);
  }

  // Light 3x3 box smooth to suppress single-pixel noise before Sobel
  const smoothLum = new Float32Array(cw * ch);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      let sum = 0;
      let cnt = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= ch) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= cw) continue;
          sum += lum[yy * cw + xx];
          cnt++;
        }
      }
      smoothLum[y * cw + x] = sum / Math.max(1, cnt);
    }
  }

  const grad = wasmPaintGradientField(smoothLum, cw, ch) ?? computeSobelFallback(smoothLum, cw, ch);
  const mag = grad.gradMag;

  let maxMag = 0.001;
  for (let i = 0; i < mag.length; i++) {
    if (mag[i] > maxMag) maxMag = mag[i];
  }

  const normThresh = Math.max(0.11, 0.19 - (contrast - 1.0) * 0.04);
  const visited = new Uint8Array(cw * ch);
  const ridge = new Uint8Array(cw * ch);

  // Thin edge candidates using directional ridge suppression along dominant gradient axis
  for (let y = 1; y < ch - 1; y++) {
    for (let x = 1; x < cw - 1; x++) {
      const idx = y * cw + x;
      const m = mag[idx] / maxMag;
      if (m < normThresh) continue;
      // Tangent angle is perpendicular to gradient; gradient normal is tangent + PI/2
      const ang = grad.tangentAngle[idx] + Math.PI * 0.5;
      const nx = Math.round(Math.cos(ang));
      const ny = Math.round(Math.sin(ang));
      const mA = mag[(y + ny) * cw + (x + nx)] / maxMag;
      const mB = mag[(y - ny) * cw + (x - nx)] / maxMag;
      if (m >= mA && m >= mB) {
        ridge[idx] = 1;
      }
    }
  }

  // Trace connected 8-neighbor contour polylines starting from strongest edges
  const seeds: number[] = [];
  for (let y = 1; y < ch - 1; y++) {
    for (let x = 1; x < cw - 1; x++) {
      const idx = y * cw + x;
      if (ridge[idx]) seeds.push(idx);
    }
  }
  seeds.sort((a, b) => mag[b] - mag[a]);

  const rawStrokes: ContourStroke[] = [];
  const dirX = [1, 1, 0, -1, -1, -1, 0, 1];
  const dirY = [0, 1, 1, 1, 0, -1, -1, -1];

  for (let s = 0; s < seeds.length; s++) {
    const startIdx = seeds[s];
    if (visited[startIdx]) continue;
    const ptsArr: number[] = [];
    let cx = startIdx % cw;
    let cy = Math.floor(startIdx / cw);
    let prevDx = 0;
    let prevDy = 0;
    let sumStrength = 0;
    let steps = 0;
    let strokeLen = 0;

    while (steps < 120) {
      const idx = cy * cw + cx;
      visited[idx] = 1;
      const nx = cx / Math.max(1, cw - 1);
      const ny = cy / Math.max(1, ch - 1);
      if (ptsArr.length >= 2) {
        const lx = ptsArr[ptsArr.length - 2];
        const ly = ptsArr[ptsArr.length - 1];
        strokeLen += Math.hypot(nx - lx, ny - ly);
      }
      ptsArr.push(nx, ny);
      sumStrength += mag[idx] / maxMag;
      steps++;

      let bestIdx = -1;
      let bestScore = -1;
      let bestDx = 0;
      let bestDy = 0;
      for (let d = 0; d < 8; d++) {
        const tx = cx + dirX[d];
        const ty = cy + dirY[d];
        if (tx <= 0 || tx >= cw - 1 || ty <= 0 || ty >= ch - 1) continue;
        const nIdx = ty * cw + tx;
        if (visited[nIdx] || !ridge[nIdx]) continue;
        let score = mag[nIdx] / maxMag;
        if (prevDx !== 0 || prevDy !== 0) {
          const dot = (dirX[d] * prevDx + dirY[d] * prevDy) / (Math.hypot(dirX[d], dirY[d]) * Math.hypot(prevDx, prevDy));
          score += dot * 0.28;
        }
        if (score > bestScore) {
          bestScore = score;
          bestIdx = nIdx;
          bestDx = dirX[d];
          bestDy = dirY[d];
        }
      }
      if (bestIdx < 0) break;
      cx = bestIdx % cw;
      cy = Math.floor(bestIdx / cw);
      prevDx = bestDx;
      prevDy = bestDy;
    }

    if (ptsArr.length >= 6) {
      rawStrokes.push({
        pts: Float32Array.from(ptsArr),
        strength: clamp01((sumStrength / Math.max(1, steps)) * 1.35),
        length: Math.max(0.001, strokeLen),
      });
    }
    if (rawStrokes.length >= 900) break;
  }

  // Greedy nearest-neighbor stroke chaining so the laser head moves organically across edges
  const ordered: ContourStroke[] = [];
  if (rawStrokes.length > 0) {
    const used = new Uint8Array(rawStrokes.length);
    let curIdx = 0;
    // Start near top-left edge for natural CNC origin entry
    let bestTop = Infinity;
    for (let i = 0; i < rawStrokes.length; i++) {
      const score = rawStrokes[i].pts[0] * 0.6 + rawStrokes[i].pts[1];
      if (score < bestTop) {
        bestTop = score;
        curIdx = i;
      }
    }
    let curX = rawStrokes[curIdx].pts[0];
    let curY = rawStrokes[curIdx].pts[1];
    for (let step = 0; step < rawStrokes.length; step++) {
      let bestI = -1;
      let bestD2 = Infinity;
      let rev = false;
      for (let i = 0; i < rawStrokes.length; i++) {
        if (used[i]) continue;
        const pts = rawStrokes[i].pts;
        const dx0 = pts[0] - curX;
        const dy0 = pts[1] - curY;
        const d0 = dx0 * dx0 + dy0 * dy0;
        if (d0 < bestD2) {
          bestD2 = d0;
          bestI = i;
          rev = false;
        }
        const ex = pts[pts.length - 2];
        const ey = pts[pts.length - 1];
        const dx1 = ex - curX;
        const dy1 = ey - curY;
        const d1 = dx1 * dx1 + dy1 * dy1;
        if (d1 < bestD2) {
          bestD2 = d1;
          bestI = i;
          rev = true;
        }
      }
      if (bestI < 0) break;
      used[bestI] = 1;
      const st = rawStrokes[bestI];
      if (rev) {
        const revPts = new Float32Array(st.pts.length);
        const cnt = st.pts.length / 2;
        for (let k = 0; k < cnt; k++) {
          const srcOff = (cnt - 1 - k) * 2;
          revPts[k * 2] = st.pts[srcOff];
          revPts[k * 2 + 1] = st.pts[srcOff + 1];
        }
        ordered.push({ pts: revPts, strength: st.strength, length: st.length });
        curX = revPts[revPts.length - 2];
        curY = revPts[revPts.length - 1];
      } else {
        ordered.push(st);
        curX = st.pts[st.pts.length - 2];
        curY = st.pts[st.pts.length - 1];
      }
    }
  }

  // Flatten into segments with cumulative weighted length (including travel hop cost)
  const segments: ContourSegmentFlat[] = [];
  let acc = 0;
  let prevX = 0;
  let prevY = 0;
  let first = true;
  for (let i = 0; i < ordered.length && segments.length < MAX_CONTOUR_SEGMENTS; i++) {
    const st = ordered[i];
    const cnt = st.pts.length / 2;
    // Subsample every 2nd vertex on very dense contours to keep segments crisp & fast
    const stride = cnt > 24 ? 2 : 1;
    let lastX = st.pts[0];
    let lastY = st.pts[1];
    if (!first) {
      acc += Math.hypot(lastX - prevX, lastY - prevY) * 0.25;
    }
    first = false;
    for (let k = stride; k < cnt && segments.length < MAX_CONTOUR_SEGMENTS; k += stride) {
      const x1 = st.pts[k * 2];
      const y1 = st.pts[k * 2 + 1];
      const segLen = Math.max(0.001, Math.hypot(x1 - lastX, y1 - lastY));
      segments.push({
        x0: lastX,
        y0: lastY,
        x1,
        y1,
        strength: st.strength,
        cumStart: acc,
        cumEnd: acc + segLen,
      });
      acc += segLen;
      lastX = x1;
      lastY = y1;
    }
    prevX = lastX;
    prevY = lastY;
  }

  return {
    strokes: ordered,
    segments,
    totalLen: Math.max(0.001, acc),
  };
}

// ─── Engraving Plan Data Structure ───
interface EngravePlan {
  id: number;
  sourceCanvas: HTMLCanvasElement;
  mode: EngraveMode;
  resolution: number;
  contrast: number;
  gridW: number;
  gridH: number;
  halftoneW: number;
  halftoneH: number;
  texW: number;
  texH: number;
  slabAspect: number;
  /** Pyrography burn intensity [0..1] (1 = darkest source pixel) */
  burnPyro: Float32Array;
  /** Ablation burn intensity [0..1] (1 = brightest source pixel) */
  burnAblate: Float32Array;
  /** Halftone cell burn intensities */
  htPyro: Float32Array;
  htAblate: Float32Array;
  /** Cumulative step cost for smooth boustrophedon traversal (length = rows * cols + 1) */
  rasterCumPyro: Float64Array;
  rasterCumAblate: Float64Array;
  htCumPyro: Float64Array;
  htCumAblate: Float64Array;
  /** Contour segments for contour_scan Pass 1 */
  contourSegments: ContourSegmentFlat[];
  contourTotalLen: number;
  contourStrokeCount: number;
}

interface LaserSample {
  /** Normalized beam XY on slab [0..1] */
  nx: number;
  ny: number;
  /** Burn power at tip [0..1] */
  power: number;
  /** Instantaneous pass code: 0 = contour, 1 = raster, 2 = halftone */
  passCode: 0 | 1 | 2;
  /** Current row index (1-based) */
  rowIdx: number;
  /** Total rows */
  rowCount: number;
  /** Completed raster/halftone step index */
  cellIdx: number;
  /** Completed contour segment index */
  contourIdx: number;
  /** Normalized active progress [0..1] */
  rawP: number;
  /** Horizontal travel direction (+1 or -1) for stepper hum pitch subtlety */
  dirX: number;
}

function shapeContrast(luma: number, contrast: number): number {
  const c = (luma - 0.5) * contrast + 0.5;
  return clamp01(c);
}

function buildPlan(
  planId: number,
  sourceCanvas: HTMLCanvasElement,
  mode: EngraveMode,
  resolution: number,
  contrast: number,
): EngravePlan {
  const srcW = Math.max(1, sourceCanvas.width);
  const srcH = Math.max(1, sourceCanvas.height);
  const slabAspect = Math.max(0.35, Math.min(3.2, srcW / srcH));

  const gridW = slabAspect >= 1 ? resolution : Math.max(24, Math.round(resolution * slabAspect));
  const gridH = slabAspect >= 1 ? Math.max(24, Math.round(resolution / slabAspect)) : resolution;

  // Texture dimensions capped crisply at 1024 on the long side
  const maxTex = 1024;
  const texW = slabAspect >= 1 ? maxTex : Math.max(256, Math.round(maxTex * slabAspect));
  const texH = slabAspect >= 1 ? Math.max(256, Math.round(maxTex / slabAspect)) : maxTex;

  const sampleC = document.createElement('canvas');
  sampleC.width = gridW;
  sampleC.height = gridH;
  const sctx = sampleC.getContext('2d')!;
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(sourceCanvas, 0, 0, gridW, gridH);
  const px = sctx.getImageData(0, 0, gridW, gridH).data;

  const cellCount = gridW * gridH;
  const burnPyro = new Float32Array(cellCount);
  const burnAblate = new Float32Array(cellCount);
  for (let i = 0; i < cellCount; i++) {
    const rawLum = (px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114) / 255;
    const cLum = shapeContrast(rawLum, contrast);
    // Slight gamma shaping keeps wood highlights airy and shadows deeply etched
    burnPyro[i] = clamp01(Math.pow(1 - cLum, 1.12));
    burnAblate[i] = clamp01(Math.pow(cLum, 1.05));
  }

  // Boustrophedon cumulative travel costs (slightly faster over empty regions)
  const buildRasterCum = (field: Float32Array): Float64Array => {
    const cum = new Float64Array(cellCount + 1);
    let acc = 0;
    let idx = 0;
    for (let r = 0; r < gridH; r++) {
      const ltr = (r & 1) === 0;
      for (let k = 0; k < gridW; k++) {
        const c = ltr ? k : gridW - 1 - k;
        const b = field[r * gridW + c];
        acc += 0.58 + 0.42 * b;
        idx++;
        cum[idx] = acc;
      }
    }
    return cum;
  };
  const rasterCumPyro = buildRasterCum(burnPyro);
  const rasterCumAblate = buildRasterCum(burnAblate);

  // Halftone PWM grid (coarser so individual crisp circular laser dots read sharply!)
  const htMax = Math.max(34, Math.min(92, Math.round(resolution * 0.62)));
  const halftoneW = slabAspect >= 1 ? htMax : Math.max(20, Math.round(htMax * slabAspect));
  const halftoneH = slabAspect >= 1 ? Math.max(20, Math.round(htMax / slabAspect)) : htMax;
  const htCanvas = document.createElement('canvas');
  htCanvas.width = halftoneW;
  htCanvas.height = halftoneH;
  const hctx = htCanvas.getContext('2d')!;
  hctx.imageSmoothingEnabled = true;
  hctx.imageSmoothingQuality = 'high';
  hctx.drawImage(sourceCanvas, 0, 0, halftoneW, halftoneH);
  const hpx = hctx.getImageData(0, 0, halftoneW, halftoneH).data;
  const htCount = halftoneW * halftoneH;
  const htPyro = new Float32Array(htCount);
  const htAblate = new Float32Array(htCount);
  for (let i = 0; i < htCount; i++) {
    const rawLum = (hpx[i * 4] * 0.299 + hpx[i * 4 + 1] * 0.587 + hpx[i * 4 + 2] * 0.114) / 255;
    const cLum = shapeContrast(rawLum, contrast);
    htPyro[i] = clamp01(Math.pow(1 - cLum, 1.06));
    htAblate[i] = clamp01(Math.pow(cLum, 1.04));
  }
  const buildHtCum = (field: Float32Array): Float64Array => {
    const cum = new Float64Array(htCount + 1);
    let acc = 0;
    let idx = 0;
    for (let r = 0; r < halftoneH; r++) {
      const ltr = (r & 1) === 0;
      for (let k = 0; k < halftoneW; k++) {
        const c = ltr ? k : halftoneW - 1 - k;
        const b = field[r * halftoneW + c];
        acc += b < 0.04 ? 0.35 : 0.72 + 0.28 * b;
        idx++;
        cum[idx] = acc;
      }
    }
    return cum;
  };
  const htCumPyro = buildHtCum(htPyro);
  const htCumAblate = buildHtCum(htAblate);

  let contourSegments: ContourSegmentFlat[] = [];
  let contourTotalLen = 1;
  let contourStrokeCount = 0;
  if (mode === 'contour_scan') {
    const res = extractContourSegments(sourceCanvas, contrast);
    contourSegments = res.segments;
    contourTotalLen = res.totalLen;
    contourStrokeCount = res.strokes.length;
  }

  return {
    id: planId,
    sourceCanvas,
    mode,
    resolution,
    contrast,
    gridW,
    gridH,
    halftoneW,
    halftoneH,
    texW,
    texH,
    slabAspect,
    burnPyro,
    burnAblate,
    htPyro,
    htAblate,
    rasterCumPyro,
    rasterCumAblate,
    htCumPyro,
    htCumAblate,
    contourSegments,
    contourTotalLen,
    contourStrokeCount,
  };
}

function binarySearchCum(cum: Float64Array, target: number): number {
  let lo = 0;
  let hi = cum.length - 2;
  if (hi <= 0) return 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cum[mid] <= target) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function evaluatePlanSample(plan: EngravePlan, rawP: number, isAblation: boolean): LaserSample {
  const p = clamp01(rawP);
  const burnField = isAblation ? plan.burnAblate : plan.burnPyro;
  const htField = isAblation ? plan.htAblate : plan.htPyro;
  const rasterCum = isAblation ? plan.rasterCumAblate : plan.rasterCumPyro;
  const htCum = isAblation ? plan.htCumAblate : plan.htCumPyro;
  const atStart = p <= 0.0001;

  if (plan.mode === 'contour_scan' && plan.contourSegments.length > 0 && p < CONTOUR_PASS_FRAC) {
    const u = p / CONTOUR_PASS_FRAC;
    const targetLen = u * plan.contourTotalLen;
    const segs = plan.contourSegments;
    let lo = 0;
    let hi = segs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (segs[mid].cumEnd < targetLen) lo = mid + 1;
      else hi = mid;
    }
    const seg = segs[lo];
    const span = Math.max(1e-6, seg.cumEnd - seg.cumStart);
    const localT = clamp01((targetLen - seg.cumStart) / span);
    const nx = lerp(seg.x0, seg.x1, localT);
    const ny = lerp(seg.y0, seg.y1, localT);
    return {
      nx,
      ny,
      power: clamp01(0.55 + seg.strength * 0.45),
      passCode: 0,
      rowIdx: 1,
      rowCount: plan.gridH,
      cellIdx: 0,
      contourIdx: atStart ? 0 : lo + 1,
      rawP: p,
      dirX: seg.x1 >= seg.x0 ? 1 : -1,
    };
  }

  if (plan.mode === 'halftone_pwm') {
    const cols = plan.halftoneW;
    const rows = plan.halftoneH;
    const total = cols * rows;
    const target = p * htCum[total];
    const idx = p >= 0.9999 ? total - 1 : binarySearchCum(htCum, target);
    const row = Math.floor(idx / cols);
    const inRow = idx - row * cols;
    const ltr = (row & 1) === 0;
    const col = ltr ? inRow : cols - 1 - inRow;
    const nx = (col + 0.5) / cols;
    const ny = (row + 0.5) / rows;
    const b = htField[row * cols + col];
    return {
      nx,
      ny,
      power: atStart || b < 0.04 ? 0.0 : clamp01(0.28 + b * 0.72),
      passCode: 2,
      rowIdx: Math.min(rows, row + 1),
      rowCount: rows,
      cellIdx: atStart ? 0 : p >= 0.9999 ? total : idx + 1,
      contourIdx: 0,
      rawP: p,
      dirX: ltr ? 1 : -1,
    };
  }

  // Boustrophedon raster (or Pass 2 of contour_scan)
  const rasterU =
    plan.mode === 'contour_scan' && plan.contourSegments.length > 0
      ? clamp01((p - CONTOUR_PASS_FRAC) / (1 - CONTOUR_PASS_FRAC))
      : p;
  const cols = plan.gridW;
  const rows = plan.gridH;
  const total = cols * rows;
  const target = rasterU * rasterCum[total];
  const idx = rasterU >= 0.9999 ? total - 1 : binarySearchCum(rasterCum, target);
  const segSpan = Math.max(1e-6, rasterCum[idx + 1] - rasterCum[idx]);
  const frac = rasterU >= 0.9999 ? 1 : clamp01((target - rasterCum[idx]) / segSpan);
  const row = Math.floor(idx / cols);
  const inRow = idx - row * cols;
  const ltr = (row & 1) === 0;
  const col = ltr ? inRow : cols - 1 - inRow;
  const nx = ltr ? (col + frac) / cols : (col + (1 - frac)) / cols;
  const ny = (row + 0.5) / rows;
  const b = burnField[row * cols + col];
  return {
    nx: clamp01(nx),
    ny: clamp01(ny),
    power: atStart || b < 0.03 ? 0.0 : clamp01(0.18 + b * 0.82),
    passCode: 1,
    rowIdx: Math.min(rows, row + 1),
    rowCount: rows,
    cellIdx: rasterU <= 0.0001 ? 0 : rasterU >= 0.9999 ? total : idx + 1,
    contourIdx: plan.contourSegments.length,
    rawP: p,
    dirX: ltr ? 1 : -1,
  };
}

// ─── Web Audio ASMR Synth (Live + Offline 48 kHz) ───
let cachedNoiseBuf: AudioBuffer | null = null;
let cachedNoiseSr = 0;
const masterCompMap = new WeakMap<BaseAudioContext, DynamicsCompressorNode>();

function getMasterOutput(ctx: BaseAudioContext): AudioNode {
  let comp = masterCompMap.get(ctx);
  if (!comp) {
    comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-5, 0);
    comp.knee.setValueAtTime(6, 0);
    comp.ratio.setValueAtTime(4, 0);
    comp.attack.setValueAtTime(0.004, 0);
    comp.release.setValueAtTime(0.07, 0);
    comp.connect(ctx.destination);
    masterCompMap.set(ctx, comp);
  }
  return comp;
}

function getLaserNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (cachedNoiseBuf && cachedNoiseSr === ctx.sampleRate && ctx instanceof AudioContext) {
    return cachedNoiseBuf;
  }
  const len = Math.floor(ctx.sampleRate * 0.9);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.96 * b0 + w * 0.06;
    b1 = 0.80 * b1 + w * 0.24;
    ch[i] = Math.max(-1, Math.min(1, (b0 + b1 + w * 0.48) * 0.92));
  }
  if (ctx instanceof AudioContext) {
    cachedNoiseBuf = buf;
    cachedNoiseSr = ctx.sampleRate;
  }
  return buf;
}

function scheduleLaserGrain(
  ctx: BaseAudioContext,
  noiseBuf: AudioBuffer,
  when: number,
  durSec: number,
  burnPower: number,
  spec: MaterialSpec,
  vol: number,
  jitter: number,
  dirX: number,
  isContour: boolean,
): void {
  if (vol <= 0.004) return;
  const dur = Math.max(0.025, durSec);
  const out = getMasterOutput(ctx);
  const end = when + dur;

  // 1) Subtle CNC stepper motor hum (quiet dual harmonic tone shifting on X reversal)
  const stepperHz = (isContour ? 205 : 158) + (dirX > 0 ? 12 : -10) + (jitter - 1) * 34;
  const humOsc = ctx.createOscillator();
  const humFilt = ctx.createBiquadFilter();
  const humEnv = ctx.createGain();
  humOsc.type = 'triangle';
  humOsc.frequency.setValueAtTime(Math.max(80, stepperHz), when);
  humFilt.type = 'lowpass';
  humFilt.frequency.setValueAtTime(420, when);
  const humGain = vol * (isContour ? 0.030 : 0.022);
  humEnv.gain.setValueAtTime(0.0001, when);
  humEnv.gain.linearRampToValueAtTime(humGain, when + 0.008);
  humEnv.gain.exponentialRampToValueAtTime(0.0001, end);
  humOsc.connect(humFilt);
  humFilt.connect(humEnv);
  humEnv.connect(out);
  humOsc.start(when);
  humOsc.stop(end + 0.015);

  if (ctx instanceof AudioContext) {
    humOsc.onended = () => {
      try {
        humOsc.disconnect();
        humFilt.disconnect();
        humEnv.disconnect();
      } catch {
        // ignore
      }
    };
  }

  // 2) High-frequency laser crackle / sizzle gated strictly by burn darkness at active XY tip
  if (burnPower > 0.06) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(spec.audioFreqHz * (0.9 + jitter * 0.2), when);
    bp.Q.setValueAtTime(spec.audioQ, when);

    const crackleEnv = ctx.createGain();
    const sizzleGain = vol * (spec.isAblation ? 0.14 : 0.16) * Math.pow(burnPower, 0.85);
    crackleEnv.gain.setValueAtTime(0.0001, when);
    crackleEnv.gain.linearRampToValueAtTime(sizzleGain, when + 0.004);
    crackleEnv.gain.exponentialRampToValueAtTime(0.0001, end);

    src.connect(bp);
    bp.connect(crackleEnv);
    crackleEnv.connect(out);
    const off = Math.random() * Math.max(0.04, noiseBuf.duration - dur - 0.02);
    src.start(when, off, dur + 0.01);

    if (ctx instanceof AudioContext) {
      src.onended = () => {
        try {
          src.disconnect();
          bp.disconnect();
          crackleEnv.disconnect();
        } catch {
          // ignore
        }
      };
    }
  }
}

async function renderOfflineLaserAudio(opts: {
  plan: EngravePlan | null;
  durationSec: number;
  holdSec: number;
  soundVol: number;
  material: MaterialId;
}): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const vol = Math.max(0, Math.min(1, opts.soundVol / 100));
  if (vol <= 0.005) return null;
  const sr = 48000;
  const total = Math.max(1, opts.durationSec);
  const ctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr);
  const out = getMasterOutput(ctx);
  const noiseBuf = getLaserNoiseBuffer(ctx);
  const activeDur = Math.max(0.4, total - Math.max(0.1, opts.holdSec));
  const spec = MATERIAL_SPECS[opts.material];

  const stepSec = 1 / 18;
  let idx = 0;
  for (let t = 0.0; t < activeDur - 0.04; t += stepSec) {
    const rawP = clamp01(t / activeDur);
    let burnPower = 0.55;
    let dirX = 1;
    let isContour = false;
    if (opts.plan) {
      const sample = evaluatePlanSample(opts.plan, rawP, spec.isAblation);
      burnPower = sample.power;
      dirX = sample.dirX;
      isContour = sample.passCode === 0;
    }
    const jit = 0.88 + hash1(idx * 1.91 + 0.3) * 0.24;
    const dur = Math.min(stepSec * 1.25, Math.max(0.025, activeDur - t));
    scheduleLaserGrain(ctx, noiseBuf, t, dur, burnPower, spec, vol, jit, dirX, isContour);
    idx++;
  }

  // Warm reveal chord
  const chordStart = Math.max(0.1, activeDur);
  [293.66, 369.99, 440.0, 587.33].forEach((f, ci) => {
    const start = chordStart + ci * 0.055;
    if (start >= total - 0.1) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(vol * 0.055, start + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, Math.min(total, start + 0.95));
    osc.connect(env);
    env.connect(out);
    osc.start(start);
    osc.stop(Math.min(total, start + 1.0));
  });

  return ctx.startRendering();
}

// ─── 3D CNC Laser Engraver Lab Controller ───
function createLaserEtchRenderer(): LabRendererHandle {
  let plan: EngravePlan | null = null;
  let planCounter = 0;

  let renderer: THREE.WebGLRenderer | null = null;
  let pmrem: THREE.PMREMGenerator | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let keyLight: THREE.DirectionalLight | null = null;
  let rimLight: THREE.DirectionalLight | null = null;
  let hemiLight: THREE.HemisphereLight | null = null;
  let beamLight: THREE.PointLight | null = null;

  let deskTex: THREE.CanvasTexture | null = null;
  let honeycombTex: THREE.CanvasTexture | null = null;
  let rulerTex: THREE.CanvasTexture | null = null;
  let smokeSpriteTex: THREE.CanvasTexture | null = null;
  let spotGlowTex: THREE.CanvasTexture | null = null;

  let frameGroup: THREE.Group | null = null;
  let workSlabGroup: THREE.Group | null = null;
  let slabTopMat: THREE.MeshPhysicalMaterial | null = null;
  let slabSideMat: THREE.MeshStandardMaterial | null = null;
  let slabBottomMat: THREE.MeshStandardMaterial | null = null;
  let frameLedMat: THREE.MeshStandardMaterial | null = null;

  let gantryGroup: THREE.Group | null = null;
  let xBeamGroup: THREE.Group | null = null;
  let laserHeadGroup: THREE.Group | null = null;
  let lensMat: THREE.MeshBasicMaterial | null = null;
  let headLedMat: THREE.MeshStandardMaterial | null = null;
  let shieldMat: THREE.MeshPhysicalMaterial | null = null;

  let beamGroup: THREE.Group | null = null;
  let beamOuterMat: THREE.MeshBasicMaterial | null = null;
  let beamInnerMat: THREE.MeshBasicMaterial | null = null;
  let hitSpotMat: THREE.MeshBasicMaterial | null = null;
  let hitSpotMesh: THREE.Mesh | null = null;

  let sparkMesh: THREE.InstancedMesh | null = null;
  let sparkMat: THREE.MeshBasicMaterial | null = null;
  let smokeMesh: THREE.InstancedMesh | null = null;
  let smokeMat: THREE.MeshBasicMaterial | null = null;

  // Dynamic offscreen work canvases
  const baseCanvas = document.createElement('canvas');
  const burnedCanvas = document.createElement('canvas');
  const workCanvas = document.createElement('canvas');
  const emberCanvas = document.createElement('canvas');
  let basePixels: Uint8ClampedArray | null = null;
  let workTex: THREE.CanvasTexture | null = null;
  let emberTex: THREE.CanvasTexture | null = null;

  // Tracked state for incremental deterministic drawing + rebuilds
  let workW = 3.0;
  let workD = 3.0;
  let frameW = 3.92;
  let frameD = 3.92;
  let lastBuiltFrameKey = '';
  let lastBaseMatKey = '';
  let lastBurnedKey = '';
  let lastBgKey = '';
  let lastBeamKey = '';
  let lastMatThemeKey = '';

  let drawnPlanId = -1;
  let drawnMaterial: MaterialId = 'oak_wood';
  let drawnMode: EngraveMode = 'boustrophedon_raster';
  let drawnEnhance = false;
  let drawnIsPreview = false;
  let lastDrawnCellIdx = 0;
  let lastDrawnContourIdx = 0;

  // Audio playback tracking
  let lastAudioBucket = -1;
  let lastAudioTime = -1;

  const dummy = new THREE.Object3D();
  const colorScratch = new THREE.Color();
  const upVec = new THREE.Vector3(0, 1, 0);
  const velVec = new THREE.Vector3();

  const ensureScene = (w: number, h: number) => {
    if (renderer && scene && camera) return;

    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(w, h, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(DEFAULT_BG_HEX);
    scene.fog = new THREE.Fog(DEFAULT_BG_HEX, 15, 36);

    pmrem = new THREE.PMREMGenerator(renderer);
    envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.62;

    camera = new THREE.PerspectiveCamera(42, w / Math.max(1, h), 0.1, 70);

    hemiLight = new THREE.HemisphereLight('#fff4e6', '#23262e', 0.72);
    scene.add(hemiLight);

    keyLight = new THREE.DirectionalLight('#fff2df', 1.48);
    keyLight.position.set(4.8, 9.5, 5.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -5.5;
    keyLight.shadow.camera.right = 5.5;
    keyLight.shadow.camera.top = 5.5;
    keyLight.shadow.camera.bottom = -5.5;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    rimLight = new THREE.DirectionalLight('#9ec5ff', 0.64);
    rimLight.position.set(-5.2, 4.8, -5.0);
    scene.add(rimLight);

    beamLight = new THREE.PointLight('#ff9a3c', 0, 3.8, 1.8);
    beamLight.position.set(0, PIECE_TOP_Y + 0.14, 0);
    scene.add(beamLight);

    deskTex = configureCanvasTexture(new THREE.CanvasTexture(makeWorkbenchTexture()), renderer, {
      repeat: [5, 5],
      isSrgb: true,
    });
    honeycombTex = configureCanvasTexture(new THREE.CanvasTexture(makeHoneycombTexture()), renderer, {
      repeat: [2.2, 2.2],
      isSrgb: true,
    });
    rulerTex = configureCanvasTexture(new THREE.CanvasTexture(makeRulerScaleTexture()), renderer, {
      isSrgb: true,
    });
    smokeSpriteTex = configureCanvasTexture(new THREE.CanvasTexture(makeSmokeSpriteCanvas()), renderer, {
      isSrgb: true,
      forceLinear: true,
    });
    spotGlowTex = configureCanvasTexture(new THREE.CanvasTexture(makeSpotGlowCanvas()), renderer, {
      isSrgb: true,
      forceLinear: true,
    });

    const deskMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 46),
      new THREE.MeshStandardMaterial({
        map: deskTex,
        color: '#b8bdc6',
        roughness: 0.78,
        metalness: 0.08,
      }),
    );
    deskMesh.rotation.x = -Math.PI * 0.5;
    deskMesh.position.y = 0;
    deskMesh.receiveShadow = true;
    scene.add(deskMesh);

    frameGroup = new THREE.Group();
    scene.add(frameGroup);

    workSlabGroup = new THREE.Group();
    scene.add(workSlabGroup);

    gantryGroup = new THREE.Group();
    scene.add(gantryGroup);

    beamGroup = new THREE.Group();
    const beamLen = NOZZLE_TIP_Y - PIECE_TOP_Y;
    beamOuterMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.008, beamLen, 16, 1, true),
      beamOuterMat,
    );
    beamOuter.position.y = PIECE_TOP_Y + beamLen * 0.5;
    beamGroup.add(beamOuter);

    beamInnerMat = new THREE.MeshBasicMaterial({
      color: '#f0f9ff',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beamInner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.003, beamLen, 10, 1, true),
      beamInnerMat,
    );
    beamInner.position.y = PIECE_TOP_Y + beamLen * 0.5;
    beamGroup.add(beamInner);

    hitSpotMat = new THREE.MeshBasicMaterial({
      map: spotGlowTex,
      color: '#fff4cf',
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    hitSpotMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), hitSpotMat);
    hitSpotMesh.rotation.x = -Math.PI * 0.5;
    hitSpotMesh.position.y = PIECE_TOP_Y + 0.006;
    beamGroup.add(hitSpotMesh);
    scene.add(beamGroup);

    // Deterministic incandescent sparks (instanced stretched octahedrons)
    const sparkGeo = new THREE.OctahedronGeometry(0.014, 0);
    sparkMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, SPARK_COUNT);
    sparkMesh.frustumCulled = false;
    sparkMesh.count = 0;
    scene.add(sparkMesh);

    // Deterministic rising smoke puffs (billboarded soft cloud quads)
    const smokeGeo = new THREE.PlaneGeometry(0.42, 0.42);
    smokeMat = new THREE.MeshBasicMaterial({
      map: smokeSpriteTex,
      color: '#e5ddd3',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, SMOKE_COUNT);
    smokeMesh.frustumCulled = false;
    smokeMesh.count = 0;
    scene.add(smokeMesh);
  };

  const buildRigGeometry = (aspect: number) => {
    if (!frameGroup || !workSlabGroup || !gantryGroup || !renderer) return;

    const area = 8.8;
    let ww = Math.sqrt(area * aspect);
    let wd = ww / aspect;
    if (ww > 3.55) {
      ww = 3.55;
      wd = ww / aspect;
    }
    if (wd > 3.55) {
      wd = 3.55;
      ww = wd * aspect;
    }
    workW = ww;
    workD = wd;
    frameW = workW + 0.96;
    frameD = workD + 0.96;

    const key = `${workW.toFixed(3)}x${workD.toFixed(3)}`;
    if (key === lastBuiltFrameKey) return;
    lastBuiltFrameKey = key;

    const keepTex = new Set<THREE.Texture>();
    if (honeycombTex) keepTex.add(honeycombTex);
    if (rulerTex) keepTex.add(rulerTex);
    if (workTex) keepTex.add(workTex);
    if (emberTex) keepTex.add(emberTex);

    disposeObject3DTree(frameGroup, keepTex);
    frameGroup.clear();
    disposeObject3DTree(workSlabGroup, keepTex);
    workSlabGroup.clear();
    disposeObject3DTree(gantryGroup, keepTex);
    gantryGroup.clear();

    // Reset references disposed above so they are recreated cleanly (textures in keepTex survive)
    slabTopMat = null;
    slabSideMat = null;
    slabBottomMat = null;
    frameLedMat = null;
    lensMat = null;
    headLedMat = null;
    shieldMat = null;
    lastBeamKey = '';
    lastMatThemeKey = '';

    // ── Aluminum 2020 V-Slot CNC Frame ──
    const aluDark = new THREE.MeshStandardMaterial({
      color: '#2c313a',
      roughness: 0.34,
      metalness: 0.82,
    });
    const aluSilver = new THREE.MeshStandardMaterial({
      color: '#98a1ae',
      roughness: 0.28,
      metalness: 0.88,
    });
    const grooveMat = new THREE.MeshStandardMaterial({
      color: '#12151a',
      roughness: 0.65,
      metalness: 0.35,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#141519',
      roughness: 0.88,
      metalness: 0.04,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#c99b43',
      roughness: 0.32,
      metalness: 0.85,
    });

    const railT = 0.20;
    const railH = 0.22;
    const footH = 0.05;
    const railY = footH + railH * 0.5;

    // 4 rubber leveling feet
    const footGeo = new THREE.CylinderGeometry(0.11, 0.12, footH, 16);
    const footOffsets: Array<[number, number]> = [
      [-frameW * 0.5 + railT * 0.5, -frameD * 0.5 + railT * 0.5],
      [frameW * 0.5 - railT * 0.5, -frameD * 0.5 + railT * 0.5],
      [-frameW * 0.5 + railT * 0.5, frameD * 0.5 - railT * 0.5],
      [frameW * 0.5 - railT * 0.5, frameD * 0.5 - railT * 0.5],
    ];
    for (const [fx, fz] of footOffsets) {
      const foot = new THREE.Mesh(footGeo, rubberMat);
      foot.position.set(fx, footH * 0.5, fz);
      foot.castShadow = true;
      foot.receiveShadow = true;
      frameGroup.add(foot);
    }

    // Left / Right Y-axis rails
    const yRailGeo = new THREE.BoxGeometry(railT, railH, frameD);
    const yGrooveGeo = new THREE.BoxGeometry(railT + 0.008, 0.04, frameD - 0.12);
    for (const side of [-1, 1]) {
      const rx = side * (frameW * 0.5 - railT * 0.5);
      const rail = new THREE.Mesh(yRailGeo, aluDark);
      rail.position.set(rx, railY, 0);
      rail.castShadow = true;
      rail.receiveShadow = true;
      frameGroup.add(rail);

      const groove = new THREE.Mesh(yGrooveGeo, grooveMat);
      groove.position.set(rx, railY + 0.01, 0);
      frameGroup.add(groove);

      // Machined bright guide rod running on top of Y rail
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, frameD - railT * 1.4, 12),
        aluSilver,
      );
      rod.rotation.x = Math.PI * 0.5;
      rod.position.set(rx - side * 0.03, footH + railH + 0.018, 0);
      rod.castShadow = true;
      frameGroup.add(rod);
    }

    // Front / Rear X-axis structural crossbars
    const xRailGeo = new THREE.BoxGeometry(frameW - railT * 2, railH, railT);
    const xGrooveGeo = new THREE.BoxGeometry(frameW - railT * 2 - 0.08, 0.04, railT + 0.008);
    for (const side of [-1, 1]) {
      const rz = side * (frameD * 0.5 - railT * 0.5);
      const rail = new THREE.Mesh(xRailGeo, aluDark);
      rail.position.set(0, railY, rz);
      rail.castShadow = true;
      rail.receiveShadow = true;
      frameGroup.add(rail);

      const groove = new THREE.Mesh(xGrooveGeo, grooveMat);
      groove.position.set(0, railY + 0.01, rz);
      frameGroup.add(groove);
    }

    // Ruler scale strip along front frame edge
    const rulerMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(workW + 0.2, 0.09),
      new THREE.MeshStandardMaterial({ map: rulerTex, roughness: 0.45, metalness: 0.4 }),
    );
    rulerMesh.rotation.x = -Math.PI * 0.5;
    rulerMesh.position.set(0, footH + railH + 0.003, frameD * 0.5 - railT * 0.5);
    frameGroup.add(rulerMesh);

    // Corner anodized L-brackets + hex socket bolts
    const brkGeo = new THREE.BoxGeometry(0.28, 0.04, 0.28);
    const boltGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.024, 6);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bx = sx * (frameW * 0.5 - 0.14);
        const bz = sz * (frameD * 0.5 - 0.14);
        const brk = new THREE.Mesh(brkGeo, aluSilver);
        brk.position.set(bx, footH + railH + 0.018, bz);
        brk.castShadow = true;
        frameGroup.add(brk);

        const bolt = new THREE.Mesh(boltGeo, grooveMat);
        bolt.position.set(bx, footH + railH + 0.045, bz);
        frameGroup.add(bolt);
      }
    }

    // Front power status bezel & glowing micro LED
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.11, 0.05), grooveMat);
    bezel.position.set(frameW * 0.28, railY, frameD * 0.5 + 0.02);
    frameGroup.add(bezel);
    frameLedMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 2.0,
      roughness: 0.2,
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), frameLedMat);
    led.position.set(frameW * 0.28 + 0.18, railY, frameD * 0.5 + 0.048);
    frameGroup.add(led);

    // Recessed Honeycomb Laser Bed Tray
    const bedW = frameW - railT * 2 + 0.02;
    const bedD = frameD - railT * 2 + 0.02;
    if (honeycombTex) {
      honeycombTex.repeat.set(bedW * 0.65, bedD * 0.65);
      honeycombTex.needsUpdate = true;
    }
    const bedMesh = new THREE.Mesh(
      new THREE.BoxGeometry(bedW, 0.04, bedD),
      new THREE.MeshStandardMaterial({
        map: honeycombTex,
        roughness: 0.54,
        metalness: 0.68,
      }),
    );
    bedMesh.position.set(0, 0.02, 0);
    bedMesh.receiveShadow = true;
    frameGroup.add(bedMesh);

    // 4 Brass alignment corner clamps seated neatly on the honeycomb bed hugging slab corners
    const clampArmA = new THREE.BoxGeometry(0.24, 0.055, 0.05);
    const clampArmB = new THREE.BoxGeometry(0.05, 0.055, 0.24);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cx = sx * (workW * 0.5 + 0.026);
        const cz = sz * (workD * 0.5 + 0.026);
        const a = new THREE.Mesh(clampArmA, brassMat);
        a.position.set(cx - sx * 0.10, PIECE_BOTTOM_Y + 0.028, cz);
        a.castShadow = true;
        frameGroup.add(a);
        const b = new THREE.Mesh(clampArmB, brassMat);
        b.position.set(cx, PIECE_BOTTOM_Y + 0.028, cz - sz * 0.10);
        b.castShadow = true;
        frameGroup.add(b);
      }
    }

    // ── Workpiece Slab ──
    slabTopMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.78,
      metalness: 0.02,
      clearcoat: 0.08,
      clearcoatRoughness: 0.52,
      emissive: '#ffffff',
      emissiveIntensity: 1.75,
      ...(workTex ? { map: workTex } : {}),
      ...(emberTex ? { emissiveMap: emberTex } : {}),
    });
    slabSideMat = new THREE.MeshStandardMaterial({
      color: '#8d6238',
      roughness: 0.78,
      metalness: 0.04,
    });
    slabBottomMat = new THREE.MeshStandardMaterial({
      color: '#6c4827',
      roughness: 0.88,
      metalness: 0.02,
    });
    const slabMesh = new THREE.Mesh(
      new THREE.BoxGeometry(workW, PIECE_HEIGHT, workD),
      [slabSideMat, slabSideMat, slabTopMat, slabBottomMat, slabSideMat, slabSideMat],
    );
    slabMesh.position.set(0, PIECE_BOTTOM_Y + PIECE_HEIGHT * 0.5, 0);
    slabMesh.castShadow = true;
    slabMesh.receiveShadow = true;
    workSlabGroup.add(slabMesh);

    // ── Moving X-Axis Gantry Carriage & Diode Laser Head ──
    xBeamGroup = new THREE.Group();
    const beamZOff = -0.22; // sits slightly behind the optical laser tip so camera sees burn spot unobstructed!
    const beamY = NOZZLE_TIP_Y + 0.24;

    // Crossbeam spanning between left & right Y-rails
    const xBeam = new THREE.Mesh(
      new THREE.BoxGeometry(frameW - 0.18, 0.14, 0.14),
      aluDark,
    );
    xBeam.position.set(0, beamY, beamZOff);
    xBeam.castShadow = true;
    xBeam.receiveShadow = true;
    xBeamGroup.add(xBeam);

    // Bright machined silver linear guide strip across X-beam front face
    const xGuide = new THREE.Mesh(
      new THREE.BoxGeometry(frameW - 0.34, 0.032, 0.018),
      aluSilver,
    );
    xGuide.position.set(0, beamY, beamZOff + 0.074);
    xBeamGroup.add(xGuide);

    // GT2 tension belt running above the beam
    const belt = new THREE.Mesh(
      new THREE.BoxGeometry(frameW - 0.36, 0.014, 0.024),
      rubberMat,
    );
    belt.position.set(0, beamY + 0.082, beamZOff - 0.01);
    xBeamGroup.add(belt);

    // Left & Right Y-axis side roller carriages straddling frame rails
    for (const side of [-1, 1]) {
      const cx = side * (frameW * 0.5 - railT * 0.5);
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.56, 0.42),
        aluSilver,
      );
      plate.position.set(cx + side * 0.02, footH + railH + 0.30, beamZOff + 0.04);
      plate.castShadow = true;
      plate.receiveShadow = true;
      xBeamGroup.add(plate);

      // 2 black POM V-wheels gripping rail top
      for (const dz of [-0.14, 0.18]) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.068, 0.068, 0.055, 16),
          rubberMat,
        );
        wheel.rotation.z = Math.PI * 0.5;
        wheel.position.set(cx - side * 0.03, footH + railH + 0.08, beamZOff + dz);
        wheel.castShadow = true;
        xBeamGroup.add(wheel);
      }

      if (side === -1) {
        // NEMA17 Y-axis stepper motor housing mounted cleanly on left carriage
        const stepper = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.24, 0.24),
          grooveMat,
        );
        stepper.position.set(cx - 0.12, beamY + 0.04, beamZOff - 0.10);
        stepper.castShadow = true;
        xBeamGroup.add(stepper);
      }
    }

    // ── Diode Laser Head riding along X-beam ──
    laserHeadGroup = new THREE.Group();

    // Rear slider plate + mounting arm reaching forward to optical axis z = 0
    const backPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.06), aluSilver);
    backPlate.position.set(0, beamY, beamZOff + 0.095);
    backPlate.castShadow = true;
    laserHeadGroup.add(backPlate);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, Math.abs(beamZOff) - 0.04), aluDark);
    arm.position.set(0, beamY + 0.04, beamZOff * 0.5 + 0.02);
    arm.castShadow = true;
    laserHeadGroup.add(arm);

    // Optical module main anodized housing body centered directly over (0, NOZZLE_TIP_Y, 0)
    const bodyH = 0.30;
    const bodyBottomY = NOZZLE_TIP_Y + 0.08;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, bodyH, 0.22), grooveMat);
    body.position.set(0, bodyBottomY + bodyH * 0.5, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    laserHeadGroup.add(body);

    // 7 stacked extruded aluminum cooling heatsink fins
    const finGeo = new THREE.BoxGeometry(0.265, 0.016, 0.265);
    for (let i = 0; i < 7; i++) {
      const fin = new THREE.Mesh(finGeo, i % 2 === 0 ? aluSilver : aluDark);
      fin.position.set(0, bodyBottomY + 0.045 + i * 0.036, 0);
      fin.castShadow = true;
      laserHeadGroup.add(fin);
    }

    // Top fan guard ring & glowing status diode
    const fanCap = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.088, 0.022, 18), aluSilver);
    fanCap.position.set(0, bodyBottomY + bodyH + 0.012, 0);
    fanCap.castShadow = true;
    laserHeadGroup.add(fanCap);

    headLedMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 2.4,
      roughness: 0.15,
    });
    const topLed = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 10), headLedMat);
    topLed.position.set(0.08, bodyBottomY + bodyH + 0.022, 0.08);
    laserHeadGroup.add(topLed);

    // Machined brass collimator nozzle barrel
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.036, 0.082, 18),
      brassMat,
    );
    nozzle.position.set(0, NOZZLE_TIP_Y + 0.04, 0);
    nozzle.castShadow = true;
    laserHeadGroup.add(nozzle);

    // Glowing UV/CO2/Green diode emitter lens disk recessed at nozzle tip
    lensMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.028, 16), lensMat);
    lens.rotation.x = Math.PI * 0.5;
    lens.position.set(0, NOZZLE_TIP_Y - 0.002, 0);
    laserHeadGroup.add(lens);

    // Subtle translucent acrylic safety shield lip (open-front view so beam stays crystal clear!)
    shieldMat = new THREE.MeshPhysicalMaterial({
      color: '#d97706',
      transparent: true,
      opacity: 0.22,
      roughness: 0.08,
      metalness: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.165, 0.09, 18, 1, true, Math.PI * 0.35, Math.PI * 1.3),
      shieldMat,
    );
    shield.position.set(0, NOZZLE_TIP_Y + 0.015, 0);
    laserHeadGroup.add(shield);

    xBeamGroup.add(laserHeadGroup);
    gantryGroup.add(xBeamGroup);
  };

  const applyThemeAndBeam = (
    material: MaterialId,
    beamColor: BeamColorId,
    bgOverride: string,
  ) => {
    const spec = MATERIAL_SPECS[material];
    const beam = BEAM_SPECS[beamColor];

    const bgKey = bgOverride && bgOverride !== 'auto' ? bgOverride : DEFAULT_BG_HEX;
    if (scene && bgKey !== lastBgKey) {
      scene.background = new THREE.Color(bgKey);
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.set(bgKey);
      }
      lastBgKey = bgKey;
    }

    if (material !== lastMatThemeKey) {
      if (slabTopMat) {
        slabTopMat.roughness = spec.roughness;
        slabTopMat.metalness = spec.metalness;
        slabTopMat.clearcoat = spec.clearcoat;
        slabTopMat.clearcoatRoughness = spec.clearcoatRoughness;
        slabTopMat.envMapIntensity = spec.envIntensity;
        slabTopMat.needsUpdate = true;
      }
      if (slabSideMat) {
        slabSideMat.color.set(spec.sideHex);
        slabSideMat.roughness = spec.isAblation ? 0.40 : 0.78;
        slabSideMat.metalness = spec.isAblation ? 0.72 : 0.04;
        slabSideMat.needsUpdate = true;
      }
      if (slabBottomMat) {
        slabBottomMat.color.set(spec.bottomHex);
        slabBottomMat.needsUpdate = true;
      }
      lastMatThemeKey = material;
    }

    const bKey = `${beamColor}`;
    if (bKey !== lastBeamKey) {
      if (beamOuterMat) beamOuterMat.color.set(beam.hex);
      if (beamInnerMat) beamInnerMat.color.set(beam.core);
      if (lensMat) lensMat.color.set(beam.hex);
      if (headLedMat) {
        headLedMat.color.set(beam.hex);
        headLedMat.emissive.set(beam.hex);
      }
      if (frameLedMat) {
        frameLedMat.color.set(beam.hex);
        frameLedMat.emissive.set(beam.hex);
      }
      if (shieldMat) {
        shieldMat.color.set(beam.shield);
      }
      lastBeamKey = bKey;
    }
  };

  const ensureWorkTextures = (curPlan: EngravePlan, material: MaterialId, enhance: boolean) => {
    if (!renderer || !slabTopMat) return;
    const baseKey = `${material}|${curPlan.texW}x${curPlan.texH}`;
    if (baseKey !== lastBaseMatKey || !basePixels) {
      basePixels = drawBaseMaterialCanvas(baseCanvas, material, curPlan.texW, curPlan.texH);
      lastBaseMatKey = baseKey;
      lastBurnedKey = '';
      drawnPlanId = -1;
    }

    const spec = MATERIAL_SPECS[material];
    const burnedKey = `${curPlan.id}|${material}|${enhance ? 1 : 0}`;
    if (burnedKey !== lastBurnedKey) {
      const burnField = spec.isAblation ? curPlan.burnAblate : curPlan.burnPyro;
      buildBurnedCanvas(
        burnedCanvas,
        basePixels,
        material,
        curPlan.texW,
        curPlan.texH,
        burnField,
        curPlan.gridW,
        curPlan.gridH,
        curPlan.mode,
        enhance,
      );
      lastBurnedKey = burnedKey;
      drawnPlanId = -1;
    }

    if (
      workCanvas.width !== curPlan.texW ||
      workCanvas.height !== curPlan.texH ||
      !workTex
    ) {
      workCanvas.width = curPlan.texW;
      workCanvas.height = curPlan.texH;
      workTex?.dispose();
      workTex = configureCanvasTexture(new THREE.CanvasTexture(workCanvas), renderer, {
        isSrgb: true,
      });
      slabTopMat.map = workTex;
      slabTopMat.needsUpdate = true;
      drawnPlanId = -1;
    }

    const emMax = 256;
    const ew = curPlan.slabAspect >= 1 ? emMax : Math.max(64, Math.round(emMax * curPlan.slabAspect));
    const eh = curPlan.slabAspect >= 1 ? Math.max(64, Math.round(emMax / curPlan.slabAspect)) : emMax;
    if (emberCanvas.width !== ew || emberCanvas.height !== eh || !emberTex) {
      emberCanvas.width = ew;
      emberCanvas.height = eh;
      emberTex?.dispose();
      emberTex = configureCanvasTexture(new THREE.CanvasTexture(emberCanvas), renderer, {
        isSrgb: true,
        forceLinear: true,
      });
      slabTopMat.emissiveMap = emberTex;
      slabTopMat.needsUpdate = true;
    }
  };

  const resetWorkCanvas = (isPreview: boolean) => {
    const wctx = workCanvas.getContext('2d');
    if (!wctx) return;
    wctx.globalCompositeOperation = 'source-over';
    wctx.globalAlpha = 1;
    wctx.drawImage(baseCanvas, 0, 0);

    // In Preview mode, draw subtle CNC LightBurn-style corner registration crosshairs (zero spoilers!)
    if (isPreview) {
      const w = workCanvas.width;
      const h = workCanvas.height;
      const m = Math.round(Math.min(w, h) * 0.055);
      const tick = Math.round(Math.min(w, h) * 0.075);
      wctx.save();
      wctx.strokeStyle = 'rgba(245, 158, 11, 0.42)';
      wctx.lineWidth = Math.max(2, Math.round(Math.min(w, h) * 0.003));
      wctx.beginPath();
      wctx.moveTo(m, m + tick); wctx.lineTo(m, m); wctx.lineTo(m + tick, m);
      wctx.moveTo(w - m - tick, m); wctx.lineTo(w - m, m); wctx.lineTo(w - m, m + tick);
      wctx.moveTo(m, h - m - tick); wctx.lineTo(m, h - m); wctx.lineTo(m + tick, h - m);
      wctx.moveTo(w - m - tick, h - m); wctx.lineTo(w - m, h - m); wctx.lineTo(w - m, h - m - tick);
      wctx.stroke();
      wctx.restore();
    }

    lastDrawnCellIdx = 0;
    lastDrawnContourIdx = 0;
  };

  const drawContourSegmentsRange = (
    wctx: CanvasRenderingContext2D,
    curPlan: EngravePlan,
    fromIdx: number,
    toIdx: number,
    material: MaterialId,
  ) => {
    if (toIdx <= fromIdx) return;
    const w = workCanvas.width;
    const h = workCanvas.height;
    const spec = MATERIAL_SPECS[material];
    wctx.save();
    wctx.globalCompositeOperation = 'source-over';
    wctx.lineCap = 'round';
    wctx.lineJoin = 'round';
    wctx.strokeStyle = spec.contourHex;
    const lw = Math.max(1.25, Math.min(w, h) * 0.0026);
    for (let i = fromIdx; i < toIdx && i < curPlan.contourSegments.length; i++) {
      const seg = curPlan.contourSegments[i];
      wctx.globalAlpha = clamp01(0.45 + seg.strength * 0.55);
      wctx.lineWidth = lw * (0.75 + seg.strength * 0.45);
      wctx.beginPath();
      wctx.moveTo(seg.x0 * w, seg.y0 * h);
      wctx.lineTo(seg.x1 * w, seg.y1 * h);
      wctx.stroke();
    }
    wctx.restore();
  };

  const drawRasterCellsRange = (
    wctx: CanvasRenderingContext2D,
    curPlan: EngravePlan,
    fromCell: number,
    toCell: number,
    blendWithContour: boolean,
    isAblation: boolean,
  ) => {
    if (toCell <= fromCell) return;
    const cols = curPlan.gridW;
    const rows = curPlan.gridH;
    const w = workCanvas.width;
    const h = workCanvas.height;
    const cellW = w / cols;
    const cellH = h / rows;

    wctx.save();
    if (blendWithContour) {
      wctx.globalCompositeOperation = isAblation ? 'lighten' : 'darken';
    } else {
      wctx.globalCompositeOperation = 'source-over';
    }
    wctx.globalAlpha = 1;

    let idx = fromCell;
    while (idx < toCell) {
      const row = Math.floor(idx / cols);
      if (row >= rows) break;
      const rowStartIdx = row * cols;
      const rowEndIdx = Math.min(toCell, rowStartIdx + cols);
      const inRowStart = idx - rowStartIdx;
      const inRowCount = rowEndIdx - idx;
      const ltr = (row & 1) === 0;
      const cStart = ltr ? inRowStart : cols - inRowStart - inRowCount;

      const sx = cStart * cellW;
      const sy = row * cellH;
      const sw = Math.min(w - sx, inRowCount * cellW);
      // Tiny vertical overlap prevents subpixel anti-aliasing gaps between scanlines
      const sh = Math.min(h - sy, cellH + 0.85);
      if (sw > 0 && sh > 0) {
        wctx.drawImage(burnedCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
      }
      idx = rowEndIdx;
    }
    wctx.restore();
  };

  const drawHalftoneCellsRange = (
    wctx: CanvasRenderingContext2D,
    curPlan: EngravePlan,
    fromCell: number,
    toCell: number,
    material: MaterialId,
  ) => {
    if (toCell <= fromCell) return;
    const cols = curPlan.halftoneW;
    const rows = curPlan.halftoneH;
    const w = workCanvas.width;
    const h = workCanvas.height;
    const cellW = w / cols;
    const cellH = h / rows;
    const spec = MATERIAL_SPECS[material];
    const htField = spec.isAblation ? curPlan.htAblate : curPlan.htPyro;
    const maxR = Math.min(cellW, cellH) * 0.49;

    wctx.save();
    wctx.globalCompositeOperation = 'source-over';
    for (let idx = fromCell; idx < toCell; idx++) {
      const row = Math.floor(idx / cols);
      if (row >= rows) break;
      const inRow = idx - row * cols;
      const ltr = (row & 1) === 0;
      const col = ltr ? inRow : cols - 1 - inRow;
      const b = htField[row * cols + col];
      if (b < 0.04) continue;
      const cx = (col + 0.5) * cellW;
      const cy = (row + 0.5) * cellH;
      const r = Math.max(0.8, maxR * Math.sqrt(b));

      const tr = Math.round(lerp(spec.burnMid[0], spec.burnDark[0], b));
      const tg = Math.round(lerp(spec.burnMid[1], spec.burnDark[1], b));
      const tb = Math.round(lerp(spec.burnMid[2], spec.burnDark[2], b));
      wctx.fillStyle = `rgb(${tr},${tg},${tb})`;
      wctx.beginPath();
      wctx.arc(cx, cy, r, 0, Math.PI * 2);
      wctx.fill();
    }
    wctx.restore();
  };

  const syncWorkCanvas = (
    curPlan: EngravePlan,
    material: MaterialId,
    enhance: boolean,
    isPreview: boolean,
    sample: LaserSample,
  ) => {
    const wctx = workCanvas.getContext('2d');
    if (!wctx) return;

    const spec = MATERIAL_SPECS[material];
    const needReset =
      drawnPlanId !== curPlan.id ||
      drawnMaterial !== material ||
      drawnMode !== curPlan.mode ||
      drawnEnhance !== enhance ||
      drawnIsPreview !== isPreview ||
      sample.cellIdx < lastDrawnCellIdx ||
      sample.contourIdx < lastDrawnContourIdx;

    if (needReset) {
      resetWorkCanvas(isPreview);
      drawnPlanId = curPlan.id;
      drawnMaterial = material;
      drawnMode = curPlan.mode;
      drawnEnhance = enhance;
      drawnIsPreview = isPreview;
    }

    if (!isPreview) {
      if (curPlan.mode === 'contour_scan') {
        if (sample.contourIdx > lastDrawnContourIdx) {
          drawContourSegmentsRange(wctx, curPlan, lastDrawnContourIdx, sample.contourIdx, material);
          lastDrawnContourIdx = sample.contourIdx;
        }
        if (sample.cellIdx > lastDrawnCellIdx) {
          drawRasterCellsRange(wctx, curPlan, lastDrawnCellIdx, sample.cellIdx, true, spec.isAblation);
          lastDrawnCellIdx = sample.cellIdx;
        }
      } else if (curPlan.mode === 'halftone_pwm') {
        if (sample.cellIdx > lastDrawnCellIdx) {
          drawHalftoneCellsRange(wctx, curPlan, lastDrawnCellIdx, sample.cellIdx, material);
          lastDrawnCellIdx = sample.cellIdx;
        }
      } else {
        if (sample.cellIdx > lastDrawnCellIdx) {
          drawRasterCellsRange(wctx, curPlan, lastDrawnCellIdx, sample.cellIdx, false, spec.isAblation);
          lastDrawnCellIdx = sample.cellIdx;
        }
      }
    }

    if (workTex) workTex.needsUpdate = true;
  };

  /** Renders cooling ember glow purely deterministically from recent past beam samples. */
  const updateEmberCanvas = (
    curPlan: EngravePlan,
    material: MaterialId,
    activeDur: number,
    curTimeSec: number,
    isActive: boolean,
  ) => {
    const ectx = emberCanvas.getContext('2d');
    if (!ectx) return;
    const ew = emberCanvas.width;
    const eh = emberCanvas.height;
    ectx.globalCompositeOperation = 'source-over';
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, ew, eh);

    if (isActive && curTimeSec > 0.001) {
      const spec = MATERIAL_SPECS[material];
      const trailWindowSec = spec.isAblation ? 0.34 : 0.72;
      const trailSamples = spec.isAblation ? 22 : 42;
      ectx.globalCompositeOperation = 'lighter';

      for (let i = trailSamples; i >= 0; i--) {
        const ageSec = (i / trailSamples) * trailWindowSec;
        const st = curTimeSec - ageSec;
        if (st < 0 || st > activeDur) continue;
        const s = evaluatePlanSample(curPlan, st / activeDur, spec.isAblation);
        if (s.power < 0.05) continue;

        const heat = s.power * Math.exp(-ageSec * spec.emberDecay);
        if (heat < 0.025) continue;

        const px = s.nx * ew;
        const py = s.ny * eh;
        const rad = (i === 0 ? 11.5 : 4.5 + heat * 6.5) * (ew / 256);
        const grad = ectx.createRadialGradient(px, py, 0, px, py, rad);
        if (i <= 2) {
          grad.addColorStop(0, spec.emberCore);
          grad.addColorStop(0.32, spec.emberMid);
          grad.addColorStop(1, spec.emberTail);
        } else {
          grad.addColorStop(0, `rgba(255, ${spec.isAblation ? 210 : 96}, ${spec.isAblation ? 255 : 22}, ${Math.min(0.85, heat * 0.72).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        }
        ectx.fillStyle = grad;
        ectx.beginPath();
        ectx.arc(px, py, rad, 0, Math.PI * 2);
        ectx.fill();
      }
    }

    if (emberTex) emberTex.needsUpdate = true;
  };

  /** Deterministic sparks & rising smoke plume directly keyed to timeSec (scrub-identical!). */
  const updateParticles = (
    curPlan: EngravePlan,
    material: MaterialId,
    activeDur: number,
    curTimeSec: number,
    isActive: boolean,
    showSparks: boolean,
  ) => {
    if (!sparkMesh || !smokeMesh || !sparkMat || !smokeMat || !camera) return;
    if (!isActive || !showSparks || curTimeSec <= 0.001) {
      sparkMesh.count = 0;
      smokeMesh.count = 0;
      return;
    }

    const spec = MATERIAL_SPECS[material];
    const sparkLifeBase = spec.isAblation ? 0.24 : 0.36;
    const gravity = 4.6;
    let sCount = 0;
    for (let i = 0; i < SPARK_COUNT; i++) {
      const life = sparkLifeBase * (0.72 + hash1(i * 3.17) * 0.58);
      const phase = hash1(i * 7.41 + 1.2) * life;
      const slot = Math.floor((curTimeSec + phase) / life);
      const birthT = slot * life - phase;
      const age = curTimeSec - birthT;
      if (age < 0 || age > life || birthT < 0 || birthT > activeDur) continue;

      const s = evaluatePlanSample(curPlan, birthT / activeDur, spec.isAblation);
      if (s.power < 0.14) continue;
      // Thin spark rate naturally on lighter burns
      if (hash2(slot, i) > 0.35 + s.power * 0.65) continue;

      const bx = (s.nx - 0.5) * workW;
      const bz = (s.ny - 0.5) * workD;
      const ang = hash2(slot + 13, i * 2) * Math.PI * 2;
      const spd = (0.45 + hash2(slot, i + 41) * 1.15) * (0.65 + s.power * 0.6);
      const vx = Math.cos(ang) * spd;
      const vz = Math.sin(ang) * spd;
      const vy = 0.85 + hash2(slot * 3, i + 7) * 1.25;

      const px = bx + vx * age;
      const py = PIECE_TOP_Y + 0.02 + vy * age - 0.5 * gravity * age * age;
      const pz = bz + vz * age;
      if (py < PIECE_TOP_Y) continue;

      const curVy = vy - gravity * age;
      velVec.set(vx, curVy, vz);
      const vLen = velVec.length();
      if (vLen > 1e-4) velVec.divideScalar(vLen);
      else velVec.set(0, 1, 0);

      const fade = 1 - age / life;
      dummy.position.set(px, py, pz);
      dummy.quaternion.setFromUnitVectors(upVec, velVec);
      dummy.scale.set(0.55 + fade * 0.55, 1.5 + vLen * 1.4, 0.55 + fade * 0.55);
      dummy.updateMatrix();
      sparkMesh.setMatrixAt(sCount, dummy.matrix);

      colorScratch.set(fade > 0.45 ? spec.sparkCore : spec.sparkTail);
      colorScratch.multiplyScalar(0.6 + fade * 0.8);
      sparkMesh.setColorAt(sCount, colorScratch);
      sCount++;
    }
    sparkMesh.count = sCount;
    sparkMesh.instanceMatrix.needsUpdate = true;
    if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;

    // Billowy rising smoke plume
    const smokeLife = 1.65;
    smokeMat.color.set(`rgb(${spec.smokeRgb})`);
    smokeMat.opacity = spec.smokeOpacity;
    let pCount = 0;
    for (let i = 0; i < SMOKE_COUNT; i++) {
      const life = smokeLife * (0.8 + hash1(i * 5.23) * 0.45);
      const phase = (i / SMOKE_COUNT) * life;
      const slot = Math.floor((curTimeSec + phase) / life);
      const birthT = slot * life - phase;
      const age = curTimeSec - birthT;
      if (age < 0 || age > life || birthT < 0 || birthT > activeDur) continue;

      const s = evaluatePlanSample(curPlan, birthT / activeDur, spec.isAblation);
      if (s.power < 0.08) continue;

      const u = age / life;
      const bx = (s.nx - 0.5) * workW;
      const bz = (s.ny - 0.5) * workD;
      const driftX = (hash2(slot, i * 3) - 0.35) * 0.55 * u + Math.sin(u * 4.2 + i) * 0.06;
      const driftZ = (hash2(slot + 7, i) - 0.55) * 0.45 * u;
      const riseY = PIECE_TOP_Y + 0.08 + u * 1.15;
      const scale = (0.35 + u * 1.65) * (0.55 + s.power * 0.65) * Math.sin(u * Math.PI);
      if (scale <= 0.03) continue;

      dummy.position.set(bx + driftX, riseY, bz + driftZ);
      dummy.quaternion.copy(camera.quaternion);
      dummy.rotateZ(hash2(slot, i + 17) * Math.PI * 2 + u * 1.1);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      smokeMesh.setMatrixAt(pCount, dummy.matrix);
      pCount++;
    }
    smokeMesh.count = pCount;
    smokeMesh.instanceMatrix.needsUpdate = true;
  };

  return {
    getBaseDurationSec: (params, holdSec) => {
      const active = Math.max(12, Math.min(120, Number(params.activeDuration ?? 42)));
      return active + holdSec;
    },
    getSummaryMeta: (params) => {
      const mat: MaterialId = isMaterialId(params.material) ? params.material : 'oak_wood';
      const mode: EngraveMode = isEngraveMode(params.mode) ? params.mode : 'boustrophedon_raster';
      const res = parseResolution(params.resolution);
      return `${SUMMARY_MAT_LABELS[mat]} · ${SUMMARY_MODE_LABELS[mode]} · ${res} px`;
    },
    getPhaseLabel: (prog, isReveal, params) => {
      const mode: EngraveMode = isEngraveMode(params.mode) ? params.mode : 'boustrophedon_raster';
      const pct = Math.round(clamp01(prog) * 100);
      if (isReveal) {
        return `Grabado láser completado · ${plan?.gridW ?? 128}×${plan?.gridH ?? 128}`;
      }
      if (mode === 'contour_scan') {
        if (prog < CONTOUR_PASS_FRAC) {
          const p1 = Math.round((prog / CONTOUR_PASS_FRAC) * 100);
          return `Trazando contornos · ${p1}%`;
        }
        const p2 = Math.round(((prog - CONTOUR_PASS_FRAC) / (1 - CONTOUR_PASS_FRAC)) * 100);
        return `Relleno raster · ${p2}%`;
      }
      if (mode === 'halftone_pwm') {
        return `Grabado semitono PWM · ${pct}%`;
      }
      return `Barrido láser CNC · ${pct}%`;
    },
    prepare: async (ctx, params) => {
      await initPrismCore();
      const mode: EngraveMode = isEngraveMode(params.mode) ? params.mode : 'boustrophedon_raster';
      const resolution = parseResolution(params.resolution);
      const contrast = parseContrast(params.contrast);

      planCounter++;
      plan = buildPlan(planCounter, ctx.processed.preparedCanvas, mode, resolution, contrast);
      ensureScene(ctx.width, ctx.height);
      buildRigGeometry(plan.slabAspect);

      drawnPlanId = -1;
      lastAudioBucket = -1;
      lastAudioTime = -1;
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, params, isPreview }) => {
      const w = canvas.width;
      const h = canvas.height;
      const ctx = canvas.getContext('2d');
      if (!ctx || !plan) {
        return { eyebrowText: 'LASERETCH 3D', headlineText: 'READY' };
      }

      // Ensure plan matches rebuild-sensitive params even if invoked directly
      const mode: EngraveMode = isEngraveMode(params.mode) ? params.mode : 'boustrophedon_raster';
      const resolution = parseResolution(params.resolution);
      const contrast = parseContrast(params.contrast);
      if (plan.mode !== mode || plan.resolution !== resolution || Math.abs(plan.contrast - contrast) > 0.005) {
        planCounter++;
        plan = buildPlan(planCounter, plan.sourceCanvas, mode, resolution, contrast);
        drawnPlanId = -1;
      }

      ensureScene(w, h);
      if (renderer!.domElement.width !== w || renderer!.domElement.height !== h) {
        renderer!.setSize(w, h, false);
      }

      const material: MaterialId = isMaterialId(params.material) ? params.material : 'oak_wood';
      const beamColor: BeamColorId = isBeamColorId(params.beamColor) ? params.beamColor : 'blue_uv';
      const cameraZoom = Math.max(0.75, Math.min(1.45, Number(params.cameraZoom ?? 1.0)));
      const showGantry = Boolean(params.showGantry ?? true);
      const showSparks = Boolean(params.showSparks ?? true);
      const revealEnhance = Boolean(params.revealEnhance ?? false);
      const spec = MATERIAL_SPECS[material];
      const beam = BEAM_SPECS[beamColor];

      buildRigGeometry(plan.slabAspect);
      applyThemeAndBeam(material, beamColor, config.sceneBgColor || 'auto');

      const activeDur = Math.max(0.4, durationSec - Math.max(0.1, holdSec));
      const rawP = isPreview ? 0 : clamp01(timeSec / activeDur);
      const isReveal = !isPreview && rawP >= 0.9999;
      const isActiveBurn = !isPreview && !isReveal && timeSec >= 0;
      const applyEnhance = revealEnhance && isReveal;

      ensureWorkTextures(plan, material, applyEnhance);
      const sample = evaluatePlanSample(plan, isPreview ? 0 : rawP, spec.isAblation);
      syncWorkCanvas(plan, material, applyEnhance, isPreview, sample);
      updateEmberCanvas(plan, material, activeDur, isPreview ? 0 : timeSec, isActiveBurn);

      // Camera framing with generous margins in 9:16, 1:1, and 16:9
      const aspectKey: '9:16' | '1:1' | '16:9' =
        h > w * 1.15 ? '9:16' : w > h * 1.15 ? '16:9' : '1:1';
      camera!.aspect = w / Math.max(1, h);
      const preset = LASER_CAMERA_PRESETS[aspectKey];
      const sizeBoost = Math.max(
        1.0,
        frameW / (aspectKey === '9:16' ? 4.05 : aspectKey === '1:1' ? 4.4 : 5.6),
        frameD / (aspectKey === '9:16' ? 5.2 : 4.2),
      );
      applyPerspectiveCameraFraming(camera!, preset, sizeBoost, cameraZoom);

      // Gentle gallery zoom-in during hold reveal phase
      if (isReveal && holdSec > 0.2) {
        const holdU = clamp01((timeSec - activeDur) / Math.max(0.2, holdSec * 0.55));
        const eased = holdU * holdU * (3 - 2 * holdU);
        const baseY = camera!.position.y;
        const baseZ = camera!.position.z;
        camera!.position.set(0, lerp(baseY, baseY * 0.92 + 0.35, eased), lerp(baseZ, baseZ * 0.80, eased));
        camera!.lookAt(0, PIECE_TOP_Y + 0.02, 0);
      }

      // Position gantry carriage & laser beam
      const homeX = -workW * 0.5 + 0.08;
      const homeZ = -workD * 0.5 + 0.08;
      let headX = homeX;
      let headZ = homeZ;
      if (isActiveBurn) {
        headX = (sample.nx - 0.5) * workW;
        headZ = (sample.ny - 0.5) * workD;
      } else if (isReveal) {
        const parkU = clamp01((timeSec - activeDur) / 0.85);
        const ePark = parkU * parkU * (3 - 2 * parkU);
        const endX = (sample.nx - 0.5) * workW;
        const endZ = (sample.ny - 0.5) * workD;
        headX = lerp(endX, homeX, ePark);
        headZ = lerp(endZ, homeZ, ePark);
      }

      if (gantryGroup && xBeamGroup && laserHeadGroup) {
        gantryGroup.visible = showGantry;
        xBeamGroup.position.set(0, 0, headZ);
        laserHeadGroup.position.set(headX, 0, 0);
      }

      const firing = isActiveBurn && sample.power > 0.03;
      if (beamGroup && beamOuterMat && beamInnerMat && hitSpotMat && hitSpotMesh && beamLight) {
        beamGroup.visible = firing;
        if (firing) {
          beamGroup.position.set(headX, 0, headZ);
          const pulse = 0.9 + 0.1 * Math.sin(timeSec * 82.0);
          beamOuterMat.opacity = clamp01((0.18 + sample.power * 0.42) * pulse);
          beamInnerMat.opacity = clamp01((0.55 + sample.power * 0.45) * pulse);
          hitSpotMat.opacity = clamp01((0.68 + sample.power * 0.32) * pulse);
          const spotScale = (0.72 + sample.power * 0.65) * pulse;
          hitSpotMesh.scale.set(spotScale, spotScale, 1);

          colorScratch.set(beam.glow).lerp(new THREE.Color(spec.isAblation ? '#ffffff' : '#ff8a1f'), 0.45);
          beamLight.color.copy(colorScratch);
          beamLight.intensity = (1.4 + sample.power * 2.2) * pulse;
          beamLight.position.set(headX, PIECE_TOP_Y + 0.16, headZ);
        } else {
          beamLight.intensity = 0;
        }
      }

      if (slabTopMat) {
        slabTopMat.emissiveIntensity = isActiveBurn ? 1.85 : 0.0;
      }

      updateParticles(plan, material, activeDur, isPreview ? 0 : timeSec, isActiveBurn, showSparks);

      renderer!.render(scene!, camera!);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(renderer!.domElement, 0, 0, w, h);

      // Universal English canvas overlays
      if (isPreview) {
        return {
          eyebrowText: 'LASERETCH 3D',
          headlineText: 'READY',
        };
      }

      const pct = Math.round(rawP * 100);
      const pop = isReveal ? Math.max(0, 1 - (timeSec - activeDur) / 0.55) : 0;

      if (isReveal) {
        const modeShort =
          plan.mode === 'contour_scan'
            ? 'CONTOUR + FILL'
            : plan.mode === 'halftone_pwm'
              ? 'PWM HALFTONE'
              : 'CNC RASTER';
        return {
          eyebrowText: `${plan.gridW} × ${plan.gridH} · ${modeShort}`,
          headlineText: 'ENGRAVING COMPLETE',
          highlightHeadline: true,
          milestonePop: pop,
        };
      }

      if (plan.mode === 'contour_scan') {
        if (rawP < CONTOUR_PASS_FRAC && plan.contourSegments.length > 0) {
          const p1 = Math.round((rawP / CONTOUR_PASS_FRAC) * 100);
          return {
            eyebrowText: `CONTOUR PASS · ${p1}%`,
            headlineText: `${sample.contourIdx.toLocaleString('en-US')} / ${plan.contourSegments.length.toLocaleString('en-US')} EDGES`,
          };
        }
        const fillPct = Math.round(clamp01((rawP - CONTOUR_PASS_FRAC) / (1 - CONTOUR_PASS_FRAC)) * 100);
        return {
          eyebrowText: `RASTER FILL · ${fillPct}%`,
          headlineText: `${pct}% ENGRAVED`,
        };
      }

      if (plan.mode === 'halftone_pwm') {
        return {
          eyebrowText: `PWM DOT MATRIX · ${sample.cellIdx.toLocaleString('en-US')}`,
          headlineText: `${pct}% ENGRAVED`,
        };
      }

      return {
        eyebrowText: `LINE ${sample.rowIdx} / ${sample.rowCount} · ${plan.gridW} × ${plan.gridH}`,
        headlineText: `${pct}% ENGRAVED`,
      };
    },
    onLiveAudioTick: ({ prevTime, curTime, durationSec, holdSec, soundVol, params }) => {
      if (soundVol <= 1 || !plan) return;
      const activeDur = Math.max(0.4, durationSec - Math.max(0.1, holdSec));
      if (curTime < prevTime || (lastAudioTime >= 0 && curTime < lastAudioTime - 0.06)) {
        lastAudioBucket = -1;
      }
      lastAudioTime = curTime;
      if (curTime >= activeDur || curTime < 0) return;

      const bucket = Math.floor(curTime * 18);
      if (bucket === lastAudioBucket) return;
      lastAudioBucket = bucket;

      const ctx = getLiveAudioContext();
      if (!ctx || ctx.state !== 'running') return;

      const material: MaterialId = isMaterialId(params.material) ? params.material : 'oak_wood';
      const spec = MATERIAL_SPECS[material];
      const rawP = clamp01(curTime / activeDur);
      const sample = evaluatePlanSample(plan, rawP, spec.isAblation);
      const vol = Math.min(1, soundVol / 100);
      const jit = 0.88 + Math.random() * 0.24;
      scheduleLaserGrain(
        ctx,
        getLaserNoiseBuffer(ctx),
        ctx.currentTime,
        0.068,
        sample.power,
        spec,
        vol,
        jit,
        sample.dirX,
        sample.passCode === 0,
      );
    },
    playRevealChime: (vol) => playRevealChord(vol, 293.66),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol, params }) => {
      const material: MaterialId = isMaterialId(params.material) ? params.material : 'oak_wood';
      return renderOfflineLaserAudio({
        plan,
        durationSec,
        holdSec,
        soundVol,
        material,
      });
    },
    dispose: () => {
      const shared: THREE.Texture[] = [];
      if (deskTex) shared.push(deskTex);
      if (honeycombTex) shared.push(honeycombTex);
      if (rulerTex) shared.push(rulerTex);
      if (smokeSpriteTex) shared.push(smokeSpriteTex);
      if (spotGlowTex) shared.push(spotGlowTex);
      if (workTex) shared.push(workTex);
      if (emberTex) shared.push(emberTex);

      if (scene && renderer) {
        disposeSceneAndRenderer({
          scene,
          renderer,
          sharedTextures: shared,
        });
      }
      envRT?.dispose();
      pmrem?.dispose();
      envRT = null;
      pmrem = null;
      renderer = null;
      scene = null;
      camera = null;
      keyLight = null;
      rimLight = null;
      hemiLight = null;
      beamLight = null;
      deskTex = null;
      honeycombTex = null;
      rulerTex = null;
      smokeSpriteTex = null;
      spotGlowTex = null;
      workTex = null;
      emberTex = null;
      frameGroup = null;
      workSlabGroup = null;
      slabTopMat = null;
      slabSideMat = null;
      slabBottomMat = null;
      frameLedMat = null;
      gantryGroup = null;
      xBeamGroup = null;
      laserHeadGroup = null;
      lensMat = null;
      headLedMat = null;
      shieldMat = null;
      beamGroup = null;
      beamOuterMat = null;
      beamInnerMat = null;
      hitSpotMat = null;
      hitSpotMesh = null;
      sparkMesh = null;
      sparkMat = null;
      smokeMesh = null;
      smokeMat = null;
      plan = null;
      basePixels = null;
      lastBuiltFrameKey = '';
      lastBaseMatKey = '';
      lastBurnedKey = '';
      lastBgKey = '';
      lastBeamKey = '';
      lastMatThemeKey = '';
      drawnPlanId = -1;
      lastAudioBucket = -1;
      lastAudioTime = -1;
    },
  };
}

export const LASER_ETCH_LAB: LabDefinition = {
  id: 'laseretch',
  studyId: 'laseretch',
  displayName: 'LaserEtch 3D',
  shortName: 'LaserEtch',
  badge: 'Grabado Láser CNC',
  accent: '#f59e0b',
  emptyTitle: 'Espacio de trabajo LaserEtch 3D',
  emptyDescription:
    'Grabadora láser CNC 3D de escritorio con cama de panal, rieles de aluminio anodizado, cabezal móvil con aletas de disipación, brasas incandescentes, chispas y humo determinista con audio ASMR.',
  generateLabel: 'Grabar con láser 3D',
  compareRightTitle: 'GRABADO LÁSER',
  exportPrefix: 'laseretch3d',
  subjectNoun: 'grabado láser',
  defaultTopText: 'CAN YOU GUESS\nTHE ENGRAVING?',
  defaultWatermark: '@laseretch.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#1f1812',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: 'auto',
  defaultHoldSec: 3.8,
  defaultSoundVol: 70,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 1024,
  rebuildKeys: ['mode', 'resolution', 'contrast'],
  defaultParams: {
    material: 'oak_wood',
    mode: 'boustrophedon_raster',
    beamColor: 'blue_uv',
    resolution: '128',
    contrast: 1.2,
    activeDuration: 42,
    cameraZoom: 1.0,
    showGantry: true,
    showSparks: true,
    revealEnhance: false,
  },
  controls: [
    {
      kind: 'select',
      key: 'material',
      label: 'Material',
      options: [
        { value: 'oak_wood', label: 'Roble natural' },
        { value: 'dark_walnut', label: 'Nogal oscuro' },
        { value: 'saddle_leather', label: 'Cuero silla' },
        { value: 'anodized_black', label: 'Aluminio anodizado' },
      ],
    },
    {
      kind: 'select',
      key: 'mode',
      label: 'Modo de grabado',
      options: [
        { value: 'boustrophedon_raster', label: 'Barrido raster CNC' },
        { value: 'halftone_pwm', label: 'Semitono PWM (puntos)' },
        { value: 'contour_scan', label: 'Contorno + relleno' },
      ],
    },
    {
      kind: 'select',
      key: 'beamColor',
      label: 'Color del láser',
      options: [
        { value: 'blue_uv', label: 'Azul UV (405 nm)' },
        { value: 'amber_co2', label: 'Ámbar CO₂ (10600 nm)' },
        { value: 'green_diode', label: 'Verde diodo (532 nm)' },
      ],
    },
    {
      kind: 'select',
      key: 'resolution',
      label: 'Resolución',
      options: [
        { value: '64', label: '64 (Grueso · rápido)' },
        { value: '96', label: '96 (Equilibrado)' },
        { value: '128', label: '128 (Detallado · ideal)' },
        { value: '160', label: '160 (Ultra fino)' },
      ],
    },
    {
      kind: 'slider',
      key: 'contrast',
      label: 'Contraste de quemado',
      min: 0.7,
      max: 1.8,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'activeDuration',
      label: 'Duración del grabado',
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
      key: 'showGantry',
      label: 'Mostrar puente CNC',
    },
    {
      kind: 'toggle',
      key: 'showSparks',
      label: 'Mostrar chispas y humo',
    },
    {
      kind: 'toggle',
      key: 'revealEnhance',
      label: 'Realce final al completar',
    },
  ],
  createRenderer: createLaserEtchRenderer,
};
