import * as THREE from 'three';
import { playRevealChord, playSoftClick, renderOfflineImpulseTrack } from '../../shared/lab/audioUtils';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';
import { disposeSceneAndRenderer } from '../../shared/threeDispose';

type RubikPaletteId = 'wca_classic' | 'high_contrast' | 'pastel_pop';
type RubikOrder = 'cubes' | 'diagonal' | 'random';

const RUBIK_PALETTES: Record<RubikPaletteId, string[]> = {
  // Real classic 6-color WCA Rubik's cube palette
  wca_classic: ['#f8fafc', '#ffd500', '#ff5800', '#c41e3a', '#009b48', '#0046ad'],
  // High-contrast gallery cube (swaps green for obsidian black — killer for dark portraits!)
  high_contrast: ['#f8fafc', '#ffd500', '#ff5800', '#b71234', '#0046ad', '#14161c'],
  // Soft modern matte speedcube tones
  pastel_pop: ['#fff8f0', '#fde047', '#fb923c', '#f43f5e', '#10b981', '#38bdf8'],
};

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

/** Perceptual redmean color distance for sharp Rubik's skin-tone & shadow matching. */
function pickClosestPaletteIndex(r: number, g: number, b: number, pal: Array<[number, number, number]>): number {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < pal.length; i++) {
    const [pr, pg, pb] = pal[i];
    const rMean = (r + pr) * 0.5;
    const dr = r - pr;
    const dg = g - pg;
    const db = b - pb;
    const d = (2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

/** Glossy rounded sticker tile texture giving unmistakable physical Rubik's sheen & rounded black edge. */
function createStickerTileTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#09090d';
  ctx.fillRect(0, 0, s, s);

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(9, 9, s - 18, s - 18, 20);
  ctx.fill();

  // Subtle plastic bevel inner sheen
  const g = ctx.createLinearGradient(0, 10, s, s - 10);
  g.addColorStop(0, 'rgba(255,255,255,0.0)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(9, 9, s - 18, s - 18, 20);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function quantizeToRubik(opts: {
  sourceCanvas: HTMLCanvasElement;
  cubesX: number;
  paletteId: RubikPaletteId;
  dither: boolean;
  saturation: number;
}): {
  tilesX: number;
  tilesY: number;
  cubesX: number;
  cubesY: number;
  targetIdx: Uint8Array;
  scrambledIdx: Uint8Array;
  paletteRgb: Array<[number, number, number]>;
} {
  const aspect = opts.sourceCanvas.width / Math.max(1, opts.sourceCanvas.height);
  const cubesX = Math.max(8, Math.min(28, Math.round(opts.cubesX)));
  const cubesY = Math.max(8, Math.min(28, Math.round(cubesX / Math.max(0.45, Math.min(2.2, aspect)))));
  const tilesX = cubesX * 3;
  const tilesY = cubesY * 3;
  const N = tilesX * tilesY;
  const palRgb = RUBIK_PALETTES[opts.paletteId].map(hexToRgb);

  const tmp = document.createElement('canvas');
  tmp.width = tilesX;
  tmp.height = tilesY;
  const tCtx = tmp.getContext('2d', { willReadFrequently: true })!;
  tCtx.drawImage(opts.sourceCanvas, 0, 0, tilesX, tilesY);
  const img = tCtx.getImageData(0, 0, tilesX, tilesY).data;

  const bufR = new Float32Array(N);
  const bufG = new Float32Array(N);
  const bufB = new Float32Array(N);
  const sat = Math.max(0.6, Math.min(1.8, opts.saturation));

  for (let i = 0; i < N; i++) {
    const o = i * 4;
    const r = img[o];
    const g = img[o + 1];
    const b = img[o + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    bufR[i] = Math.max(0, Math.min(255, lum + (r - lum) * sat));
    bufG[i] = Math.max(0, Math.min(255, lum + (g - lum) * sat));
    bufB[i] = Math.max(0, Math.min(255, lum + (b - lum) * sat));
  }

  const targetIdx = new Uint8Array(N);
  const scrambledIdx = new Uint8Array(N);
  const errScale = opts.dither ? 0.42 : 0;

  for (let y = 0; y < tilesY; y++) {
    for (let x = 0; x < tilesX; x++) {
      const i = y * tilesX + x;
      const r = Math.max(0, Math.min(255, bufR[i]));
      const g = Math.max(0, Math.min(255, bufG[i]));
      const b = Math.max(0, Math.min(255, bufB[i]));
      const best = pickClosestPaletteIndex(r, g, b, palRgb);
      targetIdx[i] = best;
      scrambledIdx[i] = (x * 7 + y * 13 + best * 3 + Math.floor((x * y) / 5)) % palRgb.length;

      if (errScale > 0) {
        const er = (r - palRgb[best][0]) * errScale;
        const eg = (g - palRgb[best][1]) * errScale;
        const eb = (b - palRgb[best][2]) * errScale;
        const spread = (ni: number, w: number) => {
          bufR[ni] += er * w;
          bufG[ni] += eg * w;
          bufB[ni] += eb * w;
        };
        if (x + 1 < tilesX) spread(i + 1, 7 / 16);
        if (y + 1 < tilesY) {
          if (x > 0) spread(i + tilesX - 1, 3 / 16);
          spread(i + tilesX, 5 / 16);
          if (x + 1 < tilesX) spread(i + tilesX + 1, 1 / 16);
        }
      }
    }
  }

  return { tilesX, tilesY, cubesX, cubesY, targetIdx, scrambledIdx, paletteRgb: palRgb };
}

function createRubikMosaicRenderer(): LabRendererHandle {
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let boardMesh: THREE.Mesh | null = null;
  let tileMesh: THREE.InstancedMesh | null = null;
  let tileGeo: THREE.BoxGeometry | null = null;
  let tileMat: THREE.MeshStandardMaterial | null = null;
  let stickerTex: THREE.CanvasTexture | null = null;

  let tilesX = 0;
  let tilesY = 0;
  let cubesX = 0;
  let cubesY = 0;
  let targetIdx: Uint8Array = new Uint8Array(0);
  let scrambledIdx: Uint8Array = new Uint8Array(0);
  let paletteRgb: Array<[number, number, number]> = [];
  let orderData: Float32Array = new Float32Array(0);
  let worldW = 10;
  let worldH = 10;
  let stepSize = 0.25;
  let lastClickBucket = -1;

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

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
      scene.background = new THREE.Color('#0c0a12');
      camera = new THREE.PerspectiveCamera(34, w / Math.max(1, h), 0.1, 140);

      scene.add(new THREE.HemisphereLight('#ffffff', '#1e1b2e', 1.15));
      const key = new THREE.DirectionalLight('#fffaf0', 1.7);
      key.position.set(10, 14, 18);
      scene.add(key);
      const fill = new THREE.DirectionalLight('#e0e7ff', 0.6);
      fill.position.set(-12, -4, 12);
      scene.add(fill);

      const boardGeo = new THREE.PlaneGeometry(40, 40);
      const boardMat = new THREE.MeshStandardMaterial({
        color: '#07070a',
        roughness: 0.72,
        metalness: 0.12,
      });
      boardMesh = new THREE.Mesh(boardGeo, boardMat);
      boardMesh.position.z = -0.18;
      scene.add(boardMesh);
    }

    if (camera) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }
  };

  const rebuildMesh = () => {
    if (!scene) return;
    if (tileMesh) {
      scene.remove(tileMesh);
      tileMesh.dispose();
      tileMesh = null;
    }
    tileGeo?.dispose();
    tileMat?.dispose();
    stickerTex?.dispose();

    const total = tilesX * tilesY;
    if (total === 0) return;

    stickerTex = createStickerTileTexture();
    tileGeo = new THREE.BoxGeometry(1, 1, 0.34);
    tileMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: stickerTex,
      roughness: 0.18,
      metalness: 0.08,
    });
    tileMesh = new THREE.InstancedMesh(tileGeo, tileMat, total);
    scene.add(tileMesh);
  };

  return {
    getBaseDurationSec: (_params, holdSec) => 9.8 + holdSec,
    getSummaryMeta: () =>
      cubesX > 0 ? `${cubesX}×${cubesY} (${(cubesX * cubesY).toLocaleString('en-US')} cubos)` : 'Listo',
    getPhaseLabel: (prog, isReveal) =>
      isReveal
        ? `${(cubesX * cubesY).toLocaleString('en-US')} cubos · 100%`
        : `Resolviendo ${Math.round(prog * 100)}%`,
    prepare: (ctx, params) => {
      const q = quantizeToRubik({
        sourceCanvas: ctx.processed.preparedCanvas,
        cubesX: Number(params.cubesX ?? 18),
        paletteId: ((params.palette as RubikPaletteId) || 'wca_classic'),
        dither: Boolean(params.dither ?? true),
        saturation: Number(params.saturation ?? 1.25),
      });
      tilesX = q.tilesX;
      tilesY = q.tilesY;
      cubesX = q.cubesX;
      cubesY = q.cubesY;
      targetIdx = q.targetIdx;
      scrambledIdx = q.scrambledIdx;
      paletteRgb = q.paletteRgb;

      const orderMode = (params.order as RubikOrder) || 'cubes';
      const total = tilesX * tilesY;
      orderData = new Float32Array(total);
      for (let y = 0; y < tilesY; y++) {
        for (let x = 0; x < tilesX; x++) {
          const i = y * tilesX + x;
          const cx = Math.floor(x / 3);
          const cy = Math.floor(y / 3);
          const cubeU = cx / Math.max(1, cubesX - 1);
          const cubeV = cy / Math.max(1, cubesY - 1);
          const jitter = ((x * 53 + y * 97) % 19) / 190;
          if (orderMode === 'diagonal') {
            orderData[i] = Math.min(0.95, x / tilesX * 0.45 + y / tilesY * 0.45 + jitter);
          } else if (orderMode === 'random') {
            orderData[i] = ((x * 73 + y * 137 + cx * 29) % 100) / 105;
          } else {
            orderData[i] = Math.min(0.95, cubeV * 0.62 + cubeU * 0.30 + ((x % 3) + (y % 3)) * 0.015);
          }
        }
      }

      stepSize = 10.6 / Math.max(tilesX, tilesY);
      const cubeGap = stepSize * 0.16;
      worldW = tilesX * stepSize + (cubesX - 1) * cubeGap;
      worldH = tilesY * stepSize + (cubesY - 1) * cubeGap;

      ensureScene(ctx.width, ctx.height);
      rebuildMesh();
      if (boardMesh) {
        boardMesh.scale.set(worldW * 0.025 + 1, worldH * 0.025 + 1, 1);
      }
      lastClickBucket = -1;
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, params, isPreview }) => {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      if (!ctx || tilesX === 0) {
        return { eyebrowText: 'RUBIKMOSAIC 3D', headlineText: 'LISTO' };
      }
      if (!renderer || !scene || !camera) {
        ensureScene(w, h);
        rebuildMesh();
      } else {
        renderer.setSize(w, h, false);
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
      }

      const activeDur = Math.max(0.2, durationSec - holdSec);
      const rawP = isPreview ? 1 : Math.max(0, Math.min(1, timeSec / activeDur));
      const total = tilesX * tilesY;
      const cubeGap = stepSize * 0.16;
      let solvedCount = 0;

      if (tileMesh) {
        for (let y = 0; y < tilesY; y++) {
          const cy = Math.floor(y / 3);
          const wy = ((tilesY - 1) * 0.5 - y) * stepSize + ((cubesY - 1) * 0.5 - cy) * cubeGap;
          for (let x = 0; x < tilesX; x++) {
            const cx = Math.floor(x / 3);
            const wx = (x - (tilesX - 1) * 0.5) * stepSize + (cx - (cubesX - 1) * 0.5) * cubeGap;
            const i = y * tilesX + x;

            const flipP = isPreview ? 1 : Math.max(0, Math.min(1, (rawP * 1.28 - orderData[i]) / 0.28));
            if (flipP >= 0.5) solvedCount++;
            const eased = flipP < 0.5 ? 2 * flipP * flipP : 1 - Math.pow(-2 * flipP + 2, 2) / 2;
            const rotY = (1 - eased) * Math.PI;
            const liftZ = Math.sin(eased * Math.PI) * stepSize * 0.85;

            dummy.position.set(wx, wy, liftZ);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.set(stepSize * 0.96, stepSize * 0.96, 1);
            dummy.updateMatrix();
            tileMesh.setMatrixAt(i, dummy.matrix);

            const colArr = paletteRgb[flipP >= 0.5 ? targetIdx[i] : scrambledIdx[i]];
            colorTmp.setRGB(colArr[0] / 255, colArr[1] / 255, colArr[2] / 255, THREE.SRGBColorSpace);
            tileMesh.setColorAt(i, colorTmp);
          }
        }
        tileMesh.instanceMatrix.needsUpdate = true;
        if (tileMesh.instanceColor) tileMesh.instanceColor.needsUpdate = true;
      }

      // Sweep from 3/4 gallery angle smoothly into crisp frontal view
      const camZoom = Number(params.camZoom ?? 1.0);
      const isPortrait = h > w * 1.1;
      const fitDist = Math.max(worldW, worldH * (w / Math.max(1, h))) * (isPortrait ? 2.85 : 2.55);
      const dist = fitDist / Math.max(0.75, Math.min(1.4, camZoom));
      const orbitP = isPreview ? 1 : Math.min(1, rawP / 0.92);
      const easedCam = orbitP < 0.5 ? 2 * orbitP * orbitP : 1 - Math.pow(-2 * orbitP + 2, 2) / 2;
      const yaw = (1 - easedCam) * 0.58;
      const pitch = (1 - easedCam) * -0.25;

      camera!.position.set(
        Math.sin(yaw) * Math.cos(pitch) * dist,
        Math.sin(pitch) * dist,
        Math.cos(yaw) * Math.cos(pitch) * dist,
      );
      camera!.lookAt(0, 0, 0);
      renderer!.render(scene!, camera!);
      ctx.drawImage(renderer!.domElement, 0, 0, w, h);

      const isReveal = rawP >= 0.999;
      return {
        eyebrowText: `${Math.round((solvedCount / total) * cubesX * cubesY).toLocaleString('en-US')} / ${(cubesX * cubesY).toLocaleString('en-US')} CUBOS`,
        headlineText: isReveal ? 'MOSAICO COMPLETADO' : `${Math.round(rawP * 100)}% RESUELTO`,
        highlightHeadline: isReveal,
        milestonePop: isReveal ? Math.max(0, 1 - (timeSec - activeDur) * 2.8) : 0,
      };
    },
    onLiveAudioTick: ({ curTime, durationSec, holdSec, soundVol }) => {
      if (soundVol <= 1 || cubesX === 0) return;
      if (curTime >= durationSec - holdSec) return;
      const bucket = Math.floor(curTime * 13);
      if (bucket !== lastClickBucket) {
        lastClickBucket = bucket;
        playSoftClick({
          freq: 420 + ((bucket * 119) % 320),
          decaySec: 0.036,
          gain: (soundVol / 100) * 0.044,
          type: 'triangle',
        });
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 349.23),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol }) =>
      renderOfflineImpulseTrack({
        durationSec,
        holdSec,
        soundVol,
        baseHz: 460,
        eventDensityPerSec: 13,
        wave: 'triangle',
        chordBaseHz: 349.23,
      }),
    dispose: () => {
      if (scene && renderer) {
        disposeSceneAndRenderer({
          scene,
          renderer,
          sharedTextures: stickerTex ? [stickerTex] : [],
        });
      }
      renderer = null;
      scene = null;
      camera = null;
      boardMesh = null;
      tileMesh = null;
      tileGeo = null;
      tileMat = null;
      stickerTex = null;
    },
  };
}

export const RUBIK_MOSAIC_LAB: LabDefinition = {
  id: 'rubikmosaic',
  studyId: 'rubikmosaic',
  displayName: 'RubikMosaic 3D',
  shortName: 'RubikMosaic',
  badge: 'Cubos 3×3 Palette',
  accent: '#ec4899',
  emptyTitle: 'Espacio de trabajo RubikMosaic 3D',
  emptyDescription:
    'Cuantiza cualquier fotografía a la paleta clásica de 6 colores de un cubo 3×3 con dithering perceptual y ola de giros 3D. Arrastra una foto, pégala con Cmd/Ctrl+V o prueba un ejemplo.',
  generateLabel: 'Armar mosaico 3×3',
  compareRightTitle: 'MOSAICO 3×3',
  exportPrefix: 'rubikmosaic',
  subjectNoun: 'mosaico de cubos',
  defaultTopText: '¿RECONOCES\nEL MOSAICO?',
  defaultWatermark: '@rubikmosaic.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#0c0a12',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: 'auto',
  defaultHoldSec: 3.5,
  defaultSoundVol: 72,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 520,
  rebuildKeys: ['cubesX', 'palette', 'dither', 'saturation', 'order'],
  defaultParams: {
    cubesX: 22,
    palette: 'wca_classic',
    order: 'cubes',
    saturation: 1.32,
    dither: true,
    camZoom: 1.0,
  },
  controls: [
    {
      kind: 'select',
      key: 'palette',
      label: 'Paleta 6 colores',
      options: [
        { value: 'wca_classic', label: 'Clásica WCA (Blanco/Amarillo/Naranja/Rojo/Verde/Azul)' },
        { value: 'high_contrast', label: 'Alto contraste (incluye Negro)' },
        { value: 'pastel_pop', label: 'Speedcube pastel' },
      ],
    },
    {
      kind: 'slider',
      key: 'cubesX',
      label: 'Cubos por fila (3×3)',
      min: 8,
      max: 26,
      step: 1,
    },
    {
      kind: 'select',
      key: 'order',
      label: 'Patrón de armado',
      options: [
        { value: 'cubes', label: 'Cubo por cubo' },
        { value: 'diagonal', label: 'Ola diagonal' },
        { value: 'random', label: 'Aleatorio' },
      ],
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
    {
      kind: 'toggle',
      key: 'dither',
      label: 'Dithering perceptual',
    },
  ],
  createRenderer: createRubikMosaicRenderer,
};
