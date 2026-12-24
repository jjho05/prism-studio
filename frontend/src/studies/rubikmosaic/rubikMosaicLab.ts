import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { playRevealChord, playSoftClick, renderOfflineImpulseTrack } from '../../shared/lab/audioUtils';
import { DITHER_METHOD_OPTIONS, quantizeRgbPalette, type DitherMethod } from '../../shared/lab/dither';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';
import { disposeSceneAndRenderer } from '../../shared/threeDispose';
import { wasmRubikKmeans } from '../../shared/wasm/prismCore';

type RubikPaletteId = 'adaptive_6' | 'wca_classic' | 'wca_no_green' | 'high_contrast' | 'pastel_pop';
type RubikOrder = 'cubes' | 'diagonal' | 'center_out' | 'random';

const FIXED_PALETTES: Record<Exclude<RubikPaletteId, 'adaptive_6'>, string[]> = {
  wca_classic: ['#f8fafc', '#ffd500', '#ff5800', '#c41e3a', '#009b48', '#0046ad'],
  wca_no_green: ['#f8fafc', '#ffd500', '#ff5800', '#c41e3a', '#0046ad'],
  high_contrast: ['#f8fafc', '#ffd500', '#ff5800', '#b71234', '#0046ad', '#14161c'],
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

/**
 * Deterministic 6-color k-means clustering extracting the optimal adaptive cube-sticker palette
 * directly from the photo (anchors darkest shadow + brightest highlight so likeness stays razor-sharp!).
 */
function extractAdaptivePalette(rgb: Float32Array, pixelCount: number, k = 6): Array<[number, number, number]> {
  const wasmPal = wasmRubikKmeans(rgb, pixelCount, k);
  if (wasmPal) return wasmPal;
  const stride = Math.max(1, Math.floor(pixelCount / 900));
  const samples: Array<[number, number, number]> = [];
  for (let i = 0; i < pixelCount; i += stride) {
    const o = i * 3;
    samples.push([rgb[o], rgb[o + 1], rgb[o + 2]]);
  }
  if (samples.length < k) {
    return FIXED_PALETTES.wca_classic.map(hexToRgb);
  }

  // Deterministic farthest-point seeding (k-means++) so bright sky doesn't hog 3 of the 6 stickers!
  // Anchor darkest shadow first, then greedily pick the sample farthest in perceptual RGB from chosen centroids.
  let darkIdx = 0;
  let minLum = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const l = 0.299 * samples[i][0] + 0.587 * samples[i][1] + 0.114 * samples[i][2];
    if (l < minLum) { minLum = l; darkIdx = i; }
  }
  const centroids: Array<[number, number, number]> = [[samples[darkIdx][0], samples[darkIdx][1], samples[darkIdx][2]]];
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
      if (nearest > bestScore) { bestScore = nearest; bestIdx = i; }
    }
    centroids.push([samples[bestIdx][0], samples[bestIdx][1], samples[bestIdx][2]]);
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
        if (d < bestD) { bestD = d; best = c; }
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

  // Gently polish contrast so stickers look like crisp physical enamel/vinyl hues
  return centroids.map(([r, g, b]) => [
    Math.max(8, Math.min(248, Math.round(r))),
    Math.max(8, Math.min(248, Math.round(g))),
    Math.max(8, Math.min(248, Math.round(b))),
  ]);
}

/** Glossy rounded single-sticker texture for front 3×3 tile instances. */
function createStickerTileTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#08090d';
  ctx.fillRect(0, 0, s, s);

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(8, 8, s - 16, s - 16, 20);
  ctx.fill();

  // Molded subtle dome sheen
  const g = ctx.createLinearGradient(0, 10, s, s - 10);
  g.addColorStop(0, 'rgba(255,255,255,0.0)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(8, 8, s - 16, s - 16, 20);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Full 3×3 Rubik sticker-grid texture for the 5 side/back faces of every real 1:1:1 cube body! */
function createSideGridTexture(palette: ReadonlyArray<[number, number, number]>, seedOffset: number): THREE.CanvasTexture {
  const s = 192;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090a0e';
  ctx.fillRect(0, 0, s, s);

  const cell = s / 3;
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 3; col++) {
      const idx = (r * 5 + col * 3 + seedOffset) % palette.length;
      const [rr, gg, bb] = palette[idx];
      ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
      ctx.beginPath();
      ctx.roundRect(col * cell + 5, r * cell + 5, cell - 10, cell - 10, 9);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function quantizeToRubik(opts: {
  sourceCanvas: HTMLCanvasElement;
  cubesX: number;
  paletteId: RubikPaletteId;
  ditherMethod: DitherMethod;
  ditherGrain: number;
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
  const cubesX = Math.max(8, Math.min(26, Math.round(opts.cubesX)));
  const cubesY = Math.max(8, Math.min(26, Math.round(cubesX / Math.max(0.45, Math.min(2.2, aspect)))));
  const tilesX = cubesX * 3;
  const tilesY = cubesY * 3;
  const N = tilesX * tilesY;

  const tmp = document.createElement('canvas');
  tmp.width = tilesX;
  tmp.height = tilesY;
  const tCtx = tmp.getContext('2d', { willReadFrequently: true })!;
  tCtx.drawImage(opts.sourceCanvas, 0, 0, tilesX, tilesY);
  const img = tCtx.getImageData(0, 0, tilesX, tilesY).data;

  const rgb = new Float32Array(N * 3);
  const sat = Math.max(0.6, Math.min(1.8, opts.saturation));
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    const r = img[o];
    const g = img[o + 1];
    const b = img[o + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    rgb[i * 3] = Math.max(0, Math.min(255, lum + (r - lum) * sat));
    rgb[i * 3 + 1] = Math.max(0, Math.min(255, lum + (g - lum) * sat));
    rgb[i * 3 + 2] = Math.max(0, Math.min(255, lum + (b - lum) * sat));
  }

  const palRgb = opts.paletteId === 'adaptive_6'
    ? extractAdaptivePalette(rgb, N, 6)
    : FIXED_PALETTES[opts.paletteId].map(hexToRgb);

  const targetIdx = quantizeRgbPalette({
    rgb,
    width: tilesX,
    height: tilesY,
    palette: palRgb,
    method: opts.ditherMethod,
    grainStrength: opts.ditherGrain,
  });

  const scrambledIdx = new Uint8Array(N);
  for (let y = 0; y < tilesY; y++) {
    for (let x = 0; x < tilesX; x++) {
      const i = y * tilesX + x;
      scrambledIdx[i] = (x * 7 + y * 13 + targetIdx[i] * 3 + Math.floor((x * y) / 5)) % palRgb.length;
    }
  }

  return { tilesX, tilesY, cubesX, cubesY, targetIdx, scrambledIdx, paletteRgb: palRgb };
}

function createRubikMosaicRenderer(): LabRendererHandle {
  let renderer: THREE.WebGLRenderer | null = null;
  let pmrem: THREE.PMREMGenerator | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let rackGroup: THREE.Group | null = null;
  let cubeBodyMesh: THREE.InstancedMesh | null = null;
  let tileMesh: THREE.InstancedMesh | null = null;
  let cubeGeo: THREE.BoxGeometry | null = null;
  let cubeMats: THREE.Material[] = [];
  let tileGeo: THREE.BoxGeometry | null = null;
  let tileMat: THREE.MeshPhysicalMaterial | null = null;
  let stickerTex: THREE.CanvasTexture | null = null;
  let sideTextures: THREE.CanvasTexture[] = [];

  let tilesX = 0;
  let tilesY = 0;
  let cubesX = 0;
  let cubesY = 0;
  let targetIdx: Uint8Array = new Uint8Array(0);
  let scrambledIdx: Uint8Array = new Uint8Array(0);
  let paletteRgb: Array<[number, number, number]> = [];
  let cubeBuildOrder: Float32Array = new Float32Array(0);
  let cubeSolveOrder: Float32Array = new Float32Array(0);
  let cubeTwistAxis: Uint8Array = new Uint8Array(0);
  let cubeSize = 0.56;
  let cubeGap = 0.024;
  let worldW = 10;
  let worldH = 10;
  let lastClickBucket = -1;

  const cubeMat4 = new THREE.Matrix4();
  const cubeObj = new THREE.Object3D();
  const localTileObj = new THREE.Object3D();
  const worldTileMat4 = new THREE.Matrix4();
  const colorTmp = new THREE.Color();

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
      renderer.toneMappingExposure = 1.04;
    }
    renderer.setSize(w, h, false);
    renderer.setPixelRatio(1);

    if (!scene) {
      scene = new THREE.Scene();
      scene.background = new THREE.Color('#0c0e14');
      camera = new THREE.PerspectiveCamera(35, w / Math.max(1, h), 0.1, 160);

      pmrem = new THREE.PMREMGenerator(renderer);
      envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.65;

      scene.add(new THREE.HemisphereLight('#f8fafc', '#181c28', 0.95));
      const key = new THREE.DirectionalLight('#fff8ed', 2.0);
      key.position.set(11, 14, 18);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -12;
      key.shadow.camera.right = 12;
      key.shadow.camera.top = 12;
      key.shadow.camera.bottom = -12;
      key.shadow.bias = -0.0004;
      scene.add(key);

      const rim = new THREE.DirectionalLight('#dbeafe', 0.72);
      rim.position.set(-12, -5, 10);
      scene.add(rim);

      rackGroup = new THREE.Group();
      scene.add(rackGroup);
    }

    if (camera) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }
  };

  const rebuildRackFrame = () => {
    if (!rackGroup) return;
    const disposedMats = new Set<THREE.Material>();
    while (rackGroup.children.length > 0) {
      const ch = rackGroup.children[0] as THREE.Mesh;
      ch.geometry?.dispose();
      const mat = ch.material as THREE.Material | undefined;
      if (mat && !disposedMats.has(mat)) {
        disposedMats.add(mat);
        mat.dispose();
      }
      rackGroup.remove(ch);
    }

    const pad = 0.28;
    const fw = worldW + pad * 2;
    const fh = worldH + pad * 2;
    const backDepth = cubeSize * 1.15;
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#12151e',
      roughness: 0.48,
      metalness: 0.42,
    });

    // Rear backing plate holding the 3D cubes
    const backMesh = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, 0.2), frameMat);
    backMesh.position.z = -backDepth * 0.5 - 0.1;
    backMesh.receiveShadow = true;
    rackGroup.add(backMesh);

    // 4 subtle anodized aluminum bezel rails around the mosaic perimeter
    const railD = cubeSize * 0.72;
    const railZ = -cubeSize * 0.22;
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(fw, pad, railD), frameMat);
    topRail.position.set(0, fh * 0.5 - pad * 0.5, railZ);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(fw, pad, railD), frameMat);
    botRail.position.set(0, -fh * 0.5 + pad * 0.5, railZ);
    const leftRail = new THREE.Mesh(new THREE.BoxGeometry(pad, fh, railD), frameMat);
    leftRail.position.set(-fw * 0.5 + pad * 0.5, 0, railZ);
    const rightRail = new THREE.Mesh(new THREE.BoxGeometry(pad, fh, railD), frameMat);
    rightRail.position.set(fw * 0.5 - pad * 0.5, 0, railZ);
    rackGroup.add(topRail, botRail, leftRail, rightRail);
  };

  const rebuildMeshes = () => {
    if (!scene) return;
    if (cubeBodyMesh) {
      scene.remove(cubeBodyMesh);
      cubeBodyMesh.dispose();
      cubeBodyMesh = null;
    }
    if (tileMesh) {
      scene.remove(tileMesh);
      tileMesh.dispose();
      tileMesh = null;
    }
    cubeGeo?.dispose();
    tileGeo?.dispose();
    for (const m of cubeMats) m.dispose();
    cubeMats = [];
    tileMat?.dispose();
    stickerTex?.dispose();
    for (const st of sideTextures) st.dispose();
    sideTextures = [];

    const totalCubes = cubesX * cubesY;
    const totalTiles = tilesX * tilesY;
    if (totalCubes === 0) return;

    // ─── Layer 1: TRUE 1:1:1 FULL-DEPTH 3D RUBIK'S CUBES (side = depth = cubeSize!) ───
    cubeGeo = new THREE.BoxGeometry(cubeSize, cubeSize, cubeSize);
    const blackCoreMat = new THREE.MeshPhysicalMaterial({
      color: '#0a0b10',
      roughness: 0.36,
      metalness: 0.14,
      clearcoat: 0.35,
    });
    sideTextures = [0, 1, 2, 3, 4].map((seed) => createSideGridTexture(paletteRgb, seed * 2 + 1));
    const sideMats = sideTextures.map(
      (tex) =>
        new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: tex,
          roughness: 0.22,
          metalness: 0.06,
          clearcoat: 0.65,
          clearcoatRoughness: 0.16,
        }),
    );
    // BoxGeometry face order: +X, -X, +Y, -Y, +Z (covered by live tiles!), -Z
    cubeMats = [sideMats[0], sideMats[1], sideMats[2], sideMats[3], blackCoreMat, sideMats[4]];
    cubeBodyMesh = new THREE.InstancedMesh(cubeGeo, cubeMats, totalCubes);
    cubeBodyMesh.castShadow = totalCubes <= 400;
    cubeBodyMesh.receiveShadow = true;
    scene.add(cubeBodyMesh);

    // ─── Layer 2: Glossy raised 3×3 front stickers mounted flush on each cube's +Z face ───
    stickerTex = createStickerTileTexture();
    const stickerStep = cubeSize / 3;
    tileGeo = new THREE.BoxGeometry(stickerStep * 0.96, stickerStep * 0.96, cubeSize * 0.055);
    tileMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: stickerTex,
      roughness: 0.16,
      metalness: 0.05,
      clearcoat: 0.72,
      clearcoatRoughness: 0.12,
    });
    tileMesh = new THREE.InstancedMesh(tileGeo, tileMat, totalTiles);
    scene.add(tileMesh);
  };

  return {
    getBaseDurationSec: (params, holdSec) => Math.max(12, Math.min(40, Number(params.activeDuration ?? 20))) + holdSec,
    getSummaryMeta: () =>
      cubesX > 0 ? `${cubesX}×${cubesY} (${(cubesX * cubesY).toLocaleString('en-US')} cubos 3D)` : 'Listo',
    getPhaseLabel: (prog, isReveal) => {
      if (isReveal) return `${(cubesX * cubesY).toLocaleString('en-US')} cubos · 100%`;
      if (prog < 0.28) return 'Apilando cubos 3D';
      return `Resolviendo capas ${Math.round(prog * 100)}%`;
    },
    prepare: (ctx, params) => {
      const q = quantizeToRubik({
        sourceCanvas: ctx.processed.preparedCanvas,
        cubesX: Number(params.cubesX ?? 18),
        paletteId: ((params.palette as RubikPaletteId) || 'adaptive_6'),
        ditherMethod: ((params.ditherMethod as DitherMethod) || 'error_diffusion'),
        ditherGrain: Number(params.ditherGrain ?? 0.44),
        saturation: Number(params.saturation ?? 1.18),
      });
      tilesX = q.tilesX;
      tilesY = q.tilesY;
      cubesX = q.cubesX;
      cubesY = q.cubesY;
      targetIdx = q.targetIdx;
      scrambledIdx = q.scrambledIdx;
      paletteRgb = q.paletteRgb;

      const orderMode = (params.order as RubikOrder) || 'cubes';
      const totalCubes = cubesX * cubesY;
      cubeBuildOrder = new Float32Array(totalCubes);
      cubeSolveOrder = new Float32Array(totalCubes);
      cubeTwistAxis = new Uint8Array(totalCubes);

      for (let cy = 0; cy < cubesY; cy++) {
        const v = cy / Math.max(1, cubesY - 1);
        for (let cx = 0; cx < cubesX; cx++) {
          const u = cx / Math.max(1, cubesX - 1);
          const ci = cy * cubesX + cx;
          const jitter = ((cx * 53 + cy * 97) % 19) / 190;
          // Act 1: build bottom-up / left-right like assembling a physical mural rack!
          cubeBuildOrder[ci] = Math.min(0.95, (1 - v) * 0.68 + u * 0.24 + jitter * 0.4);
          cubeTwistAxis[ci] = (cx + cy) % 3;

          if (orderMode === 'diagonal') {
            cubeSolveOrder[ci] = Math.min(0.95, u * 0.46 + v * 0.46 + jitter * 0.5);
          } else if (orderMode === 'center_out') {
            cubeSolveOrder[ci] = Math.min(0.95, Math.hypot(u - 0.5, v - 0.5) * 1.25 + jitter * 0.4);
          } else if (orderMode === 'random') {
            cubeSolveOrder[ci] = ((cx * 73 + cy * 137) % 100) / 108;
          } else {
            cubeSolveOrder[ci] = Math.min(0.95, v * 0.72 + u * 0.22 + jitter * 0.25);
          }
        }
      }

      const maxDim = Math.max(cubesX, cubesY);
      const cellPitch = 10.2 / maxDim;
      cubeGap = cellPitch * 0.055;
      cubeSize = cellPitch - cubeGap;
      worldW = cubesX * cellPitch;
      worldH = cubesY * cellPitch;

      ensureScene(ctx.width, ctx.height);
      rebuildRackFrame();
      rebuildMeshes();
      lastClickBucket = -1;
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, params, isPreview }) => {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      if (!ctx || cubesX === 0) {
        return { eyebrowText: 'RUBIKMOSAIC 3D', headlineText: 'LISTO' };
      }
      if (!renderer || !scene || !camera) {
        ensureScene(w, h);
        rebuildRackFrame();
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
      const pitch = cubeSize + cubeGap;
      const stickerStep = cubeSize / 3;
      const totalCubes = cubesX * cubesY;
      let solvedCubes = 0;

      if (cubeBodyMesh && tileMesh) {
        for (let cy = 0; cy < cubesY; cy++) {
          const baseY = ((cubesY - 1) * 0.5 - cy) * pitch;
          for (let cx = 0; cx < cubesX; cx++) {
            const baseX = (cx - (cubesX - 1) * 0.5) * pitch;
            const ci = cy * cubesX + cx;

            // Act 1 (0 -> 0.28): Real 3D cubes fly in & snap into the rack!
            const buildT = isPreview ? 1 : Math.max(0, Math.min(1, (rawP - cubeBuildOrder[ci] * 0.22) / 0.08));
            const buildEase = 1 - Math.pow(1 - buildT, 3);
            const dropZ = (1 - buildEase) * 4.5;
            const dropScale = buildT <= 0.001 ? 0.0001 : Math.min(1, 0.35 + buildEase * 0.65);

            // Act 2 (0.28 -> 0.86): Cube pops forward, twists mechanically in 3D, locks solved!
            const solveLocal = isPreview
              ? 1
              : Math.max(0, Math.min(1, (rawP - (0.28 + cubeSolveOrder[ci] * 0.50)) / 0.11));
            if (solveLocal >= 0.96) solvedCubes++;

            const popZ = isPreview ? 0 : Math.sin(solveLocal * Math.PI) * cubeSize * 0.72;
            // Mechanical speedcube 3-step snap rotation (2π full turn back to exact front face!)
            let rotX = 0, rotY = 0, rotZ = 0;
            if (!isPreview && solveLocal > 0 && solveLocal < 1) {
              const turn = Math.pow(solveLocal, 0.85) * Math.PI * 2;
              const axis = cubeTwistAxis[ci];
              if (axis === 0) rotY = turn;
              else if (axis === 1) rotX = turn;
              else rotZ = Math.sin(solveLocal * Math.PI) * Math.PI * 0.5;
            }
            // Add slight wobble during arrival in Act 1
            const arrivalTwist = (1 - buildEase) * 0.65;

            cubeObj.position.set(baseX, baseY, dropZ + popZ);
            cubeObj.rotation.set(rotX + arrivalTwist * 0.4, rotY + arrivalTwist * 0.6, rotZ);
            cubeObj.scale.set(dropScale, dropScale, dropScale);
            cubeObj.updateMatrix();
            cubeMat4.copy(cubeObj.matrix);
            cubeBodyMesh.setMatrixAt(ci, cubeMat4);

            // Update the 9 glossy front stickers STRICTLY attached to this physical cube's +Z face!
            const stageStep = isPreview ? 3 : Math.floor(solveLocal * 3);
            for (let sy = 0; sy < 3; sy++) {
              const ty = cy * 3 + sy;
              for (let sx = 0; sx < 3; sx++) {
                const tx = cx * 3 + sx;
                const ti = ty * tilesX + tx;

                localTileObj.position.set(
                  (sx - 1) * stickerStep,
                  (1 - sy) * stickerStep,
                  cubeSize * 0.5 + cubeSize * 0.02,
                );
                localTileObj.rotation.set(0, 0, 0);
                localTileObj.scale.set(1, 1, 1);
                localTileObj.updateMatrix();
                worldTileMat4.multiplyMatrices(cubeMat4, localTileObj.matrix);
                tileMesh.setMatrixAt(ti, worldTileMat4);

                let cIdx: number;
                if (stageStep >= 2) {
                  cIdx = targetIdx[ti];
                } else if (stageStep === 1) {
                  // Mid-solve cycling colors across real palette
                  cIdx = (scrambledIdx[ti] + sx + sy * 2 + 1) % paletteRgb.length;
                } else {
                  cIdx = scrambledIdx[ti];
                }
                const rgb = paletteRgb[cIdx];
                colorTmp.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
                tileMesh.setColorAt(ti, colorTmp);
              }
            }
          }
        }
        cubeBodyMesh.instanceMatrix.needsUpdate = true;
        tileMesh.instanceMatrix.needsUpdate = true;
        if (tileMesh.instanceColor) tileMesh.instanceColor.needsUpdate = true;
      }

      // Dramatic 3/4 gallery angle showing TRUE 1:1:1 cubic depth -> crisp frontal hero reveal!
      const camZoom = Number(params.camZoom ?? 1.0);
      const isPortrait = h > w * 1.1;
      const aspect = w / Math.max(1, h);
      const tanHalfFov = Math.tan(THREE.MathUtils.degToRad((camera?.fov ?? 36) * 0.5));
      const safeW = isPortrait ? 0.78 : 0.72;
      const safeH = isPortrait ? 0.54 : 0.62;
      const dW = (worldW * 0.5) / (tanHalfFov * aspect * safeW);
      const dH = (worldH * 0.5) / (tanHalfFov * safeH);
      const fitDist = Math.max(dW, dH);
      const finalDist = fitDist / Math.max(0.75, Math.min(1.4, camZoom));

      let yaw = 0, camPitch = 0, dist = finalDist;
      if (!isPreview && rawP < 0.28) {
        const u = rawP / 0.28;
        yaw = 0.72 - u * 0.14;
        camPitch = -0.32 + u * 0.08;
        dist = finalDist * 0.92;
      } else if (!isPreview && rawP < 0.90) {
        const u = (rawP - 0.28) / 0.62;
        const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        yaw = THREE.MathUtils.lerp(0.58, 0.0, e);
        camPitch = THREE.MathUtils.lerp(-0.24, 0.0, e);
        dist = THREE.MathUtils.lerp(finalDist * 0.94, finalDist, e);
      }

      camera!.position.set(
        Math.sin(yaw) * Math.cos(camPitch) * dist,
        Math.sin(camPitch) * dist,
        Math.cos(yaw) * Math.cos(camPitch) * dist,
      );
      camera!.lookAt(0, 0, 0);
      renderer!.render(scene!, camera!);
      ctx.drawImage(renderer!.domElement, 0, 0, w, h);

      const isReveal = rawP >= 0.999;
      return {
        eyebrowText: `${solvedCubes.toLocaleString('en-US')} / ${totalCubes.toLocaleString('en-US')} CUBOS 3D`,
        headlineText: isReveal
          ? 'MOSAICO COMPLETADO'
          : rawP < 0.28
            ? 'ARMANDO PARED 3D'
            : `${Math.round(rawP * 100)}% RESUELTO`,
        highlightHeadline: isReveal,
        milestonePop: isReveal ? Math.max(0, 1 - (timeSec - activeDur) * 2.8) : 0,
      };
    },
    onLiveAudioTick: ({ curTime, durationSec, holdSec, soundVol }) => {
      if (soundVol <= 1 || cubesX === 0) return;
      const activeDur = Math.max(0.2, durationSec - holdSec);
      if (curTime >= activeDur) return;
      const prog = curTime / activeDur;
      const density = prog < 0.28 ? 11 : 22;
      const bucket = Math.floor(curTime * density);
      if (bucket !== lastClickBucket) {
        lastClickBucket = bucket;
        playSoftClick({
          freq: (prog < 0.28 ? 380 : 520) + ((bucket * 127) % 340),
          decaySec: 0.032,
          gain: (soundVol / 100) * 0.04,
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
        baseHz: 480,
        eventDensityPerSec: 18,
        wave: 'triangle',
        chordBaseHz: 349.23,
      }),
    dispose: () => {
      if (scene && renderer) {
        disposeSceneAndRenderer({
          scene,
          renderer,
          sharedTextures: [...(stickerTex ? [stickerTex] : []), ...sideTextures],
        });
      }
      envRT?.dispose();
      pmrem?.dispose();
      renderer = null;
      pmrem = null;
      envRT = null;
      scene = null;
      camera = null;
      rackGroup = null;
      cubeBodyMesh = null;
      tileMesh = null;
      cubeGeo = null;
      cubeMats = [];
      tileGeo = null;
      tileMat = null;
      stickerTex = null;
      sideTextures = [];
    },
  };
}

export const RUBIK_MOSAIC_LAB: LabDefinition = {
  id: 'rubikmosaic',
  studyId: 'rubikmosaic',
  displayName: 'RubikMosaic 3D',
  shortName: 'RubikMosaic',
  badge: 'Cubos 3×3 Reales',
  accent: '#ec4899',
  emptyTitle: 'Espacio de trabajo RubikMosaic 3D',
  emptyDescription:
    'Cubos Rubik 3×3 reales (1:1:1 de profundidad) con paleta adaptada a tu imagen (k-means 6 tonos) o WCA clásica. Se apilan en el bastidor y giran en 3D hasta completar el mural.',
  generateLabel: 'Armar mural 3×3',
  compareRightTitle: 'MURAL RUBIK 3D',
  exportPrefix: 'rubikmosaic',
  subjectNoun: 'mosaico de cubos',
  defaultTopText: '¿RECONOCES\nEL MOSAICO?',
  defaultWatermark: '@rubikmosaic.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#0c0e14',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: '1:1',
  defaultHoldSec: 4.0,
  defaultSoundVol: 72,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 520,
  rebuildKeys: ['cubesX', 'palette', 'ditherMethod', 'ditherGrain', 'saturation', 'order', 'activeDuration'],
  defaultParams: {
    cubesX: 18,
    palette: 'adaptive_6',
    ditherMethod: 'error_diffusion',
    ditherGrain: 0.44,
    order: 'cubes',
    saturation: 1.18,
    activeDuration: 20,
    camZoom: 1.0,
  },
  controls: [
    {
      kind: 'select',
      key: 'palette',
      label: 'Paleta de stickers',
      options: [
        { value: 'adaptive_6', label: 'Adaptada a tu imagen (6 tonos k-means)' },
        { value: 'wca_no_green', label: 'WCA sin Verde (ideal retratos)' },
        { value: 'wca_classic', label: 'Clásica WCA (6 colores)' },
        { value: 'high_contrast', label: 'Alto contraste (incluye Negro)' },
        { value: 'pastel_pop', label: 'Speedcube pastel' },
      ],
    },
    {
      kind: 'select',
      key: 'ditherMethod',
      label: 'Algoritmo (Roman-/mosaic)',
      options: DITHER_METHOD_OPTIONS,
    },
    {
      kind: 'slider',
      key: 'ditherGrain',
      label: 'Grano de tramado',
      min: 0.1,
      max: 1.0,
      step: 0.05,
      format: (v) => `${Math.round(v * 100)}%`,
      visibleWhen: (p) => p.ditherMethod !== 'closest' && p.ditherMethod !== 'gradient',
    },
    {
      kind: 'slider',
      key: 'cubesX',
      label: 'Cubos por fila (1:1:1)',
      min: 8,
      max: 24,
      step: 1,
    },
    {
      kind: 'select',
      key: 'order',
      label: 'Secuencia de giro',
      options: [
        { value: 'cubes', label: 'Fila por fila' },
        { value: 'center_out', label: 'Centro hacia afuera' },
        { value: 'diagonal', label: 'Ola diagonal' },
        { value: 'random', label: 'Aleatorio' },
      ],
    },
    {
      kind: 'slider',
      key: 'activeDuration',
      label: 'Duración animación',
      min: 12,
      max: 40,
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
  createRenderer: createRubikMosaicRenderer,
};
