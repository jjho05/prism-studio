import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getLiveAudioContext, playRevealChord } from '../../shared/lab/audioUtils';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';
import {
  applyPerspectiveCameraFraming,
  type CameraFramingPreset,
} from '../../shared/StudioCameraControl';
import { disposeSceneAndRenderer } from '../../shared/threeDispose';

type PinFinishId =
  | 'brushed_steel'
  | 'warm_brass'
  | 'photo_color'
  | 'neon_cyber'
  | 'matte_obsidian';

type PinEnvironmentId = 'dark_studio' | 'bright_gallery' | 'walnut_desk' | 'slate_blue';

type PinWaveMode = 'radial_pulse' | 'sweep_wave' | 'magnetic_rise' | 'center_bloom';

interface PinEnvSpec {
  bg: string;
  floor: string;
  floorRough: number;
  floorMetal: number;
  frameColor: string;
  frameMetal: number;
  frameRough: number;
  trimColor: string;
  backPlate: string;
  exposure: number;
  hemiSky: string;
  hemiGround: string;
  hemiInt: number;
  keyColor: string;
  keyInt: number;
  fillColor: string;
  fillInt: number;
  rimColor: string;
  rimInt: number;
  envInt: number;
  isDark: boolean;
  useWalnut: boolean;
}

const PIN_ENV_SPECS: Record<PinEnvironmentId, PinEnvSpec> = {
  dark_studio: {
    bg: '#0c0f15',
    floor: '#121620',
    floorRough: 0.44,
    floorMetal: 0.16,
    frameColor: '#1b202a',
    frameMetal: 0.72,
    frameRough: 0.30,
    trimColor: '#4c566a',
    backPlate: '#090b10',
    exposure: 1.06,
    hemiSky: '#a8bceb',
    hemiGround: '#0d1016',
    hemiInt: 0.34,
    keyColor: '#fffaf2',
    keyInt: 2.05,
    fillColor: '#7ea2db',
    fillInt: 0.46,
    rimColor: '#c7f578',
    rimInt: 1.15,
    envInt: 0.92,
    isDark: true,
    useWalnut: false,
  },
  bright_gallery: {
    bg: '#e9e5dd',
    floor: '#ddd7cb',
    floorRough: 0.80,
    floorMetal: 0.02,
    frameColor: '#2a2e35',
    frameMetal: 0.62,
    frameRough: 0.32,
    trimColor: '#8d96a3',
    backPlate: '#171b22',
    exposure: 1.02,
    hemiSky: '#fffdf8',
    hemiGround: '#c4b8a8',
    hemiInt: 0.82,
    keyColor: '#fff7ec',
    keyInt: 1.88,
    fillColor: '#dde8f8',
    fillInt: 0.56,
    rimColor: '#f8fbff',
    rimInt: 0.78,
    envInt: 0.98,
    isDark: false,
    useWalnut: false,
  },
  walnut_desk: {
    bg: '#231a14',
    floor: '#704b2f',
    floorRough: 0.58,
    floorMetal: 0.04,
    frameColor: '#241e1a',
    frameMetal: 0.68,
    frameRough: 0.30,
    trimColor: '#b58d52',
    backPlate: '#100d0b',
    exposure: 1.04,
    hemiSky: '#ffeed8',
    hemiGround: '#3d2819',
    hemiInt: 0.46,
    keyColor: '#ffe7c4',
    keyInt: 2.15,
    fillColor: '#9fb8de',
    fillInt: 0.38,
    rimColor: '#ffcf91',
    rimInt: 0.95,
    envInt: 0.88,
    isDark: true,
    useWalnut: true,
  },
  slate_blue: {
    bg: '#162233',
    floor: '#1d2c42',
    floorRough: 0.48,
    floorMetal: 0.12,
    frameColor: '#222d3e',
    frameMetal: 0.74,
    frameRough: 0.28,
    trimColor: '#6a83a8',
    backPlate: '#0c131d',
    exposure: 1.05,
    hemiSky: '#b7d2f5',
    hemiGround: '#111a26',
    hemiInt: 0.42,
    keyColor: '#f6f9ff',
    keyInt: 2.02,
    fillColor: '#6b9ed9',
    fillInt: 0.54,
    rimColor: '#9ce6ff',
    rimInt: 1.18,
    envInt: 0.96,
    isDark: true,
    useWalnut: false,
  },
};

const PIN_FINISH_SPECS: Record<
  PinFinishId,
  {
    metalness: number;
    roughness: number;
    clearcoat: number;
    clearcoatRoughness: number;
    envMapIntensity: number;
    cyberMode: number;
  }
> = {
  brushed_steel: {
    metalness: 0.92,
    roughness: 0.20,
    clearcoat: 0.36,
    clearcoatRoughness: 0.17,
    envMapIntensity: 1.24,
    cyberMode: 0,
  },
  warm_brass: {
    metalness: 0.90,
    roughness: 0.22,
    clearcoat: 0.42,
    clearcoatRoughness: 0.15,
    envMapIntensity: 1.28,
    cyberMode: 0,
  },
  photo_color: {
    metalness: 0.32,
    roughness: 0.20,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
    envMapIntensity: 0.92,
    cyberMode: 0,
  },
  neon_cyber: {
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 0.65,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.05,
    cyberMode: 1,
  },
  matte_obsidian: {
    metalness: 0.38,
    roughness: 0.42,
    clearcoat: 0.22,
    clearcoatRoughness: 0.34,
    envMapIntensity: 0.86,
    cyberMode: 0,
  },
};

const PIN_CAMERA_PRESETS: Record<'9:16' | '1:1' | '16:9', CameraFramingPreset> = {
  '9:16': { fov: 40, lookY: 1.85, offsetY: 0.2, offsetZ: 8.6 },
  '1:1': { fov: 38, lookY: 1.85, offsetY: 0.15, offsetZ: 7.4 },
  '16:9': { fov: 37, lookY: 1.85, offsetY: 0.1, offsetZ: 6.9 },
};

const WAVE_HEADLINES: Record<PinWaveMode, string> = {
  radial_pulse: 'RADIAL PULSE',
  sweep_wave: 'SWEEP WAVE',
  magnetic_rise: 'MAGNETIC RISE',
  center_bloom: 'CENTER BLOOM',
};

const WAVE_LABELS_ES: Record<PinWaveMode, string> = {
  radial_pulse: 'pulso radial',
  sweep_wave: 'ola diagonal',
  magnetic_rise: 'elevación magnética',
  center_bloom: 'brote central',
};

const MAX_PINS = 96 * 96;
const BOARD_BASE_REST = 0.14;
const BOARD_MAX_TRAVEL_UNIT = 0.56;
const FRAME_PAD = 0.22;
const CHASSIS_DEPTH = 0.44;
const FEET_HEIGHT = 0.12;
const REVEAL_FADE_SEC = 0.72;

// ─── Relief Data Structure ───
interface ReliefData {
  gridSize: number;
  count: number;
  boardW: number;
  boardH: number;
  height: Float32Array;
  lum: Float32Array;
  edge: Float32Array;
  rgb: Float32Array;
  nx: Float32Array;
  ny: Float32Array;
  distNorm: Float32Array;
  diagNorm: Float32Array;
  phaseHash: Float32Array;
}

// ─── Utility Math ───
function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function hash01(i: number): number {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function parseGridSize(raw: unknown): number {
  const n = Math.round(Number(raw ?? 64));
  if (n <= 36) return 36;
  if (n <= 48) return 48;
  if (n <= 64) return 64;
  if (n <= 80) return 80;
  return 96;
}

function parseFinish(raw: unknown): PinFinishId {
  switch (raw) {
    case 'brushed_steel':
    case 'warm_brass':
    case 'photo_color':
    case 'neon_cyber':
    case 'matte_obsidian':
      return raw;
    default:
      return 'brushed_steel';
  }
}

function parseEnv(raw: unknown): PinEnvironmentId {
  switch (raw) {
    case 'dark_studio':
    case 'bright_gallery':
    case 'walnut_desk':
    case 'slate_blue':
      return raw;
    default:
      return 'dark_studio';
  }
}

function parseWaveMode(raw: unknown): PinWaveMode {
  switch (raw) {
    case 'radial_pulse':
    case 'sweep_wave':
    case 'magnetic_rise':
    case 'center_bloom':
      return raw;
    default:
      return 'radial_pulse';
  }
}

function mixRgb(
  out: THREE.Color,
  r0: number,
  g0: number,
  b0: number,
  r1: number,
  g1: number,
  b1: number,
  t: number,
): void {
  const u = clamp01(t);
  out.setRGB(r0 + (r1 - r0) * u, g0 + (g1 - g0) * u, b0 + (b1 - b0) * u, THREE.SRGBColorSpace);
}

// ─── Normalized Cylindrical Pin with Rounded Dome Cap (radius = 1, z ∈ [0, 1]) ───
function createPinGeometry(): THREE.BufferGeometry {
  const domeFrac = 0.042;
  const shoulder = 1.0 - domeFrac;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.97, 0.0),
    new THREE.Vector2(1.0, 0.008),
    new THREE.Vector2(1.0, shoulder),
    new THREE.Vector2(1.0, shoulder),
    new THREE.Vector2(0.86, shoulder + domeFrac * 0.50),
    new THREE.Vector2(0.52, shoulder + domeFrac * 0.87),
    new THREE.Vector2(0.0, 1.0),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  // Orient lathe axis (+Y) onto (+Z) so pins protrude toward the camera
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();

  // Guarantee crisp cylindrical shaft normals along the body and smooth dome cap normals
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (z >= 0.999) {
      norm.setXYZ(i, 0, 0, 1);
    } else if (z <= shoulder + 0.001) {
      const rLen = Math.hypot(x, y) || 1;
      norm.setXYZ(i, x / rLen, y / rLen, 0);
    }
  }
  norm.needsUpdate = true;
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

// ─── Procedural Oiled Walnut Desk Grain Texture ───
function createWalnutTableTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#5c3c24';
  ctx.fillRect(0, 0, 512, 512);
  let seed = 8191;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 240; i++) {
    const y = rand() * 512;
    const h = 0.8 + rand() * 3.8;
    const bright = rand() > 0.56;
    ctx.fillStyle = bright
      ? `rgba(170, 118, 72, ${0.08 + rand() * 0.14})`
      : `rgba(38, 22, 12, ${0.14 + rand() * 0.22})`;
    ctx.fillRect(0, y, 512, h);
  }
  for (let i = 0; i < 38; i++) {
    const y0 = rand() * 512;
    ctx.strokeStyle = 'rgba(28, 16, 9, 0.22)';
    ctx.lineWidth = 0.8 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    for (let x = 0; x <= 512; x += 64) {
      ctx.lineTo(x, y0 + Math.sin(x * 0.02 + i) * (2 + rand() * 4));
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ─── Procedural Perforated Dark Backing Plate Texture ───
function createPerforatedPlateTex(gridSize: number, baseHex: string): THREE.CanvasTexture {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const cell = size / gridSize;
  const holeR = Math.max(1.3, cell * 0.36);

  // Subtle chamfered light catch around every pin bore
  ctx.fillStyle = 'rgba(190, 208, 232, 0.12)';
  for (let r = 0; r < gridSize; r++) {
    const cy = (r + 0.5) * cell;
    for (let col = 0; col < gridSize; col++) {
      const cx = (col + 0.5) * cell;
      ctx.beginPath();
      ctx.arc(cx, cy + 0.5, holeR * 1.12, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Deep dark drilled hole interiors
  ctx.fillStyle = '#030407';
  for (let r = 0; r < gridSize; r++) {
    const cy = (r + 0.5) * cell;
    for (let col = 0; col < gridSize; col++) {
      const cx = (col + 0.5) * cell;
      ctx.beginPath();
      ctx.arc(cx, cy, holeR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  return tex;
}

// ─── Multi-Step Anti-Aliased Downsample into Grid Relief + Sobel Edge Enhancement ───
function buildReliefFromCanvas(
  srcCanvas: HTMLCanvasElement,
  gridSize: number,
  invertDepth: boolean,
): ReliefData {
  const aspectRaw = srcCanvas.width / Math.max(1, srcCanvas.height);
  const aspect = Math.max(0.62, Math.min(1.62, aspectRaw));
  const maxBoardDim = 3.22;
  const boardW = aspect >= 1 ? maxBoardDim : maxBoardDim * aspect;
  const boardH = aspect >= 1 ? maxBoardDim / aspect : maxBoardDim;

  // Multi-step downsample prevents moire when gridSize is 36..48 on 512px inputs
  let curCanvas: HTMLCanvasElement = srcCanvas;
  let curW = srcCanvas.width;
  let curH = srcCanvas.height;
  while (curW > gridSize * 2 || curH > gridSize * 2) {
    const nextW = Math.max(gridSize, Math.round(curW * 0.5));
    const nextH = Math.max(gridSize, Math.round(curH * 0.5));
    const step = document.createElement('canvas');
    step.width = nextW;
    step.height = nextH;
    const sctx = step.getContext('2d')!;
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(curCanvas, 0, 0, nextW, nextH);
    curCanvas = step;
    curW = nextW;
    curH = nextH;
  }

  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = gridSize;
  sampleCanvas.height = gridSize;
  const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(curCanvas, 0, 0, gridSize, gridSize);
  const imgData = ctx.getImageData(0, 0, gridSize, gridSize).data;

  const count = gridSize * gridSize;
  const rawLum = new Float32Array(count);
  const rgb = new Float32Array(count * 3);
  const lum = new Float32Array(count);
  const edge = new Float32Array(count);
  const height = new Float32Array(count);
  const nxArr = new Float32Array(count);
  const nyArr = new Float32Array(count);
  const distNorm = new Float32Array(count);
  const diagNorm = new Float32Array(count);
  const phaseHash = new Float32Array(count);

  const hist = new Uint32Array(256);
  for (let i = 0; i < count; i++) {
    const p = i * 4;
    const r = imgData[p] / 255;
    const g = imgData[p + 1] / 255;
    const b = imgData[p + 2] / 255;
    rgb[i * 3] = r;
    rgb[i * 3 + 1] = g;
    rgb[i * 3 + 2] = b;
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    rawLum[i] = l;
    const bin = Math.min(255, Math.max(0, Math.round(l * 255)));
    hist[bin]++;
  }

  // Gentle percentile stretch (3% .. 97%) so flat/moody photos still sculpt richly
  const lowCut = Math.floor(count * 0.03);
  const highCut = Math.floor(count * 0.97);
  let acc = 0;
  let pLo = 0;
  let pHi = 255;
  for (let b = 0; b < 256; b++) {
    acc += hist[b];
    if (acc >= lowCut) {
      pLo = b;
      break;
    }
  }
  acc = 0;
  for (let b = 255; b >= 0; b--) {
    acc += hist[b];
    if (acc >= count - highCut) {
      pHi = b;
      break;
    }
  }
  const lo = pLo / 255;
  const span = Math.max(0.18, (pHi - pLo) / 255);
  for (let i = 0; i < count; i++) {
    const stretched = clamp01((rawLum[i] - lo) / span);
    lum[i] = rawLum[i] * 0.45 + stretched * 0.55;
  }

  const getL = (cx: number, ry: number): number => {
    const x = Math.max(0, Math.min(gridSize - 1, cx));
    const y = Math.max(0, Math.min(gridSize - 1, ry));
    return lum[y * gridSize + x];
  };

  let maxEdge = 0.001;
  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      const idx = r * gridSize + c;
      const tl = getL(c - 1, r - 1);
      const tc = getL(c, r - 1);
      const tr = getL(c + 1, r - 1);
      const ml = getL(c - 1, r);
      const mr = getL(c + 1, r);
      const bl = getL(c - 1, r + 1);
      const bc = getL(c, r + 1);
      const br = getL(c + 1, r + 1);
      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const mag = Math.hypot(gx, gy) * 0.25;
      edge[idx] = mag;
      if (mag > maxEdge) maxEdge = mag;
    }
  }

  const invEdge = 1 / Math.max(0.28, maxEdge * 0.92);
  const invSpan = gridSize > 1 ? 1 / (gridSize - 1) : 1;

  for (let r = 0; r < gridSize; r++) {
    // Row 0 is top of image -> +ny points up
    const ny = 1 - 2 * (r * invSpan);
    const vTopDown = r * invSpan;
    for (let c = 0; c < gridSize; c++) {
      const idx = r * gridSize + c;
      const nx = 2 * (c * invSpan) - 1;
      const u = c * invSpan;
      nxArr[idx] = nx;
      nyArr[idx] = ny;
      distNorm[idx] = clamp01(Math.hypot(nx, ny) / Math.SQRT2);
      diagNorm[idx] = clamp01(u * 0.62 + vTopDown * 0.38);
      phaseHash[idx] = hash01(idx + 17);

      const blurAvg =
        (getL(c - 1, r) + getL(c + 1, r) + getL(c, r - 1) + getL(c, r + 1)) * 0.25;
      const localDetail = lum[idx] - blurAvg;
      const eNorm = clamp01(edge[idx] * invEdge);
      edge[idx] = eNorm;

      const base = invertDepth ? 1 - lum[idx] : lum[idx];
      const signedDetail = invertDepth ? -localDetail : localDetail;
      // Mild Sobel edge ridge lift + crisp local detail so contours pop in 3D
      const sculpted = clamp01(base * 0.90 + 0.03 + signedDetail * 0.34 + eNorm * 0.16);
      height[idx] = sculpted;
    }
  }

  return {
    gridSize,
    count,
    boardW,
    boardH,
    height,
    lum,
    edge,
    rgb,
    nx: nxArr,
    ny: nyArr,
    distNorm,
    diagNorm,
    phaseHash,
  };
}

// ─── Paint Instanced Pin Colors According to Finish ───
function paintPinColors(
  mesh: THREE.InstancedMesh,
  relief: ReliefData,
  finish: PinFinishId,
  invertDepth: boolean,
): void {
  const col = new THREE.Color();
  const n = Math.min(relief.count, MAX_PINS);
  for (let i = 0; i < n; i++) {
    const h = relief.height[i];
    const l = invertDepth ? 1 - relief.lum[i] : relief.lum[i];
    const tone = clamp01(l * 0.58 + h * 0.42);
    if (finish === 'brushed_steel') {
      if (tone < 0.5) {
        mixRgb(col, 0.20, 0.24, 0.30, 0.68, 0.73, 0.80, tone * 2);
      } else {
        mixRgb(col, 0.68, 0.73, 0.80, 0.96, 0.98, 1.0, (tone - 0.5) * 2);
      }
    } else if (finish === 'warm_brass') {
      if (tone < 0.5) {
        mixRgb(col, 0.24, 0.15, 0.07, 0.78, 0.58, 0.25, tone * 2);
      } else {
        mixRgb(col, 0.78, 0.58, 0.25, 1.0, 0.91, 0.68, (tone - 0.5) * 2);
      }
    } else if (finish === 'photo_color') {
      const o = i * 3;
      const lift = 1.04;
      col.setRGB(
        clamp01(relief.rgb[o] * lift),
        clamp01(relief.rgb[o + 1] * lift),
        clamp01(relief.rgb[o + 2] * lift),
        THREE.SRGBColorSpace,
      );
    } else if (finish === 'neon_cyber') {
      // Depth-mapped cyan -> electric lime -> hot magenta ramp (tip glows via shader)
      if (h < 0.33) {
        mixRgb(col, 0.05, 0.45, 0.95, 0.06, 0.88, 0.92, h / 0.33);
      } else if (h < 0.68) {
        mixRgb(col, 0.06, 0.88, 0.92, 0.64, 0.96, 0.22, (h - 0.33) / 0.35);
      } else {
        mixRgb(col, 0.64, 0.96, 0.22, 0.98, 0.24, 0.62, (h - 0.68) / 0.32);
      }
    } else {
      // matte_obsidian
      if (tone < 0.5) {
        mixRgb(col, 0.07, 0.08, 0.11, 0.28, 0.31, 0.37, tone * 2);
      } else {
        mixRgb(col, 0.28, 0.31, 0.37, 0.68, 0.72, 0.79, (tone - 0.5) * 2);
      }
    }
    mesh.setColorAt(i, col);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

// ─── Deterministic Scrub-Safe Wave Evaluation ───
function evalPinWaveNorm(
  mode: PinWaveMode,
  tNorm: number,
  targetH: number,
  dist: number,
  diag: number,
  pHash: number,
): number {
  if (tNorm >= 0.999) return targetH;
  if (tNorm <= 0) return 0.02;

  if (mode === 'radial_pulse') {
    const start = 0.04 + dist * 0.56;
    const localT = (tNorm - start) / 0.36;
    if (localT <= 0) {
      // Pre-wave anticipation ripple
      const pre = Math.exp(-Math.pow((dist - tNorm * 1.4) / 0.13, 2)) * 0.09;
      return pre * smoothstep(0.0, 0.12, tNorm);
    }
    const env = Math.exp(-localT * 4.4);
    const spring = 1 - env * Math.cos(localT * 11.2);
    const crest = Math.exp(-Math.pow((dist - (tNorm - 0.04) / 0.62) / 0.10, 2)) * 0.26 * (1 - smoothstep(0.68, 0.94, tNorm));
    return clamp01(targetH * spring + crest * (1 - localT * 0.55));
  }

  if (mode === 'sweep_wave') {
    const start = 0.03 + diag * 0.58;
    const localT = (tNorm - start) / 0.34;
    if (localT <= 0) {
      const lead = Math.exp(-Math.pow((diag - tNorm * 1.35) / 0.09, 2)) * 0.12;
      return lead;
    }
    const settle = 1 - Math.exp(-localT * 5.0) * Math.cos(localT * 9.8);
    const ribbon =
      Math.exp(-Math.pow((diag - (tNorm - 0.02) / 0.65) / 0.085, 2)) *
      0.24 *
      (1 - smoothstep(0.70, 0.95, tNorm));
    return clamp01(targetH * settle + ribbon * Math.max(0, 1 - localT * 0.7));
  }

  if (mode === 'magnetic_rise') {
    // Low noisy vibration that progressively magnet-locks upward into the relief
    const lockStart = 0.18 + (1 - targetH) * 0.24 + pHash * 0.26;
    const lockEnd = Math.min(0.95, lockStart + 0.24);
    const lockU = smoothstep(lockStart, lockEnd, tNorm);
    const buzzAmp = (1 - lockU) * (0.04 + 0.09 * smoothstep(0.0, 0.22, tNorm));
    const buzz =
      Math.sin(tNorm * 62.0 + pHash * 41.0) * 0.55 +
      Math.sin(tNorm * 107.0 + pHash * 83.0) * 0.45;
    const rise = 1 - Math.pow(1 - lockU, 3) * Math.cos(lockU * Math.PI * 1.3);
    const snap = lockU > 0 ? rise : 0;
    const finalMix = smoothstep(lockEnd - 0.04, Math.min(0.99, lockEnd + 0.08), tNorm);
    const raw = (targetH * snap) + Math.max(0, buzz) * buzzAmp;
    return clamp01(raw * (1 - finalMix) + targetH * finalMix);
  }

  // center_bloom: outer edges emerge first, converging inward to lock the focal center
  const invD = 1 - dist;
  const start = 0.04 + invD * 0.56;
  const localT = (tNorm - start) / 0.36;
  if (localT <= 0) {
    const inwardWave = Math.exp(-Math.pow((invD - tNorm * 1.38) / 0.12, 2)) * 0.11;
    return inwardWave;
  }
  const env = Math.exp(-localT * 4.5);
  const bloom = 1 - env * Math.cos(localT * 10.6);
  const ring =
    Math.exp(-Math.pow((invD - (tNorm - 0.04) / 0.62) / 0.095, 2)) *
    0.25 *
    (1 - smoothstep(0.72, 0.95, tNorm));
  return clamp01(targetH * bloom + ring * Math.max(0, 1 - localT * 0.6));
}

function evalWaveEnergy(mode: PinWaveMode, tNorm: number): number {
  if (tNorm <= 0 || tNorm >= 0.995) return 0;
  if (mode === 'magnetic_rise') {
    const buzz = smoothstep(0.0, 0.14, tNorm) * (1 - smoothstep(0.74, 0.96, tNorm));
    const surge = Math.exp(-Math.pow((tNorm - 0.52) / 0.24, 2));
    return clamp01(buzz * 0.52 + surge * 0.68);
  }
  const attack = smoothstep(0.0, 0.10, tNorm);
  const release = 1 - smoothstep(0.72, 0.98, tNorm);
  const mid = 0.55 + 0.45 * Math.sin(tNorm * Math.PI);
  return clamp01(attack * release * mid);
}

// ─── Metallic Pin-Bed ASMR Audio (shared live + offline 48 kHz) ───
const CHIME_SCALE_HZ = [880.0, 1108.73, 1318.51, 1479.98, 1760.0, 1975.53, 2217.46, 2637.02];

let cachedPinNoise: AudioBuffer | null = null;
let cachedPinNoiseSr = 0;

function getMetallicNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (cachedPinNoise && cachedPinNoiseSr === ctx.sampleRate && ctx instanceof AudioContext) {
    return cachedPinNoise;
  }
  const len = Math.floor(ctx.sampleRate * 1.2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  let lp = 0;
  let hp = 0;
  let seed = 13379;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < len; i++) {
    const w = rand() * 2 - 1;
    lp = 0.72 * lp + 0.28 * w;
    hp = w - lp;
    ch[i] = Math.max(-1, Math.min(1, hp * 0.85 + w * 0.15));
  }
  if (ctx instanceof AudioContext) {
    cachedPinNoise = buf;
    cachedPinNoiseSr = ctx.sampleRate;
  }
  return buf;
}

function scheduleMetallicRippleGrain(
  ctx: BaseAudioContext,
  noiseBuf: AudioBuffer,
  when: number,
  vol: number,
  energy: number,
  seedIdx: number,
): void {
  const amp = vol * energy * 0.085;
  if (amp <= 0.001) return;

  const dur = 0.085;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  const fCenter = 2000 + energy * 1950 + ((seedIdx * 37) % 13) * 60;
  bp.frequency.setValueAtTime(fCenter, when);
  bp.Q.setValueAtTime(2.6, when);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(amp, when + 0.014);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);

  src.connect(bp);
  bp.connect(g);
  g.connect(ctx.destination);

  if (ctx instanceof AudioContext) {
    src.onended = () => {
      try {
        src.disconnect();
        bp.disconnect();
        g.disconnect();
      } catch {
        // ignore
      }
    };
  }
  const offset = (((seedIdx * 71) % 100) / 100) * Math.max(0.1, noiseBuf.duration - dur - 0.04);
  src.start(when, offset, dur + 0.02);
}

function scheduleSteelChimePing(
  ctx: BaseAudioContext,
  when: number,
  vol: number,
  noteIdx: number,
  intensity: number,
): void {
  const amp = vol * intensity * 0.055;
  if (amp <= 0.0008) return;
  const baseHz = CHIME_SCALE_HZ[noteIdx % CHIME_SCALE_HZ.length];
  const dur = 0.16 + (noteIdx % 3) * 0.045;

  const osc1 = ctx.createOscillator();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(baseHz, when);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(baseHz * 2.756, when); // authentic tubular steel partial

  const g1 = ctx.createGain();
  g1.gain.setValueAtTime(0.0001, when);
  g1.gain.linearRampToValueAtTime(amp, when + 0.003);
  g1.gain.exponentialRampToValueAtTime(0.0001, when + dur);

  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.0001, when);
  g2.gain.linearRampToValueAtTime(amp * 0.22, when + 0.002);
  g2.gain.exponentialRampToValueAtTime(0.0001, when + dur * 0.42);

  osc1.connect(g1);
  osc2.connect(g2);
  g1.connect(ctx.destination);
  g2.connect(ctx.destination);

  if (ctx instanceof AudioContext) {
    osc1.onended = () => {
      try {
        osc1.disconnect();
        osc2.disconnect();
        g1.disconnect();
        g2.disconnect();
      } catch {
        // ignore
      }
    };
  }
  osc1.start(when);
  osc2.start(when);
  osc1.stop(when + dur + 0.02);
  osc2.stop(when + dur * 0.45 + 0.02);
}

async function renderOfflinePinArtAudio(opts: {
  durationSec: number;
  holdSec: number;
  soundVol: number;
  mode: PinWaveMode;
}): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const vol = Math.max(0, Math.min(1, opts.soundVol / 100));
  if (vol <= 0.005) return null;

  const sr = 48000;
  const total = Math.max(1, opts.durationSec);
  const activeDur = Math.max(0.4, total - Math.max(0.3, opts.holdSec));
  const ctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr);
  const noiseBuf = getMetallicNoiseBuffer(ctx);

  // Continuous shimmering metallic pin ripple bed modulated by waveEnergy
  const rippleStep = 0.055;
  let grainIdx = 0;
  for (let t = 0.02; t < activeDur; t += rippleStep) {
    const tNorm = clamp01(t / activeDur);
    const energy = evalWaveEnergy(opts.mode, tNorm);
    if (energy > 0.04) {
      scheduleMetallicRippleGrain(ctx, noiseBuf, t, vol, energy, grainIdx);
    }
    grainIdx++;
  }

  // Sparse resonant steel chime pings following wave intensity
  let pingIdx = 0;
  let tPing = 0.14;
  while (tPing < activeDur - 0.18) {
    const tNorm = clamp01(tPing / activeDur);
    const energy = evalWaveEnergy(opts.mode, tNorm);
    if (energy > 0.12) {
      const note = (pingIdx * 3 + Math.floor(tNorm * 7)) % CHIME_SCALE_HZ.length;
      scheduleSteelChimePing(ctx, tPing, vol, note, 0.55 + energy * 0.45);
    }
    const spacing = 0.24 + (1 - energy) * 0.30 + hash01(pingIdx * 19) * 0.14;
    tPing += spacing;
    pingIdx++;
  }

  // Reveal shimmering metallic chord (matches live playRevealChord 329.63 Hz E4 major-ish bloom)
  const chordStart = Math.max(0.1, activeDur);
  [329.63, 415.30, 493.88, 659.25].forEach((f, ci) => {
    const start = chordStart + ci * 0.055;
    if (start >= total - 0.08) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(vol * 0.065, start + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, Math.min(total, start + 0.95));
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(start);
    osc.stop(Math.min(total, start + 1.0));
  });

  return ctx.startRendering();
}

// ─── Renderer Factory ───
function createPinArtRenderer(): LabRendererHandle {
  let relief: ReliefData | null = null;
  let sourceCanvasRef: HTMLCanvasElement | null = null;
  let prepareSeq = 0;

  let renderer: THREE.WebGLRenderer | null = null;
  let pmrem: THREE.PMREMGenerator | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;

  let hemiLight: THREE.HemisphereLight | null = null;
  let keyLight: THREE.DirectionalLight | null = null;
  let fillLight: THREE.DirectionalLight | null = null;
  let rimLight: THREE.DirectionalLight | null = null;

  let floorMesh: THREE.Mesh | null = null;
  let floorMat: THREE.MeshStandardMaterial | null = null;
  let walnutTex: THREE.CanvasTexture | null = null;

  let assemblyGroup: THREE.Group | null = null;
  let frameGroup: THREE.Group | null = null;
  let frameMat: THREE.MeshPhysicalMaterial | null = null;
  let trimMat: THREE.MeshPhysicalMaterial | null = null;
  let boltMat: THREE.MeshStandardMaterial | null = null;
  let chassisMesh: THREE.Mesh | null = null;
  let chassisMat: THREE.MeshStandardMaterial | null = null;
  let backPlateMesh: THREE.Mesh | null = null;
  let backPlateMat: THREE.MeshStandardMaterial | null = null;
  let holeTex: THREE.CanvasTexture | null = null;
  let lastHoleKey = '';

  let pinGeo: THREE.BufferGeometry | null = null;
  let pinMat: THREE.MeshPhysicalMaterial | null = null;
  let pinMesh: THREE.InstancedMesh | null = null;

  let revealPlane: THREE.Mesh | null = null;
  let revealMat: THREE.MeshBasicMaterial | null = null;
  let lastRevealSrc: HTMLCanvasElement | null = null;

  // Custom shader uniforms for neon_cyber tip emissive bloom (zero vertex displacement)
  const uCyberMode = { value: 0.0 };
  const uWaveGlow = { value: 0.0 };

  let lastEnvKey = '';
  let lastFrameGeomKey = '';
  let lastColorKey = '';
  let lastAudioGrainTime = -1;
  let lastAudioPingTime = -1;
  let lastObservedTime = -1;
  let audioSeedIdx = 0;

  const dummy = new THREE.Object3D();
  const targetVec = new THREE.Vector3();
  const offsetVec = new THREE.Vector3();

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
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    scene = new THREE.Scene();
    pmrem = new THREE.PMREMGenerator(renderer);
    envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.92;

    camera = new THREE.PerspectiveCamera(40, w / Math.max(1, h), 0.1, 100);

    hemiLight = new THREE.HemisphereLight('#a8bceb', '#0d1016', 0.34);
    scene.add(hemiLight);

    keyLight = new THREE.DirectionalLight('#fffaf2', 2.05);
    keyLight.position.set(4.8, 6.8, 6.6);
    keyLight.target.position.set(0, 1.85, 0);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 1.0;
    keyLight.shadow.camera.far = 24.0;
    keyLight.shadow.camera.left = -3.6;
    keyLight.shadow.camera.right = 3.6;
    keyLight.shadow.camera.top = 3.6;
    keyLight.shadow.camera.bottom = -3.6;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.008;
    scene.add(keyLight);
    scene.add(keyLight.target);

    fillLight = new THREE.DirectionalLight('#7ea2db', 0.46);
    fillLight.position.set(-5.5, 2.2, 4.2);
    scene.add(fillLight);

    rimLight = new THREE.DirectionalLight('#c7f578', 1.15);
    rimLight.position.set(-4.6, 5.4, -3.8);
    scene.add(rimLight);

    walnutTex = createWalnutTableTex();
    floorMat = new THREE.MeshStandardMaterial({
      color: '#121620',
      roughness: 0.44,
      metalness: 0.16,
    });
    floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    assemblyGroup = new THREE.Group();
    scene.add(assemblyGroup);

    // Metallic Housing Frame Group (built/scaled when board dimensions update)
    frameGroup = new THREE.Group();
    assemblyGroup.add(frameGroup);

    frameMat = new THREE.MeshPhysicalMaterial({
      color: '#1b202a',
      metalness: 0.72,
      roughness: 0.30,
      clearcoat: 0.38,
      clearcoatRoughness: 0.22,
    });
    trimMat = new THREE.MeshPhysicalMaterial({
      color: '#4c566a',
      metalness: 0.88,
      roughness: 0.18,
      clearcoat: 0.5,
      clearcoatRoughness: 0.14,
    });
    boltMat = new THREE.MeshStandardMaterial({
      color: '#9aa6ba',
      metalness: 0.94,
      roughness: 0.18,
    });
    chassisMat = new THREE.MeshStandardMaterial({
      color: '#0e1218',
      metalness: 0.48,
      roughness: 0.58,
    });
    backPlateMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.68,
      metalness: 0.22,
    });

    chassisMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), chassisMat);
    chassisMesh.castShadow = true;
    chassisMesh.receiveShadow = true;
    assemblyGroup.add(chassisMesh);

    backPlateMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), backPlateMat);
    backPlateMesh.receiveShadow = true;
    assemblyGroup.add(backPlateMesh);

    // 4 beveled frame bars + 4 inner aperture trim bars + 4 corner hex bolts + 2 desk feet
    const barGeo = new THREE.BoxGeometry(1, 1, 1);
    const barNames = [
      'barTop',
      'barBot',
      'barLeft',
      'barRight',
      'trimTop',
      'trimBot',
      'trimLeft',
      'trimRight',
      'footL',
      'footR',
    ];
    for (const name of barNames) {
      const mat = name.startsWith('trim') ? trimMat : frameMat;
      const m = new THREE.Mesh(barGeo, mat);
      m.name = name;
      m.castShadow = true;
      m.receiveShadow = true;
      frameGroup.add(m);
    }

    const boltGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.028, 12);
    boltGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const bolt = new THREE.Mesh(boltGeo, boltMat);
      bolt.name = `bolt${i}`;
      bolt.castShadow = false;
      bolt.receiveShadow = true;
      frameGroup.add(bolt);
    }

    // Gleaming Instanced Pin Matrix (single draw call up to 96×96 = 9,216 pins)
    pinGeo = createPinGeometry();
    pinMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.92,
      roughness: 0.20,
      clearcoat: 0.36,
      clearcoatRoughness: 0.17,
      envMapIntensity: 1.24,
    });
    pinMat.customProgramCacheKey = () => 'pinart-pin-neon-tip-v1';
    pinMat.onBeforeCompile = (shader) => {
      shader.uniforms.uCyberMode = uCyberMode;
      shader.uniforms.uWaveGlow = uWaveGlow;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying float vPinTip;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvPinTip = position.z;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uCyberMode;\nuniform float uWaveGlow;\nvarying float vPinTip;',
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
vec3 cyberTipColor = vec3(0.0);
if (uCyberMode > 0.5) {
  float tipMask = smoothstep(0.84, 0.968, vPinTip);
  vec3 obsidianShaft = vec3(0.020, 0.024, 0.042);
  cyberTipColor = diffuseColor.rgb;
  diffuseColor.rgb = mix(obsidianShaft, cyberTipColor * 0.92, tipMask);
}`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
if (uCyberMode > 0.5) {
  float glowMask = smoothstep(0.86, 0.985, vPinTip);
  totalEmissiveRadiance += cyberTipColor * glowMask * (0.48 + uWaveGlow * 0.62);
}`,
        );
    };

    pinMesh = new THREE.InstancedMesh(pinGeo, pinMat, MAX_PINS);
    pinMesh.castShadow = true;
    pinMesh.receiveShadow = true;
    pinMesh.frustumCulled = false;
    assemblyGroup.add(pinMesh);

    // Optional flat crisp photo overlay revealed smoothly during hold
    revealMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
    });
    revealPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), revealMat);
    revealPlane.visible = false;
    assemblyGroup.add(revealPlane);
  };

  const applyEnvironment = (envId: PinEnvironmentId, sceneBgColor: string, backHexOverride?: string) => {
    if (!scene || !renderer || !hemiLight || !keyLight || !fillLight || !rimLight || !floorMat || !frameMat || !trimMat) {
      return;
    }
    const spec = PIN_ENV_SPECS[envId];
    const hasCustomBg = Boolean(sceneBgColor && sceneBgColor !== 'auto');
    const key = `${envId}|${hasCustomBg ? sceneBgColor : 'default'}|${backHexOverride ?? ''}`;
    if (key === lastEnvKey) return;
    lastEnvKey = key;

    const bgHex = hasCustomBg ? sceneBgColor : spec.bg;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.Fog(bgHex, 14, 34);
    scene.environmentIntensity = spec.envInt;
    renderer.toneMappingExposure = spec.exposure;

    hemiLight.color.set(spec.hemiSky);
    hemiLight.groundColor.set(spec.hemiGround);
    hemiLight.intensity = spec.hemiInt;
    keyLight.color.set(spec.keyColor);
    keyLight.intensity = spec.keyInt;
    fillLight.color.set(spec.fillColor);
    fillLight.intensity = spec.fillInt;
    rimLight.color.set(spec.rimColor);
    rimLight.intensity = spec.rimInt;

    if (spec.useWalnut && !hasCustomBg && walnutTex) {
      floorMat.map = walnutTex;
      floorMat.color.set('#b98c63');
      floorMat.roughness = 0.56;
      floorMat.metalness = 0.04;
    } else {
      floorMat.map = null;
      floorMat.color.set(hasCustomBg ? sceneBgColor : spec.floor);
      floorMat.roughness = hasCustomBg ? 0.55 : spec.floorRough;
      floorMat.metalness = hasCustomBg ? 0.08 : spec.floorMetal;
    }
    floorMat.needsUpdate = true;

    frameMat.color.set(spec.frameColor);
    frameMat.metalness = spec.frameMetal;
    frameMat.roughness = spec.frameRough;
    frameMat.needsUpdate = true;

    trimMat.color.set(spec.trimColor);
    trimMat.needsUpdate = true;
  };

  const updateHousingGeometry = (boardW: number, boardH: number, gridSize: number, backHex: string) => {
    if (!frameGroup || !chassisMesh || !backPlateMesh || !backPlateMat) return;
    const outerW = boardW + FRAME_PAD * 2;
    const outerH = boardH + FRAME_PAD * 2;
    const boardCenterY = FEET_HEIGHT + outerH * 0.5;
    const geomKey = `${boardW.toFixed(3)}|${boardH.toFixed(3)}|${gridSize}|${backHex}`;

    if (geomKey !== lastFrameGeomKey) {
      lastFrameGeomKey = geomKey;

      const setBar = (name: string, w: number, h: number, d: number, x: number, y: number, z: number) => {
        const m = frameGroup!.getObjectByName(name) as THREE.Mesh | undefined;
        if (!m) return;
        m.scale.set(w, h, d);
        m.position.set(x, y, z);
      };

      const bezelDepth = CHASSIS_DEPTH + 0.14;
      const bezelZ = -CHASSIS_DEPTH * 0.5 + 0.06;
      // Outer metallic bezel bars
      setBar('barTop', outerW, FRAME_PAD, bezelDepth, 0, boardCenterY + boardH * 0.5 + FRAME_PAD * 0.5, bezelZ);
      setBar('barBot', outerW, FRAME_PAD, bezelDepth, 0, boardCenterY - boardH * 0.5 - FRAME_PAD * 0.5, bezelZ);
      setBar('barLeft', FRAME_PAD, boardH, bezelDepth, -boardW * 0.5 - FRAME_PAD * 0.5, boardCenterY, bezelZ);
      setBar('barRight', FRAME_PAD, boardH, bezelDepth, boardW * 0.5 + FRAME_PAD * 0.5, boardCenterY, bezelZ);

      // Inner hairline aperture trim lip framing the pins crisply
      const trimT = 0.026;
      const trimD = 0.095;
      const trimZ = 0.075;
      setBar('trimTop', boardW + trimT * 2, trimT, trimD, 0, boardCenterY + boardH * 0.5 + trimT * 0.5, trimZ);
      setBar('trimBot', boardW + trimT * 2, trimT, trimD, 0, boardCenterY - boardH * 0.5 - trimT * 0.5, trimZ);
      setBar('trimLeft', trimT, boardH, trimD, -boardW * 0.5 - trimT * 0.5, boardCenterY, trimZ);
      setBar('trimRight', trimT, boardH, trimD, boardW * 0.5 + trimT * 0.5, boardCenterY, trimZ);

      // Twin sleek anodized desk feet grounded at y = 0
      const footX = outerW * 0.34;
      const footW = 0.34;
      const footD = CHASSIS_DEPTH + 0.56;
      setBar('footL', footW, FEET_HEIGHT, footD, -footX, FEET_HEIGHT * 0.5, -CHASSIS_DEPTH * 0.42 + 0.06);
      setBar('footR', footW, FEET_HEIGHT, footD, footX, FEET_HEIGHT * 0.5, -CHASSIS_DEPTH * 0.42 + 0.06);

      // 4 machined corner hex bolts on front bezel face
      const bx = boardW * 0.5 + FRAME_PAD * 0.52;
      const by = boardH * 0.5 + FRAME_PAD * 0.52;
      const bz = bezelZ + bezelDepth * 0.5 + 0.008;
      const corners: Array<[number, number]> = [
        [-bx, boardCenterY + by],
        [bx, boardCenterY + by],
        [-bx, boardCenterY - by],
        [bx, boardCenterY - by],
      ];
      corners.forEach(([cx, cy], idx) => {
        const bolt = frameGroup!.getObjectByName(`bolt${idx}`) as THREE.Mesh | undefined;
        if (bolt) bolt.position.set(cx, cy, bz);
      });

      chassisMesh.scale.set(outerW - 0.04, outerH - 0.04, CHASSIS_DEPTH);
      chassisMesh.position.set(0, boardCenterY, -CHASSIS_DEPTH * 0.5 - 0.015);

      backPlateMesh.scale.set(boardW + 0.01, boardH + 0.01, 1);
      backPlateMesh.position.set(0, boardCenterY, 0.001);

      if (keyLight) {
        keyLight.target.position.set(0, boardCenterY, 0);
        keyLight.target.updateMatrixWorld();
      }
    }

    const holeKey = `${gridSize}|${backHex}`;
    if (holeKey !== lastHoleKey) {
      holeTex?.dispose();
      holeTex = createPerforatedPlateTex(gridSize, backHex);
      backPlateMat.map = holeTex;
      backPlateMat.needsUpdate = true;
      lastHoleKey = holeKey;
    }
  };

  return {
    getBaseDurationSec: (params, holdSec) => {
      const active = Math.max(10, Math.min(60, Number(params.activeDuration ?? 20)));
      const hold = Math.max(1.0, Math.min(10.0, holdSec));
      return active + hold;
    },
    getSummaryMeta: (params) => {
      const g = parseGridSize(params.gridSize);
      const count = g * g;
      const depth = Number(params.reliefDepth ?? 1.25).toFixed(2);
      return `${g}×${g} · ${count.toLocaleString('en-US')} pines · ${depth}×`;
    },
    getPhaseLabel: (progress, isReveal, params) => {
      const g = parseGridSize(params.gridSize);
      if (isReveal) return `Relieve listo · ${g}×${g} (100%)`;
      const mode = parseWaveMode(params.waveMode);
      return `Formando ${WAVE_LABELS_ES[mode]} · ${Math.round(progress * 100)}%`;
    },
    prepare: (ctx, params) => {
      const gridSize = parseGridSize(params.gridSize);
      const invertDepth = Boolean(params.invertDepth ?? false);
      sourceCanvasRef = ctx.processed.preparedCanvas;
      relief = buildReliefFromCanvas(sourceCanvasRef, gridSize, invertDepth);
      prepareSeq++;
      lastColorKey = '';
      lastAudioGrainTime = -1;
      lastAudioPingTime = -1;
      lastObservedTime = -1;
      audioSeedIdx = 0;

      ensureScene(ctx.width, ctx.height);

      if (revealMat && lastRevealSrc !== sourceCanvasRef) {
        revealMat.map?.dispose();
        const tex = new THREE.CanvasTexture(sourceCanvasRef);
        tex.colorSpace = THREE.SRGBColorSpace;
        const isPow2 =
          (sourceCanvasRef.width & (sourceCanvasRef.width - 1)) === 0 &&
          (sourceCanvasRef.height & (sourceCanvasRef.height - 1)) === 0;
        const canMipmap = Boolean(renderer?.capabilities.isWebGL2) || isPow2;
        tex.generateMipmaps = canMipmap;
        tex.minFilter = canMipmap ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = Math.min(8, renderer?.capabilities.getMaxAnisotropy() ?? 4);
        revealMat.map = tex;
        revealMat.needsUpdate = true;
        lastRevealSrc = sourceCanvasRef;
      }
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, params, isPreview }) => {
      const w = canvas.width;
      const h = canvas.height;
      const ctx = canvas.getContext('2d');
      if (!ctx || !relief) {
        return { eyebrowText: 'PINART 3D', headlineText: 'READY' };
      }
      ensureScene(w, h);
      if (renderer!.domElement.width !== w || renderer!.domElement.height !== h) {
        renderer!.setSize(w, h, false);
      }

      const finish = parseFinish(params.pinFinish);
      const envId = parseEnv(params.environment);
      const waveMode = parseWaveMode(params.waveMode);
      const reliefDepth = Math.max(0.4, Math.min(2.2, Number(params.reliefDepth ?? 1.25)));
      const invertDepth = Boolean(params.invertDepth ?? false);
      const cameraZoom = Math.max(0.75, Math.min(1.45, Number(params.cameraZoom ?? 1.0)));
      const revealPhotoOverlay = Boolean(params.revealPhotoOverlay ?? false);

      const envSpec = PIN_ENV_SPECS[envId];
      applyEnvironment(envId, config.sceneBgColor || 'auto', envSpec.backPlate);
      updateHousingGeometry(relief.boardW, relief.boardH, relief.gridSize, envSpec.backPlate);

      // Update PBR finish parameters live without rebuild
      const finSpec = PIN_FINISH_SPECS[finish];
      if (pinMat) {
        pinMat.metalness = finSpec.metalness;
        pinMat.roughness = finSpec.roughness;
        pinMat.clearcoat = finSpec.clearcoat;
        pinMat.clearcoatRoughness = finSpec.clearcoatRoughness;
        pinMat.envMapIntensity = finSpec.envMapIntensity;
      }
      uCyberMode.value = finSpec.cyberMode;

      const colorKey = `${finish}|${relief.gridSize}|${invertDepth ? 1 : 0}|${prepareSeq}`;
      if (pinMesh && colorKey !== lastColorKey) {
        paintPinColors(pinMesh, relief, finish, invertDepth);
        lastColorKey = colorKey;
      }

      // Deterministic scrub-safe timeline evaluation
      const safeHold = Math.max(0.3, Math.min(durationSec * 0.45, holdSec));
      const activeDur = Math.max(0.5, durationSec - safeHold);
      const tNorm = isPreview ? 1.0 : clamp01(timeSec / activeDur);
      const isReveal = !isPreview && timeSec >= activeDur - 0.001;
      const revealElapsed = isReveal ? Math.max(0, timeSec - activeDur) : 0;
      const revealProgress = isReveal ? smoothstep(0, Math.min(REVEAL_FADE_SEC, safeHold), revealElapsed) : 0;

      const waveEnergy = isPreview || isReveal ? 0 : evalWaveEnergy(waveMode, tNorm);
      uWaveGlow.value = waveEnergy;

      // Update InstancedMesh pin matrices
      const grid = relief.gridSize;
      const cellW = relief.boardW / grid;
      const cellH = relief.boardH / grid;
      const pinRad = Math.min(cellW, cellH) * 0.405;
      const maxTravel = BOARD_MAX_TRAVEL_UNIT * reliefDepth;
      const boardCenterY = FEET_HEIGHT + (relief.boardH + FRAME_PAD * 2) * 0.5;

      if (pinMesh) {
        pinMesh.count = relief.count;
        const startX = -relief.boardW * 0.5 + cellW * 0.5;
        const startY = boardCenterY + relief.boardH * 0.5 - cellH * 0.5;
        dummy.rotation.set(0, 0, 0);
        for (let r = 0; r < grid; r++) {
          const py = startY - r * cellH;
          const rowOff = r * grid;
          for (let c = 0; c < grid; c++) {
            const idx = rowOff + c;
            const px = startX + c * cellW;
            const hVal =
              isPreview || isReveal
                ? relief.height[idx]
                : evalPinWaveNorm(
                    waveMode,
                    tNorm,
                    relief.height[idx],
                    relief.distNorm[idx],
                    relief.diagNorm[idx],
                    relief.phaseHash[idx],
                  );
            const pinLen = BOARD_BASE_REST + hVal * maxTravel;
            dummy.position.set(px, py, 0.0);
            dummy.scale.set(pinRad, pinRad, pinLen);
            dummy.updateMatrix();
            pinMesh.setMatrixAt(idx, dummy.matrix);
          }
        }
        pinMesh.instanceMatrix.needsUpdate = true;
      }

      // Smooth cinematic camera choreography: dramatic low-angle 3/4 -> straight-on hero angle
      const aspectKey: '9:16' | '1:1' | '16:9' =
        h > w * 1.15 ? '9:16' : w > h * 1.15 ? '16:9' : '1:1';
      camera!.aspect = w / Math.max(1, h);

      const outerW = relief.boardW + FRAME_PAD * 2;
      const outerH = relief.boardH + FRAME_PAD * 2;
      const maxProtrusion = BOARD_BASE_REST + maxTravel;

      let yawDeg = -26;
      let pitchDeg = 12;
      if (!isPreview) {
        if (isReveal) {
          yawDeg = 0;
          pitchDeg = 0;
        } else {
          // Sweep smoothly from dramatic -38° low-angle side perspective toward dead-center hero view
          const settle = smoothstep(0.54, 0.96, tNorm);
          const sweepArc = Math.sin(tNorm * Math.PI * 0.92) * 14 * (1 - settle);
          yawDeg = (-38 + sweepArc) * (1 - settle);
          pitchDeg = (14.5 - 4.0 * Math.sin(tNorm * Math.PI * 0.6)) * (1 - settle);
        }
      }
      const yaw = THREE.MathUtils.degToRad(yawDeg);
      const pitch = THREE.MathUtils.degToRad(pitchDeg);

      // Compute exact non-clipping framing distance across 9:16, 1:1, 16:9 including protruding pins
      const basePreset = PIN_CAMERA_PRESETS[aspectKey];
      const lookYOffset = aspectKey === '9:16' ? -0.18 : 0.0;
      const lookY = boardCenterY + lookYOffset;
      const preset: CameraFramingPreset = {
        fov: basePreset.fov,
        lookY,
        offsetY: basePreset.offsetY,
        offsetZ: basePreset.offsetZ,
      };
      const tanHalfV = Math.tan(THREE.MathUtils.degToRad(preset.fov * 0.5));
      const tanHalfH = tanHalfV * Math.max(0.32, camera!.aspect);
      const fillW = aspectKey === '9:16' ? 0.84 : aspectKey === '1:1' ? 0.72 : 0.58;
      const fillH = aspectKey === '9:16' ? 0.48 : aspectKey === '1:1' ? 0.56 : 0.62;
      const projHalfW =
        outerW * 0.5 * Math.cos(Math.abs(yaw)) +
        (maxProtrusion + CHASSIS_DEPTH) * 0.62 * Math.sin(Math.abs(yaw));
      const projHalfH =
        outerH * 0.5 * Math.cos(Math.abs(pitch)) +
        (maxProtrusion + CHASSIS_DEPTH) * 0.55 * Math.sin(Math.abs(pitch));
      const fitDist = Math.max(
        projHalfW / (fillW * tanHalfH),
        projHalfH / (fillH * tanHalfV),
      );
      const baseDist = Math.hypot(preset.offsetY, preset.offsetZ);
      const sizeBoost = fitDist / Math.max(0.5, baseDist);

      applyPerspectiveCameraFraming(camera!, preset, sizeBoost, cameraZoom);

      // Orbit camera cleanly around `(0, lookY, 0)` preserving exact framed distance
      targetVec.set(0, lookY, 0);
      const dist = camera!.position.distanceTo(targetVec);
      offsetVec.set(
        Math.sin(yaw) * Math.cos(pitch) * dist,
        Math.sin(pitch) * dist,
        Math.cos(yaw) * Math.cos(pitch) * dist,
      );
      camera!.position.copy(targetVec).add(offsetVec);
      camera!.lookAt(targetVec);

      // Optional crisp photo overlay cross-fade on hold (hidden during preview)
      if (revealPlane && revealMat) {
        const showOverlay = !isPreview && revealPhotoOverlay && revealProgress > 0.005;
        revealPlane.visible = showOverlay;
        if (showOverlay) {
          revealPlane.scale.set(relief.boardW, relief.boardH, 1);
          revealPlane.position.set(0, boardCenterY, maxProtrusion + 0.015);
          revealMat.opacity = revealProgress * 0.92;
        }
      }

      renderer!.render(scene!, camera!);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(renderer!.domElement, 0, 0, w, h);

      // Milestone pop at 25 / 50 / 75 / 100%
      const pct = Math.round(tNorm * 100);
      let milestonePop = 0;
      if (isReveal) {
        milestonePop = Math.max(0, 1 - revealElapsed / 0.45);
      } else {
        for (const m of [0.25, 0.5, 0.75]) {
          const d = Math.abs(tNorm - m);
          if (d < 0.035) {
            milestonePop = Math.max(milestonePop, 1 - d / 0.035);
          }
        }
      }

      const countStr = relief.count.toLocaleString('en-US');
      return {
        eyebrowText: isReveal
          ? `${grid} × ${grid} · ${countStr} PINS`
          : `${grid} × ${grid} · ${countStr} PINS · ${pct}%`,
        headlineText: isReveal ? 'SCULPTURE READY' : WAVE_HEADLINES[waveMode],
        highlightHeadline: isReveal,
        milestonePop,
      };
    },
    onLiveAudioTick: ({ prevTime, curTime, durationSec, holdSec, soundVol, params }) => {
      if (soundVol <= 1) return;
      if (curTime < prevTime || (lastObservedTime >= 0 && curTime < lastObservedTime - 0.06)) {
        lastAudioGrainTime = -1;
        lastAudioPingTime = -1;
      }
      lastObservedTime = curTime;

      const safeHold = Math.max(0.3, Math.min(durationSec * 0.45, holdSec));
      const activeDur = Math.max(0.5, durationSec - safeHold);
      if (curTime >= activeDur) return;

      const mode = parseWaveMode(params.waveMode);
      const tNorm = clamp01(curTime / activeDur);
      const energy = evalWaveEnergy(mode, tNorm);
      if (energy <= 0.04) return;

      const ctx = getLiveAudioContext();
      if (!ctx || ctx.state !== 'running') return;
      const noiseBuf = getMetallicNoiseBuffer(ctx);
      const vol = Math.min(1, soundVol / 100);

      if (curTime - lastAudioGrainTime >= 0.055 || lastAudioGrainTime < 0) {
        lastAudioGrainTime = curTime;
        scheduleMetallicRippleGrain(ctx, noiseBuf, ctx.currentTime, vol, energy, audioSeedIdx++);
      }

      const pingSpacing = 0.24 + (1 - energy) * 0.28;
      if (energy > 0.14 && (curTime - lastAudioPingTime >= pingSpacing || lastAudioPingTime < 0)) {
        lastAudioPingTime = curTime;
        const note = (audioSeedIdx * 3 + Math.floor(tNorm * 7)) % CHIME_SCALE_HZ.length;
        scheduleSteelChimePing(ctx, ctx.currentTime, vol, note, 0.55 + energy * 0.45);
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 329.63),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol, params }) =>
      renderOfflinePinArtAudio({
        durationSec,
        holdSec,
        soundVol,
        mode: parseWaveMode(params.waveMode),
      }),
    dispose: () => {
      if (revealMat?.map) {
        revealMat.map.dispose();
        revealMat.map = null;
      }
      lastRevealSrc = null;
      const shared: THREE.Texture[] = [];
      if (walnutTex) shared.push(walnutTex);
      if (holeTex) shared.push(holeTex);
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
      hemiLight = null;
      keyLight = null;
      fillLight = null;
      rimLight = null;
      floorMesh = null;
      floorMat = null;
      walnutTex = null;
      assemblyGroup = null;
      frameGroup = null;
      frameMat = null;
      trimMat = null;
      boltMat = null;
      chassisMesh = null;
      chassisMat = null;
      backPlateMesh = null;
      backPlateMat = null;
      holeTex = null;
      pinGeo = null;
      pinMat = null;
      pinMesh = null;
      revealPlane = null;
      revealMat = null;
      relief = null;
      sourceCanvasRef = null;
      lastEnvKey = '';
      lastFrameGeomKey = '';
      lastColorKey = '';
      lastHoleKey = '';
      lastAudioGrainTime = -1;
      lastAudioPingTime = -1;
      lastObservedTime = -1;
    },
  };
}

export const PIN_ART_LAB: LabDefinition = {
  id: 'pinart',
  // studyId union lives in shared/lab/types.ts (register 'pinart' there to remove cast)
  studyId: 'pinart',
  displayName: 'PinArt 3D',
  shortName: 'PinArt',
  badge: 'Relieve Metálico 3D',
  accent: '#a3e635',
  emptyTitle: 'Espacio de trabajo PinArt 3D',
  emptyDescription:
    'Escultura metálica icónica con hasta 9,216 pines cilíndricos brillantes (96×96), relieve con realce de bordes Sobel, reflejos PBR de estudio, 4 olas deterministas y audio ASMR metálico.',
  generateLabel: 'Esculpir relieve 3D',
  compareRightTitle: 'PIN ART 3D',
  exportPrefix: 'pinart3d',
  subjectNoun: 'relieve de pines',
  defaultTopText: 'WAIT FOR THE\n3D REVEAL',
  defaultWatermark: '@pinart.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#0e1118',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: '1:1',
  defaultHoldSec: 3.8,
  defaultSoundVol: 70,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 512,
  rebuildKeys: ['gridSize', 'invertDepth'],
  defaultParams: {
    pinFinish: 'brushed_steel',
    environment: 'dark_studio',
    waveMode: 'radial_pulse',
    gridSize: '64',
    reliefDepth: 1.25,
    invertDepth: false,
    activeDuration: 20,
    cameraZoom: 1.0,
    revealPhotoOverlay: false,
  },
  controls: [
    {
      kind: 'select',
      key: 'pinFinish',
      label: 'Acabado de los pines',
      options: [
        { value: 'brushed_steel', label: 'Acero cepillado (cromo)' },
        { value: 'warm_brass', label: 'Latón cálido (oro/bronce)' },
        { value: 'photo_color', label: 'Color real de la foto' },
        { value: 'neon_cyber', label: 'Neón cyber (obsidiana + glow)' },
        { value: 'matte_obsidian', label: 'Obsidiana mate (grafito)' },
      ],
    },
    {
      kind: 'select',
      key: 'environment',
      label: 'Escenario',
      options: [
        { value: 'dark_studio', label: 'Estudio oscuro' },
        { value: 'bright_gallery', label: 'Galería brillante' },
        { value: 'walnut_desk', label: 'Escritorio de nogal' },
        { value: 'slate_blue', label: 'Azul pizarra editorial' },
      ],
    },
    {
      kind: 'select',
      key: 'waveMode',
      label: 'Animación de ola',
      options: [
        { value: 'radial_pulse', label: 'Pulso radial (expansivo)' },
        { value: 'sweep_wave', label: 'Ola diagonal (barrido)' },
        { value: 'magnetic_rise', label: 'Elevación magnética' },
        { value: 'center_bloom', label: 'Brote central (inverso)' },
      ],
    },
    {
      kind: 'select',
      key: 'gridSize',
      label: 'Resolución de pines',
      options: [
        { value: '36', label: '36×36 (1,296 pines)' },
        { value: '48', label: '48×48 (2,304 pines)' },
        { value: '64', label: '64×64 (4,096 pines · ideal)' },
        { value: '80', label: '80×80 (6,400 pines)' },
        { value: '96', label: '96×96 (9,216 pines · máx)' },
      ],
    },
    {
      kind: 'slider',
      key: 'reliefDepth',
      label: 'Profundidad del relieve',
      min: 0.4,
      max: 2.2,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'toggle',
      key: 'invertDepth',
      label: 'Invertir relieve (oscuro al frente)',
    },
    {
      kind: 'slider',
      key: 'activeDuration',
      label: 'Duración activa',
      min: 10,
      max: 60,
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
      key: 'revealPhotoOverlay',
      label: 'Superponer foto final HD',
    },
  ],
  createRenderer: createPinArtRenderer,
};
