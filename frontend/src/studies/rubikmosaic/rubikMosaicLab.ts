import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { playRevealChord, playSoftClick, renderOfflineImpulseTrack } from '../../shared/lab/audioUtils';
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

// Classic glossy Rubik's vinyl colors for the 5 non-image faces
const SIDE_FACE_COLORS: ReadonlyArray<[number, number, number]> = [
  [248, 250, 252], // +Y white (top)
  [255, 213, 0],   // -Y yellow (bottom)
  [255, 88, 0],    // +X orange (right)
  [196, 30, 58],   // -X red (left)
  [0, 118, 214],   // -Z blue (back)
];

const AXIS_VECS: ReadonlyArray<THREE.Vector3> = [
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, 0, 1),
];
const FRONT_NORMAL = new THREE.Vector3(0, 0, 1);

interface SliceMove {
  axis: 0 | 1 | 2;
  layerStart: number;
  layerEnd: number;
  dir: 1 | -1;
}

interface CubieState {
  // Doubled integer lattice coords centered at 0: h = 2*i - (N - 1)
  hx0: number;
  hy0: number;
  hz0: number;
  hx: number;
  hy: number;
  hz: number;
}

interface StickerState {
  cubieIdx: number;
  // Initial integer face normal on solved cube
  nx0: number;
  ny0: number;
  nz0: number;
  // Current rotated integer face normal
  nx: number;
  ny: number;
  nz: number;
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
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

/** Glossy molded rounded-square vinyl sticker texture. */
function createStickerTileTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090a0e';
  ctx.fillRect(0, 0, s, s);

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(7, 7, s - 14, s - 14, 18);
  ctx.fill();

  const g = ctx.createLinearGradient(0, 8, s, s - 8);
  g.addColorStop(0, 'rgba(255,255,255,0.12)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.0)');
  g.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(7, 7, s - 14, s - 14, 18);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Exact right-handed integer 90° rotation matching THREE.Quaternion.setFromAxisAngle(axis, dir * PI/2). */
function rotateIntVec90(
  x: number,
  y: number,
  z: number,
  axis: 0 | 1 | 2,
  dir: 1 | -1,
): [number, number, number] {
  if (axis === 0) return [x, -dir * z, dir * y];
  if (axis === 1) return [dir * z, y, -dir * x];
  return [-dir * y, dir * x, z];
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
    prevAxis = axis;
    const dir: 1 | -1 = rng() < 0.5 ? 1 : -1;
    // Earlier scramble moves (= final solve moves!) use dramatic wide slabs & crisp outer turns;
    // mix single slices + multi-layer slabs so the portrait breaks into iconic readable blocks!
    const fromLow = rng() < 0.5;
    const isWide = rng() < 0.62;
    const maxSlab = Math.max(2, Math.floor(dim * 0.42));
    const thickness = isWide ? 2 + Math.floor(rng() * (maxSlab - 1)) : 1;
    const offset = rng() < 0.72 ? 0 : Math.floor(rng() * Math.max(1, Math.floor(dim * 0.28)));
    const layerStart = fromLow
      ? Math.min(dim - thickness, offset)
      : Math.max(0, dim - thickness - offset);
    const layerEnd = Math.min(dim - 1, layerStart + thickness - 1);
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

function easeInOutQuart(t: number): number {
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}

function createRubikCubeRenderer(): LabRendererHandle {
  let renderer: THREE.WebGLRenderer | null = null;
  let pmrem: THREE.PMREMGenerator | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let bodyMesh: THREE.InstancedMesh | null = null;
  let stickerMesh: THREE.InstancedMesh | null = null;
  let bodyGeo: THREE.BoxGeometry | null = null;
  let bodyMat: THREE.MeshStandardMaterial | null = null;
  let stickerGeo: THREE.BoxGeometry | null = null;
  let stickerMat: THREE.MeshPhysicalMaterial | null = null;
  let stickerTex: THREE.CanvasTexture | null = null;

  let dim = 0;
  let cubies: CubieState[] = [];
  let stickers: StickerState[] = [];
  let scrambleMoves: SliceMove[] = [];
  let solveMoves: SliceMove[] = [];
  let cachedSolveStep = -1;
  let lastClickMove = -1;
  let pitch = 0.25;
  let inActiveSliceBuf = new Uint8Array(0);
  const cubeHalfSpan = 2.65;

  const posTmp = new THREE.Vector3();
  const nrmTmp = new THREE.Vector3();
  const quatTmp = new THREE.Quaternion();
  const sliceQuat = new THREE.Quaternion();
  const matTmp = new THREE.Matrix4();
  const scaleBody = new THREE.Vector3(1, 1, 1);
  const scaleSticker = new THREE.Vector3(1, 1, 1);
  const colorTmp = new THREE.Color();

  const applyMoveInPlace = (m: SliceMove) => {
    const hMin = 2 * m.layerStart - (dim - 1);
    const hMax = 2 * m.layerEnd - (dim - 1);
    const inSlice = new Uint8Array(cubies.length);
    for (let i = 0; i < cubies.length; i++) {
      const c = cubies[i];
      const h = m.axis === 0 ? c.hx : m.axis === 1 ? c.hy : c.hz;
      if (h >= hMin && h <= hMax) {
        inSlice[i] = 1;
        const [nhx, nhy, nhz] = rotateIntVec90(c.hx, c.hy, c.hz, m.axis, m.dir);
        c.hx = nhx;
        c.hy = nhy;
        c.hz = nhz;
      }
    }
    for (let i = 0; i < stickers.length; i++) {
      const st = stickers[i];
      if (!inSlice[st.cubieIdx]) continue;
      const [nnx, nny, nnz] = rotateIntVec90(st.nx, st.ny, st.nz, m.axis, m.dir);
      st.nx = nnx;
      st.ny = nny;
      st.nz = nnz;
    }
  };

  const resetToSolved = () => {
    for (let i = 0; i < cubies.length; i++) {
      const c = cubies[i];
      c.hx = c.hx0;
      c.hy = c.hy0;
      c.hz = c.hz0;
    }
    for (let i = 0; i < stickers.length; i++) {
      const st = stickers[i];
      st.nx = st.nx0;
      st.ny = st.ny0;
      st.nz = st.nz0;
    }
  };

  const resetToScrambled = () => {
    resetToSolved();
    for (let i = 0; i < scrambleMoves.length; i++) {
      applyMoveInPlace(scrambleMoves[i]);
    }
    cachedSolveStep = 0;
  };

  const seekSolveStep = (step: number) => {
    const clamped = Math.max(0, Math.min(solveMoves.length, step));
    if (cachedSolveStep < 0 || clamped < cachedSolveStep) {
      resetToScrambled();
    }
    while (cachedSolveStep < clamped) {
      applyMoveInPlace(solveMoves[cachedSolveStep]);
      cachedSolveStep++;
    }
  };

  const ensureScene = (w: number, h: number) => {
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

  const rebuildMeshes = () => {
    if (!scene) return;
    if (bodyMesh) {
      scene.remove(bodyMesh);
      bodyMesh.dispose();
      bodyMesh = null;
    }
    if (stickerMesh) {
      scene.remove(stickerMesh);
      stickerMesh.dispose();
      stickerMesh = null;
    }
    bodyGeo?.dispose();
    bodyMat?.dispose();
    stickerGeo?.dispose();
    stickerMat?.dispose();

    if (cubies.length === 0 || stickers.length === 0) return;

    if (!stickerTex) {
      stickerTex = createStickerTileTexture();
    }

    bodyGeo = new THREE.BoxGeometry(pitch * 0.965, pitch * 0.965, pitch * 0.965);
    bodyMat = new THREE.MeshStandardMaterial({
      color: '#12151c',
      roughness: 0.4,
      metalness: 0.08,
    });
    bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, cubies.length);
    bodyMesh.frustumCulled = false;
    scene.add(bodyMesh);

    stickerGeo = new THREE.BoxGeometry(pitch * 0.9, pitch * 0.9, Math.max(0.005, pitch * 0.055));
    stickerMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: stickerTex,
      roughness: 0.22,
      metalness: 0.02,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
    });
    stickerMesh = new THREE.InstancedMesh(stickerGeo, stickerMat, stickers.length);
    stickerMesh.frustumCulled = false;
    for (let i = 0; i < stickers.length; i++) {
      const st = stickers[i];
      colorTmp.setRGB(st.r / 255, st.g / 255, st.b / 255, THREE.SRGBColorSpace);
      stickerMesh.setColorAt(i, colorTmp);
    }
    if (stickerMesh.instanceColor) stickerMesh.instanceColor.needsUpdate = true;
    scene.add(stickerMesh);
  };

  return {
    getBaseDurationSec: (params, holdSec) =>
      Math.max(12, Math.min(90, Number(params.activeDuration ?? 38))) + holdSec,
    getSummaryMeta: (params) => {
      const n = dim || Math.round(Number(params.cubeDim ?? 32));
      const m = solveMoves.length || Math.round(Number(params.scrambleMoves ?? 56));
      return `Cubo ${n}×${n}×${n} · ${m} giros`;
    },
    getPhaseLabel: (prog, isReveal) => {
      if (isReveal) return `Cubo ${dim}×${dim}×${dim} resuelto`;
      return `Armando cubo ${Math.round(prog * 100)}%`;
    },
    prepare: (ctx, params) => {
      const nextDim = Math.max(10, Math.min(52, Math.round(Number(params.cubeDim ?? 32))));
      const moveCount = Math.max(16, Math.min(120, Math.round(Number(params.scrambleMoves ?? 56))));
      const palId = (params.palette as RubikPaletteId) || 'full_color';
      const ditherMethod = (params.ditherMethod as DitherMethod) || 'error_diffusion';
      const ditherGrain = Number(params.ditherGrain ?? 0.42);
      const saturation = Number(params.saturation ?? 1.12);

      dim = nextDim;
      pitch = (cubeHalfSpan * 2) / dim;
      const frontRgb = sampleFrontFaceColors({
        sourceCanvas: ctx.processed.preparedCanvas,
        dim,
        paletteId: palId,
        ditherMethod,
        ditherGrain,
        saturation,
      });

      cubies = [];
      stickers = [];
      const pushSticker = (
        cubieIdx: number,
        nx: number,
        ny: number,
        nz: number,
        r: number,
        g: number,
        b: number,
      ) => {
        stickers.push({ cubieIdx, nx0: nx, ny0: ny, nz0: nz, nx, ny, nz, r, g, b });
      };

      for (let iy = 0; iy < dim; iy++) {
        for (let ix = 0; ix < dim; ix++) {
          for (let iz = 0; iz < dim; iz++) {
            const onXMin = ix === 0;
            const onXMax = ix === dim - 1;
            const onYMin = iy === 0;
            const onYMax = iy === dim - 1;
            const onZMin = iz === 0;
            const onZMax = iz === dim - 1;
            if (!onXMin && !onXMax && !onYMin && !onYMax && !onZMin && !onZMax) {
              continue; // hollow interior shell — zero wasted hidden geometry!
            }
            const cIdx = cubies.length;
            const hx = 2 * ix - (dim - 1);
            const hy = 2 * iy - (dim - 1);
            const hz = 2 * iz - (dim - 1);
            cubies.push({ hx0: hx, hy0: hy, hz0: hz, hx, hy, hz });

            if (onZMax) {
              // Image row 0 = TOP (iy = dim - 1)
              const imgRow = dim - 1 - iy;
              const o = (imgRow * dim + ix) * 3;
              pushSticker(cIdx, 0, 0, 1, frontRgb[o], frontRgb[o + 1], frontRgb[o + 2]);
            }
            if (onZMin) pushSticker(cIdx, 0, 0, -1, ...SIDE_FACE_COLORS[4]);
            if (onYMax) pushSticker(cIdx, 0, 1, 0, ...SIDE_FACE_COLORS[0]);
            if (onYMin) pushSticker(cIdx, 0, -1, 0, ...SIDE_FACE_COLORS[1]);
            if (onXMax) pushSticker(cIdx, 1, 0, 0, ...SIDE_FACE_COLORS[2]);
            if (onXMin) pushSticker(cIdx, -1, 0, 0, ...SIDE_FACE_COLORS[3]);
          }
        }
      }

      scrambleMoves = generateBigCubeScramble(dim, moveCount);
      solveMoves = scrambleMoves
        .slice()
        .reverse()
        .map((m) => ({
          axis: m.axis,
          layerStart: m.layerStart,
          layerEnd: m.layerEnd,
          dir: (m.dir === 1 ? -1 : 1) as 1 | -1,
        }));
      cachedSolveStep = -1;
      lastClickMove = -1;

      ensureScene(ctx.width, ctx.height);
      rebuildMeshes();
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, params, isPreview }) => {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      if (!ctx || dim === 0 || cubies.length === 0) {
        return { eyebrowText: 'RUBIKCUBE 3D', headlineText: 'LISTO' };
      }

      if (!renderer || !scene || !camera) {
        ensureScene(w, h);
        rebuildMeshes();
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
        scene.background = new THREE.Color(bgHex);
      }

      const activeDur = Math.max(0.2, durationSec - holdSec);
      const rawP = isPreview ? 1 : Math.max(0, Math.min(1, timeSec / activeDur));
      const totalMoves = solveMoves.length;

      let activeMove: SliceMove | null = null;
      let moveShown = totalMoves;
      let hMin = 0;
      let hMax = 0;
      let hasSliceRot = false;

      if (isPreview || rawP >= 0.999 || totalMoves === 0) {
        seekSolveStep(totalMoves);
        moveShown = totalMoves;
      } else {
        const floatIdx = rawP * totalMoves;
        const stepIdx = Math.min(totalMoves - 1, Math.floor(floatIdx));
        const localT = floatIdx - stepIdx;
        seekSolveStep(stepIdx);
        activeMove = solveMoves[stepIdx];
        moveShown = stepIdx + (localT >= 0.5 ? 1 : 0);
        const eased = easeInOutQuart(localT);
        const theta = activeMove.dir * (Math.PI * 0.5) * eased;
        sliceQuat.setFromAxisAngle(AXIS_VECS[activeMove.axis], theta);
        hMin = 2 * activeMove.layerStart - (dim - 1);
        hMax = 2 * activeMove.layerEnd - (dim - 1);
        hasSliceRot = true;
      }

      if (inActiveSliceBuf.length !== cubies.length) {
        inActiveSliceBuf = new Uint8Array(cubies.length);
      } else {
        inActiveSliceBuf.fill(0);
      }
      const inActiveSlice = inActiveSliceBuf;
      if (bodyMesh) {
        for (let i = 0; i < cubies.length; i++) {
          const c = cubies[i];
          posTmp.set(c.hx * 0.5 * pitch, c.hy * 0.5 * pitch, c.hz * 0.5 * pitch);
          if (hasSliceRot && activeMove) {
            const coord = activeMove.axis === 0 ? c.hx : activeMove.axis === 1 ? c.hy : c.hz;
            if (coord >= hMin && coord <= hMax) {
              inActiveSlice[i] = 1;
              posTmp.applyQuaternion(sliceQuat);
              matTmp.compose(posTmp, sliceQuat, scaleBody);
              bodyMesh.setMatrixAt(i, matTmp);
              continue;
            }
          }
          quatTmp.identity();
          matTmp.compose(posTmp, quatTmp, scaleBody);
          bodyMesh.setMatrixAt(i, matTmp);
        }
        bodyMesh.instanceMatrix.needsUpdate = true;
      }

      if (stickerMesh) {
        const faceOff = pitch * 0.49;
        for (let i = 0; i < stickers.length; i++) {
          const st = stickers[i];
          const c = cubies[st.cubieIdx];
          nrmTmp.set(st.nx, st.ny, st.nz);
          posTmp.set(
            c.hx * 0.5 * pitch + st.nx * faceOff,
            c.hy * 0.5 * pitch + st.ny * faceOff,
            c.hz * 0.5 * pitch + st.nz * faceOff,
          );
          if (inActiveSlice[st.cubieIdx]) {
            posTmp.applyQuaternion(sliceQuat);
            nrmTmp.applyQuaternion(sliceQuat);
            quatTmp.setFromUnitVectors(FRONT_NORMAL, nrmTmp);
          } else {
            quatTmp.setFromUnitVectors(FRONT_NORMAL, nrmTmp);
          }
          matTmp.compose(posTmp, quatTmp, scaleSticker);
          stickerMesh.setMatrixAt(i, matTmp);
        }
        stickerMesh.instanceMatrix.needsUpdate = true;
      }

      // Dynamic 3/4 hero orbit during scramble/solve -> crisp square lock onto +Z portrait reveal!
      const camZoom = Number(params.camZoom ?? 1.0);
      const isPortrait = h > w * 1.1;
      const aspect = w / Math.max(1, h);
      const tanHalfFov = Math.tan(THREE.MathUtils.degToRad((camera?.fov ?? 34) * 0.5));
      const diagRadius = cubeHalfSpan * 1.48;
      const safeW = isPortrait ? 0.78 : 0.70;
      const safeH = isPortrait ? 0.52 : 0.62;
      const dW = diagRadius / (tanHalfFov * aspect * safeW);
      const dH = diagRadius / (tanHalfFov * safeH);
      const baseDist = Math.max(dW, dH) / Math.max(0.75, Math.min(1.4, camZoom));

      let yaw = 0;
      let elev = 0;
      let dist = baseDist * 0.86;
      if (isPreview) {
        // Unmistakable solid 3D cube depth while keeping the entire portrait readable!
        yaw = 0.34;
        elev = 0.24;
        dist = baseDist * 1.04;
      } else if (rawP < 0.86) {
        const u = rawP / 0.86;
        // Graceful 3/4 sweep showing top, right, left, and front faces as layers click into place
        yaw = Math.sin(u * Math.PI * 1.6 + 0.55) * 0.56;
        elev = 0.36 + Math.cos(u * Math.PI * 1.2) * 0.14;
        dist = baseDist * (1.08 - u * 0.08);
      } else {
        const u = (rawP - 0.86) / 0.14;
        const e = 1 - Math.pow(1 - u, 3);
        const startYaw = Math.sin(1.6 * Math.PI + 0.55) * 0.56;
        const startElev = 0.36 + Math.cos(1.2 * Math.PI) * 0.14;
        yaw = THREE.MathUtils.lerp(startYaw, 0.0, e);
        elev = THREE.MathUtils.lerp(startElev, 0.0, e);
        dist = THREE.MathUtils.lerp(baseDist * 1.0, baseDist * 0.86, e);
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
        eyebrowText: `${moveShown} / ${totalMoves} GIROS · ${dim}×${dim}×${dim}`,
        headlineText: isReveal ? 'CUBO RESUELTO' : `${Math.round(rawP * 100)}% ARMADO`,
        highlightHeadline: isReveal,
        milestonePop: isReveal ? Math.max(0, 1 - (timeSec - activeDur) * 2.8) : 0,
      };
    },
    onLiveAudioTick: ({ curTime, durationSec, holdSec, soundVol }) => {
      if (soundVol <= 1 || solveMoves.length === 0) return;
      const activeDur = Math.max(0.2, durationSec - holdSec);
      if (curTime >= activeDur) return;
      const moveIdx = Math.floor((curTime / activeDur) * solveMoves.length);
      if (moveIdx !== lastClickMove) {
        lastClickMove = moveIdx;
        playSoftClick({
          freq: 420 + ((moveIdx * 97) % 280),
          decaySec: 0.036,
          gain: (soundVol / 100) * 0.052,
          type: 'triangle',
        });
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 349.23),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol, params }) => {
      const activeDur = Math.max(1, durationSec - holdSec);
      const moves = Math.max(16, Math.min(120, Math.round(Number(params.scrambleMoves ?? 56))));
      return renderOfflineImpulseTrack({
        durationSec,
        holdSec,
        soundVol,
        baseHz: 460,
        eventDensityPerSec: Math.min(6, Math.max(1, moves / activeDur)),
        wave: 'triangle',
        chordBaseHz: 349.23,
      });
    },
    dispose: () => {
      if (scene && renderer) {
        disposeSceneAndRenderer({
          scene,
          renderer,
          sharedTextures: stickerTex ? [stickerTex] : [],
        });
      }
      envRT?.dispose();
      pmrem?.dispose();
      renderer = null;
      pmrem = null;
      envRT = null;
      scene = null;
      camera = null;
      bodyMesh = null;
      stickerMesh = null;
      bodyGeo = null;
      bodyMat = null;
      stickerGeo = null;
      stickerMat = null;
      stickerTex = null;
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
    'Un solo cubo Rubik gigante N×N×N que inicia mezclado y se arma solo mediante giros reales de 90° por capas hasta revelar tu imagen en la cara frontal.',
  generateLabel: 'Armar cubo 3D',
  compareRightTitle: 'CUBO RESUELTO',
  exportPrefix: 'rubikcube',
  subjectNoun: 'cubo Rubik gigante',
  defaultTopText: '¿RECONOCES\nEL CUBO?',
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
    'activeDuration',
  ],
  defaultParams: {
    cubeDim: 32,
    scrambleMoves: 56,
    palette: 'full_color',
    ditherMethod: 'error_diffusion',
    ditherGrain: 0.42,
    saturation: 1.12,
    activeDuration: 38,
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
      max: 52,
      step: 2,
      format: (v) => `${v}×${v}×${v}`,
    },
    {
      kind: 'slider',
      key: 'scrambleMoves',
      label: 'Giros de mezcla',
      min: 16,
      max: 120,
      step: 2,
    },
    {
      kind: 'slider',
      key: 'activeDuration',
      label: 'Duración animación',
      min: 12,
      max: 90,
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
