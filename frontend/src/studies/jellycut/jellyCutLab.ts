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
import {
  prepareAdaptedSampledImage,
  sampleGridByEdges,
  type SampledImage,
} from '../pixelcut/engine/pixelSampler';
import {
  buildTimelinePlan,
  evaluateTimelineAt,
} from '../pixelcut/engine/timelinePlanner';
import type { CutEvent, TimelinePlan } from '../pixelcut/types/pixelcut';

type JellyEnvironment = 'ceramic_studio' | 'pastel_mint' | 'wood_kitchen' | 'neon_dark';

interface JellyEnvSpec {
  bg: string;
  table: string;
  plate: string;
  plateRim: string;
  plateRough: number;
  plateMetal: number;
  exposure: number;
  hemiSky: string;
  hemiGround: string;
  hemiInt: number;
  keyColor: string;
  keyInt: number;
  rimColor: string;
  rimInt: number;
  envInt: number;
  isDark: boolean;
}

const JELLY_ENV_SPECS: Record<JellyEnvironment, JellyEnvSpec> = {
  ceramic_studio: {
    bg: '#e5ddd1',
    table: '#d8cec0',
    plate: '#fcfcfa',
    plateRim: '#d9d0c3',
    plateRough: 0.14,
    plateMetal: 0.04,
    exposure: 1.04,
    hemiSky: '#fffdf9',
    hemiGround: '#bfb2a3',
    hemiInt: 0.72,
    keyColor: '#fff8ee',
    keyInt: 1.62,
    rimColor: '#fde2e8',
    rimInt: 0.65,
    envInt: 0.78,
    isDark: false,
  },
  pastel_mint: {
    bg: '#bce7e0',
    table: '#9ad4ca',
    plate: '#ffffff',
    plateRim: '#f2bfd4',
    plateRough: 0.12,
    plateMetal: 0.02,
    exposure: 1.05,
    hemiSky: '#f4fffd',
    hemiGround: '#84b7af',
    hemiInt: 0.76,
    keyColor: '#fffdf8',
    keyInt: 1.54,
    rimColor: '#ffd1e5',
    rimInt: 0.75,
    envInt: 0.80,
    isDark: false,
  },
  wood_kitchen: {
    bg: '#34261d',
    table: '#ab794b',
    plate: '#f7f5f0',
    plateRim: '#d5cec2',
    plateRough: 0.18,
    plateMetal: 0.03,
    exposure: 1.02,
    hemiSky: '#fff4e4',
    hemiGround: '#593c26',
    hemiInt: 0.68,
    keyColor: '#fff1d9',
    keyInt: 1.66,
    rimColor: '#ffe0ba',
    rimInt: 0.58,
    envInt: 0.74,
    isDark: true,
  },
  neon_dark: {
    bg: '#06080d',
    table: '#080b12',
    plate: '#0f141f',
    plateRim: '#3a4966',
    plateRough: 0.06,
    plateMetal: 0.22,
    exposure: 1.08,
    hemiSky: '#9bb5e8',
    hemiGround: '#090b10',
    hemiInt: 0.24,
    keyColor: '#ffffff',
    keyInt: 1.25,
    rimColor: '#fb7185',
    rimInt: 1.45,
    envInt: 0.52,
    isDark: true,
  },
};

const JELLY_CAMERA_PRESETS: Record<'9:16' | '1:1' | '16:9', CameraFramingPreset> = {
  '9:16': { fov: 42, lookY: 0.14, offsetY: 8.65, offsetZ: 4.95 },
  '1:1': { fov: 40, lookY: 0.16, offsetY: 8.05, offsetZ: 4.65 },
  '16:9': { fov: 40, lookY: 0.16, offsetY: 7.80, offsetZ: 4.50 },
};

const MAX_INSTANCES = 128 * 128;

// ─── Procedural Wood & Plate Grain ───
function createWoodTableTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c29263';
  ctx.fillRect(0, 0, 512, 512);
  let seed = 421;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 200; i++) {
    const y = rand() * 512;
    const h = 1 + rand() * 4;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(92,55,24,0.16)' : 'rgba(244,214,178,0.13)';
    ctx.fillRect(0, y, 512, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ─── Plump Rounded-Cushion Gelatin Geometry (normalized x,z in [-0.5,0.5], y in [0,1]) ───
function createJellyBlockGeometry(): THREE.BufferGeometry {
  const r = 0.11;
  const half = 0.42;
  const shape = new THREE.Shape();
  shape.moveTo(-half + r, -half);
  shape.lineTo(half - r, -half);
  shape.quadraticCurveTo(half, -half, half, -half + r);
  shape.lineTo(half, half - r);
  shape.quadraticCurveTo(half, half, half - r, half);
  shape.lineTo(-half + r, half);
  shape.quadraticCurveTo(-half, half, -half, half - r);
  shape.lineTo(-half, -half + r);
  shape.quadraticCurveTo(-half, -half, -half + r, -half);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.72,
    steps: 4,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.065,
    bevelSegments: 4,
    curveSegments: 6,
  });

  // Rotate extrusion axis (+Z) onto vertical (+Y) so top & bottom edges get plump cushion bevels
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const sizeX = Math.max(0.001, bb.max.x - bb.min.x);
  const sizeY = Math.max(0.001, bb.max.y - bb.min.y);
  const sizeZ = Math.max(0.001, bb.max.z - bb.min.z);
  const cx = (bb.min.x + bb.max.x) * 0.5;
  const cz = (bb.min.z + bb.max.z) * 0.5;

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const nx = (pos.getX(i) - cx) / sizeX;
    const ny = (pos.getY(i) - bb.min.y) / sizeY; // exact [0..1] base suction-anchored at y=0
    const nz = (pos.getZ(i) - cz) / sizeZ;
    pos.setXYZ(i, nx, ny, nz);
  }
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

// ─── Mirror-Polished Stainless Jelly Slicer Blade ───
function createJellyKnifeGroup(): THREE.Group {
  const group = new THREE.Group();

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-1.95, 0);
  bladeShape.lineTo(1.92, 0.03);
  bladeShape.quadraticCurveTo(2.22, 0.15, 2.24, 0.48);
  bladeShape.lineTo(-1.95, 0.54);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  bladeGeo.translate(0, 0, -0.013);
  const bladeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f7fb,
    metalness: 0.96,
    roughness: 0.07,
    clearcoat: 0.85,
    clearcoatRoughness: 0.05,
  });
  const blade = new THREE.Mesh(bladeGeo, bladeMat);
  blade.castShadow = true;
  blade.receiveShadow = true;
  group.add(blade);

  const bolster = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.36, 0.095),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.16 }),
  );
  bolster.position.set(-2.02, 0.34, 0);
  bolster.castShadow = true;
  group.add(bolster);

  // Soft pastel frosted acrylic handle (distinct playful look from PixelCut walnut handle)
  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(1.12, 0.25, 0.14),
    new THREE.MeshPhysicalMaterial({
      color: 0xfb7185,
      roughness: 0.18,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    }),
  );
  handle.position.set(-2.62, 0.36, 0);
  handle.castShadow = true;
  group.add(handle);

  return group;
}

// ─── Wet Gelatin ASMR Audio (shared live + offline) ───
let cachedJellyNoise: AudioBuffer | null = null;
let cachedJellyNoiseSr = 0;

function getJellyNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (cachedJellyNoise && cachedJellyNoiseSr === ctx.sampleRate && ctx instanceof AudioContext) {
    return cachedJellyNoise;
  }
  const len = Math.floor(ctx.sampleRate * 0.45);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.97 * b0 + w * 0.08;
    b1 = 0.85 * b1 + w * 0.22;
    ch[i] = Math.max(-1, Math.min(1, (b0 + b1 + w * 0.26) * 0.9));
  }
  if (ctx instanceof AudioContext) {
    cachedJellyNoise = buf;
    cachedJellyNoiseSr = ctx.sampleRate;
  }
  return buf;
}

function scheduleJellySliceSound(
  ctx: BaseAudioContext,
  noiseBuf: AudioBuffer,
  when: number,
  vol: number,
  jitter: number,
): void {
  if (vol <= 0.004) return;
  const endWet = when + 0.12;

  // 1. Wet smooth blade squish sweep
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1650 * jitter, when);
  bp.frequency.exponentialRampToValueAtTime(420 * jitter, endWet);
  bp.Q.setValueAtTime(1.85, when);

  const gWet = ctx.createGain();
  gWet.gain.setValueAtTime(0.0001, when);
  gWet.gain.linearRampToValueAtTime(vol * 0.19, when + 0.018);
  gWet.gain.exponentialRampToValueAtTime(0.0001, endWet);

  src.connect(bp);
  bp.connect(gWet);
  gWet.connect(ctx.destination);

  // 2. Juicy damped gelatin bloop / wobble resonance
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(142 * jitter, when + 0.012);
  osc.frequency.exponentialRampToValueAtTime(86 * jitter, when + 0.068);
  osc.frequency.exponentialRampToValueAtTime(116 * jitter, when + 0.125);
  osc.frequency.exponentialRampToValueAtTime(98 * jitter, when + 0.19);

  const gBloop = ctx.createGain();
  gBloop.gain.setValueAtTime(0.0001, when + 0.010);
  gBloop.gain.linearRampToValueAtTime(vol * 0.11, when + 0.028);
  gBloop.gain.exponentialRampToValueAtTime(0.0001, when + 0.21);

  osc.connect(gBloop);
  gBloop.connect(ctx.destination);

  if (ctx instanceof AudioContext) {
    src.onended = () => {
      try {
        src.disconnect();
        bp.disconnect();
        gWet.disconnect();
      } catch {
        // ignore
      }
    };
    osc.onended = () => {
      try {
        osc.disconnect();
        gBloop.disconnect();
      } catch {
        // ignore
      }
    };
  }
  const offset = Math.random() * Math.max(0.05, noiseBuf.duration - 0.14);
  src.start(when, offset, 0.13);
  osc.start(when + 0.01);
  osc.stop(when + 0.22);
}

async function renderOfflineJellyAudio(opts: {
  plan: TimelinePlan;
  durationSec: number;
  holdSec: number;
  soundVol: number;
  animSpeed: number;
}): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const vol = Math.max(0, Math.min(1, opts.soundVol / 100));
  if (vol <= 0.005) return null;
  const sr = 48000;
  const total = Math.max(1, opts.durationSec);
  const ctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr);
  const noiseBuf = getJellyNoiseBuffer(ctx);
  const spd = Math.max(0.25, opts.animSpeed);

  let lastHit = -1;
  for (let i = 0; i < opts.plan.cuts.length; i++) {
    const c = opts.plan.cuts[i];
    const hitT = (c.startTime + (c.endTime - c.startTime) * 0.44) / spd;
    if (hitT < 0.02 || hitT >= total - 0.2 || hitT - lastHit < 0.048) continue;
    lastHit = hitT;
    const jit = 0.88 + (((i * 37 + 11) % 19) / 19) * 0.26;
    scheduleJellySliceSound(ctx, noiseBuf, hitT, vol * (i > 40 ? 0.72 : 1.0), jit);
  }

  const chordStart = Math.max(0.1, total - Math.max(0.4, opts.holdSec) / spd);
  [349.23, 440.0, 523.25, 659.25].forEach((f, idx) => {
    const start = chordStart + idx * 0.055;
    if (start >= total - 0.1) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(vol * 0.05, start + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, Math.min(total, start + 0.92));
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(start);
    osc.stop(Math.min(total, start + 0.95));
  });

  return ctx.startRendering();
}

function createJellyCutRenderer(): LabRendererHandle {
  let sampled: SampledImage | null = null;
  let slabW = 3.1;
  let slabD = 3.1;
  let plan: TimelinePlan = buildTimelinePlan(256, 1.0, 0.85, 4.0);
  let lastPlanKey = '';

  let renderer: THREE.WebGLRenderer | null = null;
  let pmrem: THREE.PMREMGenerator | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let hemiLight: THREE.HemisphereLight | null = null;
  let keyLight: THREE.DirectionalLight | null = null;
  let rimLight: THREE.DirectionalLight | null = null;

  let tableMesh: THREE.Mesh | null = null;
  let woodTex: THREE.CanvasTexture | null = null;
  let plateGroup: THREE.Group | null = null;
  let plateBaseMat: THREE.MeshPhysicalMaterial | null = null;
  let plateRimMat: THREE.MeshPhysicalMaterial | null = null;

  let jellyGeo: THREE.BufferGeometry | null = null;
  let jellyMat: THREE.MeshPhysicalMaterial | null = null;
  let jellyMesh: THREE.InstancedMesh | null = null;
  let revealMat: THREE.MeshPhysicalMaterial | null = null;
  let revealPlane: THREE.Mesh | null = null;
  let knife: THREE.Group | null = null;

  // Dynamic shader uniforms driving juicy wobble, squish, subsurface glow & micro-bubbles
  const uTime = { value: 0 };
  const uWobbleAmp = { value: 1.2 };
  const uJuiciness = { value: 0.8 };
  const uCutPress = { value: 0 };
  const uCutAxis = { value: 0 }; // 0=none, 1=x, 2=z
  const uCutCoord = { value: 0 };
  const uJiggleAge = { value: 9.0 };
  const uJiggleStrength = { value: 0 };
  const uJiggleAxis = { value: 1 };
  const uRevealFade = { value: 0 };
  const uGridRes = { value: 1.0 };

  let lastEnvKey = '';
  let cachedGridKey = '';
  let cachedColors: Float32Array | null = null;
  let lastCutKey = '';
  let lastRevealSrc: HTMLCanvasElement | null = null;
  let lastAudioCutIdx = -1;
  let lastAudioHitTime = -1;
  let lastObservedAudioTime = -1;

  const dummy = new THREE.Object3D();
  const colScratch = new THREE.Color();
  const lastCutEventRef: { axis: 'x' | 'z'; coord: number; endTime: number } = {
    axis: 'x',
    coord: 0,
    endTime: -10,
  };

  const ensurePlan = (params: Record<string, unknown>, holdSec: number) => {
    const maxPx = Math.max(64, Math.min(16384, Number(params.maxPixelsTarget ?? 4096)));
    const cutSpeed = Math.max(0.35, Math.min(2.5, Number(params.cutSpeed ?? 0.58)));
    const roundPause = Math.max(0.2, Math.min(2.0, Number(params.roundPauseSec ?? 1.0)));
    const hold = Math.max(1.0, Math.min(10.0, holdSec));
    const key = `${maxPx}|${cutSpeed.toFixed(2)}|${roundPause.toFixed(2)}|${hold.toFixed(2)}`;
    if (key !== lastPlanKey) {
      plan = buildTimelinePlan(maxPx, cutSpeed, roundPause, hold);
      lastPlanKey = key;
    }
    return plan;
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
    renderer.toneMappingExposure = 1.06;

    scene = new THREE.Scene();
    pmrem = new THREE.PMREMGenerator(renderer);
    envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.92;

    camera = new THREE.PerspectiveCamera(44, w / Math.max(1, h), 0.1, 80);

    hemiLight = new THREE.HemisphereLight('#fffdf9', '#d8ccc0', 0.88);
    scene.add(hemiLight);

    keyLight = new THREE.DirectionalLight('#fff8ee', 1.55);
    keyLight.position.set(4.5, 8.2, 5.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.camera.left = -4.6;
    keyLight.shadow.camera.right = 4.6;
    keyLight.shadow.camera.top = 4.6;
    keyLight.shadow.camera.bottom = -4.6;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    rimLight = new THREE.DirectionalLight('#fde2e8', 0.72);
    rimLight.position.set(-4.6, 4.0, -4.8);
    scene.add(rimLight);

    // Table surface
    woodTex = createWoodTableTex();
    tableMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 42),
      new THREE.MeshStandardMaterial({ color: '#e8dfd1', roughness: 0.72, metalness: 0.02 }),
    );
    tableMesh.rotation.x = -Math.PI / 2;
    tableMesh.position.y = -0.22;
    tableMesh.receiveShadow = true;
    scene.add(tableMesh);

    // Glossy ceramic / acrylic serving platter under the gelatin
    plateGroup = new THREE.Group();
    plateBaseMat = new THREE.MeshPhysicalMaterial({
      color: '#fafaf8',
      roughness: 0.14,
      metalness: 0.04,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08,
    });
    plateRimMat = new THREE.MeshPhysicalMaterial({
      color: '#e7e2d8',
      roughness: 0.18,
      metalness: 0.08,
      clearcoat: 0.9,
      clearcoatRoughness: 0.09,
    });
    const plateBase = new THREE.Mesh(new THREE.BoxGeometry(1, 0.16, 1), plateBaseMat);
    plateBase.position.y = -0.08;
    plateBase.receiveShadow = true;
    plateBase.castShadow = true;
    plateBase.name = 'plateBase';
    plateGroup.add(plateBase);

    const rimN = new THREE.Mesh(new THREE.BoxGeometry(1, 0.11, 0.11), plateRimMat);
    rimN.name = 'rimN';
    const rimS = new THREE.Mesh(new THREE.BoxGeometry(1, 0.11, 0.11), plateRimMat);
    rimS.name = 'rimS';
    const rimW = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 1), plateRimMat);
    rimW.name = 'rimW';
    const rimE = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 1), plateRimMat);
    rimE.name = 'rimE';
    for (const rMesh of [rimN, rimS, rimW, rimE]) {
      rMesh.receiveShadow = true;
      rMesh.castShadow = true;
      plateGroup.add(rMesh);
    }
    scene.add(plateGroup);

    // Glossy translucent gelatin material with volume-preserving wobble + SSS + bubbles
    jellyGeo = createJellyBlockGeometry();
    jellyMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.06,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 1.0,
      ior: 1.44,
      envMapIntensity: 0.92,
    });
    jellyMat.customProgramCacheKey = () => 'jellycut-softbody-v1';
    jellyMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uTime;
      shader.uniforms.uWobbleAmp = uWobbleAmp;
      shader.uniforms.uJuiciness = uJuiciness;
      shader.uniforms.uCutPress = uCutPress;
      shader.uniforms.uCutAxis = uCutAxis;
      shader.uniforms.uCutCoord = uCutCoord;
      shader.uniforms.uJiggleAge = uJiggleAge;
      shader.uniforms.uJiggleStrength = uJiggleStrength;
      shader.uniforms.uJiggleAxis = uJiggleAxis;
      shader.uniforms.uRevealFade = uRevealFade;
      shader.uniforms.uGridRes = uGridRes;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uTime;
uniform float uWobbleAmp;
uniform float uCutPress;
uniform float uCutAxis;
uniform float uCutCoord;
uniform float uJiggleAge;
uniform float uJiggleStrength;
uniform float uJiggleAxis;
varying vec3 vJellyLocal;
varying vec3 vJellyWorldN;
varying vec3 vJellyInstPos;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
float jellyH = clamp(position.y, 0.0, 1.0);
vec3 instPos = vec3(0.0);
#ifdef USE_INSTANCING
  instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
#endif
float jHash = fract(sin(dot(instPos.xz * 3.17, vec2(12.9898, 78.233))) * 43758.5453);
float jPhase = jHash * 6.28318;

// 1) Local blade squish & sideways bulge (volume-preserving)
float cutDist = 99.0;
float cutSide = 1.0;
if (uCutAxis > 0.5 && uCutAxis < 1.5) {
  cutDist = abs(instPos.x - uCutCoord);
  cutSide = instPos.x >= uCutCoord ? 1.0 : -1.0;
} else if (uCutAxis > 1.5) {
  cutDist = abs(instPos.z - uCutCoord);
  cutSide = instPos.z >= uCutCoord ? 1.0 : -1.0;
}
float nearBlade = exp(-cutDist * cutDist * 2.8);
float pressAmt = uCutPress * nearBlade * uWobbleAmp;

// 2) Damped firm elastic jiggle wave after every slice / intro drop
float decay = exp(-uJiggleAge * 5.0) * uJiggleStrength * uWobbleAmp;
float swayWave = sin(uJiggleAge * 22.0 + jPhase * 0.55) * decay;
float bounceWave = cos(uJiggleAge * 20.0 + jPhase * 0.45) * decay;

// Very subtle ambient gelatin micro-tremble
float idleWobble = sin(uTime * 3.2 + jPhase * 0.35) * 0.005 * uWobbleAmp;

float squashY = clamp(1.0 - pressAmt * 0.14 - bounceWave * 0.08 * jellyH, 0.80, 1.18);
float bulgeXZ = inversesqrt(squashY);
// Scale horizontal expansion relative to local center (keeps base anchored on platter!)
transformed.x *= mix(1.0, bulgeXZ, jellyH * 0.82);
transformed.z *= mix(1.0, bulgeXZ, jellyH * 0.82);
transformed.y *= mix(1.0, squashY, jellyH);

// Controlled top-heavy shear deflection (firm gelatin jiggly pulse without distortion)
float bend = jellyH * jellyH;
float shearX = 0.0;
float shearZ = 0.0;
if (uCutAxis > 0.5 && uCutAxis < 1.5) {
  shearX += cutSide * pressAmt * 0.14 * bend;
} else if (uCutAxis > 1.5) {
  shearZ += cutSide * pressAmt * 0.14 * bend;
}
if (uJiggleAxis < 1.5) {
  shearX += (swayWave * 0.16 + idleWobble) * bend;
  shearZ += idleWobble * 0.4 * bend;
} else {
  shearZ += (swayWave * 0.16 + idleWobble) * bend;
  shearX += idleWobble * 0.4 * bend;
}
// Clamp shear in instanced grid coordinates so adjacent pieces wobble organically without tearing apart
float shearScale = 1.0;
#ifdef USE_INSTANCING
  float sxLen = length(instanceMatrix[0].xyz);
  float szLen = length(instanceMatrix[2].xyz);
  shearScale = 0.14 + 0.86 * clamp(min(sxLen, szLen) / 0.55, 0.0, 1.0);
#endif
transformed.x += shearX * shearScale;
transformed.z += shearZ * shearScale;

vJellyLocal = position;
vJellyInstPos = instPos;
vec3 wn = normal;
#ifdef USE_INSTANCING
  wn = mat3(instanceMatrix) * wn;
#endif
vJellyWorldN = normalize(mat3(modelMatrix) * wn);`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uJuiciness;
uniform float uRevealFade;
uniform float uGridRes;
varying vec3 vJellyLocal;
varying vec3 vJellyWorldN;
varying vec3 vJellyInstPos;

float jellyHash3(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
// Boost chroma subtly like translucent fruit gelatin (stays faithful on neutral grays/whites!)
float jLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
vec3 jChroma = diffuseColor.rgb - vec3(jLuma);
float jSat = length(jChroma);
diffuseColor.rgb = clamp(vec3(jLuma) + jChroma * (1.0 + 0.28 * uJuiciness * smoothstep(0.02, 0.12, jSat)), 0.0, 1.0);

// Wet meniscus deepening right where gelatin meets the ceramic platter
float baseRim = smoothstep(0.0, 0.22, vJellyLocal.y);
diffuseColor.rgb *= mix(0.84, 1.0, baseRim);

// Crisp tiny air bubbles suspended inside the translucent body (fade gracefully on ultra-fine grids)
float bubbleVis = (1.0 - smoothstep(14.0, 40.0, uGridRes)) * uJuiciness * (1.0 - uRevealFade);
if (bubbleVis > 0.02) {
  vec3 bp = (vJellyLocal + vJellyInstPos * 0.7) * 9.5;
  vec3 cell = floor(bp);
  vec3 fv = fract(bp) - 0.5;
  float h = jellyHash3(cell);
  if (h > 0.80) {
    float rad = 0.09 + (h - 0.80) * 0.45;
    float dBub = length(fv - (vec3(fract(h * 13.7), fract(h * 27.3), fract(h * 41.1)) - 0.5) * 0.45);
    float bSpot = smoothstep(rad, rad * 0.28, dBub);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.18 + vec3(0.14), bSpot * bubbleVis * 0.55);
  }
}`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
// Fake Beer-Lambert subsurface backlight + juicy Fresnel glass edge glow
vec3 vViewDir = normalize(vViewPosition);
vec3 vViewNorm = normalize(normal);
float fresnel = pow(clamp(1.0 - abs(dot(vViewNorm, vViewDir)), 0.0, 1.0), 2.35);
float topLight = smoothstep(0.15, 0.95, vJellyLocal.y);
vec3 sssTint = diffuseColor.rgb * (0.16 + 0.24 * topLight) * uJuiciness;
vec3 rimGlow = (diffuseColor.rgb * 0.72 + vec3(0.08)) * fresnel * (0.44 + 0.50 * uJuiciness);
// Soft rim reflection fades smoothly during HD photo reveal crossfade
float glowKeep = 1.0 - uRevealFade * 0.7;
totalEmissiveRadiance += (sssTint + rimGlow) * glowKeep;`,
        );
    };

    jellyMesh = new THREE.InstancedMesh(jellyGeo, jellyMat, MAX_INSTANCES);
    jellyMesh.castShadow = true;
    jellyMesh.receiveShadow = true;
    scene.add(jellyMesh);

    // Glossy reveal overlay plane on top of the jelly block
    revealMat = new THREE.MeshPhysicalMaterial({
      transparent: true,
      opacity: 0,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      depthWrite: false,
    });
    revealPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), revealMat);
    revealPlane.rotation.x = -Math.PI / 2;
    revealPlane.position.y = 0.94;
    revealPlane.visible = false;
    scene.add(revealPlane);

    knife = createJellyKnifeGroup();
    knife.position.set(4.5, 3.0, 0);
    scene.add(knife);
  };

  const applyEnv = (env: JellyEnvironment, bgOverride: string) => {
    const key = `${env}|${bgOverride}`;
    if (key === lastEnvKey || !scene || !renderer || !tableMesh || !plateBaseMat || !plateRimMat) return;
    lastEnvKey = key;

    const spec = JELLY_ENV_SPECS[env];
    const hasCustomBg = Boolean(bgOverride && bgOverride !== 'auto');
    scene.background = new THREE.Color(hasCustomBg ? bgOverride : spec.bg);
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
    if (rimLight) {
      rimLight.color.set(spec.rimColor);
      rimLight.intensity = spec.rimInt;
    }

    const tMat = tableMesh.material as THREE.MeshStandardMaterial;
    if (env === 'wood_kitchen' && !hasCustomBg) {
      tMat.map = woodTex;
      tMat.color.set('#ffffff');
      tMat.roughness = 0.56;
      tMat.envMapIntensity = 0.45;
    } else if (env === 'neon_dark' && !hasCustomBg) {
      tMat.map = null;
      tMat.color.set(spec.table);
      tMat.roughness = 0.22;
      tMat.envMapIntensity = 0.14;
    } else {
      tMat.map = null;
      tMat.color.set(hasCustomBg ? bgOverride : spec.table);
      tMat.roughness = spec.isDark ? 0.28 : 0.72;
      tMat.envMapIntensity = spec.isDark ? 0.25 : 0.42;
    }
    tMat.needsUpdate = true;

    plateBaseMat.color.set(spec.plate);
    plateBaseMat.roughness = spec.plateRough;
    plateBaseMat.metalness = spec.plateMetal;
    plateBaseMat.envMapIntensity = env === 'neon_dark' ? 0.24 : 0.52;
    plateBaseMat.clearcoat = env === 'neon_dark' ? 0.75 : 0.92;
    plateBaseMat.needsUpdate = true;
    plateRimMat.color.set(spec.plateRim);
    plateRimMat.envMapIntensity = env === 'neon_dark' ? 0.42 : 0.65;
    plateRimMat.needsUpdate = true;
  };

  return {
    getBaseDurationSec: (params, holdSec) => ensurePlan(params, holdSec).totalDurationSec,
    getSummaryMeta: (params) => {
      const maxPx = Math.round(Number(params.maxPixelsTarget ?? 4096));
      const hVal = Number(params.jellyHeight ?? 0.92).toFixed(2);
      return `Gelatina ${maxPx.toLocaleString('en-US')} px · h ${hVal}`;
    },
    getPhaseLabel: (prog, isReveal, params) => {
      if (isReveal) return 'Gelatina lista · 100%';
      const maxPx = Math.round(Number(params.maxPixelsTarget ?? 4096));
      return `Cortando gelatina · ${Math.round(prog * 100)}% (meta ${maxPx})`;
    },
    prepare: (ctx, params) => {
      sampled = prepareAdaptedSampledImage(ctx.processed.preparedCanvas);
      slabW = Math.max(1.5, Math.min(4.2, ctx.processed.worldWidth * 0.88));
      slabD = Math.max(1.5, Math.min(4.2, ctx.processed.worldDepth * 0.88));
      // Keep aspect proportions true to processed image
      const aspect = ctx.processed.width / Math.max(1, ctx.processed.height);
      const area = 8.4;
      slabW = Math.sqrt(area * aspect);
      slabD = slabW / Math.max(0.25, aspect);
      if (slabW > 3.55) {
        slabW = 3.55;
        slabD = slabW / Math.max(0.25, aspect);
      }
      if (slabD > 3.55) {
        slabD = 3.55;
        slabW = slabD * aspect;
      }

      ensureScene(ctx.width, ctx.height);
      ensurePlan(params, 4.0);
      cachedGridKey = '';
      cachedColors = null;
      lastCutKey = '';
      lastAudioCutIdx = -1;
      lastAudioHitTime = -1;
      lastObservedAudioTime = -1;
      lastCutEventRef.endTime = -10;

      if (revealMat && lastRevealSrc !== sampled.sourceCanvas) {
        revealMat.map?.dispose();
        const tex = new THREE.CanvasTexture(sampled.sourceCanvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        const isPow2 =
          (sampled.sourceCanvas.width & (sampled.sourceCanvas.width - 1)) === 0 &&
          (sampled.sourceCanvas.height & (sampled.sourceCanvas.height - 1)) === 0;
        const canMipmap = Boolean(renderer?.capabilities.isWebGL2) || isPow2;
        tex.generateMipmaps = canMipmap;
        tex.minFilter = canMipmap ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = Math.min(8, renderer?.capabilities.getMaxAnisotropy() ?? 4);
        revealMat.map = tex;
        revealMat.needsUpdate = true;
        lastRevealSrc = sampled.sourceCanvas;
      }
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, params, isPreview }) => {
      const w = canvas.width;
      const h = canvas.height;
      const ctx = canvas.getContext('2d');
      if (!ctx || !sampled) {
        return { eyebrowText: 'JELLYCUT 3D', headlineText: 'READY' };
      }
      ensureScene(w, h);
      if (renderer!.domElement.width !== w || renderer!.domElement.height !== h) {
        renderer!.setSize(w, h, false);
      }

      const curPlan = ensurePlan(params, holdSec);
      const envId = ((params.environment as JellyEnvironment) || 'ceramic_studio') as JellyEnvironment;
      const jellyHeight = Math.max(0.55, Math.min(1.45, Number(params.jellyHeight ?? 0.92)));
      const wobbleStrength = Math.max(0.4, Math.min(2.0, Number(params.wobbleStrength ?? 1.2)));
      const juiciness = Math.max(0.2, Math.min(1.0, Number(params.juiciness ?? 0.8)));
      const cameraZoom = Math.max(0.75, Math.min(1.45, Number(params.cameraZoom ?? 1.0)));
      const revealFinalPhoto = Boolean(params.revealFinalPhoto ?? true);

      applyEnv(envId, config.sceneBgColor || 'auto');

      // Scale plate smoothly around gelatin slab
      if (plateGroup) {
        const pw = Math.max(4.1, slabW + 1.1);
        const pd = Math.max(3.6, slabD + 1.0);
        const pb = plateGroup.getObjectByName('plateBase') as THREE.Mesh | undefined;
        if (pb) pb.scale.set(pw, 1, pd);
        const rN = plateGroup.getObjectByName('rimN') as THREE.Mesh | undefined;
        const rS = plateGroup.getObjectByName('rimS') as THREE.Mesh | undefined;
        const rW = plateGroup.getObjectByName('rimW') as THREE.Mesh | undefined;
        const rE = plateGroup.getObjectByName('rimE') as THREE.Mesh | undefined;
        if (rN) { rN.scale.set(pw + 0.14, 1, 1); rN.position.set(0, 0.03, -pd * 0.5 - 0.02); }
        if (rS) { rS.scale.set(pw + 0.14, 1, 1); rS.position.set(0, 0.03, pd * 0.5 + 0.02); }
        if (rW) { rW.scale.set(1, 1, pd + 0.14); rW.position.set(-pw * 0.5 - 0.02, 0.03, 0); }
        if (rE) { rE.scale.set(1, 1, pd + 0.14); rE.position.set(pw * 0.5 + 0.02, 0.03, 0); }
      }

      // Map engine time into unscaled PixelCut timeline plan time
      const scaleRatio = curPlan.totalDurationSec / Math.max(0.1, durationSec);
      const planTime = isPreview ? curPlan.totalDurationSec : Math.max(0, Math.min(curPlan.totalDurationSec, timeSec * scaleRatio));
      const ev = evaluateTimelineAt(curPlan, planTime, slabW, slabD);

      // Update camera framing with consistent margins across 9:16, 1:1, 16:9
      const aspectKey: '9:16' | '1:1' | '16:9' =
        h > w * 1.15 ? '9:16' : w > h * 1.15 ? '16:9' : '1:1';
      camera!.aspect = w / Math.max(1, h);
      const preset = JELLY_CAMERA_PRESETS[aspectKey];
      const sizeBoost = Math.max(1, slabD / 2.85, slabW / (aspectKey === '9:16' ? 3.25 : 4.1));
      applyPerspectiveCameraFraming(camera!, preset, sizeBoost, cameraZoom);

      if (ev.phase === 'reveal' && ev.revealProgress > 0.001) {
        const g = ev.revealProgress;
        const baseY = camera!.position.y;
        const baseZ = camera!.position.z;
        const tanHalfV = Math.tan(THREE.MathUtils.degToRad(preset.fov * 0.5));
        const tanHalfH = tanHalfV * Math.max(0.3, camera!.aspect);
        const fillW = aspectKey === '9:16' ? 0.80 : aspectKey === '1:1' ? 0.70 : 0.58;
        const fillH = aspectKey === '9:16' ? 0.54 : aspectKey === '1:1' ? 0.60 : 0.62;
        const fitDist = Math.max(
          (slabW * 0.5) / (fillW * tanHalfH),
          (slabD * 0.5) / (fillH * tanHalfV),
        );
        const endDist = fitDist / Math.max(0.9, Math.min(1.15, cameraZoom));
        camera!.position.set(
          0,
          THREE.MathUtils.lerp(baseY, jellyHeight * 0.5 + endDist * 0.94, g),
          THREE.MathUtils.lerp(baseZ, endDist * 0.34, g),
        );
        camera!.lookAt(0, jellyHeight * 0.45, 0);
      }

      // Compute gelatin instance colors + matrices only when cut topology changes
      const cols = ev.xEdges.length - 1;
      const rows = ev.zEdges.length - 1;
      const total = Math.min(MAX_INSTANCES, cols * rows);
      const gridKey = `${cols}x${rows}|${ev.xEdges.join(',')}|${ev.zEdges.join(',')}`;
      if (gridKey !== cachedGridKey || !cachedColors) {
        cachedColors = sampleGridByEdges(sampled, ev.xEdges, ev.zEdges);
        cachedGridKey = gridKey;
      }

      const activeCut: CutEvent | null = ev.activeCut;
      const kerfQuant = Math.round(ev.kerfOpen * 100);
      const cutKey = `${gridKey}|${activeCut?.cutNumber ?? 0}|${kerfQuant}|${slabW.toFixed(2)}|${slabD.toFixed(2)}|${jellyHeight.toFixed(2)}`;
      if (jellyMesh && cutKey !== lastCutKey && cachedColors) {
        jellyMesh.count = total;
        const maxDim = Math.max(cols, rows);
        const baseGap =
          maxDim <= 1 ? 0 : maxDim <= 4 ? 0.022 : maxDim <= 16 ? 0.013 : maxDim <= 64 ? 0.006 : 0.003;
        const kerfClose = activeCut ? (1 - ev.kerfOpen) * baseGap * 0.45 : 0;
        let splitIdx = -1;
        if (activeCut) {
          const edges = activeCut.axis === 'x' ? ev.xEdges : ev.zEdges;
          for (let i = 1; i < edges.length - 1; i++) {
            if (Math.abs(edges[i] - activeCut.lineNorm) < 0.001) {
              splitIdx = i;
              break;
            }
          }
        }

        let idx = 0;
        for (let r = 0; r < rows; r++) {
          let z0 = (ev.zEdges[r] - 0.5) * slabD;
          let z1 = (ev.zEdges[r + 1] - 0.5) * slabD;
          let gL = rows > 1 ? baseGap * 0.5 : 0;
          let gR = rows > 1 ? baseGap * 0.5 : 0;
          if (splitIdx > 0 && activeCut?.axis === 'z') {
            if (r === splitIdx - 1) gR -= kerfClose;
            if (r === splitIdx) gL -= kerfClose;
          }
          z0 += gL;
          z1 -= gR;
          const zC = (z0 + z1) * 0.5;
          const d = Math.max(0.003, z1 - z0);

          for (let c = 0; c < cols; c++) {
            if (idx >= total) break;
            let x0 = (ev.xEdges[c] - 0.5) * slabW;
            let x1 = (ev.xEdges[c + 1] - 0.5) * slabW;
            let xgL = cols > 1 ? baseGap * 0.5 : 0;
            let xgR = cols > 1 ? baseGap * 0.5 : 0;
            if (splitIdx > 0 && activeCut?.axis === 'x') {
              if (c === splitIdx - 1) xgR -= kerfClose;
              if (c === splitIdx) xgL -= kerfClose;
            }
            x0 += xgL;
            x1 -= xgR;
            const xC = (x0 + x1) * 0.5;
            const bw = Math.max(0.003, x1 - x0);

            dummy.position.set(xC, 0, zC); // Bottom suction-cupped at y = 0!
            dummy.scale.set(bw, jellyHeight, d);
            dummy.updateMatrix();
            jellyMesh.setMatrixAt(idx, dummy.matrix);

            const cOff = idx * 3;
            colScratch.setRGB(
              cachedColors[cOff],
              cachedColors[cOff + 1],
              cachedColors[cOff + 2],
              THREE.SRGBColorSpace,
            );
            jellyMesh.setColorAt(idx, colScratch);
            idx++;
          }
        }
        jellyMesh.instanceMatrix.needsUpdate = true;
        if (jellyMesh.instanceColor) jellyMesh.instanceColor.needsUpdate = true;
        lastCutKey = cutKey;
      }

      // Compute elastic gelatin wobble/squish shader uniforms!
      uTime.value = isPreview ? 0.5 : timeSec;
      uWobbleAmp.value = isPreview ? 0 : wobbleStrength;
      uJuiciness.value = juiciness;
      uGridRes.value = Math.max(cols, rows);

      if (activeCut) {
        const span = activeCut.axis === 'x' ? slabW : slabD;
        uCutAxis.value = activeCut.axis === 'x' ? 1 : 2;
        uCutCoord.value = (activeCut.lineNorm - 0.5) * span;
        const pressWave =
          ev.cutProgress > 0.24 && ev.cutProgress < 0.68
            ? Math.sin(((ev.cutProgress - 0.24) / 0.44) * Math.PI)
            : 0;
        uCutPress.value = pressWave;
        if (ev.cutProgress >= 0.44) {
          lastCutEventRef.axis = activeCut.axis;
          lastCutEventRef.coord = uCutCoord.value;
          lastCutEventRef.endTime = activeCut.startTime + (activeCut.endTime - activeCut.startTime) * 0.44;
        }
      } else {
        uCutAxis.value = 0;
        uCutPress.value = 0;
      }

      // Find most recent completed cut hit before planTime so scrubbing/seeking replays wobble identically!
      let lastHitT = -10;
      let lastHitAxis: 'x' | 'z' = 'x';
      for (let i = curPlan.cuts.length - 1; i >= 0; i--) {
        const c = curPlan.cuts[i];
        const hitT = c.startTime + (c.endTime - c.startTime) * 0.44;
        if (hitT <= planTime) {
          lastHitT = hitT;
          lastHitAxis = c.axis;
          break;
        }
      }
      if (isPreview) {
        uJiggleAge.value = 99;
        uJiggleStrength.value = 0;
      } else if (ev.phase === 'intro') {
        // Gentle drop settle onto plate when animation begins!
        uJiggleAge.value = Math.max(0, planTime);
        uJiggleStrength.value = 0.72;
        uJiggleAxis.value = 1;
      } else if (lastHitT >= 0) {
        uJiggleAge.value = Math.max(0, (planTime - lastHitT) / Math.max(0.25, config.animSpeed));
        uJiggleStrength.value = 1.0;
        uJiggleAxis.value = lastHitAxis === 'x' ? 1 : 2;
      } else {
        uJiggleAge.value = 99;
        uJiggleStrength.value = 0;
      }

      const revealFade = revealFinalPhoto && ev.phase === 'reveal' ? ev.revealProgress : 0;
      uRevealFade.value = revealFade;
      if (revealPlane && revealMat) {
        revealPlane.scale.set(slabW, slabD, 1);
        revealPlane.position.y = jellyHeight + 0.008;
        revealMat.opacity = revealFade * 0.94;
        revealPlane.visible = revealFade > 0.008;
      }

      if (knife) {
        knife.visible = !isPreview && ev.knifePose.visible;
        // Scale resting clearance cleanly with jellyHeight while slicing straight to the platter
        const knifeLift = Math.max(0, jellyHeight - 0.52) * Math.min(1, Math.max(0, (ev.knifePose.y - 0.25) / 0.8));
        knife.position.set(ev.knifePose.x, ev.knifePose.y + 0.04 + knifeLift, ev.knifePose.z);
        knife.rotation.set(0, ev.knifePose.rotY, ev.knifePose.rotZ);
      }

      renderer!.render(scene!, camera!);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(renderer!.domElement, 0, 0, w, h);

      const isReveal = ev.phase === 'reveal';
      const cutWord = ev.currentCuts === 1 ? 'CUT' : 'CUTS';
      const cubeWord = ev.totalPixels === 1 ? 'JELLY CUBE' : 'JELLY CUBES';
      return {
        eyebrowText: `${ev.currentCuts.toLocaleString('en-US')} ${cutWord} · ${ev.totalPixels.toLocaleString('en-US')} ${cubeWord}`,
        headlineText: isReveal ? 'JELLY COMPLETE' : `${cols} × ${rows}`,
        highlightHeadline: isReveal,
        milestonePop: ev.milestonePop,
      };
    },
    onLiveAudioTick: ({ prevTime, curTime, durationSec, soundVol }) => {
      if (soundVol <= 1 || plan.cuts.length === 0) return;
      if (curTime < prevTime || (lastObservedAudioTime >= 0 && curTime < lastObservedAudioTime - 0.05)) {
        lastAudioCutIdx = -1;
        lastAudioHitTime = -1;
      }
      lastObservedAudioTime = curTime;

      const scaleRatio = plan.totalDurationSec / Math.max(0.1, durationSec);
      const pCur = curTime * scaleRatio;
      const pPrev = prevTime * scaleRatio;
      const ctx = getLiveAudioContext();
      if (!ctx || ctx.state !== 'running') return;
      const noiseBuf = getJellyNoiseBuffer(ctx);
      const vol = Math.min(1, soundVol / 100);
      for (let i = Math.max(0, lastAudioCutIdx + 1); i < plan.cuts.length; i++) {
        const c = plan.cuts[i];
        const hitT = c.startTime + (c.endTime - c.startTime) * 0.44;
        if (hitT > pCur) break;
        if (hitT >= pPrev - 0.03) {
          lastAudioCutIdx = i;
          if (curTime - lastAudioHitTime >= 0.048 || lastAudioHitTime < 0) {
            lastAudioHitTime = curTime;
            const jit = 0.88 + (((i * 37 + 11) % 19) / 19) * 0.26;
            scheduleJellySliceSound(ctx, noiseBuf, ctx.currentTime, vol * (i > 40 ? 0.72 : 1.0), jit);
          }
        }
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 349.23),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol, params }) => {
      const p = ensurePlan(params, holdSec);
      const effectiveSpeed = p.totalDurationSec / Math.max(0.1, durationSec);
      return renderOfflineJellyAudio({
        plan: p,
        durationSec,
        holdSec,
        soundVol,
        animSpeed: effectiveSpeed,
      });
    },
    dispose: () => {
      if (revealMat?.map) {
        revealMat.map.dispose();
        revealMat.map = null;
      }
      lastRevealSrc = null;
      if (scene && renderer) {
        disposeSceneAndRenderer({
          scene,
          renderer,
          sharedTextures: woodTex ? [woodTex] : [],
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
      rimLight = null;
      tableMesh = null;
      woodTex = null;
      plateGroup = null;
      plateBaseMat = null;
      plateRimMat = null;
      jellyGeo = null;
      jellyMat = null;
      jellyMesh = null;
      revealMat = null;
      revealPlane = null;
      knife = null;
      sampled = null;
      cachedColors = null;
      cachedGridKey = '';
      lastCutKey = '';
      lastEnvKey = '';
      lastAudioCutIdx = -1;
      lastAudioHitTime = -1;
      lastObservedAudioTime = -1;
    },
  };
}

export const JELLY_CUT_LAB: LabDefinition = {
  id: 'jellycut',
  studyId: 'jellycut',
  displayName: 'JellyCut 3D',
  shortName: 'JellyCut',
  badge: 'Gelatina 2ⁿ ASMR',
  accent: '#fb7185',
  emptyTitle: 'Espacio de trabajo JellyCut 3D',
  emptyDescription:
    'Bloque cuadrado de gelatina translúcida y elástica dividida ronda por ronda (2ⁿ) con cuchillo espejo, física wobble/jiggle que preserva volumen, burbujitas internas y audio húmedo ASMR.',
  generateLabel: 'Cortar gelatina 3D',
  compareRightTitle: 'JELLY CUBE',
  exportPrefix: 'jellycut3d',
  subjectNoun: 'gelatina 3D',
  defaultTopText: 'CAN YOU GUESS\nTHE JELLY?',
  defaultWatermark: '@jellycut.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#f2ece3',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: '1:1',
  defaultHoldSec: 4.0,
  defaultSoundVol: 72,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 896,
  rebuildKeys: ['maxPixelsTarget', 'cutSpeed', 'roundPauseSec'],
  defaultParams: {
    environment: 'ceramic_studio',
    jellyHeight: 0.92,
    wobbleStrength: 0.42,
    juiciness: 0.8,
    maxPixelsTarget: '4096',
    cutSpeed: 0.58,
    roundPauseSec: 1.0,
    cameraZoom: 1.0,
    revealFinalPhoto: false,
  },
  controls: [
    {
      kind: 'select',
      key: 'environment',
      label: 'Escenario',
      options: [
        { value: 'ceramic_studio', label: 'Plato cerámico (estudio)' },
        { value: 'pastel_mint', label: 'Menta pastel brillante' },
        { value: 'wood_kitchen', label: 'Tabla de madera cálida' },
        { value: 'neon_dark', label: 'Acrílico oscuro espejo' },
      ],
    },
    {
      kind: 'select',
      key: 'maxPixelsTarget',
      label: 'Cubos máximos (2ⁿ)',
      options: [
        { value: '64', label: '64 (8×8 · súper gruesos)' },
        { value: '256', label: '256 (16×16 · ideal)' },
        { value: '512', label: '512 (32×16)' },
        { value: '1024', label: '1,024 (32×32)' },
        { value: '2048', label: '2,048 (64×32)' },
        { value: '4096', label: '4,096 (64×64)' },
        { value: '8192', label: '8,192 (128×64)' },
        { value: '16384', label: '16,384 (128×128)' },
      ],
    },
    {
      kind: 'slider',
      key: 'jellyHeight',
      label: 'Altura de la gelatina',
      min: 0.55,
      max: 1.45,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'wobbleStrength',
      label: 'Elasticidad (Wobble)',
      min: 0.15,
      max: 2.0,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'juiciness',
      label: 'Translucidez / Brillo',
      min: 0.2,
      max: 1.0,
      step: 0.05,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      kind: 'slider',
      key: 'cutSpeed',
      label: 'Velocidad de corte',
      min: 0.35,
      max: 2.5,
      step: 0.01,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'roundPauseSec',
      label: 'Pausa por ronda',
      min: 0.2,
      max: 2.0,
      step: 0.05,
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
      key: 'revealFinalPhoto',
      label: 'Difuminar foto final HD',
    },
  ],
  createRenderer: createJellyCutRenderer,
};
