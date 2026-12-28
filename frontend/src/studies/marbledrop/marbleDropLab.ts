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

type MarbleEnvironment =
  | 'walnut_frame'
  | 'obsidian_acrylic'
  | 'birch_studio'
  | 'mint_arcade';

type MarbleFinish = 'glossy_glass' | 'ceramic_pearl' | 'metallic_chrome';

type DropPattern =
  | 'wave_rain'
  | 'color_sort'
  | 'left_to_right'
  | 'spiral_columns';

type CameraMode = 'follow_reveal' | 'straight_on' | 'angled_macro';

interface EnvSpec {
  studioBg: string;
  floorColor: string;
  floorRough: number;
  floorEnvInt: number;
  frameColor: string;
  frameRough: number;
  frameMetal: number;
  frameClearcoat: number;
  frameTexture: 'walnut' | 'birch' | 'none';
  backingColor: string;
  backingRough: number;
  pegColor: string;
  pegMetal: number;
  pegRough: number;
  sillColor: string;
  sillMetal: number;
  sillRough: number;
  hopperColor: string;
  hopperMetal: number;
  hopperRough: number;
  glassRailColor: string;
  glassRailOpacity: number;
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
}

const ENV_SPECS: Record<MarbleEnvironment, EnvSpec> = {
  walnut_frame: {
    studioBg: '#e8dfd3',
    floorColor: '#ddd2c4',
    floorRough: 0.78,
    floorEnvInt: 0.28,
    frameColor: '#ffffff',
    frameRough: 0.36,
    frameMetal: 0.04,
    frameClearcoat: 0.55,
    frameTexture: 'walnut',
    backingColor: '#221814',
    backingRough: 0.86,
    pegColor: '#d9ae5e',
    pegMetal: 0.92,
    pegRough: 0.16,
    sillColor: '#c89b4b',
    sillMetal: 0.88,
    sillRough: 0.22,
    hopperColor: '#3a271c',
    hopperMetal: 0.12,
    hopperRough: 0.42,
    glassRailColor: '#fff5e6',
    glassRailOpacity: 0.16,
    exposure: 1.05,
    hemiSky: '#fffdf7',
    hemiGround: '#b49c85',
    hemiInt: 0.72,
    keyColor: '#fff4df',
    keyInt: 1.72,
    fillColor: '#e5eef9',
    fillInt: 0.46,
    rimColor: '#ffe0b3',
    rimInt: 0.68,
    envInt: 0.9,
    isDark: false,
  },
  obsidian_acrylic: {
    studioBg: '#0b0f18',
    floorColor: '#0e131e',
    floorRough: 0.22,
    floorEnvInt: 0.24,
    frameColor: '#151b28',
    frameRough: 0.1,
    frameMetal: 0.32,
    frameClearcoat: 0.96,
    frameTexture: 'none',
    backingColor: '#080b12',
    backingRough: 0.74,
    pegColor: '#dce6f2',
    pegMetal: 0.96,
    pegRough: 0.09,
    sillColor: '#253147',
    sillMetal: 0.78,
    sillRough: 0.16,
    hopperColor: '#1d2536',
    hopperMetal: 0.55,
    hopperRough: 0.24,
    glassRailColor: '#90d8ff',
    glassRailOpacity: 0.22,
    exposure: 1.12,
    hemiSky: '#a8c6f2',
    hemiGround: '#0a0e16',
    hemiInt: 0.3,
    keyColor: '#f8fbff',
    keyInt: 1.52,
    fillColor: '#6da5e0',
    fillInt: 0.38,
    rimColor: '#38bdf8',
    rimInt: 1.65,
    envInt: 0.72,
    isDark: true,
  },
  birch_studio: {
    studioBg: '#eef1f5',
    floorColor: '#e3e7ed',
    floorRough: 0.82,
    floorEnvInt: 0.25,
    frameColor: '#ffffff',
    frameRough: 0.44,
    frameMetal: 0.02,
    frameClearcoat: 0.36,
    frameTexture: 'birch',
    backingColor: '#cfd5de',
    backingRough: 0.88,
    pegColor: '#94a0b2',
    pegMetal: 0.86,
    pegRough: 0.28,
    sillColor: '#b0bac7',
    sillMetal: 0.75,
    sillRough: 0.32,
    hopperColor: '#d9ccb8',
    hopperMetal: 0.04,
    hopperRough: 0.5,
    glassRailColor: '#ffffff',
    glassRailOpacity: 0.18,
    exposure: 1.03,
    hemiSky: '#ffffff',
    hemiGround: '#c4cbd4',
    hemiInt: 0.82,
    keyColor: '#fffdf9',
    keyInt: 1.55,
    fillColor: '#dce8f8',
    fillInt: 0.48,
    rimColor: '#dbeafe',
    rimInt: 0.6,
    envInt: 0.84,
    isDark: false,
  },
  mint_arcade: {
    studioBg: '#c5eae3',
    floorColor: '#a8dcd2',
    floorRough: 0.64,
    floorEnvInt: 0.3,
    frameColor: '#5ec7b5',
    frameRough: 0.2,
    frameMetal: 0.08,
    frameClearcoat: 0.86,
    frameTexture: 'none',
    backingColor: '#163036',
    backingRough: 0.8,
    pegColor: '#f4f7f8',
    pegMetal: 0.22,
    pegRough: 0.14,
    sillColor: '#f7c6d2',
    sillMetal: 0.08,
    sillRough: 0.24,
    hopperColor: '#f5b7c7',
    hopperMetal: 0.08,
    hopperRough: 0.26,
    glassRailColor: '#e2fff9',
    glassRailOpacity: 0.2,
    exposure: 1.06,
    hemiSky: '#f4fffd',
    hemiGround: '#75b2a8',
    hemiInt: 0.78,
    keyColor: '#fffcf4',
    keyInt: 1.62,
    fillColor: '#e0f7fa',
    fillInt: 0.44,
    rimColor: '#ffc2d6',
    rimInt: 0.88,
    envInt: 0.88,
    isDark: false,
  },
};

const MAX_GRID = 64;
const MAX_MARBLES = MAX_GRID * MAX_GRID;
const MAX_BOUNCES = 5;
const MAX_WP = MAX_BOUNCES + 3; // hopper -> bounces (<=5) -> column entry -> target slot
const PEG_ZONE_H = 1.72;
const BOARD_TILT_X = -0.21; // ~12 deg backward lean like a tabletop Galton display
const FRAME_SIDE_W = 0.24;
const FRAME_BOTTOM_H = 0.26;
const FRAME_TOP_H = 0.38;
const PLINTH_H = 0.26;

interface PegNode {
  x: number;
  y: number;
  row: number;
}

interface LandAudioEvent {
  time: number;
  colNorm: number;
  rowNorm: number;
  jitter: number;
  isPeg: boolean;
}

interface MarbleSimPlan {
  cols: number;
  rows: number;
  total: number;
  pitch: number;
  trayW: number;
  trayH: number;
  boardTotalW: number;
  boardTotalH: number;
  frameDepth: number;
  marbleRadius: number;
  pegRadius: number;
  pegLen: number;
  activeDuration: number;
  holdSec: number;
  totalDurationSec: number;
  pegs: PegNode[];
  targetX: Float32Array;
  targetY: Float32Array;
  spawnTime: Float32Array;
  landTime: Float32Array;
  dropDuration: Float32Array;
  colors: Float32Array;
  wpCount: Uint8Array;
  wpX: Float32Array;
  wpY: Float32Array;
  wpT: Float32Array;
  wpLift: Float32Array;
  spinSeed: Float32Array;
  colSortedStarts: Float32Array;
  audioEvents: LandAudioEvent[];
  sourceKey: string;
}

interface MarbleShaderUniforms {
  uFinishMode: { value: number };
  uRevealFade: { value: number };
}

function hashUint(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

function hash01(n: number): number {
  return hashUint(n) / 4294967296;
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smoothstep01(t: number): number {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
}

function smootherstep01(t: number): number {
  const u = clamp01(t);
  return u * u * u * (u * (u * 6 - 15) + 10);
}

// ─── Procedural Wood & Micro-Grain Textures (Zero External Assets) ───
function createWoodGrainTexture(opts: {
  baseHex: string;
  darkRgba: string;
  lightRgba: string;
  seedInit: number;
  streaks: number;
}): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = opts.baseHex;
  ctx.fillRect(0, 0, 512, 512);

  let s = opts.seedInit >>> 0;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // Broad cathedral-style wood tone bands
  for (let i = 0; i < 48; i++) {
    const x = rand() * 512;
    const w = 8 + rand() * 34;
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.5, i % 2 === 0 ? opts.darkRgba : opts.lightRgba);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, w, 512);
  }

  // Fine organic wood fibers
  ctx.lineWidth = 1.25;
  for (let i = 0; i < opts.streaks; i++) {
    const xBase = rand() * 512;
    const freq = 0.008 + rand() * 0.018;
    const amp = 2 + rand() * 9;
    const phase = rand() * Math.PI * 2;
    ctx.strokeStyle = rand() > 0.42 ? opts.darkRgba : opts.lightRgba;
    ctx.globalAlpha = 0.28 + rand() * 0.42;
    ctx.beginPath();
    for (let y = 0; y <= 512; y += 16) {
      const dx = Math.sin(y * freq + phase) * amp;
      if (y === 0) ctx.moveTo(xBase + dx, y);
      else ctx.lineTo(xBase + dx, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 2.2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ─── Image Downsampling into Exact (cols × rows) Bottom-to-Top sRGB Grid ───
function sampleImageToMarbleGrid(
  source: HTMLCanvasElement,
  cols: number,
  rows: number,
): Float32Array {
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = cols;
  sampleCanvas.height = rows;
  const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true })!;
  sCtx.imageSmoothingEnabled = true;
  sCtx.imageSmoothingQuality = 'high';
  sCtx.drawImage(source, 0, 0, cols, rows);
  const data = sCtx.getImageData(0, 0, cols, rows).data;

  // Store row 0 = BOTTOM of tray, row (rows - 1) = TOP of tray
  const colors = new Float32Array(cols * rows * 3);
  for (let r = 0; r < rows; r++) {
    const imgY = rows - 1 - r;
    for (let c = 0; c < cols; c++) {
      const srcOff = (imgY * cols + c) * 4;
      const dstOff = (r * cols + c) * 3;
      const a = data[srcOff + 3] / 255;
      // Composite transparent pixels over soft slate neutral
      const rr = (data[srcOff] * a + 24 * (1 - a)) / 255;
      const gg = (data[srcOff + 1] * a + 28 * (1 - a)) / 255;
      const bb = (data[srcOff + 2] * a + 36 * (1 - a)) / 255;
      colors[dstOff] = rr;
      colors[dstOff + 1] = gg;
      colors[dstOff + 2] = bb;
    }
  }
  return colors;
}

// ─── Peg Lattice Generation ───
function buildPegLattice(trayW: number, trayH: number): PegNode[] {
  const pegs: PegNode[] = [];
  const pegRows = 5;
  const topY = trayH + PEG_ZONE_H - 0.28;
  const botY = trayH + 0.30;
  const usableW = Math.max(1.2, trayW - 0.44);
  const countBase = Math.max(7, Math.min(13, Math.round(usableW / 0.44)));
  const spacing = usableW / Math.max(1, countBase - 1);

  for (let pr = 0; pr < pegRows; pr++) {
    const v = pegRows > 1 ? pr / (pegRows - 1) : 0.5;
    const py = topY - v * (topY - botY);
    const isStaggered = pr % 2 === 1;
    const count = isStaggered ? Math.max(6, countBase - 1) : countBase;
    const rowSpan = (count - 1) * spacing;
    for (let pi = 0; pi < count; pi++) {
      const px = -rowSpan * 0.5 + pi * spacing;
      pegs.push({ x: px, y: py, row: pr });
    }
  }
  return pegs;
}

// ─── Deterministic Scrub-Safe Simulation Plan Builder ───
function buildMarbleSimPlan(opts: {
  sourceCanvas: HTMLCanvasElement;
  gridSize: number;
  dropPattern: DropPattern;
  activeDuration: number;
  holdSec: number;
  sourceKey: string;
}): MarbleSimPlan {
  const sw = Math.max(1, opts.sourceCanvas.width);
  const sh = Math.max(1, opts.sourceCanvas.height);
  const aspect = sw / sh;
  const maxGrid = Math.max(24, Math.min(MAX_GRID, Math.round(opts.gridSize)));

  let cols = maxGrid;
  let rows = maxGrid;
  if (aspect >= 1) {
    cols = maxGrid;
    rows = Math.max(8, Math.min(MAX_GRID, Math.round(maxGrid / aspect)));
  } else {
    rows = maxGrid;
    cols = Math.max(8, Math.min(MAX_GRID, Math.round(maxGrid * aspect)));
  }

  const total = Math.min(MAX_MARBLES, cols * rows);
  const pitch = 4.6 / Math.max(cols, rows);
  const trayW = cols * pitch;
  const trayH = rows * pitch;
  const marbleRadius = 0.495 * pitch;
  const pegRadius = Math.max(0.032, Math.min(0.064, pitch * 0.34));
  const pegLen = Math.max(0.24, pitch + 0.1);
  const boardTotalW = trayW + FRAME_SIDE_W * 2;
  const boardTotalH = trayH + PEG_ZONE_H + FRAME_BOTTOM_H + FRAME_TOP_H;
  const frameDepth = Math.max(0.46, pitch + 0.34);

  const colors = sampleImageToMarbleGrid(opts.sourceCanvas, cols, rows);
  const pegs = buildPegLattice(trayW, trayH);
  const pegsByRow: PegNode[][] = [[], [], [], [], []];
  for (const p of pegs) {
    if (p.row >= 0 && p.row < 5) pegsByRow[p.row].push(p);
  }

  const targetX = new Float32Array(total);
  const targetY = new Float32Array(total);
  const spawnTime = new Float32Array(total);
  const landTime = new Float32Array(total);
  const dropDuration = new Float32Array(total);
  const wpCount = new Uint8Array(total);
  const wpX = new Float32Array(total * MAX_WP);
  const wpY = new Float32Array(total * MAX_WP);
  const wpT = new Float32Array(total * MAX_WP);
  const wpLift = new Float32Array(total * MAX_WP);
  const spinSeed = new Float32Array(total);
  const colSortedStarts = new Float32Array(cols);

  const rawScore = new Float32Array(total);
  const orderIndices = new Int32Array(total);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (i >= total) break;
      orderIndices[i] = i;
      targetX[i] = (c - (cols - 1) * 0.5) * pitch;
      targetY[i] = (r + 0.5) * pitch;
      spinSeed[i] = hash01(i * 97 + 13);

      const cNorm = cols > 1 ? c / (cols - 1) : 0.5;
      const rNorm = rows > 1 ? r / (rows - 1) : 0;
      const jit = hash01(i * 193 + 31);
      const cOff = i * 3;
      const luma =
        0.299 * colors[cOff] + 0.587 * colors[cOff + 1] + 0.114 * colors[cOff + 2];

      if (opts.dropPattern === 'wave_rain') {
        const wave = 0.5 + 0.5 * Math.sin(cNorm * Math.PI * 3.0 + rNorm * 2.1);
        rawScore[i] = rNorm * 0.88 + wave * 0.15 + jit * 0.12;
      } else if (opts.dropPattern === 'color_sort') {
        // Chromatic/luminance sweep layered softly on top of vertical gravity stacking
        const hueBand = Math.floor(luma * 4.999) / 4;
        rawScore[i] = hueBand * 0.42 + rNorm * 0.54 + cNorm * 0.04 + jit * 0.03;
      } else if (opts.dropPattern === 'left_to_right') {
        rawScore[i] = cNorm * 0.74 + rNorm * 0.28 + jit * 0.035;
      } else {
        // spiral_columns: blooms radially outward from the center column
        const distCenter = Math.abs(cNorm - 0.5) * 2;
        const sideShift = cNorm >= 0.5 ? 0.03 : 0;
        rawScore[i] = distCenter * 0.64 + rNorm * 0.34 + sideShift + jit * 0.04;
      }
    }
  }

  // Sort globally by desired score, then guarantee monotonic landing per column (bottom-to-top)
  orderIndices.sort((a, b) => rawScore[a] - rawScore[b]);

  const activeDur = Math.max(12, Math.min(120, opts.activeDuration));
  const holdSec = Math.max(0.5, opts.holdSec);
  const avgDropDur = Math.max(0.68, Math.min(1.45, activeDur * 0.042 + 0.46));
  const landingStart = Math.min(1.15, avgDropDur * 0.92);
  const landingEnd = Math.max(landingStart + 1.0, activeDur - 0.22);
  const landingSpan = landingEnd - landingStart;

  for (let rank = 0; rank < total; rank++) {
    const idx = orderIndices[rank];
    const u = total > 1 ? rank / (total - 1) : 0;
    // Slight ease on stream density so opening hook drops crisply and finale breathes
    const easedU = Math.pow(u, 0.94);
    landTime[idx] = landingStart + easedU * landingSpan;
  }

  // Strictly enforce bottom-to-top stacking per column with zero pass-through
  const minColStep = Math.max(0.018, Math.min(0.11, landingSpan / (rows * 2.2)));
  let maxLand = landingEnd;
  for (let c = 0; c < cols; c++) {
    let prevT = landingStart - minColStep;
    for (let r = 0; r < rows; r++) {
      const idx = r * cols + c;
      if (idx >= total) continue;
      if (landTime[idx] < prevT + minColStep) {
        landTime[idx] = prevT + minColStep;
      }
      prevT = landTime[idx];
      if (r === 0) colSortedStarts[c] = landTime[idx];
    }
    if (prevT > maxLand) maxLand = prevT;
  }

  // Renormalize landing times into [landingStart, landingEnd] so the last marble hits right on cue
  const rawSpan = Math.max(0.001, maxLand - landingStart);
  const audioEvents: LandAudioEvent[] = [];

  for (let i = 0; i < total; i++) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const normL = (landTime[i] - landingStart) / rawSpan;
    const lt = landingStart + normL * landingSpan;
    landTime[i] = lt;

    const jitA = hash01(i * 41 + 7);
    const jitB = hash01(i * 67 + 19);
    const bounceCount = 3 + (hashUint(i * 29 + 11) % 3); // 3, 4, or 5 crisp peg bounces
    const dur = Math.max(0.54, avgDropDur * (0.86 + jitA * 0.28));
    dropDuration[i] = dur;
    spawnTime[i] = Math.max(0, lt - dur);

    // Build real peg-snapped waypoint sequence: hopper -> k pegs -> column entry -> target slot
    const baseOff = i * MAX_WP;
    const tx = targetX[i];
    const ty = targetY[i];
    const hopperY = trayH + PEG_ZONE_H + 0.14;
    // Funnel softly from central hopper mouth biased gently toward the target column
    const hopperSpread = Math.min(trayW * 0.36, 1.35);
    const sx = Math.max(
      -trayW * 0.42,
      Math.min(trayW * 0.42, tx * 0.42 + (jitB - 0.5) * hopperSpread),
    );

    let k = 0;
    wpX[baseOff + k] = sx;
    wpY[baseOff + k] = hopperY;
    wpLift[baseOff + k] = 0;
    k++;

    // Sample bounceCount peg rows evenly from top row (0) to bottom row (4)
    for (let b = 0; b < bounceCount; b++) {
      const f = bounceCount > 1 ? b / (bounceCount - 1) : 0.5;
      const pRow = Math.min(4, Math.max(0, Math.round(f * 4)));
      const rowPegs = pegsByRow[pRow];
      const desiredX =
        sx + (tx - sx) * (0.2 + 0.68 * f) + (hash01(i * 101 + b * 17) - 0.5) * 0.42;

      let chosenX = desiredX;
      let chosenY = trayH + PEG_ZONE_H * (0.84 - f * 0.62);
      if (rowPegs && rowPegs.length > 0) {
        let bestDist = Infinity;
        for (let pi = 0; pi < rowPegs.length; pi++) {
          const d = Math.abs(rowPegs[pi].x - desiredX);
          if (d < bestDist) {
            bestDist = d;
            chosenX = rowPegs[pi].x;
            chosenY = rowPegs[pi].y + pegRadius + marbleRadius;
          }
        }
        // Slight left/right deflection off the peg shoulder for physical plausibility
        const nextSign = chosenX <= tx ? 1 : -1;
        chosenX += nextSign * (pegRadius * 0.42);
      }

      chosenX = Math.max(-trayW * 0.46, Math.min(trayW * 0.46, chosenX));
      wpX[baseOff + k] = chosenX;
      wpY[baseOff + k] = chosenY;
      // Crisp parabolic pop upward when ricocheting off pegs
      wpLift[baseOff + k] = b === 0 ? 0.08 : 0.16 + hash01(i * 131 + b * 23) * 0.12;
      k++;
    }

    // Column entry slot right above the mosaic tray
    wpX[baseOff + k] = tx;
    wpY[baseOff + k] = trayH + marbleRadius + 0.08;
    wpLift[baseOff + k] = 0.09;
    k++;

    // Exact resting slot inside the tray (vertical channel drop!)
    wpX[baseOff + k] = tx;
    wpY[baseOff + k] = ty;
    wpLift[baseOff + k] = 0;
    k++;

    wpCount[i] = k;

    // Assign cumulative segment boundary times weighted by vertical distance
    const pegStageEnd = 0.66; // first 66% of drop bounces across pegs; last 34% falls cleanly down column
    wpT[baseOff] = 0;
    const bounceSegs = k - 2; // hopper->peg...->entry
    for (let s = 1; s <= bounceSegs; s++) {
      wpT[baseOff + s] = (s / Math.max(1, bounceSegs)) * pegStageEnd;
    }
    // Scale final vertical channel drop gently by how far down row r is!
    const fallFrac = 1 - (rows > 1 ? r / (rows - 1) : 0);
    wpT[baseOff + k - 1] = 1.0;
    if (bounceSegs >= 1 && fallFrac < 0.35) {
      // High rows enter tray later and bounce slightly longer among pegs
      const shift = (0.35 - fallFrac) * 0.28;
      for (let s = 1; s <= bounceSegs; s++) {
        wpT[baseOff + s] += shift * (s / Math.max(1, bounceSegs));
      }
    }

    // Record crisp landing event + occasional peg tink for ASMR soundscape
    const colNorm = cols > 1 ? c / (cols - 1) : 0.5;
    const rowNorm = rows > 1 ? r / (rows - 1) : 0;
    audioEvents.push({
      time: lt,
      colNorm,
      rowNorm,
      jitter: jitA,
      isPeg: false,
    });
    if (i % 5 === 0) {
      const pegHitSeg = Math.min(bounceSegs, 1 + (hashUint(i * 19) % Math.max(1, bounceSegs - 1)));
      const pegT = spawnTime[i] + wpT[baseOff + pegHitSeg] * (lt - spawnTime[i]);
      if (pegT > 0.02 && pegT < landingEnd) {
        audioEvents.push({
          time: pegT,
          colNorm: 0.5 + (wpX[baseOff + pegHitSeg] / Math.max(1, trayW)),
          rowNorm: 0.9,
          jitter: jitB,
          isPeg: true,
        });
      }
    }
  }

  audioEvents.sort((a, b) => a.time - b.time);

  return {
    cols,
    rows,
    total,
    pitch,
    trayW,
    trayH,
    boardTotalW,
    boardTotalH,
    frameDepth,
    marbleRadius,
    pegRadius,
    pegLen,
    activeDuration: activeDur,
    holdSec,
    totalDurationSec: activeDur + holdSec,
    pegs,
    targetX,
    targetY,
    spawnTime,
    landTime,
    dropDuration,
    colors,
    wpCount,
    wpX,
    wpY,
    wpT,
    wpLift,
    spinSeed,
    colSortedStarts,
    audioEvents,
    sourceKey: opts.sourceKey,
  };
}

// ─── Closed-Form O(1) Position Evaluation at ANY timeSec (100% Scrub-Safe!) ───
function evaluateMarbleAt(
  plan: MarbleSimPlan,
  index: number,
  timeSec: number,
  out: { x: number; y: number; z: number; rx: number; rz: number; visible: boolean; settled: boolean },
): void {
  const sp = plan.spawnTime[index];
  const lt = plan.landTime[index];

  if (timeSec < sp) {
    out.visible = false;
    out.settled = false;
    return;
  }

  out.visible = true;
  if (timeSec >= lt) {
    out.settled = true;
    const dt = timeSec - lt;
    let bounceY = 0;
    let recoilZ = 0;
    if (dt < 0.28) {
      // Short damped micro-bounce clink upon landing on the stack
      const env = Math.exp(-dt * 15.0);
      bounceY = Math.abs(Math.sin(dt * 34.0)) * env * plan.pitch * 0.44;
      recoilZ = Math.sin(dt * 28.0) * env * plan.pitch * 0.045;
    }
    out.x = plan.targetX[index];
    out.y = plan.targetY[index] + bounceY;
    out.z = recoilZ;
    const seed = plan.spinSeed[index] * Math.PI * 2;
    out.rx = seed + (dt < 0.28 ? bounceY * 3.0 : 0);
    out.rz = seed * 0.6;
    return;
  }

  // Active flight along precomputed peg-bounce parabolic segments
  out.settled = false;
  const dur = Math.max(0.05, lt - sp);
  const uTotal = clamp01((timeSec - sp) / dur);
  const baseOff = index * MAX_WP;
  const k = plan.wpCount[index];

  let seg = 0;
  while (seg < k - 2 && uTotal > plan.wpT[baseOff + seg + 1]) {
    seg++;
  }
  const t0 = plan.wpT[baseOff + seg];
  const t1 = plan.wpT[baseOff + seg + 1];
  const segU = clamp01((uTotal - t0) / Math.max(0.0001, t1 - t0));

  const x0 = plan.wpX[baseOff + seg];
  const y0 = plan.wpY[baseOff + seg];
  const x1 = plan.wpX[baseOff + seg + 1];
  const y1 = plan.wpY[baseOff + seg + 1];

  const isFinalChannelDrop = seg === k - 2;
  if (isFinalChannelDrop) {
    // Crisp gravity-accelerated vertical drop straight down the target column!
    const fallU = segU * segU;
    out.x = x0 + (x1 - x0) * smoothstep01(segU);
    out.y = y0 + (y1 - y0) * fallU;
    out.z = (1 - fallU) * 0.04;
  } else {
    // Parabolic bounce arc off metallic peg shoulder
    const lift = plan.wpLift[baseOff + seg + 1];
    out.x = x0 + (x1 - x0) * segU;
    out.y = y0 + (y1 - y0) * segU + 4 * lift * segU * (1 - segU);
    out.z = 0.055 + Math.sin(segU * Math.PI) * 0.07;
  }

  const spin = plan.spinSeed[index] * 6.283;
  out.rx = spin + uTotal * 14.0;
  out.rz = (x1 - x0) * segU * 5.0;
}

// ─── Web Audio Modal Clink Synthesis (Glass / Ceramic / Chrome) ───
const PENTATONIC_RATIOS = [1, 1.125, 1.25, 1.5, 1.667, 2.0, 2.25];

function scheduleMarbleClink(
  ctx: BaseAudioContext,
  dest: AudioNode,
  startTime: number,
  vol: number,
  finish: MarbleFinish,
  ev: LandAudioEvent,
): void {
  const safeVol = Math.max(0.001, Math.min(0.18, vol * (ev.isPeg ? 0.032 : 0.058)));
  const noteIdx = Math.floor(clamp01(ev.colNorm) * (PENTATONIC_RATIOS.length - 0.01));
  const pent = PENTATONIC_RATIOS[noteIdx];

  let baseHz = 1120;
  let overRatio = 2.68;
  let decay = 0.048;
  if (finish === 'ceramic_pearl') {
    baseHz = 820;
    overRatio = 2.18;
    decay = 0.038;
  } else if (finish === 'metallic_chrome') {
    baseHz = 1380;
    overRatio = 2.94;
    decay = 0.068;
  }

  const heightBoost = 1 + ev.rowNorm * 0.24 + (ev.isPeg ? 0.34 : 0);
  const jitterMul = 0.94 + ev.jitter * 0.12;
  const f1 = Math.min(4600, baseHz * pent * heightBoost * jitterMul);
  const f2 = Math.min(7200, f1 * overRatio);

  // Fundamental modal ping
  const osc1 = ctx.createOscillator();
  const env1 = ctx.createGain();
  osc1.type = finish === 'ceramic_pearl' ? 'triangle' : 'sine';
  osc1.frequency.setValueAtTime(f1, startTime);
  osc1.frequency.exponentialRampToValueAtTime(Math.max(240, f1 * 0.92), startTime + decay);
  env1.gain.setValueAtTime(0.0001, startTime);
  env1.gain.linearRampToValueAtTime(safeVol, startTime + 0.0018);
  env1.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);
  osc1.connect(env1);
  env1.connect(dest);

  // Glass / steel high-Q overtone shimmer
  const osc2 = ctx.createOscillator();
  const env2 = ctx.createGain();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(f2, startTime);
  env2.gain.setValueAtTime(0.0001, startTime);
  env2.gain.linearRampToValueAtTime(safeVol * (ev.isPeg ? 0.56 : 0.42), startTime + 0.0012);
  env2.gain.exponentialRampToValueAtTime(0.0001, startTime + decay * 0.58);
  osc2.connect(env2);
  env2.connect(dest);

  const stopAt = startTime + decay + 0.015;
  osc1.onended = () => {
    try {
      osc1.disconnect();
      env1.disconnect();
      osc2.disconnect();
      env2.disconnect();
    } catch {
      // ignore node cleanup errors
    }
  };
  osc1.start(startTime);
  osc1.stop(stopAt);
  osc2.start(startTime);
  osc2.stop(stopAt);
}

async function renderOfflineMarbleAudio(opts: {
  plan: MarbleSimPlan;
  durationSec: number;
  holdSec: number;
  soundVol: number;
  finish: MarbleFinish;
}): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const sr = 48000;
  const total = Math.max(1, opts.durationSec);
  const vol = clamp01(opts.soundVol / 100);
  if (vol <= 0.005) return null;

  const ctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.setValueAtTime(-16, 0);
  comp.knee.setValueAtTime(14, 0);
  comp.ratio.setValueAtTime(6, 0);
  comp.attack.setValueAtTime(0.003, 0);
  comp.release.setValueAtTime(0.08, 0);
  comp.connect(ctx.destination);

  const scaleRatio = total / Math.max(0.1, opts.plan.totalDurationSec);
  const activeEnd = Math.max(0.2, total - Math.max(0.4, opts.holdSec));
  const minGap = 0.031; // max ~32 clinks/s so dense 4,096 cascades sparkle cleanly without clipping
  let lastT = -1;

  for (let i = 0; i < opts.plan.audioEvents.length; i++) {
    const ev = opts.plan.audioEvents[i];
    const t = ev.time * scaleRatio;
    if (t < 0.01 || t >= activeEnd - 0.04) continue;
    if (lastT >= 0 && t - lastT < minGap) continue;
    lastT = t;
    scheduleMarbleClink(ctx, comp, t, vol * 0.9, opts.finish, ev);
  }

  // Warm shimmering glass reveal chord at completion
  const chordStart = Math.max(0.15, activeEnd);
  const baseHz = opts.finish === 'metallic_chrome' ? 392.0 : 329.63;
  [1, 1.25, 1.5, 2.0].forEach((ratio, idx) => {
    const st = chordStart + idx * 0.06;
    if (st >= total - 0.08) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseHz * ratio, st);
    env.gain.setValueAtTime(0.0001, st);
    env.gain.linearRampToValueAtTime(vol * 0.068, st + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, Math.min(total, st + 0.98));
    osc.connect(env);
    env.connect(comp);
    osc.start(st);
    osc.stop(Math.min(total, st + 1.02));
  });

  return ctx.startRendering();
}

// ─── Renderer Factory ───
function createMarbleDropRenderer(): LabRendererHandle {
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let pmrem: THREE.PMREMGenerator | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;

  let hemiLight: THREE.HemisphereLight | null = null;
  let keyLight: THREE.DirectionalLight | null = null;
  let fillLight: THREE.DirectionalLight | null = null;
  let rimLight: THREE.DirectionalLight | null = null;

  let floorMesh: THREE.Mesh | null = null;
  let plinthMesh: THREE.Mesh | null = null;
  let easelLeft: THREE.Mesh | null = null;
  let easelRight: THREE.Mesh | null = null;
  let boardTiltGroup: THREE.Group | null = null;

  let backingMesh: THREE.Mesh | null = null;
  let backingMat: THREE.MeshStandardMaterial | null = null;
  let frameMat: THREE.MeshPhysicalMaterial | null = null;
  let sillMat: THREE.MeshPhysicalMaterial | null = null;
  let hopperMat: THREE.MeshPhysicalMaterial | null = null;
  let glassRailMat: THREE.MeshPhysicalMaterial | null = null;
  let railLeft: THREE.Mesh | null = null;
  let railRight: THREE.Mesh | null = null;
  let railBottom: THREE.Mesh | null = null;
  let railTop: THREE.Mesh | null = null;
  let glassLeft: THREE.Mesh | null = null;
  let glassRight: THREE.Mesh | null = null;
  let hopperSlot: THREE.Mesh | null = null;
  let hopperBevel: THREE.Mesh | null = null;
  let sillTrim: THREE.Mesh | null = null;

  let pegMesh: THREE.InstancedMesh | null = null;
  let pegCapMesh: THREE.InstancedMesh | null = null;
  let pegMat: THREE.MeshStandardMaterial | null = null;

  let marbleGeo: THREE.SphereGeometry | null = null;
  let marbleMat: THREE.MeshPhysicalMaterial | null = null;
  let marbleMesh: THREE.InstancedMesh | null = null;

  let revealPlane: THREE.Mesh | null = null;
  let revealMat: THREE.MeshPhysicalMaterial | null = null;
  let lastRevealSrc: HTMLCanvasElement | null = null;

  let walnutTex: THREE.CanvasTexture | null = null;
  let birchTex: THREE.CanvasTexture | null = null;

  const shaderUniforms: MarbleShaderUniforms = {
    uFinishMode: { value: 0 },
    uRevealFade: { value: 0 },
  };

  let sourceCanvas: HTMLCanvasElement | null = null;
  let sourceSeq = 0;
  let plan: MarbleSimPlan | null = null;
  let lastPlanKey = '';
  let lastBoardGeomKey = '';
  let lastEnvKey = '';
  let lastFinishKey = '';

  let lastAudioEventIdx = -1;
  let lastAudioPlayTime = -1;
  let lastObservedTime = -1;

  const dummy = new THREE.Object3D();
  const colScratch = new THREE.Color();
  const marbleState = {
    x: 0,
    y: 0,
    z: 0,
    rx: 0,
    rz: 0,
    visible: false,
    settled: false,
  };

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
    renderer.toneMappingExposure = 1.05;

    scene = new THREE.Scene();
    pmrem = new THREE.PMREMGenerator(renderer);
    envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.88;

    camera = new THREE.PerspectiveCamera(38, w / Math.max(1, h), 0.1, 100);

    hemiLight = new THREE.HemisphereLight('#fffdf7', '#b49c85', 0.72);
    scene.add(hemiLight);

    keyLight = new THREE.DirectionalLight('#fff4df', 1.72);
    keyLight.position.set(5.2, 9.8, 7.6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 1.5;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -5.4;
    keyLight.shadow.camera.right = 5.4;
    keyLight.shadow.camera.top = 8.2;
    keyLight.shadow.camera.bottom = -2.0;
    keyLight.shadow.bias = -0.00045;
    keyLight.shadow.normalBias = 0.022;
    scene.add(keyLight);

    fillLight = new THREE.DirectionalLight('#e5eef9', 0.46);
    fillLight.position.set(-5.8, 4.5, 5.2);
    scene.add(fillLight);

    rimLight = new THREE.DirectionalLight('#ffe0b3', 0.68);
    rimLight.position.set(-4.2, 7.4, -5.8);
    scene.add(rimLight);

    walnutTex = createWoodGrainTexture({
      baseHex: '#5c3b25',
      darkRgba: 'rgba(32,17,8,0.42)',
      lightRgba: 'rgba(138,94,58,0.34)',
      seedInit: 1337,
      streaks: 210,
    });
    birchTex = createWoodGrainTexture({
      baseHex: '#e6d7be',
      darkRgba: 'rgba(176,149,112,0.28)',
      lightRgba: 'rgba(255,248,236,0.36)',
      seedInit: 4242,
      streaks: 165,
    });

    // Studio floor surface
    floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.MeshStandardMaterial({
        color: '#ddd2c4',
        roughness: 0.78,
        metalness: 0.02,
      }),
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    frameMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.36,
      metalness: 0.04,
      clearcoat: 0.55,
      clearcoatRoughness: 0.14,
    });
    backingMat = new THREE.MeshStandardMaterial({
      color: '#221814',
      roughness: 0.86,
      metalness: 0.04,
    });
    sillMat = new THREE.MeshPhysicalMaterial({
      color: '#c89b4b',
      metalness: 0.88,
      roughness: 0.22,
      clearcoat: 0.65,
      clearcoatRoughness: 0.1,
    });
    hopperMat = new THREE.MeshPhysicalMaterial({
      color: '#3a271c',
      metalness: 0.12,
      roughness: 0.42,
      clearcoat: 0.45,
      clearcoatRoughness: 0.16,
    });
    glassRailMat = new THREE.MeshPhysicalMaterial({
      color: '#fff5e6',
      transparent: true,
      opacity: 0.16,
      roughness: 0.05,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      depthWrite: false,
    });
    pegMat = new THREE.MeshStandardMaterial({
      color: '#d9ae5e',
      metalness: 0.92,
      roughness: 0.16,
      envMapIntensity: 1.08,
    });

    // Sculpted tabletop display plinth resting flush on floor y=0
    plinthMesh = new THREE.Mesh(new THREE.BoxGeometry(1, PLINTH_H, 1.5), frameMat);
    plinthMesh.position.set(0, PLINTH_H * 0.5, -0.35);
    plinthMesh.castShadow = true;
    plinthMesh.receiveShadow = true;
    scene.add(plinthMesh);

    easelLeft = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 0.24), hopperMat);
    easelRight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 0.24), hopperMat);
    easelLeft.rotation.x = 0.28;
    easelRight.rotation.x = 0.28;
    easelLeft.castShadow = true;
    easelRight.castShadow = true;
    scene.add(easelLeft, easelRight);

    // Inclined Galton Board assembly pivoted cleanly above the plinth
    boardTiltGroup = new THREE.Group();
    boardTiltGroup.rotation.x = BOARD_TILT_X;
    scene.add(boardTiltGroup);

    backingMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.2), backingMat);
    backingMesh.receiveShadow = true;
    backingMesh.castShadow = true;
    boardTiltGroup.add(backingMesh);

    railLeft = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), frameMat);
    railRight = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), frameMat);
    railBottom = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), frameMat);
    railTop = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), frameMat);
    for (const r of [railLeft, railRight, railBottom, railTop]) {
      r.castShadow = true;
      r.receiveShadow = true;
      boardTiltGroup.add(r);
    }

    sillTrim = new THREE.Mesh(new THREE.BoxGeometry(1, 0.08, 1), sillMat);
    sillTrim.castShadow = true;
    sillTrim.receiveShadow = true;
    boardTiltGroup.add(sillTrim);

    hopperBevel = new THREE.Mesh(new THREE.BoxGeometry(1, 0.14, 1), hopperMat);
    hopperBevel.castShadow = true;
    hopperBevel.receiveShadow = true;
    boardTiltGroup.add(hopperBevel);

    hopperSlot = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.09, 0.16),
      new THREE.MeshStandardMaterial({ color: '#08090c', roughness: 0.92, metalness: 0.1 }),
    );
    boardTiltGroup.add(hopperSlot);

    // Subtle thin side acrylic guard glints (never muddy the marble colors!)
    glassLeft = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1, 0.18), glassRailMat);
    glassRight = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1, 0.18), glassRailMat);
    boardTiltGroup.add(glassLeft, glassRight);

    // Chrome / brass Galton pegs (cylinder shafts + spherical dome caps)
    const pegGeo = new THREE.CylinderGeometry(1, 1, 1, 14);
    pegGeo.rotateX(Math.PI / 2);
    pegMesh = new THREE.InstancedMesh(pegGeo, pegMat, 100);
    pegMesh.castShadow = true;
    pegMesh.receiveShadow = true;
    boardTiltGroup.add(pegMesh);

    const pegCapGeo = new THREE.SphereGeometry(1, 12, 8);
    pegCapMesh = new THREE.InstancedMesh(pegCapGeo, pegMat, 100);
    pegCapMesh.castShadow = false;
    pegCapMesh.receiveShadow = true;
    boardTiltGroup.add(pegCapMesh);

    // Glossy InstancedMesh marbles (SphereGeometry(0.495, 18, 14) up to 64x64 = 4,096!)
    marbleGeo = new THREE.SphereGeometry(0.495, 18, 14);
    marbleMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.06,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      ior: 1.5,
      reflectivity: 1.0,
      envMapIntensity: 1.05,
    });
    marbleMat.customProgramCacheKey = () => 'marbledrop-sphere-v1';
    marbleMat.onBeforeCompile = (shader) => {
      shader.uniforms.uFinishMode = shaderUniforms.uFinishMode;
      shader.uniforms.uRevealFade = shaderUniforms.uRevealFade;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uFinishMode;
uniform float uRevealFade;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
// Rich jewel chroma boost for glass marbles (leaves neutrals crisp and accurate!)
float mLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
vec3 mChroma = diffuseColor.rgb - vec3(mLuma);
float mSat = length(mChroma);
float satBoost = mix(0.22, 0.10, clamp(uFinishMode * 0.5, 0.0, 1.0));
diffuseColor.rgb = clamp(vec3(mLuma) + mChroma * (1.0 + satBoost * smoothstep(0.03, 0.16, mSat)), 0.0, 1.0);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
vec3 mViewDir = normalize(vViewPosition);
vec3 mViewN = normalize(normal);
float mFres = pow(clamp(1.0 - abs(dot(mViewN, mViewDir)), 0.0, 1.0), 2.5);
// Subtle internal glass caustic glow (strongest on glossy_glass, gentle pearl sheen on ceramic_pearl)
if (uFinishMode < 0.5) {
  float lowerCaustic = pow(clamp(dot(mViewN, normalize(vec3(-0.35, -0.72, 0.6))), 0.0, 1.0), 3.0);
  vec3 glassGlow = diffuseColor.rgb * (lowerCaustic * 0.24 + mFres * 0.20) * (1.0 - uRevealFade * 0.8);
  totalEmissiveRadiance += glassGlow;
} else if (uFinishMode < 1.5) {
  vec3 pearlSheen = (diffuseColor.rgb * 0.55 + vec3(0.20)) * mFres * 0.24 * (1.0 - uRevealFade * 0.8);
  totalEmissiveRadiance += pearlSheen;
}`,
        );
    };

    marbleMesh = new THREE.InstancedMesh(marbleGeo, marbleMat, MAX_MARBLES);
    marbleMesh.castShadow = true;
    marbleMesh.receiveShadow = true;
    boardTiltGroup.add(marbleMesh);

    // Optional HD final photo crossfade plane right across the marble mosaic tray
    revealMat = new THREE.MeshPhysicalMaterial({
      transparent: true,
      opacity: 0,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      depthWrite: false,
    });
    revealPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), revealMat);
    revealPlane.visible = false;
    boardTiltGroup.add(revealPlane);
  };

  const applyEnv = (envId: MarbleEnvironment, bgOverride: string) => {
    const key = `${envId}|${bgOverride}`;
    if (key === lastEnvKey || !scene || !renderer || !floorMesh || !frameMat || !backingMat || !pegMat || !sillMat || !hopperMat || !glassRailMat) {
      return;
    }
    lastEnvKey = key;

    const spec = ENV_SPECS[envId];
    const hasBgOverride = Boolean(bgOverride && bgOverride !== 'auto');
    scene.background = new THREE.Color(hasBgOverride ? bgOverride : spec.studioBg);
    scene.environmentIntensity = spec.envInt;
    renderer.toneMappingExposure = spec.exposure;

    if (hemiLight) {
      hemiLight.color.set(spec.hemiSky);
      hemiLight.groundColor.set(spec.hemiGround);
      hemiLight.intensity = spec.hemiInt;
    }
    if (keyLight) {
      keyLight.color.set(spec.keyColor);
      keyLight.intensity = spec.keyInt;
    }
    if (fillLight) {
      fillLight.color.set(spec.fillColor);
      fillLight.intensity = spec.fillInt;
    }
    if (rimLight) {
      rimLight.color.set(spec.rimColor);
      rimLight.intensity = spec.rimInt;
    }

    const fMat = floorMesh.material as THREE.MeshStandardMaterial;
    fMat.color.set(hasBgOverride ? bgOverride : spec.floorColor);
    fMat.roughness = spec.floorRough;
    fMat.envMapIntensity = spec.floorEnvInt;
    fMat.needsUpdate = true;

    frameMat.color.set(spec.frameColor);
    frameMat.roughness = spec.frameRough;
    frameMat.metalness = spec.frameMetal;
    frameMat.clearcoat = spec.frameClearcoat;
    frameMat.map =
      spec.frameTexture === 'walnut'
        ? walnutTex
        : spec.frameTexture === 'birch'
          ? birchTex
          : null;
    frameMat.needsUpdate = true;

    backingMat.color.set(spec.backingColor);
    backingMat.roughness = spec.backingRough;
    backingMat.needsUpdate = true;

    pegMat.color.set(spec.pegColor);
    pegMat.metalness = spec.pegMetal;
    pegMat.roughness = spec.pegRough;
    pegMat.needsUpdate = true;

    sillMat.color.set(spec.sillColor);
    sillMat.metalness = spec.sillMetal;
    sillMat.roughness = spec.sillRough;
    sillMat.needsUpdate = true;

    hopperMat.color.set(spec.hopperColor);
    hopperMat.metalness = spec.hopperMetal;
    hopperMat.roughness = spec.hopperRough;
    hopperMat.needsUpdate = true;

    glassRailMat.color.set(spec.glassRailColor);
    glassRailMat.opacity = spec.glassRailOpacity;
    glassRailMat.needsUpdate = true;
  };

  const applyMarbleFinish = (finish: MarbleFinish) => {
    if (finish === lastFinishKey || !marbleMat) return;
    lastFinishKey = finish;

    if (finish === 'glossy_glass') {
      marbleMat.roughness = 0.06;
      marbleMat.metalness = 0.04;
      marbleMat.clearcoat = 1.0;
      marbleMat.clearcoatRoughness = 0.03;
      marbleMat.ior = 1.5;
      marbleMat.envMapIntensity = 1.08;
      shaderUniforms.uFinishMode.value = 0;
    } else if (finish === 'ceramic_pearl') {
      marbleMat.roughness = 0.14;
      marbleMat.metalness = 0.06;
      marbleMat.clearcoat = 0.85;
      marbleMat.clearcoatRoughness = 0.07;
      marbleMat.ior = 1.48;
      marbleMat.envMapIntensity = 0.88;
      shaderUniforms.uFinishMode.value = 1;
    } else {
      marbleMat.roughness = 0.18;
      marbleMat.metalness = 0.82;
      marbleMat.clearcoat = 0.45;
      marbleMat.clearcoatRoughness = 0.1;
      marbleMat.ior = 1.5;
      marbleMat.envMapIntensity = 1.18;
      shaderUniforms.uFinishMode.value = 2;
    }
    marbleMat.needsUpdate = true;
  };

  const syncBoardGeometry = (p: MarbleSimPlan) => {
    const gKey = `${p.cols}x${p.rows}|${p.pitch.toFixed(4)}|${p.pegs.length}`;
    if (
      gKey === lastBoardGeomKey ||
      !boardTiltGroup ||
      !plinthMesh ||
      !easelLeft ||
      !easelRight ||
      !backingMesh ||
      !railLeft ||
      !railRight ||
      !railBottom ||
      !railTop ||
      !sillTrim ||
      !hopperBevel ||
      !hopperSlot ||
      !glassLeft ||
      !glassRight ||
      !pegMesh ||
      !pegCapMesh ||
      !marbleMesh ||
      !revealPlane
    ) {
      return;
    }
    lastBoardGeomKey = gKey;

    const innerH = p.trayH + PEG_ZONE_H;
    const zBackFront = -0.5 * p.pitch - 0.025;
    const d = p.frameDepth;
    const zCenter = zBackFront + d * 0.5 - 0.14;

    // Position board tilt group so bottom rear edge clears plinth top cleanly
    const sinT = Math.abs(Math.sin(BOARD_TILT_X));
    const yPivot = PLINTH_H + FRAME_BOTTOM_H + sinT * (d * 0.5) + 0.01;
    boardTiltGroup.position.set(0, yPivot, 0.04);

    // Sculpted tabletop plinth & rear easel supports
    plinthMesh.scale.set(p.boardTotalW + 0.58, 1, 1.34);
    plinthMesh.position.set(0, PLINTH_H * 0.5, -0.52);

    const easelX = Math.min(p.boardTotalW * 0.36, 1.85);
    const easelH = Math.max(1.8, (p.trayH + PEG_ZONE_H) * 0.44);
    easelLeft.scale.set(1, easelH / 2.2, 1);
    easelRight.scale.set(1, easelH / 2.2, 1);
    easelLeft.position.set(-easelX, PLINTH_H + easelH * 0.45, -0.98);
    easelRight.position.set(easelX, PLINTH_H + easelH * 0.45, -0.98);

    // Recessed backing panel spanning tray + pegboard
    backingMesh.scale.set(p.trayW + 0.08, innerH + 0.08, 1);
    backingMesh.position.set(0, innerH * 0.5, zBackFront - 0.1);

    // Outer mitered frame box rails
    railLeft.scale.set(FRAME_SIDE_W, innerH + FRAME_BOTTOM_H + FRAME_TOP_H, d);
    railLeft.position.set(
      -(p.trayW + FRAME_SIDE_W) * 0.5,
      innerH * 0.5 + (FRAME_TOP_H - FRAME_BOTTOM_H) * 0.5,
      zCenter,
    );
    railRight.scale.copy(railLeft.scale);
    railRight.position.set(-railLeft.position.x, railLeft.position.y, zCenter);

    railBottom.scale.set(p.trayW + 0.04, FRAME_BOTTOM_H, d);
    railBottom.position.set(0, -FRAME_BOTTOM_H * 0.5, zCenter);

    railTop.scale.set(p.trayW + 0.04, FRAME_TOP_H, d + 0.06);
    railTop.position.set(0, innerH + FRAME_TOP_H * 0.5, zCenter + 0.02);

    // Metallic/brass front display lip & hopper chute detail
    sillTrim.scale.set(p.boardTotalW + 0.06, 1, d + 0.09);
    sillTrim.position.set(0, -0.02, zCenter + 0.04);

    hopperBevel.scale.set(p.trayW + 0.04, 1, d + 0.1);
    hopperBevel.position.set(0, innerH + 0.05, zCenter + 0.04);

    const slotW = Math.min(p.trayW * 0.84, 2.85);
    hopperSlot.scale.set(slotW, 1, 1);
    hopperSlot.position.set(0, innerH - 0.01, 0.02);

    // Subtle interior clear acrylic vertical edge glints
    glassLeft.scale.set(1, p.trayH + PEG_ZONE_H * 0.9, 1);
    glassLeft.position.set(-p.trayW * 0.5 + 0.02, (p.trayH + PEG_ZONE_H * 0.9) * 0.5, 0.5 * p.pitch + 0.06);
    glassRight.scale.copy(glassLeft.scale);
    glassRight.position.set(p.trayW * 0.5 - 0.02, glassLeft.position.y, glassLeft.position.z);

    // Populate Galton peg cylinders + dome caps
    pegMesh.count = p.pegs.length;
    pegCapMesh.count = p.pegs.length;
    const pegZCenter = zBackFront + p.pegLen * 0.5;
    const pegFrontZ = zBackFront + p.pegLen;
    for (let i = 0; i < p.pegs.length; i++) {
      const node = p.pegs[i];
      dummy.position.set(node.x, node.y, pegZCenter);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(p.pegRadius, p.pegRadius, p.pegLen);
      dummy.updateMatrix();
      pegMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(node.x, node.y, pegFrontZ);
      dummy.scale.setScalar(p.pegRadius);
      dummy.updateMatrix();
      pegCapMesh.setMatrixAt(i, dummy.matrix);
    }
    pegMesh.instanceMatrix.needsUpdate = true;
    pegCapMesh.instanceMatrix.needsUpdate = true;

    // Assign marble instance colors (sRGB -> Linear conversion handled by Three.js!)
    for (let i = 0; i < p.total; i++) {
      const cOff = i * 3;
      colScratch.setRGB(
        p.colors[cOff],
        p.colors[cOff + 1],
        p.colors[cOff + 2],
        THREE.SRGBColorSpace,
      );
      marbleMesh.setColorAt(i, colScratch);
    }
    marbleMesh.count = p.total;
    if (marbleMesh.instanceColor) marbleMesh.instanceColor.needsUpdate = true;

    // Position HD reveal crossfade plane just in front of settled marble faces
    revealPlane.scale.set(p.trayW, p.trayH, 1);
    revealPlane.position.set(0, p.trayH * 0.5, 0.5 * p.pitch + 0.025);
  };

  const ensurePlan = (params: Record<string, unknown>, holdSec: number): MarbleSimPlan => {
    const gridSize = Math.max(24, Math.min(MAX_GRID, Number(params.gridSize ?? 40)));
    const dropPattern = ((params.dropPattern as DropPattern) || 'wave_rain') as DropPattern;
    const activeDuration = Math.max(12, Math.min(120, Number(params.activeDuration ?? 42)));
    const key = `${sourceSeq}|${gridSize}|${dropPattern}|${activeDuration.toFixed(1)}|${holdSec.toFixed(2)}`;
    if (plan && key === lastPlanKey) return plan;

    if (!sourceCanvas) {
      const fallback = document.createElement('canvas');
      fallback.width = 64;
      fallback.height = 64;
      const fctx = fallback.getContext('2d')!;
      const g = fctx.createLinearGradient(0, 0, 64, 64);
      g.addColorStop(0, '#38bdf8');
      g.addColorStop(1, '#1e293b');
      fctx.fillStyle = g;
      fctx.fillRect(0, 0, 64, 64);
      sourceCanvas = fallback;
    }

    plan = buildMarbleSimPlan({
      sourceCanvas,
      gridSize,
      dropPattern,
      activeDuration,
      holdSec,
      sourceKey: key,
    });
    lastPlanKey = key;
    lastBoardGeomKey = '';
    lastAudioEventIdx = -1;
    lastAudioPlayTime = -1;
    lastObservedTime = -1;
    return plan;
  };

  return {
    getBaseDurationSec: (params, holdSec) => ensurePlan(params, holdSec).totalDurationSec,
    getSummaryMeta: (params) => {
      const g = Math.round(Number(params.gridSize ?? 40));
      const approxTotal = plan ? plan.total : g * g;
      const dur = Math.round(Number(params.activeDuration ?? 42));
      return `${approxTotal.toLocaleString('en-US')} canicas (${g}×${g}) · ${dur}s`;
    },
    getPhaseLabel: (progress, isReveal, params) => {
      const g = Math.round(Number(params.gridSize ?? 40));
      if (isReveal) return 'Mosaico completo · 100%';
      const pct = Math.round(clamp01(progress) * 100);
      return `Soltando canicas · ${pct}% (${g}×${g})`;
    },
    prepare: (ctx, params) => {
      sourceCanvas = ctx.processed.preparedCanvas;
      sourceSeq++;
      ensureScene(ctx.width, ctx.height);
      const p = ensurePlan(params, 4.0);
      syncBoardGeometry(p);

      if (revealMat && lastRevealSrc !== sourceCanvas) {
        revealMat.map?.dispose();
        const tex = new THREE.CanvasTexture(sourceCanvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        const isPow2 =
          (sourceCanvas.width & (sourceCanvas.width - 1)) === 0 &&
          (sourceCanvas.height & (sourceCanvas.height - 1)) === 0;
        const canMipmap = Boolean(renderer?.capabilities.isWebGL2) || isPow2;
        tex.generateMipmaps = canMipmap;
        tex.minFilter = canMipmap ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = Math.min(8, renderer?.capabilities.getMaxAnisotropy() ?? 4);
        revealMat.map = tex;
        revealMat.needsUpdate = true;
        lastRevealSrc = sourceCanvas;
      }
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, params, isPreview }) => {
      const w = canvas.width;
      const h = canvas.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return { eyebrowText: 'MARBLEDROP 3D', headlineText: 'READY' };
      }

      ensureScene(w, h);
      if (renderer!.domElement.width !== w || renderer!.domElement.height !== h) {
        renderer!.setSize(w, h, false);
      }

      const p = ensurePlan(params, holdSec);
      const envId = ((params.environment as MarbleEnvironment) || 'walnut_frame') as MarbleEnvironment;
      const finish = ((params.marbleFinish as MarbleFinish) || 'glossy_glass') as MarbleFinish;
      const cameraMode = ((params.cameraMode as CameraMode) || 'follow_reveal') as CameraMode;
      const cameraZoom = Math.max(0.75, Math.min(1.45, Number(params.cameraZoom ?? 1.0)));
      const showPegs = params.showPegs !== false;
      const revealFinalPhoto = Boolean(params.revealFinalPhoto ?? false);

      applyEnv(envId, config.sceneBgColor || 'auto');
      applyMarbleFinish(finish);
      syncBoardGeometry(p);

      if (pegMesh && pegCapMesh) {
        pegMesh.visible = showPegs;
        pegCapMesh.visible = showPegs;
      }

      // Map engine time proportionally into plan timeline (scrub-safe!)
      const scaleRatio = p.totalDurationSec / Math.max(0.1, durationSec);
      const planTime = isPreview
        ? p.totalDurationSec
        : Math.max(0, Math.min(p.totalDurationSec, timeSec * scaleRatio));
      const activeProg = clamp01(planTime / Math.max(0.1, p.activeDuration));
      const isReveal = !isPreview && planTime >= p.activeDuration;
      const revealU = isReveal
        ? smootherstep01((planTime - p.activeDuration) / Math.max(0.45, Math.min(1.8, p.holdSec * 0.52)))
        : 0;

      // Update every marble in O(1) closed form (zero accumulated physics drift!)
      let settledCount = 0;
      if (marbleMesh) {
        if (isPreview) {
          // Neatly settled full target mosaic in preview so crop/finish/frame read crisply
          settledCount = p.total;
          for (let i = 0; i < p.total; i++) {
            dummy.position.set(p.targetX[i], p.targetY[i], 0);
            const seed = p.spinSeed[i] * 6.283;
            dummy.rotation.set(seed, 0, seed * 0.6);
            dummy.scale.setScalar(p.pitch);
            dummy.updateMatrix();
            marbleMesh.setMatrixAt(i, dummy.matrix);
          }
        } else {
          for (let i = 0; i < p.total; i++) {
            evaluateMarbleAt(p, i, planTime, marbleState);
            if (!marbleState.visible) {
              // Hide unspawned marbles cleanly below scale zero
              dummy.position.set(0, -100, 0);
              dummy.scale.setScalar(0.0001);
              dummy.updateMatrix();
              marbleMesh.setMatrixAt(i, dummy.matrix);
            } else {
              if (marbleState.settled) settledCount++;
              dummy.position.set(marbleState.x, marbleState.y, marbleState.z);
              dummy.rotation.set(marbleState.rx, 0, marbleState.rz);
              dummy.scale.setScalar(p.pitch);
              dummy.updateMatrix();
              marbleMesh.setMatrixAt(i, dummy.matrix);
            }
          }
        }
        marbleMesh.instanceMatrix.needsUpdate = true;
      }

      // Optional HD photo reveal overlay on finished mosaic
      const revealFade = revealFinalPhoto && isReveal ? revealU : 0;
      shaderUniforms.uRevealFade.value = revealFade;
      if (revealPlane && revealMat) {
        revealMat.opacity = revealFade * 0.92;
        revealPlane.visible = revealFade > 0.008;
      }

      // Compute exact world center of the tilted Galton board for flawless framing across 9:16, 1:1, 16:9
      const localMidY = (p.trayH + PEG_ZONE_H) * 0.5;
      const pivotY = boardTiltGroup ? boardTiltGroup.position.y : PLINTH_H + FRAME_BOTTOM_H;
      const pivotZ = boardTiltGroup ? boardTiltGroup.position.z : 0.04;
      const worldCenterY = pivotY + localMidY * Math.cos(BOARD_TILT_X);
      const worldCenterZ = pivotZ + localMidY * Math.sin(BOARD_TILT_X);

      const fovDeg = h > w * 1.15 ? 38 : w > h * 1.15 ? 36 : 37;
      camera!.aspect = w / Math.max(1, h);
      const tanHalfV = Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5));
      const tanHalfH = tanHalfV * Math.max(0.3, camera!.aspect);

      // Generous margins so header caption & bottom counters float cleanly clear of the frame
      const fillW = h > w * 1.15 ? 0.70 : w > h * 1.15 ? 0.56 : 0.64;
      const fillH = h > w * 1.15 ? 0.48 : w > h * 1.15 ? 0.54 : 0.52;
      const fitDist = Math.max(
        (p.boardTotalW * 0.52) / (fillW * tanHalfH),
        (p.boardTotalH * 0.53) / (fillH * tanHalfV),
      );

      // Position camera along board surface normal via shared applyPerspectiveCameraFraming helper
      const basePreset: CameraFramingPreset = {
        fov: fovDeg,
        lookY: worldCenterY,
        offsetY: Math.sin(-BOARD_TILT_X) * fitDist,
        offsetZ: Math.cos(-BOARD_TILT_X) * fitDist,
      };
      applyPerspectiveCameraFraming(camera!, basePreset, 1.0, cameraZoom);

      // Offset by the board center's slight -Z lean + apply smooth 3D choreography angle
      let yaw = 0;
      let pitchBias = 0;
      let distMul = 1.0;
      let targetShiftY = 0;

      if (cameraMode === 'follow_reveal') {
        if (isPreview) {
          yaw = -0.19;
          pitchBias = 0.04;
          distMul = 1.03;
        } else {
          // Dramatic ¾ angle showcasing pegs + falling cascade, sweeping into crisp straight-on hero reveal
          const settleEase = smoothstep01((activeProg - 0.12) / 0.82);
          yaw = THREE.MathUtils.lerp(0.28, 0.0, settleEase);
          pitchBias = THREE.MathUtils.lerp(0.08, 0.0, settleEase);
          targetShiftY = THREE.MathUtils.lerp(0.32, 0.0, settleEase);
          if (isReveal) {
            // Gently glide closer onto the finished marble mosaic
            const trayMidWorldY = pivotY + p.trayH * 0.5 * Math.cos(BOARD_TILT_X);
            targetShiftY = THREE.MathUtils.lerp(0, trayMidWorldY - worldCenterY, revealU * 0.72);
            distMul = THREE.MathUtils.lerp(1.0, 0.84, revealU);
          }
        }
      } else if (cameraMode === 'angled_macro') {
        yaw = -0.32;
        pitchBias = 0.06;
        distMul = isReveal ? THREE.MathUtils.lerp(1.02, 0.90, revealU) : 1.02;
        if (!isPreview && !isReveal) {
          yaw += Math.sin(planTime * 0.35) * 0.04;
        }
      } else if (isReveal) {
        // straight_on slight hero push-in during reveal
        const trayMidWorldY = pivotY + p.trayH * 0.5 * Math.cos(BOARD_TILT_X);
        targetShiftY = THREE.MathUtils.lerp(0, trayMidWorldY - worldCenterY, revealU * 0.58);
        distMul = THREE.MathUtils.lerp(1.0, 0.87, revealU);
      }

      const lookY = worldCenterY + targetShiftY;
      const dist = (fitDist / cameraZoom) * distMul;
      const baseElev = -BOARD_TILT_X + pitchBias;
      const cx = Math.sin(yaw) * Math.cos(baseElev) * dist;
      const cy = lookY + Math.sin(baseElev) * dist;
      const cz = worldCenterZ + Math.cos(yaw) * Math.cos(baseElev) * dist;
      camera!.position.set(cx, cy, cz);
      camera!.lookAt(0, lookY, worldCenterZ);
      camera!.updateProjectionMatrix();

      renderer!.render(scene!, camera!);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(renderer!.domElement, 0, 0, w, h);

      // Milestone pop at 25%, 50%, 75%, 100%
      const frac = p.total > 0 ? settledCount / p.total : 0;
      let milestonePop = 0;
      if (!isPreview) {
        for (const m of [0.25, 0.5, 0.75, 1.0]) {
          const d = Math.abs(frac - m);
          if (d < 0.025) {
            milestonePop = Math.max(milestonePop, 1 - d / 0.025);
          }
        }
      }

      if (isPreview) {
        return {
          eyebrowText: `${p.total.toLocaleString('en-US')} MARBLES · ${p.cols} × ${p.rows}`,
          headlineText: 'PREVIEW',
          highlightHeadline: false,
        };
      }

      return {
        eyebrowText: `${settledCount.toLocaleString('en-US')} / ${p.total.toLocaleString('en-US')} MARBLES`,
        headlineText: isReveal ? 'MOSAIC COMPLETE' : `${p.cols} × ${p.rows}`,
        highlightHeadline: isReveal,
        milestonePop,
      };
    },
    onLiveAudioTick: ({ prevTime, curTime, durationSec, soundVol, params }) => {
      if (soundVol <= 1 || !plan || plan.audioEvents.length === 0) return;
      if (
        curTime < prevTime ||
        (lastObservedTime >= 0 && curTime < lastObservedTime - 0.05)
      ) {
        lastAudioEventIdx = -1;
        lastAudioPlayTime = -1;
      }
      lastObservedTime = curTime;

      const scaleRatio = plan.totalDurationSec / Math.max(0.1, durationSec);
      const pCur = curTime * scaleRatio;
      const pPrev = prevTime * scaleRatio;

      const ctx = getLiveAudioContext();
      if (!ctx || ctx.state !== 'running') return;
      const vol = clamp01(soundVol / 100);
      const finish = ((params.marbleFinish as MarbleFinish) || 'glossy_glass') as MarbleFinish;

      for (let i = Math.max(0, lastAudioEventIdx + 1); i < plan.audioEvents.length; i++) {
        const ev = plan.audioEvents[i];
        if (ev.time > pCur) break;
        if (ev.time >= pPrev - 0.03) {
          lastAudioEventIdx = i;
          if (lastAudioPlayTime < 0 || curTime - lastAudioPlayTime >= 0.034) {
            lastAudioPlayTime = curTime;
            scheduleMarbleClink(ctx, ctx.destination, ctx.currentTime, vol * 0.85, finish, ev);
          }
        }
      }
    },
    playRevealChime: (vol, params) => {
      const finish = ((params.marbleFinish as MarbleFinish) || 'glossy_glass') as MarbleFinish;
      playRevealChord(vol, finish === 'metallic_chrome' ? 392.0 : 329.63);
    },
    renderOfflineAudio: ({ durationSec, holdSec, soundVol, params }) => {
      const p = ensurePlan(params, holdSec);
      const finish = ((params.marbleFinish as MarbleFinish) || 'glossy_glass') as MarbleFinish;
      return renderOfflineMarbleAudio({
        plan: p,
        durationSec,
        holdSec,
        soundVol,
        finish,
      });
    },
    dispose: () => {
      if (revealMat?.map) {
        revealMat.map.dispose();
        revealMat.map = null;
      }
      lastRevealSrc = null;

      const sharedTex: THREE.Texture[] = [];
      if (walnutTex) sharedTex.push(walnutTex);
      if (birchTex) sharedTex.push(birchTex);

      if (scene && renderer) {
        disposeSceneAndRenderer({
          scene,
          renderer,
          sharedTextures: sharedTex,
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
      plinthMesh = null;
      easelLeft = null;
      easelRight = null;
      boardTiltGroup = null;
      backingMesh = null;
      backingMat = null;
      frameMat = null;
      sillMat = null;
      hopperMat = null;
      glassRailMat = null;
      railLeft = null;
      railRight = null;
      railBottom = null;
      railTop = null;
      glassLeft = null;
      glassRight = null;
      hopperSlot = null;
      hopperBevel = null;
      sillTrim = null;
      pegMesh = null;
      pegCapMesh = null;
      pegMat = null;
      marbleGeo = null;
      marbleMat = null;
      marbleMesh = null;
      revealPlane = null;
      revealMat = null;
      walnutTex = null;
      birchTex = null;
      sourceCanvas = null;
      plan = null;
      lastPlanKey = '';
      lastBoardGeomKey = '';
      lastEnvKey = '';
      lastFinishKey = '';
      lastAudioEventIdx = -1;
      lastAudioPlayTime = -1;
      lastObservedTime = -1;
    },
  };
}

export const MARBLE_DROP_LAB: LabDefinition = {
  id: 'marbledrop',
  studyId: 'marbledrop',
  displayName: 'MarbleDrop 3D',
  shortName: 'MarbleDrop',
  badge: 'Canicas Galton 3D',
  accent: '#38bdf8',
  emptyTitle: 'Espacio de trabajo MarbleDrop 3D',
  emptyDescription:
    'Tablero inclinado tipo Galton / Pachinko en 3D que suelta miles de canicas brillantes por hileras de pernos metálicos hasta revelar tu imagen exacta con física determinista y clinks de cristal ASMR.',
  generateLabel: 'Soltar canicas 3D',
  compareRightTitle: 'MARBLE MOSAIC',
  exportPrefix: 'marbledrop3d',
  subjectNoun: 'mosaico de canicas',
  defaultTopText: 'WAIT FOR THE\nLAST MARBLE',
  defaultWatermark: '@marbledrop.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#111622',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: '1:1',
  defaultHoldSec: 4.0,
  defaultSoundVol: 72,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 640,
  rebuildKeys: ['gridSize', 'dropPattern', 'activeDuration'],
  defaultParams: {
    environment: 'walnut_frame',
    marbleFinish: 'glossy_glass',
    gridSize: '40',
    dropPattern: 'wave_rain',
    cameraMode: 'follow_reveal',
    activeDuration: 42,
    cameraZoom: 1.0,
    showPegs: true,
    revealFinalPhoto: false,
  },
  controls: [
    {
      kind: 'select',
      key: 'environment',
      label: 'Tablero / Escenario',
      options: [
        { value: 'walnut_frame', label: 'Nogal y latón (estudio crema)' },
        { value: 'obsidian_acrylic', label: 'Acrílico obsidiana y cromo' },
        { value: 'birch_studio', label: 'Abedul claro minimalista' },
        { value: 'mint_arcade', label: 'Menta pastel arcade' },
      ],
    },
    {
      kind: 'select',
      key: 'marbleFinish',
      label: 'Acabado de canicas',
      options: [
        { value: 'glossy_glass', label: 'Cristal brillante' },
        { value: 'ceramic_pearl', label: 'Perla cerámica' },
        { value: 'metallic_chrome', label: 'Cromo metálico' },
      ],
    },
    {
      kind: 'select',
      key: 'gridSize',
      label: 'Resolución del mosaico',
      options: [
        { value: '24', label: '24×24 (576 canicas)' },
        { value: '32', label: '32×32 (1,024 canicas)' },
        { value: '40', label: '40×40 (1,600 canicas · ideal)' },
        { value: '48', label: '48×48 (2,304 canicas)' },
        { value: '56', label: '56×56 (3,136 canicas)' },
        { value: '64', label: '64×64 (4,096 canicas)' },
      ],
    },
    {
      kind: 'select',
      key: 'dropPattern',
      label: 'Patrón de caída',
      options: [
        { value: 'wave_rain', label: 'Lluvia en ondas' },
        { value: 'color_sort', label: 'Por tonos de color' },
        { value: 'left_to_right', label: 'Barrido izquierda a derecha' },
        { value: 'spiral_columns', label: 'Espiral desde el centro' },
      ],
    },
    {
      kind: 'select',
      key: 'cameraMode',
      label: 'Movimiento de cámara',
      options: [
        { value: 'follow_reveal', label: 'Seguimiento a frontal' },
        { value: 'straight_on', label: 'Frontal centrado' },
        { value: 'angled_macro', label: 'Macro en ángulo 3D' },
      ],
    },
    {
      kind: 'slider',
      key: 'activeDuration',
      label: 'Duración de caída',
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
      key: 'showPegs',
      label: 'Mostrar pernos Galton',
    },
    {
      kind: 'toggle',
      key: 'revealFinalPhoto',
      label: 'Difuminar foto final HD',
    },
  ],
  createRenderer: createMarbleDropRenderer,
};
