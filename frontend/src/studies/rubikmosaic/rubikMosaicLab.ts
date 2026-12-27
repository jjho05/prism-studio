import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getLiveAudioContext, playRevealChord } from '../../shared/lab/audioUtils';
import { DITHER_METHOD_OPTIONS, quantizeRgbPalette, type DitherMethod } from '../../shared/lab/dither';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';
import { disposeSceneAndRenderer } from '../../shared/threeDispose';
import { wasmRubikKmeans } from '../../shared/wasm/prismCore';

type RubikPaletteId =
  | 'full_color'
  | 'adaptive_6'
  | 'wca_classic'
  | 'wca_no_green'
  | 'high_contrast'
  | 'pastel_pop';

const FIXED_PALETTES: Record<Exclude<RubikPaletteId, 'adaptive_6' | 'full_color'>, string[]> = {
  wca_classic: ['#f8fafc', '#ffd500', '#ff5800', '#c41e3a', '#009b48', '#0046ad'],
  wca_no_green: ['#f8fafc', '#ffd500', '#ff5800', '#c41e3a', '#0046ad'],
  high_contrast: ['#f8fafc', '#ffd500', '#ff5800', '#b71234', '#0046ad', '#14161c'],
  pastel_pop: ['#fff8f0', '#fde047', '#fb923c', '#f43f5e', '#10b981', '#38bdf8'],
};

// Canonical face index order:
// 0: +Z (front / image), 1: -Z (back blue), 2: +X (right orange),
// 3: -X (left red), 4: +Y (top white), 5: -Y (bottom yellow)
const SIDE_FACE_RGB: Readonly<Record<1 | 2 | 3 | 4 | 5, [number, number, number]>> = {
  1: [0, 118, 214],  // -Z blue
  2: [255, 88, 0],   // +X orange
  3: [196, 30, 58],  // -X red
  4: [248, 250, 252], // +Y white
  5: [255, 213, 0],  // -Y yellow
};

const AXIS_VECS: ReadonlyArray<THREE.Vector3> = [
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, 0, 1),
];

interface SliceMove {
  axis: 0 | 1 | 2;
  layerStart: number;
  layerEnd: number;
  dir: 1 | -1;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function packRgba32(r: number, g: number, b: number): number {
  return ((255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
}

function extractAdaptivePalette(rgb: Float32Array, pixelCount: number, k = 6): Array<[number, number, number]> {
  const wasmPal = wasmRubikKmeans(rgb, pixelCount, k);
  if (wasmPal) return wasmPal;
  const stride = Math.max(1, Math.floor(pixelCount / 900));
  const samples: Array<[number, number, number]> = [];
  for (let i = 0; i < pixelCount; i += stride) {
    const o = i * 3;
    samples.push([rgb[o], rgb[o + 1], rgb[o + 2]]);
  }
  if (samples.length < k) return FIXED_PALETTES.wca_classic.map(hexToRgb);

  let darkIdx = 0;
  let minLum = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const l = 0.299 * samples[i][0] + 0.587 * samples[i][1] + 0.114 * samples[i][2];
    if (l < minLum) {
      minLum = l;
      darkIdx = i;
    }
  }
  const centroids: Array<[number, number, number]> = [[...samples[darkIdx]]];
  while (centroids.length < k) {
    let bestIdx = 0;
    let bestScore = -1;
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
      if (nearest > bestScore) {
        bestScore = nearest;
        bestIdx = i;
      }
    }
    centroids.push([...samples[bestIdx]]);
  }
  for (let iter = 0; iter < 12; iter++) {
    const sumR = new Float64Array(k);
    const sumG = new Float64Array(k);
    const sumB = new Float64Array(k);
    const cnt = new Int32Array(k);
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

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function generateBigCubeScramble(dim: number, moveCount: number): SliceMove[] {
  const rng = makeRng(dim * 131 + moveCount * 977 + 2026);
  const moves: SliceMove[] = [];
  let prevAxis = -1;
  for (let i = 0; i < moveCount; i++) {
    let axis = Math.floor(rng() * 3) as 0 | 1 | 2;
    if (axis === prevAxis) {
      axis = ((axis + 1 + Math.floor(rng() * 2)) % 3) as 0 | 1 | 2;
    }
    const dir: 1 | -1 = rng() < 0.5 ? 1 : -1;
    // Mix wide dramatic slabs + fine single/thin slices across the whole N×N×N depth
    let fromLow = rng() < 0.5;
    const isWide = rng() < 0.62;
    const maxSlab = Math.max(2, Math.floor(dim * 0.42));
    const thickness = isWide ? 2 + Math.floor(rng() * (maxSlab - 1)) : Math.max(1, Math.floor(dim > 96 ? 1 + rng() * 3 : 1));
    const offset = rng() < 0.72 ? 0 : Math.floor(rng() * Math.max(1, Math.floor(dim * 0.30)));
    // Keep the portrait upright during the final climax (last 4 solve moves = first 4 scramble moves)
    // and avoid outer-front Z turns during i < 12 so the final climax shows lively visible side/edge turns!
    if (i < 12 && axis === 2 && !fromLow && offset === 0) {
      axis = (rng() < 0.5 ? 0 : 1) as 0 | 1 | 2;
      if (axis === prevAxis) axis = axis === 0 ? 1 : 0;
    }
    const layerStart = fromLow
      ? Math.min(dim - thickness, offset)
      : Math.max(0, dim - thickness - offset);
    const layerEnd = Math.min(dim - 1, layerStart + thickness - 1);
    prevAxis = axis;
    moves.push({ axis, layerStart, layerEnd, dir });
  }
  return moves;
}

function sampleFrontFaceColors(opts: {
  sourceCanvas: HTMLCanvasElement;
  dim: number;
  paletteId: RubikPaletteId;
  ditherMethod: DitherMethod;
  ditherGrain: number;
  saturation: number;
}): Uint8Array {
  const N = opts.dim;
  const total = N * N;
  const tmp = document.createElement('canvas');
  tmp.width = N;
  tmp.height = N;
  const tCtx = tmp.getContext('2d', { willReadFrequently: true })!;
  tCtx.drawImage(opts.sourceCanvas, 0, 0, N, N);
  const img = tCtx.getImageData(0, 0, N, N).data;
  tmp.width = 0;
  tmp.height = 0;

  const sat = Math.max(0.6, Math.min(1.8, opts.saturation));
  const rgb = new Float32Array(total * 3);
  for (let i = 0; i < total; i++) {
    const o = i * 4;
    const r = img[o];
    const g = img[o + 1];
    const b = img[o + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    rgb[i * 3] = Math.max(0, Math.min(255, lum + (r - lum) * sat));
    rgb[i * 3 + 1] = Math.max(0, Math.min(255, lum + (g - lum) * sat));
    rgb[i * 3 + 2] = Math.max(0, Math.min(255, lum + (b - lum) * sat));
  }

  const out = new Uint8Array(total * 3);
  if (opts.paletteId === 'full_color') {
    for (let i = 0; i < total * 3; i++) {
      out[i] = Math.round(rgb[i]);
    }
    return out;
  }

  const palRgb =
    opts.paletteId === 'adaptive_6'
      ? extractAdaptivePalette(rgb, total, 6)
      : FIXED_PALETTES[opts.paletteId].map(hexToRgb);

  const idx = quantizeRgbPalette({
    rgb,
    width: N,
    height: N,
    palette: palRgb,
    method: opts.ditherMethod,
    grainStrength: opts.ditherGrain,
  });
  for (let i = 0; i < total; i++) {
    const c = palRgb[idx[i]];
    out[i * 3] = c[0];
    out[i * 3 + 1] = c[1];
    out[i * 3 + 2] = c[2];
  }
  return out;
}

let cachedRubikNoise: AudioBuffer | null = null;
let cachedRubikNoiseSr = 0;

function getRubikNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (cachedRubikNoise && cachedRubikNoiseSr === ctx.sampleRate && ctx instanceof AudioContext) {
    return cachedRubikNoise;
  }
  const len = Math.floor(ctx.sampleRate * 0.16);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
  if (ctx instanceof AudioContext) {
    cachedRubikNoise = buf;
    cachedRubikNoiseSr = ctx.sampleRate;
  }
  return buf;
}

/**
 * Crisp ABS speedcube magnetic-detent turn click shared identically by live playback & offline export.
 */
function scheduleRubikTurnClick(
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
  bp.frequency.setValueAtTime(2200 * pitchJitter, when);
  bp.Q.setValueAtTime(3.6, when);
  const nEnv = ctx.createGain();
  nEnv.gain.setValueAtTime(0.0001, when);
  nEnv.gain.linearRampToValueAtTime(gain * 0.82, when + 0.0012);
  nEnv.gain.exponentialRampToValueAtTime(0.0001, when + 0.014);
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
  const off = Math.abs(Math.sin(pitchJitter * 67.1)) * Math.max(0.02, noiseBuf.duration - 0.025);
  src.start(when, off, 0.018);

  const osc = ctx.createOscillator();
  const oEnv = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(480 * pitchJitter, when);
  osc.frequency.exponentialRampToValueAtTime(195 * pitchJitter, when + 0.026);
  oEnv.gain.setValueAtTime(0.0001, when);
  oEnv.gain.linearRampToValueAtTime(gain * 0.65, when + 0.0018);
  oEnv.gain.exponentialRampToValueAtTime(0.0001, when + 0.03);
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
  osc.stop(when + 0.036);
}

async function renderOfflineRubikAudio(opts: {
  durationSec: number;
  holdSec: number;
  soundVol: number;
  moveCount: number;
}): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const sr = 48000;
  const total = Math.max(1, opts.durationSec);
  const vol = Math.max(0, Math.min(1, opts.soundVol / 100));
  if (vol <= 0.005) return null;

  const ctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr);
  const noiseBuf = getRubikNoiseBuffer(ctx);
  const activeDur = Math.max(0.5, total - Math.max(0.3, opts.holdSec));
  const rawRate = opts.moveCount / activeDur;
  const gain = Math.min(0.085, vol * 0.068);

  if (rawRate <= 16 && opts.moveCount > 0) {
    for (let i = 0; i < opts.moveCount; i++) {
      // Snap click right around localT ≈ 0.72 where the slice seats into magnetic detent
      const t = ((i + 0.72) / opts.moveCount) * activeDur;
      if (t >= activeDur - 0.03) break;
      const jit = 0.86 + (((i * 37 + 5) % 19) / 19) * 0.30;
      scheduleRubikTurnClick(ctx, noiseBuf, t, gain, jit);
    }
  } else {
    let idx = 0;
    for (let t = 0.02; t < activeDur - 0.04; ) {
      const jit = 0.84 + (((idx * 37 + 5) % 19) / 19) * 0.34;
      scheduleRubikTurnClick(ctx, noiseBuf, t, gain, jit);
      t += (1 / 16) * (0.78 + (((idx * 29) % 13) / 13) * 0.44);
      idx++;
    }
  }

  const chordStart = Math.max(0.1, activeDur);
  [349.23, 349.23 * 1.25, 349.23 * 1.5, 349.23 * 2].forEach((f, ci) => {
    const start = chordStart + ci * 0.055;
    if (start >= total - 0.1) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(vol * 0.05, start + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, Math.min(total, start + 0.85));
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(start);
    osc.stop(Math.min(total, start + 0.9));
  });

  return ctx.startRendering();
}

// Fast finger-flick launch with subtle ~3.3% magnetic detent overshoot and crisp snap-lock
function easeSpeedcubeDetent(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const c1 = 0.95;
  const u = c - 1;
  return 1 + (c1 + 1) * u * u * u + c1 * u * u;
}

/**
 * Exact bijection matching Three.js right-handed rotation around `axis` by `dir * PI/2`.
 * Face index order: 0:+Z, 1:-Z, 2:+X, 3:-X, 4:+Y, 5:-Y.
 * Runs directly on Uint32Array RGBA buffers: ~0.15ms per move even at N = 256!
 */
export function rotateFaces90InPlace(
  faces32: Uint32Array[],
  scratch32: Uint32Array[],
  dim: number,
  m: SliceMove,
  dirOverride?: 1 | -1,
): number {
  const N = dim;
  const maxIdx = N - 1;
  const invDir: 1 | -1 = ((dirOverride ?? m.dir) === 1 ? -1 : 1) as 1 | -1;
  const ls = m.layerStart;
  const le = m.layerEnd;

  const sampleFromInvRot = (
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
  ): number => {
    // Rotate position & normal by invDir * 90° around m.axis
    let ox = x;
    let oy = y;
    let oz = z;
    let onx = nx;
    let ony = ny;
    let onz = nz;
    if (m.axis === 0) {
      oy = -invDir * z;
      oz = invDir * y;
      ony = -invDir * nz;
      onz = invDir * ny;
    } else if (m.axis === 1) {
      ox = invDir * z;
      oz = -invDir * x;
      onx = invDir * nz;
      onz = -invDir * nx;
    } else {
      ox = -invDir * y;
      oy = invDir * x;
      onx = -invDir * ny;
      ony = invDir * nx;
    }
    let sf = 0;
    let su = 0;
    let sv = 0;
    if (onz === 1) {
      sf = 0; su = (ox + maxIdx) >> 1; sv = (maxIdx - oy) >> 1;
    } else if (onz === -1) {
      sf = 1; su = (maxIdx - ox) >> 1; sv = (maxIdx - oy) >> 1;
    } else if (onx === 1) {
      sf = 2; su = (maxIdx - oz) >> 1; sv = (maxIdx - oy) >> 1;
    } else if (onx === -1) {
      sf = 3; su = (oz + maxIdx) >> 1; sv = (maxIdx - oy) >> 1;
    } else if (ony === 1) {
      sf = 4; su = (ox + maxIdx) >> 1; sv = (oz + maxIdx) >> 1;
    } else {
      sf = 5; su = (ox + maxIdx) >> 1; sv = (maxIdx - oz) >> 1;
    }
    return faces32[sf][sv * N + su];
  };

  // Write rotated strips/caps strictly for the 4 band faces + any affected cap face(s)
  const capLow = ls === 0;
  const capHigh = le === maxIdx;

  // Map face -> exact (u0..u1, v0..v1) range whose lattice coordinate along m.axis is in [ls..le]
  const writeFaceRegion = (f: number, u0: number, u1: number, v0: number, v1: number) => {
    const dst = scratch32[f];
    for (let v = v0; v <= v1; v++) {
      const rowOff = v * N;
      for (let u = u0; u <= u1; u++) {
        let hx = 0;
        let hy = 0;
        let hz = 0;
        let nx = 0;
        let ny = 0;
        let nz = 0;
        if (f === 0) { hx = 2 * u - maxIdx; hy = maxIdx - 2 * v; hz = maxIdx; nz = 1; }
        else if (f === 1) { hx = maxIdx - 2 * u; hy = maxIdx - 2 * v; hz = -maxIdx; nz = -1; }
        else if (f === 2) { hx = maxIdx; hy = maxIdx - 2 * v; hz = maxIdx - 2 * u; nx = 1; }
        else if (f === 3) { hx = -maxIdx; hy = maxIdx - 2 * v; hz = 2 * u - maxIdx; nx = -1; }
        else if (f === 4) { hx = 2 * u - maxIdx; hy = maxIdx; hz = 2 * v - maxIdx; ny = 1; }
        else { hx = 2 * u - maxIdx; hy = -maxIdx; hz = maxIdx - 2 * v; ny = -1; }
        dst[rowOff + u] = sampleFromInvRot(hx, hy, hz, nx, ny, nz);
      }
    }
  };

  const commitRegion = (f: number, u0: number, u1: number, v0: number, v1: number) => {
    const dst = faces32[f];
    const src = scratch32[f];
    if (u0 === 0 && u1 === maxIdx) {
      dst.set(src.subarray(v0 * N, (v1 + 1) * N), v0 * N);
      return;
    }
    for (let v = v0; v <= v1; v++) {
      const rowOff = v * N;
      for (let u = u0; u <= u1; u++) {
        dst[rowOff + u] = src[rowOff + u];
      }
    }
  };

  let dirtyMask = 0;
  if (m.axis === 0) {
    // X-slice [ls..le]:
    // f0 (+Z): u = x in [ls..le]
    // f1 (-Z): u = maxIdx - x in [maxIdx-le .. maxIdx-ls]
    // f4 (+Y): u = x in [ls..le]
    // f5 (-Y): u = x in [ls..le]
    // capLow f3 (-X), capHigh f2 (+X)
    const inv0 = maxIdx - le;
    const inv1 = maxIdx - ls;
    writeFaceRegion(0, ls, le, 0, maxIdx);
    writeFaceRegion(1, inv0, inv1, 0, maxIdx);
    writeFaceRegion(4, ls, le, 0, maxIdx);
    writeFaceRegion(5, ls, le, 0, maxIdx);
    if (capLow) writeFaceRegion(3, 0, maxIdx, 0, maxIdx);
    if (capHigh) writeFaceRegion(2, 0, maxIdx, 0, maxIdx);

    commitRegion(0, ls, le, 0, maxIdx);
    commitRegion(1, inv0, inv1, 0, maxIdx);
    commitRegion(4, ls, le, 0, maxIdx);
    commitRegion(5, ls, le, 0, maxIdx);
    dirtyMask |= (1 << 0) | (1 << 1) | (1 << 4) | (1 << 5);
    if (capLow) { commitRegion(3, 0, maxIdx, 0, maxIdx); dirtyMask |= 1 << 3; }
    if (capHigh) { commitRegion(2, 0, maxIdx, 0, maxIdx); dirtyMask |= 1 << 2; }
  } else if (m.axis === 1) {
    // Y-slice [ls..le] (y=0 bottom -> v=maxIdx, y=maxIdx top -> v=0):
    // f0, f1, f2, f3 all have v = maxIdx - y in [maxIdx-le .. maxIdx-ls]
    // capLow f5 (-Y), capHigh f4 (+Y)
    const v0 = maxIdx - le;
    const v1 = maxIdx - ls;
    writeFaceRegion(0, 0, maxIdx, v0, v1);
    writeFaceRegion(1, 0, maxIdx, v0, v1);
    writeFaceRegion(2, 0, maxIdx, v0, v1);
    writeFaceRegion(3, 0, maxIdx, v0, v1);
    if (capLow) writeFaceRegion(5, 0, maxIdx, 0, maxIdx);
    if (capHigh) writeFaceRegion(4, 0, maxIdx, 0, maxIdx);

    commitRegion(0, 0, maxIdx, v0, v1);
    commitRegion(1, 0, maxIdx, v0, v1);
    commitRegion(2, 0, maxIdx, v0, v1);
    commitRegion(3, 0, maxIdx, v0, v1);
    dirtyMask |= (1 << 0) | (1 << 1) | (1 << 2) | (1 << 3);
    if (capLow) { commitRegion(5, 0, maxIdx, 0, maxIdx); dirtyMask |= 1 << 5; }
    if (capHigh) { commitRegion(4, 0, maxIdx, 0, maxIdx); dirtyMask |= 1 << 4; }
  } else {
    // Z-slice [ls..le]:
    // f2 (+X): u = maxIdx - z in [maxIdx-le .. maxIdx-ls]
    // f3 (-X): u = z in [ls..le]
    // f4 (+Y): v = z in [ls..le]
    // f5 (-Y): v = maxIdx - z in [maxIdx-le .. maxIdx-ls]
    // capLow f1 (-Z), capHigh f0 (+Z)
    const inv0 = maxIdx - le;
    const inv1 = maxIdx - ls;
    writeFaceRegion(2, inv0, inv1, 0, maxIdx);
    writeFaceRegion(3, ls, le, 0, maxIdx);
    writeFaceRegion(4, 0, maxIdx, ls, le);
    writeFaceRegion(5, 0, maxIdx, inv0, inv1);
    if (capLow) writeFaceRegion(1, 0, maxIdx, 0, maxIdx);
    if (capHigh) writeFaceRegion(0, 0, maxIdx, 0, maxIdx);

    commitRegion(2, inv0, inv1, 0, maxIdx);
    commitRegion(3, ls, le, 0, maxIdx);
    commitRegion(4, 0, maxIdx, ls, le);
    commitRegion(5, 0, maxIdx, inv0, inv1);
    dirtyMask |= (1 << 2) | (1 << 3) | (1 << 4) | (1 << 5);
    if (capLow) { commitRegion(1, 0, maxIdx, 0, maxIdx); dirtyMask |= 1 << 1; }
    if (capHigh) { commitRegion(0, 0, maxIdx, 0, maxIdx); dirtyMask |= 1 << 0; }
  }
  return dirtyMask;
}

interface SlabMeshEntry {
  mesh: THREE.Mesh;
  geo: THREE.BoxGeometry;
  basePos: Float32Array;
  cubePosAttr: THREE.BufferAttribute;
}

function createSlabEntry(mat: THREE.Material): SlabMeshEntry {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const basePos = new Float32Array(posAttr.array);
  const cubePosArr = new Float32Array(posAttr.array.length);
  const cubePosAttr = new THREE.BufferAttribute(cubePosArr, 3);
  geo.setAttribute('aCubePos', cubePosAttr);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, geo, basePos, cubePosAttr };
}

function setSlabBounds(
  entry: SlabMeshEntry,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  cubeSize: number,
): void {
  const posAttr = entry.geo.attributes.position as THREE.BufferAttribute;
  const posArr = posAttr.array as Float32Array;
  const cArr = entry.cubePosAttr.array as Float32Array;
  const base = entry.basePos;
  for (let i = 0; i < base.length; i += 3) {
    const cx = base[i] < 0 ? x0 : x1;
    const cy = base[i + 1] < 0 ? y0 : y1;
    const cz = base[i + 2] < 0 ? z0 : z1;
    cArr[i] = cx;
    cArr[i + 1] = cy;
    cArr[i + 2] = cz;
    posArr[i] = cx * cubeSize;
    posArr[i + 1] = cy * cubeSize;
    posArr[i + 2] = cz * cubeSize;
  }
  posAttr.needsUpdate = true;
  entry.cubePosAttr.needsUpdate = true;
}

function createRubikCubeRenderer(): LabRendererHandle {
  let renderer: THREE.WebGLRenderer | null = null;
  let pmrem: THREE.PMREMGenerator | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;

  let cubeMat: THREE.MeshPhysicalMaterial | null = null;
  let slabs: SlabMeshEntry[] = [];
  let faceTexs: THREE.DataTexture[] = [];
  let faces8: Uint8Array[] = [];
  let faces32: Uint32Array[] = [];
  let scratch32: Uint32Array[] = [];

  let dim = 0;
  let scrambleMoves: SliceMove[] = [];
  let solveMoves: SliceMove[] = [];
  let cachedSolveStep = -1;
  let lastClickMove = -1;
  let nextFallbackClickTime = -1;
  let fallbackClickIdx = 0;
  let lastObservedAudioTime = -1;
  const cubeHalfSpan = 2.65;
  const cubeSize = cubeHalfSpan * 2;
  const uDim = { value: 64 };
  const sliceQuat = new THREE.Quaternion();
  const bgScratch = new THREE.Color('#0c0e14');

  const makeFaceTexture = (data: Uint8Array, n: number): THREE.DataTexture => {
    const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;
    // Enable mipmaps on WebGL2 or power-of-two dimensions so high-N cubes never shimmer/moiré!
    const isPow2 = n > 0 && (n & (n - 1)) === 0;
    const canMipmap = Boolean(renderer?.capabilities.isWebGL2) || isPow2;
    tex.generateMipmaps = canMipmap;
    tex.minFilter = canMipmap ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  };

  const disposeFaces = () => {
    for (let f = 0; f < faceTexs.length; f++) faceTexs[f].dispose();
    faceTexs = [];
    faces8 = [];
    faces32 = [];
    scratch32 = [];
  };

  const disposeSlabs = () => {
    if (scene) {
      for (const s of slabs) scene.remove(s.mesh);
    }
    for (const s of slabs) s.geo.dispose();
    slabs = [];
    cubeMat?.dispose();
    cubeMat = null;
  };

  const uploadFacesMask = (mask: number) => {
    for (let f = 0; f < faceTexs.length; f++) {
      if ((mask & (1 << f)) !== 0) faceTexs[f].needsUpdate = true;
    }
  };

  const seekSolveStep = (step: number) => {
    const clamped = Math.max(0, Math.min(solveMoves.length, step));
    if (cachedSolveStep === clamped || dim === 0 || faces32.length !== 6) return;
    let dirtyMask = 0;
    while (cachedSolveStep < clamped) {
      dirtyMask |= rotateFaces90InPlace(faces32, scratch32, dim, solveMoves[cachedSolveStep]);
      cachedSolveStep++;
    }
    while (cachedSolveStep > clamped) {
      cachedSolveStep--;
      const m = solveMoves[cachedSolveStep];
      dirtyMask |= rotateFaces90InPlace(faces32, scratch32, dim, m, (m.dir === 1 ? -1 : 1) as 1 | -1);
    }
    if (dirtyMask !== 0) uploadFacesMask(dirtyMask);
  };

  const ensureScene = (w: number, h: number) => {
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
    }
    renderer.setSize(w, h, false);
    renderer.setPixelRatio(1);

    if (!scene) {
      scene = new THREE.Scene();
      scene.background = new THREE.Color('#0c0e14');
      camera = new THREE.PerspectiveCamera(34, w / Math.max(1, h), 0.1, 140);

      pmrem = new THREE.PMREMGenerator(renderer);
      envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.72;

      scene.add(new THREE.HemisphereLight('#f8fafc', '#181c28', 0.95));
      const key = new THREE.DirectionalLight('#fff8ed', 2.05);
      key.position.set(11, 13, 16);
      scene.add(key);

      const rim = new THREE.DirectionalLight('#dbeafe', 0.85);
      rim.position.set(-12, -5, 11);
      scene.add(rim);

      const back = new THREE.DirectionalLight('#fce7f3', 0.45);
      back.position.set(0, -10, -12);
      scene.add(back);
    }
    if (camera) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }
  };

  const rebuildCubeMeshes = () => {
    if (!scene || faceTexs.length !== 6) return;
    disposeSlabs();

    // 1 single shared MeshPhysicalMaterial renders ALL 3 rigid slab blocks = 36 triangles total!
    // Supports crisp procedural rounded vinyl stickers even at N = 256 (393,216 stickers)!
    cubeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.22,
      metalness: 0.04,
      clearcoat: 0.76,
      clearcoatRoughness: 0.14,
    });
    cubeMat.customProgramCacheKey = () => `rubik-slab-shader-v1`;
    cubeMat.onBeforeCompile = (shader) => {
      shader.uniforms.uDim = uDim;
      shader.uniforms.uTexPZ = { value: faceTexs[0] };
      shader.uniforms.uTexNZ = { value: faceTexs[1] };
      shader.uniforms.uTexPX = { value: faceTexs[2] };
      shader.uniforms.uTexNX = { value: faceTexs[3] };
      shader.uniforms.uTexPY = { value: faceTexs[4] };
      shader.uniforms.uTexNY = { value: faceTexs[5] };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute vec3 aCubePos;\nvarying vec3 vCubePos;\nvarying vec3 vLocalNorm;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvCubePos = aCubePos;\nvLocalNorm = normal;',
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uDim;
          uniform sampler2D uTexPZ;
          uniform sampler2D uTexNZ;
          uniform sampler2D uTexPX;
          uniform sampler2D uTexNX;
          uniform sampler2D uTexPY;
          uniform sampler2D uTexNY;
          varying vec3 vCubePos;
          varying vec3 vLocalNorm;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 absN = abs(vLocalNorm);
          // Internal cut cap revealed strictly during a mid-90° slab turn
          bool isOuter =
            (absN.z > 0.5 && abs(vCubePos.z) > 0.498) ||
            (absN.x > 0.5 && abs(vCubePos.x) > 0.498) ||
            (absN.y > 0.5 && abs(vCubePos.y) > 0.498);

          if (!isOuter) {
            // Subtle molded ABS inner Rubik core & concentric friction tracks
            vec2 cutP = absN.x > 0.5 ? vCubePos.yz : (absN.y > 0.5 ? vCubePos.xz : vCubePos.xy);
            float rad = length(cutP);
            float ring = smoothstep(0.012, 0.0, abs(mod(rad, 0.11) - 0.055)) * 0.025;
            float hub = 1.0 - smoothstep(0.11, 0.14, rad);
            diffuseColor.rgb = vec3(0.016, 0.018, 0.024) + vec3(ring) + vec3(0.01, 0.01, 0.014) * hub;
          } else {
            vec2 fUv;
            vec3 rawTex;
            if (vLocalNorm.z > 0.5) {
              fUv = vec2(vCubePos.x + 0.5, 0.5 - vCubePos.y);
              rawTex = texture2D(uTexPZ, clamp(fUv, 0.0001, 0.9999)).rgb;
            } else if (vLocalNorm.z < -0.5) {
              fUv = vec2(0.5 - vCubePos.x, 0.5 - vCubePos.y);
              rawTex = texture2D(uTexNZ, clamp(fUv, 0.0001, 0.9999)).rgb;
            } else if (vLocalNorm.x > 0.5) {
              fUv = vec2(0.5 - vCubePos.z, 0.5 - vCubePos.y);
              rawTex = texture2D(uTexPX, clamp(fUv, 0.0001, 0.9999)).rgb;
            } else if (vLocalNorm.x < -0.5) {
              fUv = vec2(vCubePos.z + 0.5, 0.5 - vCubePos.y);
              rawTex = texture2D(uTexNX, clamp(fUv, 0.0001, 0.9999)).rgb;
            } else if (vLocalNorm.y > 0.5) {
              fUv = vec2(vCubePos.x + 0.5, vCubePos.z + 0.5);
              rawTex = texture2D(uTexPY, clamp(fUv, 0.0001, 0.9999)).rgb;
            } else {
              fUv = vec2(vCubePos.x + 0.5, 0.5 - vCubePos.z);
              rawTex = texture2D(uTexNY, clamp(fUv, 0.0001, 0.9999)).rgb;
            }

            // Procedural rounded-square molded glossy vinyl sticker SDF (anti-aliased at any N!)
            vec2 gCoord = fUv * uDim;
            vec2 cell = fract(gCoord) - 0.5;
            vec2 fw2 = fwidth(gCoord);
            float fw = max(fw2.x, fw2.y);

            // Fade gap/bevel smoothly when stickers approach <= ~3-8px at 1080p so CSS preview never shows Nyquist plaid
            float detailFade = 1.0 - smoothstep(0.12, 0.29, fw);
            float halfSz = 0.435;
            float cornerR = 0.125;
            vec2 q = abs(cell) - (halfSz - cornerR);
            float sdf = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - cornerR;
            float aa = max(0.018, fw * 0.65);
            float stickerMask = 1.0 - smoothstep(-aa, aa, sdf);
            // Soft diagonal sheen mimicking beveled glossy vinyl sticker
            float bevel = 1.0 + (cell.x + cell.y) * -0.14 * detailFade;
            float rimShade = mix(0.84, 1.0, smoothstep(-0.08, 0.01, -sdf));
            vec3 plasticBlack = vec3(0.012, 0.014, 0.020);
            vec3 stickerCol = rawTex * bevel * rimShade;
            vec3 fullGrid = mix(plasticBlack, stickerCol, stickerMask);
            diffuseColor.rgb = mix(rawTex * 0.97, fullGrid, detailFade);
          }`,
        );
    };

    slabs = [createSlabEntry(cubeMat), createSlabEntry(cubeMat), createSlabEntry(cubeMat)];
    for (const s of slabs) scene.add(s.mesh);
  };

  return {
    getBaseDurationSec: (params, holdSec) =>
      Math.max(12, Math.min(120, Number(params.activeDuration ?? 45))) + holdSec,
    getSummaryMeta: (params) => {
      const n = dim || Math.round(Number(params.cubeDim ?? 64));
      const m = solveMoves.length || Math.round(Number(params.scrambleMoves ?? 250));
      return `Cubo ${n}×${n}×${n} · ${m} giros`;
    },
    getPhaseLabel: (prog, isReveal) => {
      if (isReveal) return `Cubo ${dim}×${dim}×${dim} resuelto`;
      return `Armando cubo ${Math.round(prog * 100)}%`;
    },
    prepare: (ctx, params) => {
      const nextDim = Math.max(10, Math.min(256, Math.round(Number(params.cubeDim ?? 64))));
      const moveCount = Math.max(16, Math.min(500, Math.round(Number(params.scrambleMoves ?? 250))));
      const palId = (params.palette as RubikPaletteId) || 'full_color';
      const ditherMethod = (params.ditherMethod as DitherMethod) || 'error_diffusion';
      const ditherGrain = Number(params.ditherGrain ?? 0.42);
      const saturation = Number(params.saturation ?? 1.12);

      dim = nextDim;
      uDim.value = dim;
      const frontRgb = sampleFrontFaceColors({
        sourceCanvas: ctx.processed.preparedCanvas,
        dim,
        paletteId: palId,
        ditherMethod,
        ditherGrain,
        saturation,
      });

      disposeFaces();
      const cells = dim * dim;
      for (let f = 0; f < 6; f++) {
        const buf8 = new Uint8Array(cells * 4);
        const buf32 = new Uint32Array(buf8.buffer);
        const scr32 = new Uint32Array(cells);
        if (f === 0) {
          for (let i = 0; i < cells; i++) {
            const o = i * 3;
            buf32[i] = packRgba32(frontRgb[o], frontRgb[o + 1], frontRgb[o + 2]);
          }
        } else {
          const [sr, sg, sb] = SIDE_FACE_RGB[f as 1 | 2 | 3 | 4 | 5];
          buf32.fill(packRgba32(sr, sg, sb));
        }
        faces8.push(buf8);
        faces32.push(buf32);
        scratch32.push(scr32);
      }

      scrambleMoves = generateBigCubeScramble(dim, moveCount);
      for (let i = 0; i < scrambleMoves.length; i++) {
        rotateFaces90InPlace(faces32, scratch32, dim, scrambleMoves[i]);
      }
      solveMoves = scrambleMoves
        .slice()
        .reverse()
        .map((m) => ({
          axis: m.axis,
          layerStart: m.layerStart,
          layerEnd: m.layerEnd,
          dir: (m.dir === 1 ? -1 : 1) as 1 | -1,
        }));
      cachedSolveStep = 0;
      lastClickMove = -1;
      nextFallbackClickTime = -1;
      fallbackClickIdx = 0;
      lastObservedAudioTime = -1;

      ensureScene(ctx.width, ctx.height);
      for (let f = 0; f < 6; f++) {
        faceTexs.push(makeFaceTexture(faces8[f], dim));
      }
      rebuildCubeMeshes();
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, params, isPreview }) => {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      if (!ctx || dim === 0 || faceTexs.length !== 6) {
        return { eyebrowText: 'RUBIKCUBE 3D', headlineText: 'READY' };
      }

      if (!renderer || !scene || !camera || slabs.length !== 3) {
        ensureScene(w, h);
        rebuildCubeMeshes();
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
        const bgHex =
          config.sceneBgColor && config.sceneBgColor !== 'auto'
            ? config.sceneBgColor
            : '#0c0e14';
        if (scene.background instanceof THREE.Color) {
          scene.background.set(bgHex);
        } else {
          bgScratch.set(bgHex);
          scene.background = bgScratch;
        }
      }

      const activeDur = Math.max(0.2, durationSec - holdSec);
      const rawP = isPreview ? 1 : Math.max(0, Math.min(1, timeSec / activeDur));
      const totalMoves = solveMoves.length;

      let moveShown = totalMoves;
      if (isPreview || rawP >= 0.999 || totalMoves === 0) {
        seekSolveStep(totalMoves);
        // Single unbroken rigid cube
        slabs[0].mesh.visible = true;
        slabs[0].mesh.quaternion.identity();
        setSlabBounds(slabs[0], -0.5, 0.5, -0.5, 0.5, -0.5, 0.5, cubeSize);
        slabs[1].mesh.visible = false;
        slabs[2].mesh.visible = false;
        moveShown = totalMoves;
      } else {
        const floatIdx = rawP * totalMoves;
        const stepIdx = Math.min(totalMoves - 1, Math.floor(floatIdx));
        const localT = floatIdx - stepIdx;
        seekSolveStep(stepIdx);
        const activeMove = solveMoves[stepIdx];
        moveShown = stepIdx + (localT >= 0.5 ? 1 : 0);

        const eased = easeSpeedcubeDetent(localT);
        const theta = activeMove.dir * (Math.PI * 0.5) * eased;
        sliceQuat.setFromAxisAngle(AXIS_VECS[activeMove.axis], theta);

        const c0 = -0.5 + activeMove.layerStart / dim;
        const c1 = -0.5 + (activeMove.layerEnd + 1) / dim;
        const hasLow = activeMove.layerStart > 0;
        const hasHigh = activeMove.layerEnd < dim - 1;

        const configure = (idx: number, lo: number, hi: number, rotating: boolean) => {
          const s = slabs[idx];
          s.mesh.visible = hi - lo > 1e-6;
          if (!s.mesh.visible) return;
          if (rotating) s.mesh.quaternion.copy(sliceQuat);
          else s.mesh.quaternion.identity();
          if (activeMove.axis === 0) setSlabBounds(s, lo, hi, -0.5, 0.5, -0.5, 0.5, cubeSize);
          else if (activeMove.axis === 1) setSlabBounds(s, -0.5, 0.5, lo, hi, -0.5, 0.5, cubeSize);
          else setSlabBounds(s, -0.5, 0.5, -0.5, 0.5, lo, hi, cubeSize);
        };

        configure(0, -0.5, hasLow ? c0 : -0.5, false);
        configure(1, c0, c1, true);
        configure(2, hasHigh ? c1 : 0.5, 0.5, false);
      }

      // Dynamic 3/4 hero orbit during scramble/solve -> crisp square lock onto +Z portrait reveal!
      const camZoom = Number(params.camZoom ?? 1.0);
      const isPortrait = h > w * 1.1;
      const aspect = w / Math.max(1, h);
      const tanHalfFov = Math.tan(THREE.MathUtils.degToRad((camera?.fov ?? 34) * 0.5));
      const diagRadius = cubeHalfSpan * 1.732; // True cube half-diagonal (√3) so corners never clip at camZoom=1.4!
      const safeW = isPortrait ? 0.78 : 0.70;
      const safeH = isPortrait ? 0.52 : 0.62;
      const dW = diagRadius / (tanHalfFov * aspect * safeW);
      const dH = diagRadius / (tanHalfFov * safeH);
      const baseDist = Math.max(dW, dH) / Math.max(0.75, Math.min(1.4, camZoom));

      let yaw = 0.085;
      let elev = 0.065;
      let dist = baseDist * 0.90;
      if (isPreview) {
        yaw = 0.34;
        elev = 0.24;
        dist = baseDist * 1.04;
      } else {
        // Smooth C¹ orbit -> subtle 3D reveal angle (no whip at 0.86, keeps bevel depth visible!)
        const u = Math.min(1, rawP / 0.92);
        const orbitYaw = Math.sin(u * Math.PI * 1.6 + 0.55) * 0.56;
        const orbitElev = 0.36 + Math.cos(u * Math.PI * 1.2) * 0.14;
        const orbitDist = baseDist * (1.08 - u * 0.08);

        const sT = Math.max(0, Math.min(1, (rawP - 0.72) / 0.27));
        const settle = sT * sT * sT * (sT * (sT * 6 - 15) + 10);
        yaw = THREE.MathUtils.lerp(orbitYaw, 0.085, settle);
        elev = THREE.MathUtils.lerp(orbitElev, 0.065, settle);
        dist = THREE.MathUtils.lerp(orbitDist, baseDist * 0.90, settle);
      }

      const cx = Math.sin(yaw) * Math.cos(elev) * dist;
      const cy = Math.sin(elev) * dist;
      const cz = Math.cos(yaw) * Math.cos(elev) * dist;
      camera!.position.set(cx, cy, cz);
      camera!.lookAt(0, 0, 0);

      renderer!.render(scene!, camera!);
      ctx.drawImage(renderer!.domElement, 0, 0, w, h);

      const isReveal = rawP >= 0.999;
      return {
        eyebrowText: `${moveShown} / ${totalMoves} MOVES · ${dim}×${dim}×${dim}`,
        headlineText: isReveal ? 'CUBE SOLVED' : `${Math.round(rawP * 100)}% SOLVED`,
        highlightHeadline: isReveal,
        milestonePop: isReveal ? Math.max(0, 1 - (timeSec - activeDur) * 2.8) : 0,
      };
    },
    onLiveAudioTick: ({ prevTime, curTime, durationSec, holdSec, soundVol }) => {
      if (soundVol <= 1 || solveMoves.length === 0) return;
      const activeDur = Math.max(0.2, durationSec - holdSec);
      if (curTime < prevTime || (lastObservedAudioTime >= 0 && curTime < lastObservedAudioTime - 0.05)) {
        lastClickMove = -1;
        nextFallbackClickTime = -1;
        fallbackClickIdx = 0;
      }
      lastObservedAudioTime = curTime;
      if (curTime >= activeDur - 0.04) return;
      const ctx = getLiveAudioContext();
      if (!ctx) return;
      const noiseBuf = getRubikNoiseBuffer(ctx);
      const gain = Math.min(0.085, (soundVol / 100) * 0.068);
      const rawRate = solveMoves.length / activeDur;
      if (rawRate <= 16) {
        const moveIdx = Math.floor((curTime / activeDur) * solveMoves.length - 0.72);
        if (moveIdx >= 0 && moveIdx < solveMoves.length && moveIdx !== lastClickMove) {
          lastClickMove = moveIdx;
          const jit = 0.86 + (((moveIdx * 37 + 5) % 19) / 19) * 0.30;
          scheduleRubikTurnClick(ctx, noiseBuf, ctx.currentTime, gain, jit);
        }
      } else if (nextFallbackClickTime < 0 || curTime >= nextFallbackClickTime) {
        const jit = 0.84 + (((fallbackClickIdx * 37 + 5) % 19) / 19) * 0.34;
        scheduleRubikTurnClick(ctx, noiseBuf, ctx.currentTime, gain, jit);
        nextFallbackClickTime = curTime + (1 / 16) * (0.78 + (((fallbackClickIdx * 29) % 13) / 13) * 0.44);
        fallbackClickIdx++;
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 349.23),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol, params }) => {
      const moveCount = solveMoves.length || Math.max(16, Math.min(500, Math.round(Number(params.scrambleMoves ?? 250))));
      return renderOfflineRubikAudio({ durationSec, holdSec, soundVol, moveCount });
    },
    dispose: () => {
      disposeSlabs();
      disposeFaces();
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
      dim = 0;
      scrambleMoves = [];
      solveMoves = [];
      cachedSolveStep = -1;
      lastClickMove = -1;
      nextFallbackClickTime = -1;
      fallbackClickIdx = 0;
      lastObservedAudioTime = -1;
    },
  };
}

export const RUBIK_MOSAIC_LAB: LabDefinition = {
  id: 'rubikmosaic',
  studyId: 'rubikmosaic',
  displayName: 'RubikCube 3D',
  shortName: 'RubikCube',
  badge: 'Cubo Gigante 3D',
  accent: '#ec4899',
  emptyTitle: 'Espacio de trabajo RubikCube 3D',
  emptyDescription:
    'Un solo cubo Rubik gigante N×N×N (hasta 256×256×256 con shader procedural) que inicia mezclado y se arma mediante giros reales de 90° por capas hasta revelar tu imagen.',
  generateLabel: 'Armar cubo 3D',
  compareRightTitle: 'SOLVED CUBE',
  exportPrefix: 'rubikcube',
  subjectNoun: 'cubo Rubik gigante',
  defaultTopText: 'CAN YOU GUESS\nTHE CUBE?',
  defaultWatermark: '@rubikcube.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#0c0e14',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: '1:1',
  defaultHoldSec: 4.0,
  defaultSoundVol: 72,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 520,
  rebuildKeys: [
    'cubeDim',
    'scrambleMoves',
    'palette',
    'ditherMethod',
    'ditherGrain',
    'saturation',
  ],
  defaultParams: {
    cubeDim: 64,
    scrambleMoves: 250,
    palette: 'full_color',
    ditherMethod: 'error_diffusion',
    ditherGrain: 0.40,
    saturation: 1.10,
    activeDuration: 45,
    camZoom: 1.0,
  },
  controls: [
    {
      kind: 'select',
      key: 'palette',
      label: 'Paleta de la cara frontal',
      options: [
        { value: 'full_color', label: 'Color real de la foto' },
        { value: 'adaptive_6', label: 'Adaptada (6 tonos k-means)' },
        { value: 'wca_no_green', label: 'WCA sin Verde (ideal retratos)' },
        { value: 'wca_classic', label: 'Clásica WCA (6 colores)' },
        { value: 'high_contrast', label: 'Alto contraste (incluye Negro)' },
        { value: 'pastel_pop', label: 'Speedcube pastel' },
      ],
    },
    {
      kind: 'select',
      key: 'ditherMethod',
      label: 'Algoritmo Dither',
      options: DITHER_METHOD_OPTIONS,
      visibleWhen: (p) => p.palette !== 'full_color',
    },
    {
      kind: 'slider',
      key: 'ditherGrain',
      label: 'Grano de tramado',
      min: 0.1,
      max: 1.0,
      step: 0.05,
      format: (v) => `${Math.round(v * 100)}%`,
      visibleWhen: (p) =>
        p.palette !== 'full_color' && p.ditherMethod !== 'closest' && p.ditherMethod !== 'gradient',
    },
    {
      kind: 'slider',
      key: 'cubeDim',
      label: 'Tamaño del cubo (N×N×N)',
      min: 10,
      max: 256,
      step: 2,
      format: (v) => `${v}×${v}×${v}`,
    },
    {
      kind: 'slider',
      key: 'scrambleMoves',
      label: 'Giros de mezcla',
      min: 16,
      max: 500,
      step: 2,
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
      key: 'saturation',
      label: 'Saturación',
      min: 0.7,
      max: 1.7,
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
  createRenderer: createRubikCubeRenderer,
};
