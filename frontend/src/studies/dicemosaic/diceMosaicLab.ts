import * as THREE from 'three';
import { playRevealChord, playSoftClick, renderOfflineImpulseTrack } from '../../shared/lab/audioUtils';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';
import { disposeSceneAndRenderer } from '../../shared/threeDispose';

type DiceTheme = 'ivory_black' | 'obsidian_white' | 'casino_red' | 'brass_gold';
type DicePattern = 'wave' | 'spiral' | 'rows';

interface DicePalette {
  bg: string;
  felt: string;
  body: string;
  pip: string;
  accentPip: string;
  invertLum: boolean;
  roughness: number;
  metalness: number;
}

const DICE_PALETTES: Record<DiceTheme, DicePalette> = {
  ivory_black: {
    bg: '#091b18',
    felt: '#12362e',
    body: '#f3efe6',
    pip: '#11141a',
    accentPip: '#c81e2c',
    invertLum: true, // More black pips = darker cell
    roughness: 0.28,
    metalness: 0.04,
  },
  obsidian_white: {
    bg: '#0e1016',
    felt: '#1f2430',
    body: '#17191f',
    pip: '#f4f6fa',
    accentPip: '#f4f6fa',
    invertLum: false, // More white pips = brighter cell
    roughness: 0.30,
    metalness: 0.14,
  },
  casino_red: {
    bg: '#1c0c10',
    felt: '#2d1219',
    body: '#9b1c26',
    pip: '#fff7e6',
    accentPip: '#fde047',
    invertLum: false,
    roughness: 0.20,
    metalness: 0.08,
  },
  brass_gold: {
    bg: '#14110b',
    felt: '#262015',
    body: '#c7a24c',
    pip: '#14110d',
    accentPip: '#14110d',
    invertLum: true,
    roughness: 0.24,
    metalness: 0.65,
  },
};

const PIP_COORDS: Record<number, Array<[number, number]>> = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
  6: [[0.27, 0.23], [0.73, 0.23], [0.27, 0.5], [0.73, 0.5], [0.27, 0.77], [0.73, 0.77]],
};

function createDiceAtlasTexture(pal: DicePalette): THREE.CanvasTexture {
  const tile = 128;
  const c = document.createElement('canvas');
  c.width = tile * 6;
  c.height = tile;
  const ctx = c.getContext('2d')!;

  for (let p = 1; p <= 6; p++) {
    const ox = (p - 1) * tile;
    ctx.fillStyle = pal.body;
    ctx.fillRect(ox, 0, tile, tile);

    // Subtle molded chamfer border
    const grad = ctx.createRadialGradient(
      ox + tile * 0.5,
      tile * 0.5,
      tile * 0.14,
      ox + tile * 0.5,
      tile * 0.5,
      tile * 0.68,
    );
    grad.addColorStop(0, 'rgba(255,255,255,0.08)');
    grad.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = grad;
    ctx.fillRect(ox, 0, tile, tile);

    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 4;
    ctx.strokeRect(ox + 2, 2, tile - 4, tile - 4);

    // Crisp recessed chunky pips (high tonal contrast while keeping clean separation on face 6)
    const pts = PIP_COORDS[p];
    const pr = p === 1 ? tile * 0.165 : p === 6 ? tile * 0.125 : tile * 0.138;
    for (const [nx, ny] of pts) {
      const px = ox + nx * tile;
      const py = ny * tile;
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.beginPath();
      ctx.arc(px + 1.5, py + 2, pr * 1.05, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = p === 1 ? pal.accentPip : pal.pip;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

function quantizeToDice(opts: {
  sourceCanvas: HTMLCanvasElement;
  cols: number;
  dither: boolean;
  contrast: number;
  invertLum: boolean;
}): { cols: number; rows: number; pips: Uint8Array; order: Float32Array; pattern: DicePattern } {
  const aspect = opts.sourceCanvas.width / Math.max(1, opts.sourceCanvas.height);
  const cols = Math.max(16, Math.min(72, Math.round(opts.cols)));
  const rows = Math.max(12, Math.min(72, Math.round(cols / Math.max(0.45, Math.min(2.2, aspect)))));
  const N = cols * rows;

  const tmp = document.createElement('canvas');
  tmp.width = cols;
  tmp.height = rows;
  const tCtx = tmp.getContext('2d', { willReadFrequently: true })!;
  tCtx.drawImage(opts.sourceCanvas, 0, 0, cols, rows);
  const d = tCtx.getImageData(0, 0, cols, rows).data;

  const vals = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    let lum = (0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2]) / 255;
    lum = Math.max(0, Math.min(1, (lum - 0.5) * opts.contrast + 0.5));
    vals[i] = opts.invertLum ? 1 - lum : lum;
  }

  // Percentile auto-levels so dark portraits and bright photos both use all 1..6 faces
  const sorted = Array.from(vals).sort((a, b) => a - b);
  const pLo = sorted[Math.floor(N * 0.03)] ?? 0;
  const pHi = sorted[Math.floor(N * 0.97)] ?? 1;
  const span = Math.max(0.1, pHi - pLo);
  for (let i = 0; i < N; i++) {
    vals[i] = Math.max(0, Math.min(1, (vals[i] - pLo) / span)) * 5; // 0..5 -> pips 1..6
  }

  const pips = new Uint8Array(N);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const oldV = vals[idx];
      const q = Math.max(0, Math.min(5, Math.round(oldV)));
      pips[idx] = q + 1;
      if (opts.dither) {
        const err = oldV - q;
        if (c + 1 < cols) vals[idx + 1] += err * (7 / 16);
        if (r + 1 < rows) {
          if (c > 0) vals[idx + cols - 1] += err * (3 / 16);
          vals[idx + cols] += err * (5 / 16);
          if (c + 1 < cols) vals[idx + cols + 1] += err * (1 / 16);
        }
      }
    }
  }

  return { cols, rows, pips, order: new Float32Array(N), pattern: 'wave' };
}

function createDiceMosaicRenderer(): LabRendererHandle {
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let feltMesh: THREE.Mesh | null = null;
  let dieMesh: THREE.InstancedMesh | null = null;
  let dieGeo: THREE.BoxGeometry | null = null;
  let dieMat: THREE.MeshStandardMaterial | null = null;
  let atlasTex: THREE.CanvasTexture | null = null;
  let curTheme: DiceTheme | null = null;

  let gridCols = 0;
  let gridRows = 0;
  let pipsData: Uint8Array = new Uint8Array(0);
  let orderData: Float32Array = new Float32Array(0);
  let diceOffsets: Float32Array = new Float32Array(0);
  let worldW = 10;
  let worldH = 10;
  let dieSize = 0.25;
  let lastClickBucket = -1;

  const dummy = new THREE.Object3D();

  const ensureScene = (w: number, h: number, theme: DiceTheme) => {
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
      renderer.toneMappingExposure = 1.05;
    }
    renderer.setSize(w, h, false);
    renderer.setPixelRatio(1);

    if (!scene) {
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(34, w / Math.max(1, h), 0.1, 120);

      const hemi = new THREE.HemisphereLight('#fffdf8', '#1e293b', 0.92);
      scene.add(hemi);

      const key = new THREE.DirectionalLight('#fff8ed', 2.0);
      key.position.set(10, 18, 12);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -12;
      key.shadow.camera.right = 12;
      key.shadow.camera.top = 12;
      key.shadow.camera.bottom = -12;
      key.shadow.bias = -0.0004;
      scene.add(key);

      const rim = new THREE.DirectionalLight('#bae6fd', 0.55);
      rim.position.set(-10, 8, -10);
      scene.add(rim);

      const feltGeo = new THREE.PlaneGeometry(48, 48);
      feltGeo.rotateX(-Math.PI / 2);
      const feltMat = new THREE.MeshStandardMaterial({
        color: pal.felt,
        roughness: 0.95,
        metalness: 0.0,
      });
      feltMesh = new THREE.Mesh(feltGeo, feltMat);
      feltMesh.receiveShadow = true;
      scene.add(feltMesh);
    }

    if (camera) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }

    scene.background = new THREE.Color(pal.bg);
    if (feltMesh) {
      (feltMesh.material as THREE.MeshStandardMaterial).color.set(pal.felt);
    }
    curTheme = theme;
  };

  const rebuildDiceMesh = (theme: DiceTheme) => {
    if (!scene) return;
    if (dieMesh) {
      scene.remove(dieMesh);
      dieMesh.dispose();
      dieMesh = null;
    }
    dieGeo?.dispose();
    dieMat?.dispose();
    atlasTex?.dispose();

    const pal = DICE_PALETTES[theme];
    atlasTex = createDiceAtlasTexture(pal);
    const total = gridCols * gridRows;
    if (total === 0) return;

    dieGeo = new THREE.BoxGeometry(1, 0.72, 1);
    dieGeo.setAttribute('aPip', new THREE.InstancedBufferAttribute(new Float32Array(total), 1));

    dieMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: pal.roughness,
      metalness: pal.metalness,
    });
    const atlasRef = atlasTex;
    dieMat.customProgramCacheKey = () => `dice-atlas-v1-${theme}`;
    dieMat.onBeforeCompile = (shader) => {
      shader.uniforms.uDiceAtlas = { value: atlasRef };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float aPip;\nvarying float vPip;\nvarying vec2 vDieUv;\nvarying vec3 vDieNorm;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvPip = aPip;\nvDieUv = uv;\nvDieNorm = normal;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform sampler2D uDiceAtlas;\nvarying float vPip;\nvarying vec2 vDieUv;\nvarying vec3 vDieNorm;',
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float faceIdx = clamp(vPip - 1.0, 0.0, 5.0);
          float topMask = step(0.5, vDieNorm.y);
          vec2 tileUv = vec2((faceIdx + clamp(vDieUv.x, 0.02, 0.98)) / 6.0, clamp(vDieUv.y, 0.02, 0.98));
          vec3 pipCol = texture2D(uDiceAtlas, tileUv).rgb;
          vec3 sideCol = texture2D(uDiceAtlas, vec2(0.08, 0.08)).rgb * 0.88;
          diffuseColor.rgb = mix(sideCol, pipCol, topMask);`,
        );
    };

    dieMesh = new THREE.InstancedMesh(dieGeo, dieMat, total);
    dieMesh.castShadow = total <= 2600;
    dieMesh.receiveShadow = true;
    const pipAttr = dieGeo.attributes.aPip as THREE.InstancedBufferAttribute;
    for (let i = 0; i < total; i++) {
      pipAttr.setX(i, pipsData[i]);
    }
    pipAttr.needsUpdate = true;
    scene.add(dieMesh);
  };

  return {
    getBaseDurationSec: (_params, holdSec) => 9.5 + holdSec,
    getSummaryMeta: () =>
      gridCols > 0 ? `${gridCols}×${gridRows} (${(gridCols * gridRows).toLocaleString('en-US')} dados)` : 'Listo',
    getPhaseLabel: (prog, isReveal) =>
      isReveal
        ? `${(gridCols * gridRows).toLocaleString('en-US')} dados · 100%`
        : `Alineando dados ${Math.round(prog * 100)}%`,
    prepare: (ctx, params) => {
      const theme = ((params.theme as DiceTheme) || 'ivory_black');
      const pal = DICE_PALETTES[theme];
      const q = quantizeToDice({
        sourceCanvas: ctx.processed.preparedCanvas,
        cols: Number(params.cols ?? 42),
        dither: Boolean(params.dither ?? true),
        contrast: Number(params.contrast ?? 1.2),
        invertLum: pal.invertLum,
      });
      gridCols = q.cols;
      gridRows = q.rows;
      pipsData = q.pips;
      const pattern = (params.pattern as DicePattern) || 'wave';
      const total = gridCols * gridRows;
      orderData = new Float32Array(total);
      diceOffsets = new Float32Array(total);
      for (let r = 0; r < gridRows; r++) {
        for (let c = 0; c < gridCols; c++) {
          const i = r * gridCols + c;
          const u = c / Math.max(1, gridCols - 1);
          const v = r / Math.max(1, gridRows - 1);
          const jitter = ((r * 73 + c * 137) % 19) / 190;
          if (pattern === 'spiral') {
            orderData[i] = Math.min(0.95, Math.hypot(u - 0.5, v - 0.5) * 1.15 + jitter * 0.6);
          } else if (pattern === 'rows') {
            orderData[i] = Math.min(0.95, v * 0.85 + u * 0.1 + jitter * 0.3);
          } else {
            orderData[i] = Math.min(0.95, (u * 0.48 + v * 0.42) + jitter);
          }
          diceOffsets[i] = ((r * 31 + c * 97) % 29) / 29;
        }
      }
      dieSize = 11.2 / Math.max(gridCols, gridRows);
      worldW = gridCols * dieSize;
      worldH = gridRows * dieSize;
      ensureScene(ctx.width, ctx.height, theme);
      rebuildDiceMesh(theme);
      lastClickBucket = -1;
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, params, isPreview }) => {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const theme = ((params.theme as DiceTheme) || 'ivory_black');
      if (!ctx || gridCols === 0) {
        return { eyebrowText: 'DICEMOSAIC 3D', headlineText: 'LISTO' };
      }

      if (!renderer || !scene || !camera || curTheme !== theme) {
        ensureScene(w, h, theme);
        rebuildDiceMesh(theme);
      } else {
        renderer.setSize(w, h, false);
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
      }

      const activeDur = Math.max(0.2, durationSec - holdSec);
      const rawP = isPreview ? 1 : Math.max(0, Math.min(1, timeSec / activeDur));
      const total = gridCols * gridRows;
      let settledCount = 0;

      if (dieMesh) {
        const gapScale = 0.94;
        const s = dieSize * gapScale;
        for (let r = 0; r < gridRows; r++) {
          for (let c = 0; c < gridCols; c++) {
            const i = r * gridCols + c;
            const localT = isPreview ? 1 : Math.max(0, Math.min(1, (rawP * 1.32 - orderData[i]) / 0.34));
            if (localT >= 0.99) settledCount++;
            const easeOut = 1 - Math.pow(1 - localT, 3);
            const dropY = (1 - easeOut) * (2.6 + diceOffsets[i] * 2.4);
            const spin = (1 - easeOut) * Math.PI * 2 * (1 + Math.floor(diceOffsets[i] * 2));
            const wx = (c - (gridCols - 1) * 0.5) * dieSize;
            const wz = (r - (gridRows - 1) * 0.5) * dieSize;

            dummy.position.set(wx, s * 0.36 + dropY, wz);
            dummy.rotation.set(spin * 0.5, (1 - easeOut) * (diceOffsets[i] - 0.5) * 1.4, spin);
            const pop = localT > 0.01 ? Math.min(1, easeOut * 1.08) : 0.001;
            dummy.scale.set(s * pop, s * pop, s * pop);
            dummy.updateMatrix();
            dieMesh.setMatrixAt(i, dummy.matrix);
          }
        }
        dieMesh.instanceMatrix.needsUpdate = true;
      }

      // Smooth orbit -> exact top-down hero view at reveal
      const camZoom = Number(params.camZoom ?? 1.0);
      const isPortrait = h > w * 1.1;
      const fitDist = Math.max(worldW, worldH * (w / Math.max(1, h))) * (isPortrait ? 2.75 : 2.28);
      const dist = fitDist / Math.max(0.75, Math.min(1.5, camZoom));
      const orbitP = isPreview ? 1 : Math.min(1, rawP / 0.92);
      const easedCam = orbitP < 0.5 ? 2 * orbitP * orbitP : 1 - Math.pow(-2 * orbitP + 2, 2) / 2;
      const yaw = (1 - easedCam) * 0.48;
      const pitch = 0.72 + easedCam * 0.78; // sweeps smoothly up to near top-down!

      camera!.position.set(
        Math.sin(yaw) * Math.cos(pitch) * dist,
        Math.sin(pitch) * dist,
        Math.cos(yaw) * Math.cos(pitch) * dist,
      );
      camera!.lookAt(0, 0.0, 0);
      renderer!.render(scene!, camera!);
      ctx.drawImage(renderer!.domElement, 0, 0, w, h);

      const isReveal = rawP >= 0.999;
      return {
        eyebrowText: `${settledCount.toLocaleString('en-US')} / ${total.toLocaleString('en-US')} DADOS`,
        headlineText: isReveal ? 'MOSAICO COMPLETADO' : `${Math.round(rawP * 100)}% COMPLETADO`,
        highlightHeadline: isReveal,
        milestonePop: isReveal ? Math.max(0, 1 - (timeSec - activeDur) * 2.8) : 0,
      };
    },
    onLiveAudioTick: ({ curTime, durationSec, holdSec, soundVol }) => {
      if (soundVol <= 1 || gridCols === 0) return;
      if (curTime >= durationSec - holdSec) return;
      const bucket = Math.floor(curTime * 16);
      if (bucket !== lastClickBucket) {
        lastClickBucket = bucket;
        playSoftClick({
          freq: 760 + ((bucket * 173) % 480),
          decaySec: 0.032,
          gain: (soundVol / 100) * 0.038,
          type: 'square',
        });
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 329.63),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol }) =>
      renderOfflineImpulseTrack({
        durationSec,
        holdSec,
        soundVol,
        baseHz: 780,
        eventDensityPerSec: 16,
        wave: 'square',
        chordBaseHz: 329.63,
      }),
    dispose: () => {
      if (scene && renderer) {
        disposeSceneAndRenderer({
          scene,
          renderer,
          sharedTextures: atlasTex ? [atlasTex] : [],
        });
      }
      renderer = null;
      scene = null;
      camera = null;
      feltMesh = null;
      dieMesh = null;
      dieGeo = null;
      dieMat = null;
      atlasTex = null;
    },
  };
}

export const DICE_MOSAIC_LAB: LabDefinition = {
  id: 'dicemosaic',
  studyId: 'dicemosaic',
  displayName: 'DiceMosaic 3D',
  shortName: 'DiceMosaic',
  badge: 'Dados 1–6 ASMR',
  accent: '#14b8a6',
  emptyTitle: 'Espacio de trabajo DiceMosaic 3D',
  emptyDescription:
    'Convierte cualquier fotografía en miles de dados 3D (caras 1–6) con difusión Floyd-Steinberg y caída ASMR. Arrastra una foto, pégala con Cmd/Ctrl+V o prueba un ejemplo.',
  generateLabel: 'Generar dados 3D',
  compareRightTitle: 'MOSAICO DE DADOS',
  exportPrefix: 'dicemosaic',
  subjectNoun: 'mosaico de dados',
  defaultTopText: '¿ADIVINAS\nLA IMAGEN?',
  defaultWatermark: '@dicemosaic.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#0e1016',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: 'auto',
  defaultHoldSec: 3.5,
  defaultSoundVol: 72,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 520,
  rebuildKeys: ['cols', 'theme', 'dither', 'contrast', 'pattern'],
  defaultParams: {
    theme: 'obsidian_white',
    cols: 50,
    pattern: 'wave',
    contrast: 1.38,
    dither: true,
    camZoom: 1.0,
  },
  controls: [
    {
      kind: 'select',
      key: 'theme',
      label: 'Material de dados',
      options: [
        { value: 'ivory_black', label: 'Marfil clásico (fieltro verde)' },
        { value: 'obsidian_white', label: 'Obsidiana negro (pips blancos)' },
        { value: 'casino_red', label: 'Casino rubí' },
        { value: 'brass_gold', label: 'Latón dorado' },
      ],
    },
    {
      kind: 'slider',
      key: 'cols',
      label: 'Columnas de dados',
      min: 18,
      max: 68,
      step: 2,
    },
    {
      kind: 'select',
      key: 'pattern',
      label: 'Patrón de caída',
      options: [
        { value: 'wave', label: 'Ola diagonal' },
        { value: 'spiral', label: 'Espiral central' },
        { value: 'rows', label: 'Fila por fila' },
      ],
    },
    {
      kind: 'slider',
      key: 'contrast',
      label: 'Contraste',
      min: 0.8,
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
    {
      kind: 'toggle',
      key: 'dither',
      label: 'Dithering Floyd-Steinberg',
    },
  ],
  createRenderer: createDiceMosaicRenderer,
};
