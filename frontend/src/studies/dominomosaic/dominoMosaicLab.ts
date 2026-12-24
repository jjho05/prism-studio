import * as THREE from 'three';
import { playRevealChord, playSoftClick, renderOfflineImpulseTrack } from '../../shared/lab/audioUtils';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';
import { disposeSceneAndRenderer } from '../../shared/threeDispose';

type DominoColorMode = 'full_color' | 'two_tone' | 'neon_indigo';
type DominoFloor = 'slate' | 'wood_warm' | 'obsidian';
type DominoWave = 'front_to_back' | 'radial' | 'diagonal';

const FLOOR_COLORS: Record<DominoFloor, { bg: string; floor: string; backNeutral: string }> = {
  slate: { bg: '#0f131d', floor: '#1b2232', backNeutral: '#e8e4dc' },
  wood_warm: { bg: '#1c1510', floor: '#4f3726', backNeutral: '#f4efe6' },
  obsidian: { bg: '#06070c', floor: '#11141e', backNeutral: '#cbd5e1' },
};

function createDominoMosaicRenderer(): LabRendererHandle {
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let floorMesh: THREE.Mesh | null = null;
  let dominoMesh: THREE.InstancedMesh | null = null;
  let dominoGeo: THREE.BoxGeometry | null = null;
  let dominoMat: THREE.MeshStandardMaterial | null = null;

  let cols = 0;
  let rows = 0;
  let revealRgb: Float32Array = new Float32Array(0);
  let orderData: Float32Array = new Float32Array(0);
  let stepX = 0.22;
  let stepZ = 0.28;
  let worldW = 10;
  let worldD = 10;
  let dominoH = 0.42;
  let lastClackBucket = -1;

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  const ensureScene = (w: number, h: number, floorId: DominoFloor) => {
    const fc = FLOOR_COLORS[floorId];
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
      camera = new THREE.PerspectiveCamera(35, w / Math.max(1, h), 0.1, 140);

      scene.add(new THREE.HemisphereLight('#f8fafc', '#1e293b', 0.96));
      const key = new THREE.DirectionalLight('#fff8eb', 2.05);
      key.position.set(11, 19, 13);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -12;
      key.shadow.camera.right = 12;
      key.shadow.camera.top = 12;
      key.shadow.camera.bottom = -12;
      key.shadow.bias = -0.0004;
      scene.add(key);

      const fill = new THREE.DirectionalLight('#c7d2fe', 0.55);
      fill.position.set(-10, 9, -8);
      scene.add(fill);

      const fGeo = new THREE.PlaneGeometry(54, 54);
      fGeo.rotateX(-Math.PI / 2);
      const fMat = new THREE.MeshStandardMaterial({
        color: fc.floor,
        roughness: 0.88,
        metalness: 0.04,
      });
      floorMesh = new THREE.Mesh(fGeo, fMat);
      floorMesh.receiveShadow = true;
      scene.add(floorMesh);
    }

    if (camera) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }
    scene.background = new THREE.Color(fc.bg);
    if (floorMesh) {
      (floorMesh.material as THREE.MeshStandardMaterial).color.set(fc.floor);
    }
  };

  const rebuildMesh = (floorId: DominoFloor) => {
    if (!scene) return;
    if (dominoMesh) {
      scene.remove(dominoMesh);
      dominoMesh.dispose();
      dominoMesh = null;
    }
    dominoGeo?.dispose();
    dominoMat?.dispose();

    const total = cols * rows;
    if (total === 0) return;

    // Hinge geometry cleanly at the bottom edge so positive X-rotation tips top forward (+Z)
    // and rotates the -Z back-face upward toward the camera!
    const tileW = stepX * 0.88;
    const tileT = stepZ * 0.24;
    dominoH = stepZ * 1.18;
    dominoGeo = new THREE.BoxGeometry(tileW, dominoH, tileT);
    dominoGeo.translate(0, dominoH * 0.5, 0);
    dominoGeo.setAttribute('aRevealCol', new THREE.InstancedBufferAttribute(new Float32Array(total * 3), 3));

    const neutralCol = new THREE.Color(FLOOR_COLORS[floorId].backNeutral);
    dominoMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0.06,
    });
    dominoMat.customProgramCacheKey = () => `domino-reveal-v1-${floorId}`;
    dominoMat.onBeforeCompile = (shader) => {
      shader.uniforms.uNeutralCol = { value: neutralCol };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute vec3 aRevealCol;\nvarying vec3 vRevealCol;\nvarying vec3 vDomNorm;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvRevealCol = aRevealCol;\nvDomNorm = normal;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform vec3 uNeutralCol;\nvarying vec3 vRevealCol;\nvarying vec3 vDomNorm;',
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // -Z face is hidden when standing (tilted away from viewer) and rotates UP to show the portrait!
          float isRevealFace = step(vDomNorm.z, -0.5);
          diffuseColor.rgb = mix(uNeutralCol, vRevealCol, isRevealFace);`,
        );
    };

    dominoMesh = new THREE.InstancedMesh(dominoGeo, dominoMat, total);
    dominoMesh.castShadow = total <= 3000;
    dominoMesh.receiveShadow = true;

    const colAttr = dominoGeo.attributes.aRevealCol as THREE.InstancedBufferAttribute;
    for (let i = 0; i < total; i++) {
      // Convert sRGB target into linear space so Three.js PBR matches the original photo accurately
      colorTmp.setRGB(
        revealRgb[i * 3],
        revealRgb[i * 3 + 1],
        revealRgb[i * 3 + 2],
        THREE.SRGBColorSpace,
      );
      colAttr.setXYZ(i, colorTmp.r, colorTmp.g, colorTmp.b);
    }
    colAttr.needsUpdate = true;
    scene.add(dominoMesh);
  };

  return {
    getBaseDurationSec: (_params, holdSec) => 10.5 + holdSec,
    getSummaryMeta: () =>
      cols > 0 ? `${cols}×${rows} (${(cols * rows).toLocaleString('en-US')} fichas)` : 'Listo',
    getPhaseLabel: (prog, isReveal) =>
      isReveal
        ? `${(cols * rows).toLocaleString('en-US')} fichas caídas · 100%`
        : `Derribando ola ${Math.round(prog * 100)}%`,
    prepare: (ctx, params) => {
      const aspect = ctx.processed.preparedCanvas.width / Math.max(1, ctx.processed.preparedCanvas.height);
      cols = Math.max(20, Math.min(72, Math.round(Number(params.cols ?? 52))));
      rows = Math.max(16, Math.min(62, Math.round((cols / Math.max(0.45, Math.min(2.2, aspect))) * 0.85)));
      const total = cols * rows;

      const tmp = document.createElement('canvas');
      tmp.width = cols;
      tmp.height = rows;
      const tCtx = tmp.getContext('2d', { willReadFrequently: true })!;
      tCtx.drawImage(ctx.processed.preparedCanvas, 0, 0, cols, rows);
      const data = tCtx.getImageData(0, 0, cols, rows).data;

      const colorMode = (params.colorMode as DominoColorMode) || 'full_color';
      revealRgb = new Float32Array(total * 3);
      for (let i = 0; i < total; i++) {
        const o = i * 4;
        const r = data[o] / 255;
        const g = data[o + 1] / 255;
        const b = data[o + 2] / 255;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (colorMode === 'two_tone') {
          const v = lum > 0.48 ? 0.94 : 0.08;
          revealRgb[i * 3] = v;
          revealRgb[i * 3 + 1] = v;
          revealRgb[i * 3 + 2] = v;
        } else if (colorMode === 'neon_indigo') {
          revealRgb[i * 3] = Math.min(1, lum * 0.58 + 0.06);
          revealRgb[i * 3 + 1] = Math.min(1, lum * 0.62 + 0.08);
          revealRgb[i * 3 + 2] = Math.min(1, lum * 0.98 + 0.18);
        } else {
          revealRgb[i * 3] = r;
          revealRgb[i * 3 + 1] = g;
          revealRgb[i * 3 + 2] = b;
        }
      }

      const wave = (params.wave as DominoWave) || 'front_to_back';
      orderData = new Float32Array(total);
      for (let rz = 0; rz < rows; rz++) {
        for (let cx = 0; cx < cols; cx++) {
          const i = rz * cols + cx;
          const u = cx / Math.max(1, cols - 1);
          const v = rz / Math.max(1, rows - 1);
          const jitter = ((rz * 37 + cx * 71) % 13) / 400;
          if (wave === 'radial') {
            orderData[i] = Math.min(0.94, Math.hypot(u - 0.5, v - 0.5) * 1.15 + jitter);
          } else if (wave === 'diagonal') {
            orderData[i] = Math.min(0.94, u * 0.45 + v * 0.45 + jitter);
          } else {
            // Natural domino row-topple wave from back rows cascading forward toward the viewer
            orderData[i] = Math.min(0.94, v * 0.88 + Math.abs(u - 0.5) * 0.08 + jitter);
          }
        }
      }

      const maxSpan = 10.6;
      stepX = maxSpan / cols;
      stepZ = (maxSpan / Math.max(0.45, Math.min(2.2, aspect))) / rows;
      worldW = cols * stepX;
      worldD = rows * stepZ;

      const floorId = (params.floor as DominoFloor) || 'slate';
      ensureScene(ctx.width, ctx.height, floorId);
      rebuildMesh(floorId);
      lastClackBucket = -1;
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, params, isPreview }) => {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const floorId = (params.floor as DominoFloor) || 'slate';
      if (!ctx || cols === 0) {
        return { eyebrowText: 'DOMINOMOSAIC 3D', headlineText: 'LISTO' };
      }
      if (!renderer || !scene || !camera) {
        ensureScene(w, h, floorId);
        rebuildMesh(floorId);
      } else {
        renderer.setSize(w, h, false);
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
      }

      const activeDur = Math.max(0.2, durationSec - holdSec);
      const rawP = isPreview ? 1 : Math.max(0, Math.min(1, timeSec / activeDur));
      const total = cols * rows;
      let fallenCount = 0;

      if (dominoMesh) {
        const restTilt = 1.44; // ~82° shingle-lay exposing vibrant -Z back face cleanly upward!
        for (let rz = 0; rz < rows; rz++) {
          const wz = (rz - (rows - 1) * 0.5) * stepZ;
          for (let cx = 0; cx < cols; cx++) {
            const wx = (cx - (cols - 1) * 0.5) * stepX;
            const i = rz * cols + cx;
            const local = isPreview ? 1 : Math.max(0, Math.min(1, (rawP * 1.18 - orderData[i]) / 0.16));
            if (local >= 0.85) fallenCount++;
            // Accelerating gravity tip ease (slow lean -> crisp snap!)
            const fallEased = local * local * (2.2 - 1.2 * local);
            const tilt = fallEased * restTilt;

            dummy.position.set(wx, 0, wz);
            dummy.rotation.set(tilt, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            dominoMesh.setMatrixAt(i, dummy.matrix);
          }
        }
        dominoMesh.instanceMatrix.needsUpdate = true;
      }

      // Dramatic tracking sweep: oblique low angle watching rows cascade -> clean overhead final reveal
      const camZoom = Number(params.camZoom ?? 1.0);
      const isPortrait = h > w * 1.1;
      const fitDist = Math.max(worldW, worldD * (w / Math.max(1, h))) * (isPortrait ? 2.82 : 2.38);
      const dist = fitDist / Math.max(0.75, Math.min(1.4, camZoom));
      const orbitP = isPreview ? 1 : Math.min(1, rawP / 0.96);
      const easedCam = orbitP < 0.5 ? 2 * orbitP * orbitP : 1 - Math.pow(-2 * orbitP + 2, 2) / 2;
      const yaw = (1 - easedCam) * 0.62;
      const pitch = 0.44 + easedCam * 1.08;

      camera!.position.set(
        Math.sin(yaw) * Math.cos(pitch) * dist,
        Math.sin(pitch) * dist,
        Math.cos(yaw) * Math.cos(pitch) * dist,
      );
      camera!.lookAt(0, 0.05, 0);
      renderer!.render(scene!, camera!);
      ctx.drawImage(renderer!.domElement, 0, 0, w, h);

      const isReveal = rawP >= 0.999;
      return {
        eyebrowText: `${fallenCount.toLocaleString('en-US')} / ${total.toLocaleString('en-US')} FICHAS`,
        headlineText: isReveal ? 'CADENA COMPLETADA' : `${Math.round(rawP * 100)}% DERRIBADO`,
        highlightHeadline: isReveal,
        milestonePop: isReveal ? Math.max(0, 1 - (timeSec - activeDur) * 2.8) : 0,
      };
    },
    onLiveAudioTick: ({ curTime, durationSec, holdSec, soundVol }) => {
      if (soundVol <= 1 || cols === 0) return;
      if (curTime >= durationSec - holdSec) return;
      const bucket = Math.floor(curTime * 19);
      if (bucket !== lastClackBucket) {
        lastClackBucket = bucket;
        playSoftClick({
          freq: 920 + ((bucket * 149) % 520),
          decaySec: 0.025,
          gain: (soundVol / 100) * 0.036,
          type: 'triangle',
        });
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 392.0),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol }) =>
      renderOfflineImpulseTrack({
        durationSec,
        holdSec,
        soundVol,
        baseHz: 940,
        eventDensityPerSec: 19,
        wave: 'triangle',
        chordBaseHz: 392.0,
      }),
    dispose: () => {
      if (scene && renderer) {
        disposeSceneAndRenderer({ scene, renderer, sharedTextures: [] });
      }
      renderer = null;
      scene = null;
      camera = null;
      floorMesh = null;
      dominoMesh = null;
      dominoGeo = null;
      dominoMat = null;
    },
  };
}

export const DOMINO_MOSAIC_LAB: LabDefinition = {
  id: 'dominomosaic',
  studyId: 'dominomosaic',
  displayName: 'DominoMosaic 3D',
  shortName: 'DominoMosaic',
  badge: 'Reacción en Cadena',
  accent: '#6366f1',
  emptyTitle: 'Espacio de trabajo DominoMosaic 3D',
  emptyDescription:
    'Alinea miles de fichas de dominó 3D de pie y derriba la cascada física para revelar la imagen impresa en sus caras. Arrastra una foto, pégala con Cmd/Ctrl+V o prueba un ejemplo.',
  generateLabel: 'Armar dominó 3D',
  compareRightTitle: 'DOMINÓ CAÍDO',
  exportPrefix: 'dominomosaic',
  subjectNoun: 'mosaico de dominó',
  defaultTopText: '¿ADIVINAS\nAL CAER?',
  defaultWatermark: '@dominomosaic.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#0f131d',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: 'auto',
  defaultHoldSec: 3.5,
  defaultSoundVol: 74,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 520,
  rebuildKeys: ['cols', 'colorMode', 'floor', 'wave'],
  defaultParams: {
    cols: 54,
    colorMode: 'full_color',
    floor: 'slate',
    wave: 'front_to_back',
    camZoom: 1.0,
  },
  controls: [
    {
      kind: 'select',
      key: 'colorMode',
      label: 'Color de caras reveladas',
      options: [
        { value: 'full_color', label: 'Color completo (foto)' },
        { value: 'two_tone', label: 'Clásico dos tonos (blanco/negro)' },
        { value: 'neon_indigo', label: 'Índigo neón' },
      ],
    },
    {
      kind: 'slider',
      key: 'cols',
      label: 'Fichas por fila',
      min: 24,
      max: 72,
      step: 2,
    },
    {
      kind: 'select',
      key: 'wave',
      label: 'Dirección de cascada',
      options: [
        { value: 'front_to_back', label: 'Atrás → Frente' },
        { value: 'radial', label: 'Expansión radial' },
        { value: 'diagonal', label: 'Diagonal' },
      ],
    },
    {
      kind: 'select',
      key: 'floor',
      label: 'Superficie / mesa',
      options: [
        { value: 'slate', label: 'Estudio pizarra' },
        { value: 'wood_warm', label: 'Madera cálida' },
        { value: 'obsidian', label: 'Obsidiana oscura' },
      ],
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
  createRenderer: createDominoMosaicRenderer,
};
