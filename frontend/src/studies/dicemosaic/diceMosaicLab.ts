import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getLiveAudioContext, playRevealChord } from '../../shared/lab/audioUtils';
import { DITHER_METHOD_OPTIONS, quantizeScalarRamp, type DitherMethod } from '../../shared/lab/dither';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';
import { disposeSceneAndRenderer } from '../../shared/threeDispose';
import { wasmBoxBlurSeparable, wasmUnsharp3x3 } from '../../shared/wasm/prismCore';

type DiceLayout = 'giant_cube' | 'mosaic_wall';
type DiceTheme = 'dual_bw' | 'obsidian_white' | 'ivory_black' | 'casino_red' | 'brass_gold';
type DicePattern = 'wave' | 'spiral' | 'rows';

interface DicePalette {
  bg: string;
  felt: string;
  darkBody: string;
  darkPip: string;
  lightBody: string;
  lightPip: string;
  dual: boolean;
  roughness: number;
  metalness: number;
  clearcoat: number;
}

const DICE_PALETTES: Record<DiceTheme, DicePalette> = {
  dual_bw: {
    bg: '#0a0f14',
    felt: '#141d24',
    darkBody: '#101319',
    darkPip: '#f8f6f1',
    lightBody: '#f5f1e8',
    lightPip: '#0b0d12',
    dual: true,
    roughness: 0.24,
    metalness: 0.05,
    clearcoat: 0.72,
  },
  obsidian_white: {
    bg: '#090b10',
    felt: '#161b25',
    darkBody: '#0e1017',
    darkPip: '#f7f8fc',
    lightBody: '#0e1017',
    lightPip: '#f7f8fc',
    dual: false,
    roughness: 0.22,
    metalness: 0.14,
    clearcoat: 0.78,
  },
  ivory_black: {
    bg: '#091916',
    felt: '#12332c',
    darkBody: '#f5f0e5',
    darkPip: '#08090c',
    lightBody: '#f5f0e5',
    lightPip: '#08090c',
    dual: false,
    roughness: 0.28,
    metalness: 0.04,
    clearcoat: 0.62,
  },
  casino_red: {
    bg: '#180a0e',
    felt: '#2a1118',
    darkBody: '#931622',
    darkPip: '#fff8e8',
    lightBody: '#931622',
    lightPip: '#fff8e8',
    dual: false,
    roughness: 0.20,
    metalness: 0.08,
    clearcoat: 0.82,
  },
  brass_gold: {
    bg: '#120f0a',
    felt: '#231d13',
    darkBody: '#caa34d',
    darkPip: '#131009',
    lightBody: '#caa34d',
    lightPip: '#131009',
    dual: false,
    roughness: 0.26,
    metalness: 0.62,
    clearcoat: 0.56,
  },
};

const PIP_RADII = [0.086, 0.110, 0.120, 0.130, 0.140, 0.150] as const;

interface DiceLevel {
  pips: number;
  isLightDie: boolean;
  linLum: number;
  srgbLum: number;
  pipArea: number;
}

interface DiceSlot {
  tx: number;
  ty: number;
  tz: number;
  nx: number;
  ny: number;
  nz: number;
  baseQ: THREE.Quaternion;
  order: number;
  seed: number;
  pips: number;
  polarity: number;
  pipArea: number;
}

let cachedDiceNoise: AudioBuffer | null = null;
let cachedDiceNoiseSr = 0;

function getDiceNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (cachedDiceNoise && cachedDiceNoiseSr === ctx.sampleRate && ctx instanceof AudioContext) {
    return cachedDiceNoise;
  }
  const len = Math.floor(ctx.sampleRate * 0.2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
  if (ctx instanceof AudioContext) {
    cachedDiceNoise = buf;
    cachedDiceNoiseSr = ctx.sampleRate;
  }
  return buf;
}

function scheduleDiceClick(
  ctx: BaseAudioContext,
  noiseBuf: AudioBuffer,
  when: number,
  gain: number,
  pitchJitter: number,
): void {
  if (gain <= 0.0005) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1950 * pitchJitter, when);
  bp.Q.setValueAtTime(3.2, when);
  const nEnv = ctx.createGain();
  nEnv.gain.setValueAtTime(0.0001, when);
  nEnv.gain.linearRampToValueAtTime(gain * 0.72, when + 0.0014);
  nEnv.gain.exponentialRampToValueAtTime(0.0001, when + 0.015);
  src.connect(bp);
  bp.connect(nEnv);
  nEnv.connect(ctx.destination);
  src.onended = () => {
    try {
      src.disconnect();
      bp.disconnect();
      nEnv.disconnect();
    } catch {
      // ignore
    }
  };
  const off = Math.abs(Math.sin(pitchJitter * 51.3)) * Math.max(0.02, noiseBuf.duration - 0.03);
  src.start(when, off, 0.02);

  const osc = ctx.createOscillator();
  const oEnv = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(760 * pitchJitter, when);
  osc.frequency.exponentialRampToValueAtTime(340 * pitchJitter, when + 0.022);
  oEnv.gain.setValueAtTime(0.0001, when);
  oEnv.gain.linearRampToValueAtTime(gain * 0.52, when + 0.0016);
  oEnv.gain.exponentialRampToValueAtTime(0.0001, when + 0.026);
  osc.connect(oEnv);
  oEnv.connect(ctx.destination);
  osc.onended = () => {
    try {
      osc.disconnect();
      oEnv.disconnect();
    } catch {
      // ignore
    }
  };
  osc.start(when);
  osc.stop(when + 0.03);
}

function getDiceLandingAudio(
  landingBins: Float32Array,
  maxLandingBin: number,
  p: number,
  vol: number,
): { rate: number; gain: number } | null {
  const n = landingBins.length;
  if (n === 0 || maxLandingBin <= 0 || p < 0 || p >= 1) return null;
  const bi = Math.max(0, Math.min(n - 1, Math.floor(p * n)));
  const b0 = Math.max(0, bi - 1);
  const b1 = Math.min(n - 1, bi + 1);
  let sum = 0;
  for (let k = b0; k <= b1; k++) sum += landingBins[k];
  const avg = sum / (b1 - b0 + 1);
  const density = Math.min(1, avg / maxLandingBin);
  if (density < 0.02) return null;
  return {
    rate: 6 + density * 16,
    gain: Math.min(0.14, vol * (0.045 + 0.075 * Math.sqrt(density))),
  };
}

async function renderOfflineDiceAudio(opts: {
  durationSec: number;
  holdSec: number;
  soundVol: number;
  firstLandP: number;
  lastLandP: number;
  landingBins: Float32Array;
  maxLandingBin: number;
}): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const sr = 48000;
  const total = Math.max(1, opts.durationSec);
  const vol = Math.max(0, Math.min(1, opts.soundVol / 100));
  if (vol <= 0.005) return null;

  const ctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr);
  const noiseBuf = getDiceNoiseBuffer(ctx);
  const activeDur = Math.max(0.5, total - Math.max(0.3, opts.holdSec));
  const startSec = Math.max(0.03, opts.firstLandP * activeDur);
  const endSec = Math.min(activeDur - 0.05, Math.max(startSec + 0.1, opts.lastLandP * activeDur));

  let idx = 0;
  for (let t = startSec; t < endSec; ) {
    const p = t / activeDur;
    const hit = getDiceLandingAudio(opts.landingBins, opts.maxLandingBin, p, vol);
    if (hit) {
      const jit = 0.80 + (((idx * 43 + 7) % 23) / 23) * 0.44;
      scheduleDiceClick(ctx, noiseBuf, t, hit.gain, jit);
      t += (1 / hit.rate) * (0.78 + (((idx * 19) % 9) / 9) * 0.44);
      idx++;
    } else {
      t += activeDur / Math.max(1, opts.landingBins.length);
    }
  }

  const chordStart = Math.max(0.1, activeDur);
  [329.63, 415.30, 493.88, 659.25].forEach((f, ci) => {
    const start = chordStart + ci * 0.055;
    if (start >= total - 0.1) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(vol * 0.052, start + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, Math.min(total, start + 0.85));
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(start);
    osc.stop(Math.min(total, start + 0.9));
  });

  return ctx.startRendering();
}

function linearToSrgb(c: number): number {
  const v = Math.max(0, Math.min(1, c));
  return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

function hexLinearLuminance(hex: string): number {
  const col = new THREE.Color(hex);
  return 0.2126 * col.r + 0.7152 * col.g + 0.0722 * col.b;
}

function buildDiceLevels(theme: DiceTheme): DiceLevel[] {
  const pal = DICE_PALETTES[theme];
  const darkBodyL = hexLinearLuminance(pal.darkBody);
  const darkPipL = hexLinearLuminance(pal.darkPip);
  const lightBodyL = hexLinearLuminance(pal.lightBody);
  const lightPipL = hexLinearLuminance(pal.lightPip);

  const levels: DiceLevel[] = [];
  if (pal.dual) {
    for (let p = 1; p <= 6; p++) {
      const r = PIP_RADII[p - 1];
      const area = Math.min(0.62, p * Math.PI * r * r);
      const linLum = (1 - area) * darkBodyL + area * darkPipL;
      levels.push({ pips: p, isLightDie: false, linLum, srgbLum: linearToSrgb(linLum), pipArea: area });
    }
    for (let p = 6; p >= 1; p--) {
      const r = PIP_RADII[p - 1];
      const area = Math.min(0.62, p * Math.PI * r * r);
      const linLum = (1 - area) * lightBodyL + area * lightPipL;
      levels.push({ pips: p, isLightDie: true, linLum, srgbLum: linearToSrgb(linLum), pipArea: area });
    }
  } else {
    for (let p = 1; p <= 6; p++) {
      const r = PIP_RADII[p - 1];
      const area = Math.min(0.62, p * Math.PI * r * r);
      const linLum = (1 - area) * darkBodyL + area * darkPipL;
      levels.push({ pips: p, isLightDie: false, linLum, srgbLum: linearToSrgb(linLum), pipArea: area });
    }
  }
  levels.sort((a, b) => a.srgbLum - b.srgbLum);
  return levels;
}

function sampleDiceGridLuminance(
  sourceCanvas: HTMLCanvasElement,
  cols: number,
  rows: number,
  bgHex: string,
  centerSquare: boolean,
): Float32Array {
  const N = cols * rows;
  const tmp = document.createElement('canvas');
  tmp.width = cols;
  tmp.height = rows;
  const tCtx = tmp.getContext('2d', { willReadFrequently: true })!;
  tCtx.fillStyle = bgHex;
  tCtx.fillRect(0, 0, cols, rows);
  tCtx.imageSmoothingEnabled = true;
  tCtx.imageSmoothingQuality = 'high';
  if (centerSquare) {
    const sw = sourceCanvas.width;
    const sh = sourceCanvas.height;
    const side = Math.min(sw, sh);
    tCtx.drawImage(sourceCanvas, (sw - side) * 0.5, (sh - side) * 0.5, side, side, 0, 0, cols, rows);
  } else {
    tCtx.drawImage(sourceCanvas, 0, 0, cols, rows);
  }
  const d = tCtx.getImageData(0, 0, cols, rows).data;
  tmp.width = 0;
  tmp.height = 0;
  const srgb = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    srgb[i] = 0.2126 * (d[o] / 255) + 0.7152 * (d[o + 1] / 255) + 0.0722 * (d[o + 2] / 255);
  }
  return srgb;
}

function applyUnsharpMask(lum: Float32Array, cols: number, rows: number, amount = 0.32): Float32Array {
  const wasmOut = wasmUnsharp3x3(lum, cols, rows, amount);
  if (wasmOut) return wasmOut;
  const out = new Float32Array(lum.length);
  for (let y = 0; y < rows; y++) {
    const y0 = Math.max(0, y - 1);
    const y1 = Math.min(rows - 1, y + 1);
    for (let x = 0; x < cols; x++) {
      const x0 = Math.max(0, x - 1);
      const x1 = Math.min(cols - 1, x + 1);
      const center = lum[y * cols + x];
      const blur =
        (lum[y0 * cols + x0] +
          lum[y0 * cols + x] * 2 +
          lum[y0 * cols + x1] +
          lum[y * cols + x0] * 2 +
          center * 4 +
          lum[y * cols + x1] * 2 +
          lum[y1 * cols + x0] +
          lum[y1 * cols + x] * 2 +
          lum[y1 * cols + x1]) /
        16;
      out[y * cols + x] = Math.max(0, Math.min(1, center + (center - blur) * amount));
    }
  }
  return out;
}

function boxBlur(src: Float32Array, cols: number, rows: number, radius: number): Float32Array {
  const wasmOut = wasmBoxBlurSeparable(src, cols, rows, radius);
  if (wasmOut) return wasmOut;
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  for (let y = 0; y < rows; y++) {
    let sum = 0;
    let cnt = 0;
    for (let k = 0; k <= Math.min(radius, cols - 1); k++) {
      sum += src[y * cols + k];
      cnt++;
    }
    for (let x = 0; x < cols; x++) {
      tmp[y * cols + x] = sum / cnt;
      const addX = x + radius + 1;
      const remX = x - radius;
      if (addX < cols) { sum += src[y * cols + addX]; cnt++; }
      if (remX >= 0) { sum -= src[y * cols + remX]; cnt--; }
    }
  }
  for (let x = 0; x < cols; x++) {
    let sum = 0;
    let cnt = 0;
    for (let k = 0; k <= Math.min(radius, rows - 1); k++) {
      sum += tmp[k * cols + x];
      cnt++;
    }
    for (let y = 0; y < rows; y++) {
      out[y * cols + x] = sum / cnt;
      const addY = y + radius + 1;
      const remY = y - radius;
      if (addY < rows) { sum += tmp[addY * cols + x]; cnt++; }
      if (remY >= 0) { sum -= tmp[remY * cols + x]; cnt--; }
    }
  }
  return out;
}

function quantizeSurfaceToDice(opts: {
  sourceCanvas: HTMLCanvasElement;
  cols: number;
  rows: number;
  ditherMethod: DitherMethod;
  contrast: number;
  theme: DiceTheme;
  centerSquare: boolean;
}): {
  pips: Uint8Array;
  polarity: Uint8Array;
  pipAreas: Float32Array;
} {
  const { cols, rows } = opts;
  const N = cols * rows;
  const pal = DICE_PALETTES[opts.theme];
  const levels = buildDiceLevels(opts.theme);
  const rawSrgb = sampleDiceGridLuminance(opts.sourceCanvas, cols, rows, pal.bg, opts.centerSquare);
  const sharpSrgb = applyUnsharpMask(rawSrgb, cols, rows, 0.34);
  const localRadius = Math.max(3, Math.round(Math.min(cols, rows) * 0.14));
  const localMean = boxBlur(sharpSrgb, cols, rows, localRadius);

  const sorted = Array.from(sharpSrgb).sort((a, b) => a - b);
  const pLo = sorted[Math.floor(N * 0.015)] ?? 0;
  const pMid = sorted[Math.floor(N * 0.50)] ?? 0.5;
  const pHi = sorted[Math.floor(N * 0.985)] ?? 1;
  const span = Math.max(0.24, pHi - pLo);

  const autoGamma = pMid < 0.38
    ? Math.max(0.62, 0.62 + (pMid / 0.38) * 0.34)
    : pMid > 0.68
      ? Math.min(1.22, 1.0 + ((pMid - 0.68) / 0.32) * 0.22)
      : 0.96;

  const minSrgb = levels[0].srgbLum;
  const maxSrgb = levels[levels.length - 1].srgbLum;
  const srgbSpan = Math.max(0.08, maxSrgb - minSrgb);

  const vals = new Float32Array(N);
  const stretchBlend = pal.dual ? 0.80 : 0.92;
  const localMix = pal.dual ? 0.30 : 0.36;
  const effectiveContrast = pal.dual
    ? opts.contrast
    : opts.theme === 'ivory_black'
      ? Math.max(opts.contrast, 1.48)
      : Math.max(opts.contrast, 1.26);

  for (let i = 0; i < N; i++) {
    const stretched = Math.max(0, Math.min(1, (sharpSrgb[i] - pLo) / span));
    const globalTone = sharpSrgb[i] * (1 - stretchBlend) + stretched * stretchBlend;
    const localTone = Math.max(0, Math.min(1, 0.5 + (sharpSrgb[i] - localMean[i]) * 1.45));
    let v = globalTone * (1 - localMix) + localTone * localMix;
    v = Math.pow(Math.max(0.0001, Math.min(1, v)), autoGamma);
    v = Math.max(0, Math.min(1, (v - 0.5) * effectiveContrast + 0.5));
    vals[i] = minSrgb + v * srgbSpan;
  }

  const rampLevels = levels.map((lv) => lv.srgbLum);
  const levelIdx = quantizeScalarRamp({
    values: vals,
    width: cols,
    height: rows,
    levels: rampLevels,
    method: opts.ditherMethod,
  });

  const pips = new Uint8Array(N);
  const polarity = new Uint8Array(N);
  const pipAreas = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const lv = levels[levelIdx[i]];
    pips[i] = lv.pips;
    polarity[i] = lv.isLightDie ? 1 : 0;
    pipAreas[i] = lv.pipArea;
  }
  return { pips, polarity, pipAreas };
}

function buildGiantCubeSlots(opts: {
  sourceCanvas: HTMLCanvasElement;
  dim: number;
  ditherMethod: DitherMethod;
  contrast: number;
  theme: DiceTheme;
  pattern: DicePattern;
}): { slots: DiceSlot[]; dim: number; dieSize: number; cubeSpan: number } {
  const N = Math.max(16, Math.min(52, Math.round(opts.dim)));
  const q = quantizeSurfaceToDice({
    sourceCanvas: opts.sourceCanvas,
    cols: N,
    rows: N,
    ditherMethod: opts.ditherMethod,
    contrast: opts.contrast,
    theme: opts.theme,
    centerSquare: true,
  });

  const cubeSpan = 5.4;
  const dieSize = cubeSpan / N;
  const half = (N - 1) * 0.5;
  const slots: DiceSlot[] = [];

  // Orient local +Y (pip face) outward along each of the 6 cube face normals.
  // Keep every portrait face upright when orbiting around the giant cube!
  const qFront = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI * 0.5, 0, 0, 'XYZ'));
  const qBack = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI * 0.5, 0, Math.PI, 'XYZ'));
  const qRight = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -Math.PI * 0.5, 'YXZ'));
  const qLeft = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI * 0.5, 'YXZ'));
  const qTop = new THREE.Quaternion();
  const qBottom = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0, 0, 'XYZ'));

  const pushFace = (
    faceIdx: number,
    nx: number,
    ny: number,
    nz: number,
    baseQ: THREE.Quaternion,
    toPos: (u: number, v: number) => [number, number, number],
  ) => {
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        // Avoid duplicating 3D edges/corners between adjacent faces:
        // f0 (+Z) and f1 (-Z) each own a full N×N face including all 4 of their edges & corners;
        // f4 (+Y) and f5 (-Y) own z in [1..N-2] across all x in [0..N-1];
        // f2 (+X) and f3 (-X) own interior y in [1..N-2], z in [1..N-2].
        // Exact hollow shell total = 6N² - 12N + 8 with zero missing edges and zero overlap.
        if ((faceIdx === 2 || faceIdx === 3) && (r === 0 || r === N - 1 || c === 0 || c === N - 1)) continue;
        if ((faceIdx === 4 || faceIdx === 5) && (r === 0 || r === N - 1)) continue;

        const [tx, ty, tz] = toPos(c - half, half - r);
        const u = c / Math.max(1, N - 1);
        const v = r / Math.max(1, N - 1);
        const jitter = ((r * 73 + c * 137 + faceIdx * 41) % 23) / 260;

        let order = 0;
        if (opts.pattern === 'spiral') {
          order = Math.min(0.92, Math.hypot(u - 0.5, v - 0.5) * 1.15 + jitter * 0.45);
        } else if (opts.pattern === 'rows') {
          // Bottom-up mechanical stacking!
          order = Math.min(0.92, (1 - (ty / cubeSpan + 0.5)) * 0.84 + jitter * 0.4);
        } else {
          // Dramatic helical wrap converging toward front face
          const faceBias = faceIdx === 0 ? 0.14 : faceIdx * 0.025;
          order = Math.min(0.92, u * 0.36 + v * 0.36 + faceBias + jitter * 0.45);
        }

        const idx = r * N + c;
        const seed = (((r * 131 + c * 97 + faceIdx * 577) % 997) / 997);
        slots.push({
          tx,
          ty,
          tz,
          nx,
          ny,
          nz,
          baseQ,
          order,
          seed,
          pips: q.pips[idx],
          polarity: q.polarity[idx],
          pipArea: q.pipAreas[idx],
        });
      }
    }
  };

  // +Z Front (full N×N portrait!)
  pushFace(0, 0, 0, 1, qFront, (cx, ry) => [cx * dieSize, ry * dieSize, half * dieSize]);
  // -Z Back
  pushFace(1, 0, 0, -1, qBack, (cx, ry) => [-cx * dieSize, ry * dieSize, -half * dieSize]);
  // +X Right
  pushFace(2, 1, 0, 0, qRight, (cx, ry) => [half * dieSize, ry * dieSize, -cx * dieSize]);
  // -X Left
  pushFace(3, -1, 0, 0, qLeft, (cx, ry) => [-half * dieSize, ry * dieSize, cx * dieSize]);
  // +Y Top
  pushFace(4, 0, 1, 0, qTop, (cx, ry) => [cx * dieSize, half * dieSize, -ry * dieSize]);
  // -Y Bottom
  pushFace(5, 0, -1, 0, qBottom, (cx, ry) => [cx * dieSize, -half * dieSize, ry * dieSize]);

  return { slots, dim: N, dieSize, cubeSpan };
}

function buildMosaicWallSlots(opts: {
  sourceCanvas: HTMLCanvasElement;
  cols: number;
  ditherMethod: DitherMethod;
  contrast: number;
  theme: DiceTheme;
  pattern: DicePattern;
}): { slots: DiceSlot[]; cols: number; rows: number; dieSize: number; worldW: number; worldH: number } {
  const aspect = opts.sourceCanvas.width / Math.max(1, opts.sourceCanvas.height);
  const clampedAspect = Math.max(0.42, Math.min(2.4, aspect));
  let cols = Math.max(24, Math.min(140, Math.round(opts.cols)));
  let rows = Math.max(16, Math.round(cols / clampedAspect));
  const MAX_DICE = 18000;
  if (cols * rows > MAX_DICE) {
    const scale = Math.sqrt(MAX_DICE / (cols * rows));
    cols = Math.max(20, Math.floor(cols * scale));
    rows = Math.max(16, Math.floor(rows * scale));
  }

  const q = quantizeSurfaceToDice({
    sourceCanvas: opts.sourceCanvas,
    cols,
    rows,
    ditherMethod: opts.ditherMethod,
    contrast: opts.contrast,
    theme: opts.theme,
    centerSquare: false,
  });

  const dieSize = 11.4 / Math.max(cols, rows);
  const worldW = cols * dieSize;
  const worldH = rows * dieSize;
  const qFlat = new THREE.Quaternion();
  const slots: DiceSlot[] = new Array(cols * rows);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const u = c / Math.max(1, cols - 1);
      const v = r / Math.max(1, rows - 1);
      const jitter = ((r * 73 + c * 137) % 19) / 210;
      let order = 0;
      if (opts.pattern === 'spiral') {
        order = Math.min(0.95, Math.hypot(u - 0.5, v - 0.5) * 1.18 + jitter * 0.55);
      } else if (opts.pattern === 'rows') {
        order = Math.min(0.95, v * 0.86 + u * 0.1 + jitter * 0.25);
      } else {
        order = Math.min(0.95, u * 0.48 + v * 0.42 + jitter);
      }
      slots[i] = {
        tx: (c - (cols - 1) * 0.5) * dieSize,
        ty: dieSize * 0.36,
        tz: (r - (rows - 1) * 0.5) * dieSize,
        nx: 0,
        ny: 1,
        nz: 0,
        baseQ: qFlat,
        order,
        seed: ((r * 31 + c * 97) % 29) / 29,
        pips: q.pips[i],
        polarity: q.polarity[i],
        pipArea: q.pipAreas[i],
      };
    }
  }

  return { slots, cols, rows, dieSize, worldW, worldH };
}

function createDiceMosaicRenderer(): LabRendererHandle {
  let renderer: THREE.WebGLRenderer | null = null;
  let pmrem: THREE.PMREMGenerator | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let feltMesh: THREE.Mesh | null = null;
  let coreCubeMesh: THREE.Mesh | null = null;
  let baseShadowMesh: THREE.Mesh | null = null;
  let dieMesh: THREE.InstancedMesh | null = null;
  let dieGeo: THREE.BoxGeometry | null = null;
  let dieMat: THREE.MeshPhysicalMaterial | null = null;

  let activeLayout: DiceLayout = 'giant_cube';
  let activeTheme: DiceTheme = 'dual_bw';
  let slots: DiceSlot[] = [];
  let gridCols = 0;
  let gridRows = 0;
  let cubeSpan = 5.4;
  let worldW = 10;
  let worldH = 10;
  let dieSize = 0.14;
  let firstLandP = 0.258;
  let lastLandP = 0.96;
  let landingBins = new Float32Array(120);
  let maxLandingBin = 1;
  let liveClickIdx = 0;
  let nextClickTime = -1;
  let lastObservedAudioTime = -1;
  let lastRenderedPreview = false;
  let lastRenderedSettled = false;

  const dummy = new THREE.Object3D();
  const spinQ = new THREE.Quaternion();
  const spinEuler = new THREE.Euler();
  const bgScratch = new THREE.Color();
  const feltScratch = new THREE.Color();
  const lerpDark = new THREE.Color('#000000');
  const lerpLight = new THREE.Color('#ffffff');

  const uDarkBody = { value: new THREE.Color('#101319') };
  const uDarkPip = { value: new THREE.Color('#f8f6f1') };
  const uLightBody = { value: new THREE.Color('#f5f1e8') };
  const uLightPip = { value: new THREE.Color('#0b0d12') };

  const ensureScene = (w: number, h: number, theme: DiceTheme, layout: DiceLayout) => {
    const pal = DICE_PALETTES[theme];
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
      renderer.toneMappingExposure = 1.02;
    }
    if (renderer.domElement.width !== w || renderer.domElement.height !== h) {
      renderer.setSize(w, h, false);
    }
    renderer.setPixelRatio(1);

    if (!scene) {
      scene = new THREE.Scene();
      pmrem = new THREE.PMREMGenerator(renderer);
      envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      camera = new THREE.PerspectiveCamera(34, w / Math.max(1, h), 0.1, 220);

      const hemi = new THREE.HemisphereLight('#fffdf9', '#1c2432', 0.72);
      hemi.name = 'diceHemi';
      scene.add(hemi);

      const key = new THREE.DirectionalLight('#fffaf2', 1.25);
      key.name = 'diceKey';
      key.position.set(10, 18, 14);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -11;
      key.shadow.camera.right = 11;
      key.shadow.camera.top = 11;
      key.shadow.camera.bottom = -11;
      key.shadow.bias = -0.0005;
      scene.add(key);

      const rim = new THREE.DirectionalLight('#dbeafe', 0.35);
      rim.position.set(-12, 8, -10);
      scene.add(rim);

      const feltGeo = new THREE.PlaneGeometry(72, 72);
      feltGeo.rotateX(-Math.PI / 2);
      feltMesh = new THREE.Mesh(
        feltGeo,
        new THREE.MeshStandardMaterial({ color: pal.felt, roughness: 0.96, metalness: 0 }),
      );
      feltMesh.receiveShadow = true;
      scene.add(feltMesh);

      const shadowGeo = new THREE.PlaneGeometry(1, 1);
      shadowGeo.rotateX(-Math.PI / 2);
      baseShadowMesh = new THREE.Mesh(
        shadowGeo,
        new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.36, depthWrite: false }),
      );
      scene.add(baseShadowMesh);

      coreCubeMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshStandardMaterial({ color: '#090b10', roughness: 0.65, metalness: 0.18 }),
      );
      scene.add(coreCubeMesh);
    }

    if (camera) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }

    scene.background = new THREE.Color(pal.bg);
    // Avoid overhead PMREM whiteout glare on flat tabletop mosaic_wall while keeping cube glossy!
    scene.environmentIntensity = activeLayout === 'mosaic_wall' ? 0.18 : 0.68;
    const hL = scene.getObjectByName('diceHemi') as THREE.HemisphereLight | undefined;
    const kL = scene.getObjectByName('diceKey') as THREE.DirectionalLight | undefined;
    if (hL) hL.intensity = activeLayout === 'mosaic_wall' ? 0.62 : 0.78;
    if (kL) kL.intensity = activeLayout === 'mosaic_wall' ? 1.05 : 1.32;
    if (renderer) renderer.toneMappingExposure = activeLayout === 'mosaic_wall' ? 0.90 : 0.98;
    if (feltMesh) {
      feltMesh.visible = layout === 'mosaic_wall';
      (feltMesh.material as THREE.MeshStandardMaterial).color.set(pal.felt);
    }
    if (coreCubeMesh) {
      coreCubeMesh.visible = layout === 'giant_cube';
      const coreSize = Math.max(0.1, cubeSpan - dieSize * 1.15);
      coreCubeMesh.scale.set(coreSize, coreSize, coreSize);
      (coreCubeMesh.material as THREE.MeshStandardMaterial).color.set(pal.dual ? '#090b10' : pal.darkBody);
    }
    if (baseShadowMesh) {
      if (layout === 'giant_cube') {
        baseShadowMesh.position.y = -cubeSpan * 0.68;
        baseShadowMesh.scale.set(cubeSpan * 1.18, 1, cubeSpan * 1.18);
      } else {
        baseShadowMesh.position.y = 0.002;
        baseShadowMesh.scale.set(worldW + dieSize * 1.1, 1, worldH + dieSize * 1.1);
      }
    }
  };

  const rebuildDiceMesh = (theme: DiceTheme, layout: DiceLayout) => {
    if (!scene) return;
    if (dieMesh) {
      scene.remove(dieMesh);
      dieMesh.dispose();
      dieMesh = null;
    }
    dieGeo?.dispose();
    dieMat?.dispose();

    const total = slots.length;
    if (total === 0) return;

    const pal = DICE_PALETTES[theme];
    uDarkBody.value.set(pal.darkBody);
    uDarkPip.value.set(pal.darkPip);
    uLightBody.value.set(pal.lightBody);
    uLightPip.value.set(pal.lightPip);

    dieGeo = new THREE.BoxGeometry(1, layout === 'giant_cube' ? 0.96 : 0.72, 1);
    const pipArr = new Float32Array(total);
    const polArr = new Float32Array(total);
    const areaArr = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      pipArr[i] = slots[i].pips;
      polArr[i] = slots[i].polarity;
      areaArr[i] = slots[i].pipArea;
    }
    dieGeo.setAttribute('aPip', new THREE.InstancedBufferAttribute(pipArr, 1));
    dieGeo.setAttribute('aPol', new THREE.InstancedBufferAttribute(polArr, 1));
    dieGeo.setAttribute('aArea', new THREE.InstancedBufferAttribute(areaArr, 1));

    dieMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: layout === 'mosaic_wall' ? Math.max(0.36, pal.roughness) : pal.roughness,
      metalness: pal.metalness,
      clearcoat: layout === 'mosaic_wall' ? 0.18 : pal.clearcoat * 0.85,
      clearcoatRoughness: layout === 'mosaic_wall' ? 0.35 : 0.18,
    });
    // Single shared shader cache key across all themes (colors driven via uniforms!)
    dieMat.customProgramCacheKey = () => 'dice-sdf-v3';
    dieMat.onBeforeCompile = (shader) => {
      shader.uniforms.uDarkBody = uDarkBody;
      shader.uniforms.uDarkPip = uDarkPip;
      shader.uniforms.uLightBody = uLightBody;
      shader.uniforms.uLightPip = uLightPip;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float aPip;
          attribute float aPol;
          attribute float aArea;
          varying float vPip;
          varying float vPol;
          varying float vArea;
          varying vec2 vDieUv;
          varying vec3 vDieNorm;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vPip = aPip;
          vPol = aPol;
          vArea = aArea;
          vDieUv = uv;
          vDieNorm = normal;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uDarkBody;
          uniform vec3 uDarkPip;
          uniform vec3 uLightBody;
          uniform vec3 uLightPip;
          varying float vPip;
          varying float vPol;
          varying float vArea;
          varying vec2 vDieUv;
          varying vec3 vDieNorm;

          float dicePipMask(vec2 p, float face, out float dimpleShade) {
            int n = int(face + 0.5);
            float r = 0.086;
            if (n == 2) r = 0.110;
            else if (n == 3) r = 0.120;
            else if (n == 4) r = 0.130;
            else if (n == 5) r = 0.140;
            else if (n >= 6) r = 0.150;

            float d = 10.0;
            if (n == 1) {
              d = length(p - vec2(0.5, 0.5)) - r;
            } else if (n == 2) {
              d = min(length(p - vec2(0.25, 0.25)), length(p - vec2(0.75, 0.75))) - r;
            } else if (n == 3) {
              d = min(
                min(length(p - vec2(0.25, 0.25)), length(p - vec2(0.5, 0.5))),
                length(p - vec2(0.75, 0.75))
              ) - r;
            } else if (n == 4) {
              vec2 q = abs(p - 0.5) - vec2(0.25, 0.25);
              d = length(q) - r;
            } else if (n == 5) {
              vec2 q = abs(p - 0.5) - vec2(0.25, 0.25);
              d = min(length(q), length(p - vec2(0.5, 0.5))) - r;
            } else {
              float dx = abs(p.x - 0.5) - 0.255;
              float dyTop = abs(p.y - 0.5) - 0.318;
              float dyMid = p.y - 0.5;
              d = min(length(vec2(dx, dyTop)), length(vec2(dx, dyMid))) - r;
            }

            float px = max(fwidth(p.x), fwidth(p.y));
            float aa = max(px * 0.95, 0.005);
            float sharp = 1.0 - smoothstep(-aa, aa, d);
            float subFade = smoothstep(0.05, 0.115, px);
            dimpleShade = clamp(0.92 + (d / max(r, 0.01)) * 0.08, 0.88, 1.0);
            return mix(sharp, vArea, subFade);
          }`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 bodyCol = mix(uDarkBody, uLightBody, step(0.5, vPol));
          vec3 pipCol = mix(uDarkPip, uLightPip, step(0.5, vPol));
          float topMask = step(0.5, vDieNorm.y);
          float dimple = 1.0;
          float pMask = topMask > 0.5 ? dicePipMask(vDieUv, vPip, dimple) : 0.0;

          vec2 edgeDist = min(vDieUv, 1.0 - vDieUv);
          float bevel = smoothstep(0.0, 0.06, min(edgeDist.x, edgeDist.y));
          float pxEdge = max(fwidth(vDieUv.x), fwidth(vDieUv.y));
          float bevelFade = 1.0 - smoothstep(0.06, 0.135, pxEdge);
          float edgeMul = mix(1.0, 0.88 + 0.12 * bevel, bevelFade);

          vec3 topCol = mix(bodyCol * edgeMul, pipCol * dimple, pMask);
          vec3 sideCol = bodyCol * (0.74 + 0.16 * clamp(vDieUv.y, 0.0, 1.0));
          diffuseColor.rgb = mix(sideCol, topCol, topMask);`,
        );
    };

    dieMesh = new THREE.InstancedMesh(dieGeo, dieMat, total);
    dieMesh.castShadow = layout === 'giant_cube' ? total <= 6500 : total <= 4800;
    dieMesh.receiveShadow = true;
    scene.add(dieMesh);
    lastRenderedPreview = false;
    lastRenderedSettled = false;
  };

  return {
    getBaseDurationSec: (params, holdSec) => Math.max(10, Math.min(90, Number(params.activeDuration ?? 24))) + holdSec,
    getSummaryMeta: () => {
      if (slots.length === 0) return 'Listo';
      return activeLayout === 'giant_cube'
        ? `Cubo ${gridCols}³ (${slots.length.toLocaleString('en-US')} dados)`
        : `${gridCols}×${gridRows} (${slots.length.toLocaleString('en-US')} dados)`;
    },
    getPhaseLabel: (prog, isReveal) =>
      isReveal
        ? activeLayout === 'giant_cube'
          ? `Cubo completo · ${slots.length.toLocaleString('en-US')} dados`
          : `${slots.length.toLocaleString('en-US')} dados · 100%`
        : activeLayout === 'giant_cube'
          ? `Armando cubo ${Math.round(prog * 100)}%`
          : `Alineando dados ${Math.round(prog * 100)}%`,
    prepare: (ctx, params) => {
      const layout = (params.layout as DiceLayout) || 'giant_cube';
      const theme = (params.theme as DiceTheme) || 'dual_bw';
      const pattern = (params.pattern as DicePattern) || 'wave';
      const ditherMethod = (params.ditherMethod as DitherMethod) || 'error_diffusion';
      const contrast = Number(params.contrast ?? 1.15);
      activeLayout = layout;
      activeTheme = theme;

      if (layout === 'giant_cube') {
        const res = buildGiantCubeSlots({
          sourceCanvas: ctx.processed.preparedCanvas,
          dim: Number(params.cubeDim ?? 42),
          ditherMethod,
          contrast,
          theme,
          pattern,
        });
        slots = res.slots;
        gridCols = res.dim;
        gridRows = res.dim;
        dieSize = res.dieSize;
        cubeSpan = res.cubeSpan;
      } else {
        const res = buildMosaicWallSlots({
          sourceCanvas: ctx.processed.preparedCanvas,
          cols: Number(params.cols ?? 96),
          ditherMethod,
          contrast,
          theme,
          pattern,
        });
        slots = res.slots;
        gridCols = res.cols;
        gridRows = res.rows;
        dieSize = res.dieSize;
        worldW = res.worldW;
        worldH = res.worldH;
      }

      let minOrder = 1;
      let maxOrder = 0;
      landingBins = new Float32Array(120);
      maxLandingBin = 1;
      for (let i = 0; i < slots.length; i++) {
        const o = slots[i].order;
        if (o < minOrder) minOrder = o;
        if (o > maxOrder) maxOrder = o;
        const landP = Math.max(0, Math.min(0.999, (o + 0.34 * 0.78) / 1.32));
        const bi = Math.min(119, Math.floor(landP * 120));
        landingBins[bi] += 1;
      }
      for (let b = 0; b < landingBins.length; b++) {
        if (landingBins[b] > maxLandingBin) maxLandingBin = landingBins[b];
      }
      firstLandP = slots.length > 0 ? Math.max(0.1, Math.min(0.6, (minOrder + 0.34 * 0.78) / 1.32)) : 0.258;
      lastLandP = slots.length > 0 ? Math.max(firstLandP + 0.1, Math.min(0.99, (maxOrder + 0.34) / 1.32)) : 0.96;

      ensureScene(ctx.width, ctx.height, theme, layout);
      rebuildDiceMesh(theme, layout);
      liveClickIdx = 0;
      nextClickTime = -1;
      lastObservedAudioTime = -1;
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, params, isPreview }) => {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      if (!ctx || slots.length === 0) {
        return { eyebrowText: 'DICEMOSAIC 3D', headlineText: 'READY' };
      }

      if (!renderer || !scene || !camera) {
        ensureScene(w, h, activeTheme, activeLayout);
        rebuildDiceMesh(activeTheme, activeLayout);
      } else {
        if (renderer.domElement.width !== w || renderer.domElement.height !== h) {
          renderer.setSize(w, h, false);
        }
        const nextAspect = w / Math.max(1, h);
        if (Math.abs(camera.aspect - nextAspect) > 1e-4) {
          camera.aspect = nextAspect;
          camera.updateProjectionMatrix();
        }
      }

      if (scene) {
        const pal = DICE_PALETTES[activeTheme];
        const hasCustomBg = Boolean(config.sceneBgColor && config.sceneBgColor !== 'auto');
        const bgTarget = hasCustomBg ? config.sceneBgColor : pal.bg;
        if (scene.background instanceof THREE.Color) {
          scene.background.set(bgTarget);
        } else {
          bgScratch.set(bgTarget);
          scene.background = bgScratch;
        }
        // Always sync lighting/exposure/envIntensity regardless of custom vs auto scene background
        scene.environmentIntensity = activeLayout === 'mosaic_wall' ? 0.18 : 0.68;
        const hL = scene.getObjectByName('diceHemi') as THREE.HemisphereLight | undefined;
        const kL = scene.getObjectByName('diceKey') as THREE.DirectionalLight | undefined;
        if (hL) hL.intensity = activeLayout === 'mosaic_wall' ? 0.62 : 0.78;
        if (kL) kL.intensity = activeLayout === 'mosaic_wall' ? 1.05 : 1.32;
        if (renderer) renderer.toneMappingExposure = activeLayout === 'mosaic_wall' ? 0.90 : 0.98;
        if (feltMesh) {
          if (hasCustomBg) {
            feltScratch.set(config.sceneBgColor);
            const lum = feltScratch.r * 0.299 + feltScratch.g * 0.587 + feltScratch.b * 0.114;
            feltScratch.lerp(lum > 0.5 ? lerpDark : lerpLight, 0.1);
            (feltMesh.material as THREE.MeshStandardMaterial).color.copy(feltScratch);
          } else {
            (feltMesh.material as THREE.MeshStandardMaterial).color.set(pal.felt);
          }
        }
      }

      const activeDur = Math.max(0.2, durationSec - holdSec);
      const rawP = isPreview ? 1 : Math.max(0, Math.min(1, timeSec / activeDur));
      const total = slots.length;
      const allSettledNow = isPreview || rawP >= 0.995;
      let settledCount = allSettledNow ? total : 0;

      // Skip redundant CPU matrix uploads when preview or already 100% assembled!
      if (dieMesh && !((isPreview && lastRenderedPreview) || (allSettledNow && lastRenderedSettled))) {
        const gapScale = activeLayout === 'giant_cube' ? 0.992 : 0.996;
        const s = dieSize * gapScale;
        settledCount = 0;

        for (let i = 0; i < total; i++) {
          const sl = slots[i];
          const localT = allSettledNow ? 1 : Math.max(0, Math.min(1, (rawP * 1.32 - sl.order) / 0.34));
          if (localT >= 0.99) settledCount++;

          // Smooth scale-in (no abrupt snap!) + gravity-accelerated drop + 1.0->1.03->1.0 settle + damped acrylic micro-bounce
          const scaleT = Math.min(1, localT / 0.22);
          const impactT = 0.78;
          let dropFrac = 0;
          let spinInv = 0;
          let popOver = 0;
          if (localT < impactT) {
            const u = localT / impactT;
            dropFrac = Math.max(0, 1 - u * u);
            spinInv = 1 - u;
          } else if (localT < 1) {
            const bu = (localT - impactT) / (1 - impactT);
            dropFrac = Math.abs(Math.sin(bu * Math.PI * 2)) * Math.pow(1 - bu, 2) * 0.095;
            spinInv = Math.sin(bu * Math.PI * 2) * Math.pow(1 - bu, 2) * 0.025;
            popOver = Math.sin(bu * Math.PI) * (1 - bu) * 0.05;
          }
          const pop = localT <= 0 ? 0 : scaleT * scaleT * (3 - 2 * scaleT) + popOver;

          if (activeLayout === 'giant_cube') {
            const travel = dropFrac * (2.0 + sl.seed * 2.8);
            const swirl = spinInv * 1.65 * (sl.seed > 0.5 ? 1 : -1);
            const cosS = Math.cos(swirl);
            const sinS = Math.sin(swirl);
            const px = sl.tx + sl.nx * travel;
            const py = sl.ty + sl.ny * travel + dropFrac * (sl.seed - 0.5) * 2.2;
            const pz = sl.tz + sl.nz * travel;
            dummy.position.set(px * cosS - pz * sinS, py, px * sinS + pz * cosS);

            spinEuler.set(
              spinInv * Math.PI * 2 * (0.8 + sl.seed),
              spinInv * Math.PI * 2 * (sl.seed - 0.5),
              spinInv * Math.PI * 1.5,
            );
            spinQ.setFromEuler(spinEuler);
            dummy.quaternion.copy(sl.baseQ).multiply(spinQ);
            dummy.scale.set(s * pop, s * pop, s * pop);
          } else {
            const dropY = dropFrac * (2.6 + sl.seed * 2.4);
            const spin = spinInv * Math.PI * 2 * (1 + Math.floor(sl.seed * 2));
            dummy.position.set(sl.tx, s * 0.36 + dropY, sl.tz);
            dummy.rotation.set(spin * 0.5, spinInv * (sl.seed - 0.5) * 1.4, spin);
            dummy.scale.set(s * pop, s * pop, s * pop);
          }
          dummy.updateMatrix();
          dieMesh.setMatrixAt(i, dummy.matrix);
        }
        dieMesh.instanceMatrix.needsUpdate = true;
        lastRenderedPreview = isPreview;
        lastRenderedSettled = allSettledNow;
      }

      if (coreCubeMesh && activeLayout === 'giant_cube') {
        const coreScale = isPreview ? 1 : Math.min(1, Math.pow(rawP / 0.72, 0.85));
        coreCubeMesh.visible = coreScale > 0.08;
        const baseCore = Math.max(0.1, cubeSpan - dieSize * 1.15);
        coreCubeMesh.scale.setScalar(baseCore * (0.55 + 0.45 * coreScale));
      }

      if (baseShadowMesh) {
        const settledFrac = total > 0 ? settledCount / total : 0;
        const shMat = baseShadowMesh.material as THREE.MeshBasicMaterial;
        shMat.opacity = activeLayout === 'giant_cube' ? 0.14 + settledFrac * 0.24 : Math.pow(settledFrac, 2) * 0.36;
        baseShadowMesh.visible = shMat.opacity > 0.01;
      }

      const camZoom = Number(params.camZoom ?? 1.0);
      const isPortrait = h > w * 1.1;
      const aspect = w / Math.max(1, h);
      const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(34 * 0.5));

      if (activeLayout === 'giant_cube') {
        const diagRadius = cubeSpan * 0.5 * 1.732;
        const safeW = isPortrait ? 0.78 : 0.70;
        const safeH = isPortrait ? 0.50 : 0.60;
        const dW = diagRadius / (tanHalfFov * aspect * safeW);
        const dH = diagRadius / (tanHalfFov * safeH);
        const baseDist = Math.max(dW, dH) / Math.max(0.75, Math.min(1.4, camZoom));

        let yaw = 0.09;
        let elev = 0.075;
        let dist = baseDist * 0.92;
        if (isPreview) {
          yaw = 0.42;
          elev = 0.28;
          dist = baseDist * 1.04;
        } else {
          // Single C¹-continuous orbit -> subtle 3D reveal angle (no whip at 0.86, never flattens dead!)
          const u = Math.min(1, rawP / 0.92);
          const orbitYaw = Math.sin(u * Math.PI * 1.65 + 0.52) * 0.82;
          const orbitElev = 0.34 + Math.cos(u * Math.PI * 1.2) * 0.16;
          const orbitDist = baseDist * (1.28 - u * 0.28);

          const sT = Math.max(0, Math.min(1, (rawP - 0.72) / 0.27));
          const settle = sT * sT * sT * (sT * (sT * 6 - 15) + 10);
          yaw = THREE.MathUtils.lerp(orbitYaw, 0.09, settle);
          elev = THREE.MathUtils.lerp(orbitElev, 0.075, settle);
          dist = THREE.MathUtils.lerp(orbitDist, baseDist * 0.92, settle);
        }

        camera!.position.set(
          Math.sin(yaw) * Math.cos(elev) * dist,
          Math.sin(elev) * dist,
          Math.cos(yaw) * Math.cos(elev) * dist,
        );
        camera!.lookAt(0, 0, 0);
      } else {
        const safeW = isPortrait ? 0.88 : 0.84;
        const safeH = isPortrait ? 0.47 : 0.54;
        const dW = (worldW * 0.5) / (tanHalfFov * aspect * safeW);
        const dH = (worldH * 0.5) / (tanHalfFov * safeH);
        const baseDist = Math.max(dW, dH);

        const orbitP = isPreview ? 1 : Math.min(1, rawP / 0.92);
        const easedCam = orbitP < 0.5 ? 2 * orbitP * orbitP : 1 - Math.pow(-2 * orbitP + 2, 2) / 2;
        const dist = (baseDist * (1.0 + (1 - easedCam) * 0.08)) / Math.max(0.75, Math.min(1.5, camZoom));
        const yaw = THREE.MathUtils.lerp(0.46, 0.04, easedCam);
        // Gentle tilt relief (~76°) so pips and beveled die rims retain tactile 3D presence on the felt table
        const pitch = 0.72 + easedCam * 0.62;
        const lookZ = isPortrait ? worldH * 0.08 : 0.0;

        camera!.position.set(
          Math.sin(yaw) * Math.cos(pitch) * dist,
          Math.sin(pitch) * dist,
          Math.cos(yaw) * Math.cos(pitch) * dist + lookZ,
        );
        camera!.lookAt(0, 0, lookZ);
      }

      renderer!.render(scene!, camera!);
      ctx.drawImage(renderer!.domElement, 0, 0, w, h);

      const isReveal = rawP >= 0.999;
      return {
        eyebrowText: `${settledCount.toLocaleString('en-US')} / ${total.toLocaleString('en-US')} DICE`,
        headlineText: isReveal
          ? activeLayout === 'giant_cube'
            ? 'CUBE COMPLETE'
            : 'MOSAIC COMPLETE'
          : `${Math.round(rawP * 100)}% BUILT`,
        highlightHeadline: isReveal,
        milestonePop: isReveal ? Math.max(0, 1 - (timeSec - activeDur) * 2.8) : 0,
      };
    },
    onLiveAudioTick: ({ prevTime, curTime, durationSec, holdSec, soundVol }) => {
      if (soundVol <= 1 || slots.length === 0) return;
      const activeDur = Math.max(0.2, durationSec - holdSec);
      if (curTime < prevTime || (lastObservedAudioTime >= 0 && curTime < lastObservedAudioTime - 0.05)) {
        liveClickIdx = 0;
        nextClickTime = -1;
      }
      lastObservedAudioTime = curTime;
      const startSec = Math.max(0.03, firstLandP * activeDur);
      const endSec = Math.min(activeDur - 0.05, Math.max(startSec + 0.1, lastLandP * activeDur));
      if (curTime < startSec || curTime >= endSec) return;
      const ctx = getLiveAudioContext();
      if (!ctx) return;
      if (nextClickTime < 0 || curTime >= nextClickTime) {
        const hit = getDiceLandingAudio(landingBins, maxLandingBin, curTime / activeDur, soundVol / 100);
        if (hit) {
          const noiseBuf = getDiceNoiseBuffer(ctx);
          const jit = 0.80 + (((liveClickIdx * 43 + 7) % 23) / 23) * 0.44;
          scheduleDiceClick(ctx, noiseBuf, ctx.currentTime, hit.gain, jit);
          nextClickTime = curTime + (1 / hit.rate) * (0.78 + (((liveClickIdx * 19) % 9) / 9) * 0.44);
          liveClickIdx++;
        } else {
          nextClickTime = curTime + activeDur / Math.max(1, landingBins.length);
        }
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 329.63),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol }) =>
      renderOfflineDiceAudio({
        durationSec,
        holdSec,
        soundVol,
        firstLandP,
        lastLandP,
        landingBins,
        maxLandingBin,
      }),
    dispose: () => {
      if (scene && renderer) {
        disposeSceneAndRenderer({ scene, renderer });
      }
      envRT?.dispose();
      pmrem?.dispose();
      renderer = null;
      pmrem = null;
      envRT = null;
      scene = null;
      camera = null;
      feltMesh = null;
      coreCubeMesh = null;
      baseShadowMesh = null;
      dieMesh = null;
      dieGeo = null;
      dieMat = null;
      activeLayout = 'giant_cube';
      activeTheme = 'dual_bw';
      slots = [];
      gridCols = 0;
      gridRows = 0;
      cubeSpan = 5.4;
      worldW = 10;
      worldH = 10;
      dieSize = 0.14;
      firstLandP = 0.258;
      lastLandP = 0.96;
      landingBins = new Float32Array(120);
      maxLandingBin = 1;
      liveClickIdx = 0;
      nextClickTime = -1;
      lastObservedAudioTime = -1;
      lastRenderedPreview = false;
      lastRenderedSettled = false;
    },
  };
}

export const DICE_MOSAIC_LAB: LabDefinition = {
  id: 'dicemosaic',
  studyId: 'dicemosaic',
  displayName: 'DiceMosaic 3D',
  shortName: 'DiceMosaic',
  badge: 'Cubo de Dados 3D',
  accent: '#14b8a6',
  emptyTitle: 'Espacio de trabajo DiceMosaic 3D',
  emptyDescription:
    'Un solo cubo gigante ensamblado con miles de dados reales 1–6 (o modo mosaico plano en mesa) usando 11 algoritmos de tramado, shader SDF sin sangrado y audio acrílico realista.',
  generateLabel: 'Armar dados 3D',
  compareRightTitle: 'DICE CUBE',
  exportPrefix: 'dicemosaic',
  subjectNoun: 'cubo de dados 3D',
  defaultTopText: 'CAN YOU GUESS\nTHE IMAGE?',
  defaultWatermark: '@dicemosaic.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#0a0f14',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: 'auto',
  defaultHoldSec: 3.5,
  defaultSoundVol: 72,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 720,
  rebuildKeys: ['layout', 'theme', 'cubeDim', 'cols', 'ditherMethod', 'contrast', 'pattern'],
  defaultParams: {
    layout: 'giant_cube',
    theme: 'dual_bw',
    cubeDim: 42,
    cols: 96,
    pattern: 'wave',
    ditherMethod: 'error_diffusion',
    contrast: 1.15,
    activeDuration: 24,
    camZoom: 1.0,
  },
  controls: [
    {
      kind: 'select',
      key: 'layout',
      label: 'Estructura 3D',
      options: [
        { value: 'giant_cube', label: 'Cubo gigante de dados 3D' },
        { value: 'mosaic_wall', label: 'Mosaico plano en mesa' },
      ],
    },
    {
      kind: 'select',
      key: 'theme',
      label: 'Material de dados',
      options: [
        { value: 'dual_bw', label: 'Bicolor Blanco + Negro (12 tonos)' },
        { value: 'obsidian_white', label: 'Obsidiana negro (pips blancos)' },
        { value: 'ivory_black', label: 'Marfil clásico (pips negros)' },
        { value: 'casino_red', label: 'Casino rubí' },
        { value: 'brass_gold', label: 'Latón dorado' },
      ],
    },
    {
      kind: 'select',
      key: 'ditherMethod',
      label: 'Algoritmo Dither (11 métodos)',
      options: DITHER_METHOD_OPTIONS,
    },
    {
      kind: 'slider',
      key: 'cubeDim',
      label: 'Dados por arista (cubo N³)',
      min: 18,
      max: 52,
      step: 2,
      visibleWhen: (p) => String(p.layout ?? 'giant_cube') === 'giant_cube',
    },
    {
      kind: 'slider',
      key: 'cols',
      label: 'Columnas de dados',
      min: 24,
      max: 140,
      step: 2,
      visibleWhen: (p) => String(p.layout ?? 'giant_cube') === 'mosaic_wall',
    },
    {
      kind: 'select',
      key: 'pattern',
      label: 'Patrón de armado',
      options: [
        { value: 'wave', label: 'Envolvente helicoidal' },
        { value: 'spiral', label: 'Espiral central' },
        { value: 'rows', label: 'Capa por capa (base → cima)' },
      ],
    },
    {
      kind: 'slider',
      key: 'activeDuration',
      label: 'Duración animación',
      min: 10,
      max: 90,
      step: 1,
      unit: 's',
    },
    {
      kind: 'slider',
      key: 'contrast',
      label: 'Contraste',
      min: 0.75,
      max: 1.8,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'camZoom',
      label: 'Zoom de cámara',
      min: 0.8,
      max: 1.4,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
  ],
  createRenderer: createDiceMosaicRenderer,
};
