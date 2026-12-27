import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getLiveAudioContext, playRevealChord } from '../../shared/lab/audioUtils';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';
import { disposeSceneAndRenderer } from '../../shared/threeDispose';

type DominoColorMode = 'full_color' | 'two_tone' | 'neon_indigo';
type DominoFloor = 'wood_gym' | 'concrete_studio' | 'slate_dark';
type DominoWave =
  | 'fan_cascade'
  | 's_snake'
  | 'spiral_in'
  | 'double_split'
  | 'radial'
  | 'diagonal';

interface FloorSpec {
  bg: string;
  fog: string;
  baseHex: string;
  grainHex: string;
  seamHex: string;
  roughness: number;
  neutralFace: string;
  starterAccent: string;
  starterHex: string;
  splitterHex: string;
}

export function clampDominoTiltToFrontNeighbor(
  curTilt: number,
  frontTilt: number,
  dist: number,
  thickness: number,
  height: number,
): number {
  const ratio = Math.max(0, Math.min(1, (dist * Math.cos(frontTilt) - thickness) / height));
  const maxTilt = frontTilt + Math.asin(ratio);
  return curTilt > maxTilt ? maxTilt : curTilt;
}

const FLOOR_SPECS: Record<DominoFloor, FloorSpec> = {
  // Rich warm maple gymnasium floor with deep graphite dominoes for crisp 3D contrast
  wood_gym: {
    bg: '#dcd2c2',
    fog: '#d4c9b7',
    baseHex: '#bf9c72',
    grainHex: '#a17b50',
    seamHex: '#7d5b35',
    roughness: 0.46,
    neutralFace: '#2b303a',
    starterAccent: '#f2ede4',
    starterHex: '#c81e2c',
    splitterHex: '#1e293b',
  },
  // Smooth architectural gallery concrete with deep slate domino casing
  concrete_studio: {
    bg: '#d2d7de',
    fog: '#c9cfd8',
    baseHex: '#a5adb8',
    grainHex: '#8d96a2',
    seamHex: '#747e8c',
    roughness: 0.64,
    neutralFace: '#232933',
    starterAccent: '#f1f5f9',
    starterHex: '#0284c7',
    splitterHex: '#0f172a',
  },
  // Dark moody studio slate with warm ivory-bone dominoes
  slate_dark: {
    bg: '#0b0f17',
    fog: '#0b0f17',
    baseHex: '#182030',
    grainHex: '#232e42',
    seamHex: '#0d121d',
    roughness: 0.54,
    neutralFace: '#ddd7cb',
    starterAccent: '#1e2430',
    starterHex: '#f59e0b',
    splitterHex: '#6366f1',
  },
};

function createProceduralFloorTexture(floorId: DominoFloor): THREE.CanvasTexture {
  const spec = FLOOR_SPECS[floorId];
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = spec.baseHex;
  ctx.fillRect(0, 0, s, s);

  if (floorId === 'wood_gym') {
    const planks = 8;
    const ph = s / planks;
    for (let p = 0; p < planks; p++) {
      const y = p * ph;
      // Slight tone variation per maple plank
      const shade = ((p * 37) % 15) - 7;
      ctx.fillStyle = shade >= 0 ? `rgba(255,244,225,${shade * 0.012})` : `rgba(80,50,20,${-shade * 0.012})`;
      ctx.fillRect(0, y, s, ph);

      // Subtle lengthwise grain streaks
      ctx.strokeStyle = spec.grainHex;
      ctx.globalAlpha = 0.22;
      for (let g = 0; g < 16; g++) {
        const gy = y + ((g + 0.5) / 16) * ph;
        ctx.lineWidth = 0.9 + ((g * 7 + p) % 3) * 0.4;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(s * 0.33, gy + Math.sin(g + p) * 2.5, s * 0.66, gy - Math.cos(g) * 2.5, s, gy);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // Crisp plank seam + staggered end joint
      ctx.fillStyle = spec.seamHex;
      ctx.globalAlpha = 0.4;
      ctx.fillRect(0, y, s, 1.5);
      const jx = ((p * 197 + 80) % s);
      ctx.fillRect(jx, y, 1.5, ph);
      ctx.globalAlpha = 1;
    }
  } else {
    // Concrete mottling or dark slate tiles
    for (let i = 0; i < 600; i++) {
      const rx = ((i * 73.13) % 1) * s;
      const ry = ((i * 151.7) % 1) * s;
      const rad = 12 + (i % 40);
      ctx.fillStyle = i % 2 === 0 ? spec.grainHex : spec.seamHex;
      ctx.globalAlpha = floorId === 'slate_dark' ? 0.07 : 0.055;
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = spec.seamHex;
    ctx.lineWidth = 2;
    for (let k = 0; k <= 4; k++) {
      const pos = (k * s) / 4;
      ctx.beginPath(); ctx.moveTo(pos, 0); ctx.lineTo(pos, s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, pos); ctx.lineTo(s, pos); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  tex.anisotropy = 4;
  return tex;
}

interface DominoInstance {
  x: number;
  z: number;
  yaw: number;
  trigger: number; // 0..0.92 normalized activation time
  fallDur: number;
  restTilt: number;
  scaleW: number;
  scaleH: number;
  scaleT: number;
  sideR: number;
  sideG: number;
  sideB: number;
  revealR: number;
  revealG: number;
  revealB: number;
  kind: 'starter' | 'splitter' | 'field';
}

let cachedDominoNoise: AudioBuffer | null = null;
let cachedDominoNoiseSr = 0;

function getDominoNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (cachedDominoNoise && cachedDominoNoiseSr === ctx.sampleRate && ctx instanceof AudioContext) {
    return cachedDominoNoise;
  }
  const len = Math.floor(ctx.sampleRate * 0.25);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    ch[i] = Math.random() * 2 - 1;
  }
  if (ctx instanceof AudioContext) {
    cachedDominoNoise = buf;
    cachedDominoNoiseSr = ctx.sampleRate;
  }
  return buf;
}

/**
 * Physically modeled ABS-domino-on-maple clack:
 * 1) sharp bandpass plastic-on-plastic transient (~2.4-3.9 kHz),
 * 2) short hollow body resonance pitch-drop (~1.5 kHz -> 760 Hz),
 * 3) subtle wooden gym-floor knock (~280 Hz -> 115 Hz).
 */
function scheduleDominoClack(
  ctx: BaseAudioContext,
  noiseBuf: AudioBuffer,
  when: number,
  gain: number,
  pitchJitter: number,
  woodWeight: number,
): void {
  if (gain <= 0.0005) return;

  // 1) Crisp plastic impact tick
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(2800 * pitchJitter, when);
  bp.Q.setValueAtTime(2.6, when);
  const nEnv = ctx.createGain();
  nEnv.gain.setValueAtTime(0.0001, when);
  nEnv.gain.linearRampToValueAtTime(gain * 0.95, when + 0.0012);
  nEnv.gain.exponentialRampToValueAtTime(0.0001, when + 0.011);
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
  const off = Math.abs(Math.sin(pitchJitter * 91.7)) * Math.max(0.02, noiseBuf.duration - 0.03);
  src.start(when, off, 0.016);

  // 2) Hollow ABS body pop
  const bodyOsc = ctx.createOscillator();
  const bodyEnv = ctx.createGain();
  bodyOsc.type = 'triangle';
  bodyOsc.frequency.setValueAtTime(1420 * pitchJitter, when);
  bodyOsc.frequency.exponentialRampToValueAtTime(720 * pitchJitter, when + 0.022);
  bodyEnv.gain.setValueAtTime(0.0001, when);
  bodyEnv.gain.linearRampToValueAtTime(gain * 0.62, when + 0.0015);
  bodyEnv.gain.exponentialRampToValueAtTime(0.0001, when + 0.025);
  bodyOsc.connect(bodyEnv);
  bodyEnv.connect(ctx.destination);
  bodyOsc.onended = () => {
    try {
      bodyOsc.disconnect();
      bodyEnv.disconnect();
    } catch {
      // ignore
    }
  };
  bodyOsc.start(when);
  bodyOsc.stop(when + 0.03);

  // 3) Subtle maple floor knock
  if (woodWeight > 0.05) {
    const wOsc = ctx.createOscillator();
    const wEnv = ctx.createGain();
    wOsc.type = 'sine';
    wOsc.frequency.setValueAtTime(285 * pitchJitter, when);
    wOsc.frequency.exponentialRampToValueAtTime(118 * pitchJitter, when + 0.022);
    wEnv.gain.setValueAtTime(0.0001, when);
    wEnv.gain.linearRampToValueAtTime(gain * 0.42 * woodWeight, when + 0.002);
    wEnv.gain.exponentialRampToValueAtTime(0.0001, when + 0.026);
    wOsc.connect(wEnv);
    wEnv.connect(ctx.destination);
    wOsc.onended = () => {
      try {
        wOsc.disconnect();
        wEnv.disconnect();
      } catch {
        // ignore
      }
    };
    wOsc.start(when);
    wOsc.stop(when + 0.03);
  }
}

async function renderOfflineDominoAudio(opts: {
  durationSec: number;
  holdSec: number;
  soundVol: number;
  starterTimes: number[];
  isFan: boolean;
  isWoodFloor: boolean;
}): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const sr = 48000;
  const total = Math.max(1, opts.durationSec);
  const vol = Math.max(0, Math.min(1, opts.soundVol / 100));
  if (vol <= 0.005) return null;

  const ctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr);
  const noiseBuf = getDominoNoiseBuffer(ctx);
  const activeDur = Math.max(0.5, total - Math.max(0.4, opts.holdSec));

  // Synchronized starter hits (one-by-one realistic clacks!)
  const maxStarterT = opts.isFan ? 0.168 : 0.175;
  const starterWood = opts.isWoodFloor ? 1.0 : 0.0;
  opts.starterTimes.forEach((normT, idx) => {
    const when = normT * activeDur;
    if (when >= 0.01 && when < activeDur - 0.05) {
      const jit = 0.88 + (((idx * 37) % 19) / 19) * 0.28;
      scheduleDominoClack(ctx, noiseBuf, when, Math.min(0.165, vol * 0.145), jit, starterWood);
    }
  });

  // Accelerating splitter + rolling full-field cascade through the entire active duration (incl. 90s exports)
  let idx = 0;
  for (let t = maxStarterT * activeDur; t < activeDur - 0.06; ) {
    const p = t / activeDur;
    const isSplit = opts.isFan && p < 0.268;
    const fieldU = Math.max(0, Math.min(1, (p - (opts.isFan ? 0.26 : 0.175)) / 0.72));
    const rate = Math.min(
      24,
      isSplit
        ? 14 + Math.max(0, Math.min(1, (p - 0.168) / 0.10)) * 10
        : 16 + Math.sin(fieldU * Math.PI) * 8,
    );
    const jit = 0.82 + (((idx * 53 + 11) % 29) / 29) * 0.42;
    const amp = Math.min(0.15, vol * (isSplit ? 0.12 : 0.11));
    const woodWt = opts.isWoodFloor ? (isSplit ? 0.55 : 0.28) : 0.0;
    scheduleDominoClack(ctx, noiseBuf, t, amp, jit, woodWt);
    t += Math.max(0.03, (1 / rate) * (0.72 + (((idx * 17) % 11) / 11) * 0.56));
    idx++;
  }

  // Final resolve chord
  const chordStart = Math.max(0.1, activeDur);
  [392.0, 493.88, 587.33, 783.99].forEach((f, ci) => {
    const start = chordStart + ci * 0.055;
    if (start >= total - 0.1) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(vol * 0.055, start + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, Math.min(total, start + 0.9));
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(start);
    osc.stop(Math.min(total, start + 0.95));
  });

  return ctx.startRendering();
}

function createDominoMosaicRenderer(): LabRendererHandle {
  let renderer: THREE.WebGLRenderer | null = null;
  let pmrem: THREE.PMREMGenerator | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let floorMesh: THREE.Mesh | null = null;
  let floorTex: THREE.CanvasTexture | null = null;
  let hemiLight: THREE.HemisphereLight | null = null;
  let keyLight: THREE.DirectionalLight | null = null;
  let rimLight: THREE.DirectionalLight | null = null;
  let dominoMesh: THREE.InstancedMesh | null = null;
  let dominoGeo: THREE.BoxGeometry | null = null;
  let dominoMat: THREE.MeshPhysicalMaterial | null = null;
  const uActiveProg = { value: 0 };

  let instances: DominoInstance[] = [];
  let starterPath: Array<{ x: number; z: number; t: number }> = [];
  let starterChains: Array<{ indices: number[]; dists: number[]; h: number; t: number }> = [];
  let tiltScratch: Float32Array = new Float32Array(0);
  let activeWave: DominoWave = 'fan_cascade';
  let cols = 0;
  let rows = 0;
  let worldW = 10.6;
  let worldD = 10.6;
  let apexZ = -7.0;
  let curFloor: DominoFloor | null = null;
  let lastClackIdx = 0;
  let nextLiveClackTime = -1;
  let lastStarterIdx = -1;
  let lastObservedAudioTime = -1;
  let lastRenderedPreview = false;
  let lastRenderedSettled = false;

  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  const colorTmp = new THREE.Color();
  const bgScratch = new THREE.Color();
  const act2EndPosScratch = new THREE.Vector3();
  const act2EndLookScratch = new THREE.Vector3();
  const a1PosScratch = new THREE.Vector3();
  const a1LookScratch = new THREE.Vector3();
  const finalPosScratch = new THREE.Vector3();
  const finalLookScratch = new THREE.Vector3();
  const camPosScratch = new THREE.Vector3();
  const lookAtScratch = new THREE.Vector3();

  const updateCameraAndFogBounds = (finalDist: number) => {
    if (camera) {
      const nextFar = Math.max(180, finalDist * 3.6 + worldD);
      if (Math.abs(camera.far - nextFar) > 4) {
        camera.far = nextFar;
        camera.updateProjectionMatrix();
      }
    }
    if (scene && scene.fog instanceof THREE.Fog) {
      // Keep fog strictly behind the entire mural at every aspect ratio & zoom (zero wash-out!)
      scene.fog.near = Math.max(48, finalDist * 1.4 + worldD * 0.65);
      scene.fog.far = Math.max(120, finalDist * 2.6 + worldD * 1.5);
    }
  };

  const extractDominoPalette = (
    data: Uint8ClampedArray,
    colorMode: DominoColorMode,
    floorId: DominoFloor,
  ): { starterRgb: [number, number, number]; splitterRgb: [number, number, number] } => {
    const spec = FLOOR_SPECS[floorId];
    if (colorMode === 'two_tone') {
      return {
        starterRgb: floorId === 'slate_dark' ? [0.92, 0.94, 0.97] : [0.09, 0.1, 0.12],
        splitterRgb: floorId === 'slate_dark' ? [0.38, 0.42, 0.49] : [0.24, 0.27, 0.32],
      };
    }
    if (colorMode === 'neon_indigo') {
      return {
        starterRgb: [0.39, 0.4, 0.95],
        splitterRgb: [0.13, 0.83, 0.93],
      };
    }

    const bins = 12;
    const wSum = new Float64Array(bins);
    const rSum = new Float64Array(bins);
    const gSum = new Float64Array(bins);
    const bSum = new Float64Array(bins);
    const darkSum = [0, 0, 0, 0];
    let avgLumSum = 0;
    const totalPx = data.length / 4;
    const stride = Math.max(1, Math.floor(totalPx / 2600));
    const hsl = { h: 0, s: 0, l: 0 };

    for (let p = 0; p < totalPx; p += stride) {
      const o = p * 4;
      const r = data[o] / 255;
      const g = data[o + 1] / 255;
      const b = data[o + 2] / 255;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      avgLumSum += lum;
      colorTmp.setRGB(r, g, b, THREE.SRGBColorSpace);
      colorTmp.getHSL(hsl);

      if (lum < 0.28) {
        darkSum[0] += r;
        darkSum[1] += g;
        darkSum[2] += b;
        darkSum[3] += 1;
      }
      if (hsl.s < 0.16 || hsl.l < 0.08 || hsl.l > 0.94) continue;
      const bIdx = Math.min(bins - 1, Math.floor(((hsl.h % 1) + 1) % 1 * bins));
      const wt = Math.pow(hsl.s, 1.35) * (1 - Math.abs(hsl.l - 0.48) * 1.45);
      if (wt <= 0.02) continue;
      wSum[bIdx] += wt;
      rSum[bIdx] += r * wt;
      gSum[bIdx] += g * wt;
      bSum[bIdx] += b * wt;
    }

    const tuneForFloor = (r: number, g: number, b: number, isSecondary: boolean): [number, number, number] => {
      colorTmp.setRGB(r, g, b, THREE.SRGBColorSpace);
      colorTmp.getHSL(hsl);
      // Keep glossy ABS dominoes rich & deep under bright PMREM + key lighting so they never wash pastel!
      const minL = floorId === 'slate_dark' ? (isSecondary ? 0.44 : 0.54) : (isSecondary ? 0.14 : 0.22);
      const maxL = floorId === 'slate_dark' ? 0.72 : (isSecondary ? 0.36 : 0.44);
      hsl.l = Math.max(minL, Math.min(maxL, hsl.l * 0.88));
      hsl.s = Math.min(0.95, Math.max(hsl.s > 0.1 ? 0.38 : 0.0, hsl.s * (isSecondary ? 1.08 : 1.24)));
      colorTmp.setHSL(hsl.h, hsl.s, hsl.l);
      const out = { r: 0, g: 0, b: 0 };
      colorTmp.getRGB(out, THREE.SRGBColorSpace);
      return [out.r, out.g, out.b];
    };

    const floorRgb = hexToRgb01(spec.baseHex);
    const distFromFloor = (c: [number, number, number]) =>
      Math.hypot(c[0] - floorRgb[0], c[1] - floorRgb[1], c[2] - floorRgb[2]);

    let bestBin = -1;
    let bestW = 0;
    for (let i = 0; i < bins; i++) {
      if (wSum[i] > bestW) {
        bestW = wSum[i];
        bestBin = i;
      }
    }

    if (bestBin < 0 || bestW < 2.2) {
      // Achromatic / B&W portrait (e.g., Einstein / Tesla)
      const darkBase: [number, number, number] =
        darkSum[3] > 0
          ? [darkSum[0] / darkSum[3], darkSum[1] / darkSum[3], darkSum[2] / darkSum[3]]
          : [0.14, 0.15, 0.18];
      const avgL = avgLumSum / Math.max(1, Math.ceil(totalPx / stride));
      if (floorId === 'slate_dark') {
        return { starterRgb: [0.88, 0.9, 0.93], splitterRgb: [0.46, 0.5, 0.58] };
      }
      const charcoal = Math.min(0.24, Math.max(0.08, (darkBase[0] + darkBase[1] + darkBase[2]) / 3));
      const warmTone = Math.min(0.54, Math.max(0.32, avgL * 0.72));
      return {
        starterRgb: [charcoal, charcoal * 1.01, charcoal * 1.04],
        splitterRgb: [warmTone * 0.96, warmTone * 0.98, warmTone],
      };
    }

    let starterRgb = tuneForFloor(
      rSum[bestBin] / bestW,
      gSum[bestBin] / bestW,
      bSum[bestBin] / bestW,
      false,
    );

    // Pick a contrasting secondary color from the image at least 2 hue bins (~60°) away
    let secondBin = -1;
    let secondW = 0;
    for (let i = 0; i < bins; i++) {
      const dist = Math.min(Math.abs(i - bestBin), bins - Math.abs(i - bestBin));
      if (dist < 2) continue;
      if (wSum[i] > secondW) {
        secondW = wSum[i];
        secondBin = i;
      }
    }

    let splitterRgb: [number, number, number];
    if (secondBin >= 0 && secondW >= Math.max(1.2, bestW * 0.14)) {
      splitterRgb = tuneForFloor(
        rSum[secondBin] / secondW,
        gSum[secondBin] / secondW,
        bSum[secondBin] / secondW,
        true,
      );
    } else if (darkSum[3] > 12) {
      splitterRgb = tuneForFloor(
        darkSum[0] / darkSum[3],
        darkSum[1] / darkSum[3],
        darkSum[2] / darkSum[3],
        true,
      );
    } else {
      splitterRgb = hexToRgb01(spec.splitterHex);
    }

    // If the dominant hue sits too close to the floor (e.g., ochre on maple), swap to the stronger-contrast secondary hue!
    if (distFromFloor(starterRgb) < 0.34 && distFromFloor(splitterRgb) > distFromFloor(starterRgb) + 0.08) {
      const tmpRgb = starterRgb;
      starterRgb = splitterRgb;
      splitterRgb = tmpRgb;
    }

    return { starterRgb, splitterRgb };
  };

  const ensureScene = (w: number, h: number, floorId: DominoFloor) => {
    const spec = FLOOR_SPECS[floorId];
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
    renderer.setSize(w, h, false);
    renderer.setPixelRatio(1);

    if (!scene) {
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(36, w / Math.max(1, h), 0.1, 160);

      // Authentic PBR studio lighting reflections (PMREM RoomEnvironment)
      pmrem = new THREE.PMREMGenerator(renderer);
      envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = floorId === 'slate_dark' ? 0.55 : 0.72;

      hemiLight = new THREE.HemisphereLight('#fffdf8', '#6b5e4c', floorId === 'slate_dark' ? 0.46 : 0.58);
      scene.add(hemiLight);

      keyLight = new THREE.DirectionalLight('#fff4e0', floorId === 'slate_dark' ? 2.35 : 2.15);
      keyLight.position.set(15, 11.5, 9);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.left = -12;
      keyLight.shadow.camera.right = 12;
      keyLight.shadow.camera.top = 12;
      keyLight.shadow.camera.bottom = -14;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 48;
      keyLight.shadow.bias = -0.00035;
      keyLight.shadow.normalBias = 0.022;
      scene.add(keyLight);

      rimLight = new THREE.DirectionalLight('#cfe4ff', floorId === 'slate_dark' ? 0.78 : 0.56);
      rimLight.position.set(-14, 9, -12);
      scene.add(rimLight);

      const fGeo = new THREE.PlaneGeometry(180, 180);
      fGeo.rotateX(-Math.PI / 2);
      const fMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: spec.roughness,
        metalness: 0.03,
      });
      floorMesh = new THREE.Mesh(fGeo, fMat);
      floorMesh.receiveShadow = true;
      scene.add(floorMesh);
    }

    if (curFloor !== floorId) {
      floorTex?.dispose();
      floorTex = createProceduralFloorTexture(floorId);
      if (floorMesh) {
        const fm = floorMesh.material as THREE.MeshStandardMaterial;
        fm.map = floorTex;
        fm.roughness = spec.roughness;
        fm.needsUpdate = true;
      }
      scene.background = new THREE.Color(spec.bg);
      scene.fog = new THREE.Fog(spec.fog, 72, 190);
      scene.environmentIntensity = floorId === 'slate_dark' ? 0.55 : 0.62;
      if (hemiLight) hemiLight.intensity = floorId === 'slate_dark' ? 0.46 : 0.58;
      if (keyLight) keyLight.intensity = floorId === 'slate_dark' ? 2.35 : 2.15;
      if (rimLight) rimLight.intensity = floorId === 'slate_dark' ? 0.78 : 0.56;
      curFloor = floorId;
    }

    if (camera) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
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

    const total = instances.length;
    if (total === 0) return;

    // Unit hinge geometry: bottom-front edge sits cleanly at (0, 0, 0) so +X tilt tips top forward (+Z)
    // and rotates the hidden painted -Z back-face upward toward the camera!
    dominoGeo = new THREE.BoxGeometry(1, 1, 1);
    dominoGeo.translate(0, 0.5, -0.5);

    const sideArr = new Float32Array(total * 3);
    const revArr = new Float32Array(total * 3);
    const timingArr = new Float32Array(total * 2);
    for (let i = 0; i < total; i++) {
      const it = instances[i];
      colorTmp.setRGB(it.sideR, it.sideG, it.sideB, THREE.SRGBColorSpace);
      sideArr[i * 3] = colorTmp.r;
      sideArr[i * 3 + 1] = colorTmp.g;
      sideArr[i * 3 + 2] = colorTmp.b;

      colorTmp.setRGB(it.revealR, it.revealG, it.revealB, THREE.SRGBColorSpace);
      revArr[i * 3] = colorTmp.r;
      revArr[i * 3 + 1] = colorTmp.g;
      revArr[i * 3 + 2] = colorTmp.b;

      timingArr[i * 2] = it.trigger;
      timingArr[i * 2 + 1] = it.fallDur;
    }
    dominoGeo.setAttribute('aSideCol', new THREE.InstancedBufferAttribute(sideArr, 3));
    dominoGeo.setAttribute('aRevealCol', new THREE.InstancedBufferAttribute(revArr, 3));
    dominoGeo.setAttribute('aTiming', new THREE.InstancedBufferAttribute(timingArr, 2));

    dominoMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.24,
      metalness: 0.05,
      clearcoat: 0.82,
      clearcoatRoughness: 0.16,
    });
    dominoMat.customProgramCacheKey = () => `domino-real-v4-${floorId}`;
    dominoMat.onBeforeCompile = (shader) => {
      shader.uniforms.uActiveProg = uActiveProg;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute vec3 aSideCol;\nattribute vec3 aRevealCol;\nattribute vec2 aTiming;\nvarying vec3 vSideCol;\nvarying vec3 vRevealCol;\nvarying vec2 vTiming;\nvarying vec3 vDomNorm;\nvarying vec2 vDomUv;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvSideCol = aSideCol;\nvRevealCol = aRevealCol;\nvTiming = aTiming;\nvDomNorm = normal;\nvDomUv = uv;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uActiveProg;\nvarying vec3 vSideCol;\nvarying vec3 vRevealCol;\nvarying vec2 vTiming;\nvarying vec3 vDomNorm;\nvarying vec2 vDomUv;',
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // -Z face holds the portrait pigment; keep standing field tiles neutral until they tip
          // so NO camera angle or fall pattern can spoil the portrait before the wave arrives!
          float isRevealFace = step(vDomNorm.z, -0.5);
          float isBackFace = step(0.5, vDomNorm.z);
          float isTopEdge = step(0.5, vDomNorm.y);
          float fallLocal = clamp((uActiveProg - vTiming.x) / max(0.001, vTiming.y), 0.0, 1.0);
          float revealMask = smoothstep(0.32, 0.72, fallLocal);
          vec3 faceCol = mix(vSideCol, vRevealCol, revealMask);
          vec3 baseCol = mix(vSideCol, faceCol, isRevealFace);
          // Real molded chamfer border + inner rim highlight so every domino reads in 3D even on pure white pixels
          float edgeX = min(vDomUv.x, 1.0 - vDomUv.x);
          float edgeY = min(vDomUv.y, 1.0 - vDomUv.y);
          float edgeD = min(edgeX, edgeY);
          float bevelAo = mix(0.56, 1.0, smoothstep(0.0, 0.085, edgeD));
          float lipSpec = smoothstep(0.04, 0.09, edgeD) * (1.0 - smoothstep(0.09, 0.14, edgeD)) * 0.08;
          // Recessed center molding bar & spinner pin hint ONLY on the plain +Z standing back
          float centerBar = (1.0 - smoothstep(0.015, 0.036, abs(vDomUv.y - 0.5))) * step(0.14, edgeX) * isBackFace;
          float spinnerPin = (1.0 - smoothstep(0.025, 0.055, length(vec2((vDomUv.x - 0.5) * 1.15, (vDomUv.y - 0.5) * 1.9)))) * isBackFace;
          // Subtle top-edge specular lift so rows of standing dark dominoes pop distinctly from overhead
          float topLift = isTopEdge * 0.16;
          // Contact crevice shadow near bottom base between overlapping shingled tiles
          float footAo = mix(0.70, 1.0, smoothstep(0.0, 0.18, vDomUv.y));
          // Slightly darken thin outer frame of the painted -Z face for unmistakable block separation
          vec3 molded = baseCol * (bevelAo - centerBar * 0.24) * footAo + vec3(lipSpec + topLift) + vec3(0.24, 0.22, 0.18) * spinnerPin * 0.35;
          diffuseColor.rgb = clamp(molded, 0.0, 1.0);`,
        );
    };

    dominoMesh = new THREE.InstancedMesh(dominoGeo, dominoMat, total);
    dominoMesh.castShadow = total <= 20500;
    dominoMesh.receiveShadow = true;
    scene.add(dominoMesh);
    lastRenderedPreview = false;
    lastRenderedSettled = false;
  };

  const hexToRgb01 = (hex: string): [number, number, number] => {
    const h = hex.replace('#', '');
    return [
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255,
    ];
  };

  return {
    getBaseDurationSec: (params, holdSec) => Math.max(14, Math.min(90, Number(params.activeDuration ?? 45))) + holdSec,
    getSummaryMeta: () =>
      instances.length > 0 ? `${cols}×${rows} (${instances.length.toLocaleString('en-US')} fichas reales)` : 'Listo',
    getPhaseLabel: (prog, isReveal, params) => {
      if (isReveal) return `${instances.length.toLocaleString('en-US')} fichas caídas · 100%`;
      const wMode = (params.wave as DominoWave) || 'fan_cascade';
      const a1End = wMode === 'fan_cascade' ? 0.168 : 0.175;
      const a2End = wMode === 'fan_cascade' ? 0.268 : 0.270;
      const sCount = wMode === 'fan_cascade' ? 30 : 24;
      if (prog < a1End) return wMode === 'double_split' ? 'Doble cadena inicial' : `Cadena inicial · 1 → ${sCount}`;
      if (prog < a2End) {
        return wMode === 's_snake'
          ? 'Serpiente en S'
          : wMode === 'spiral_in'
            ? 'Espiral central'
            : wMode === 'double_split'
              ? 'Doble choque'
              : wMode === 'radial'
                ? 'Onda expansiva'
                : wMode === 'diagonal'
                  ? 'Cascada diagonal'
                  : 'División piramidal';
      }
      return `Cascada ${Math.round(prog * 100)}%`;
    },
    prepare: (ctx, params) => {
      const floorId = (params.floor as DominoFloor) || 'wood_gym';
      const spec = FLOOR_SPECS[floorId];
      const aspect = ctx.processed.preparedCanvas.width / Math.max(1, ctx.processed.preparedCanvas.height);

      // High-density real-world portrait grid (default 120 cols => ~11k–14k dominoes, up to ~23k at 160!)
      cols = Math.max(48, Math.min(160, Math.round(Number(params.cols ?? 120))));
      rows = Math.max(36, Math.min(150, Math.round(cols / Math.max(0.45, Math.min(2.2, aspect)))));

      const tmp = document.createElement('canvas');
      tmp.width = cols;
      tmp.height = rows;
      const tCtx = tmp.getContext('2d', { willReadFrequently: true })!;
      tCtx.drawImage(ctx.processed.preparedCanvas, 0, 0, cols, rows);
      const data = tCtx.getImageData(0, 0, cols, rows).data;
      tmp.width = 0;
      tmp.height = 0;

      const colorMode = (params.colorMode as DominoColorMode) || 'full_color';
      const wave = (params.wave as DominoWave) || 'fan_cascade';
      activeWave = wave;

      worldW = 10.6;
      worldD = worldW / Math.max(0.45, Math.min(2.2, aspect));
      const stepX = worldW / cols;
      const stepZ = worldD / rows;

      // Tighter real-world gap (0.94) with dark molded casing gives sharp 3D block separation!
      const tileW = stepX * 0.94;
      const tileH = Math.max(tileW * 1.44, stepZ * 1.32);
      const tileT = Math.min(stepZ * 0.22, tileH * 0.16);
      const restTilt = 1.43; // ~82° crisp shingled lay exposing full -Z pigment with minimal wood bleed

      const neutralRgb = hexToRgb01(spec.neutralFace);
      const starterAccentRgb = hexToRgb01(spec.starterAccent);
      const { starterRgb, splitterRgb } = extractDominoPalette(data, colorMode, floorId);

      instances = [];
      starterPath = [];
      starterChains = [];

      const backZ = -worldD * 0.5;
      const sTileW = Math.max(0.135, tileW * 1.85);
      const sTileH = sTileW * 1.92;
      const sTileT = sTileH * 0.125;
      const sStep = sTileH * 0.50; // Exact pro domino ratio (~0.50H -> 22° contact angle!)

      const addStarterChain = (
        pts: Array<{ x: number; z: number }>,
        recordCameraPath: boolean,
        tStart = 0.012,
        tEnd = 0.175,
        accentEvery = 4,
      ) => {
        const dt = pts.length > 1 ? (tEnd - tStart) / (pts.length - 1) : 0.005;
        // Tile k hits tile k+1 at local = 0.50 (~22.5° impact -> exact rigid-body contact clamp follows!)
        const starterFallDur = Math.max(0.009, dt * 2.0);
        const chainIndices: number[] = [];
        const chainDists: number[] = [];
        for (let k = 0; k < pts.length; k++) {
          const cur = pts[k];
          const next = pts[Math.min(pts.length - 1, k + 1)];
          const prev = pts[Math.max(0, k - 1)];
          const yaw = Math.atan2(next.x - prev.x, next.z - prev.z);
          const u = pts.length > 1 ? k / (pts.length - 1) : 0;
          const trigger = tStart + u * (tEnd - tStart);
          if (recordCameraPath) {
            starterPath.push({ x: cur.x, z: cur.z, t: trigger });
          }
          if (k < pts.length - 1) {
            chainDists.push(Math.max(sTileT * 1.2, Math.hypot(next.x - cur.x, next.z - cur.z)));
          }
          chainIndices.push(instances.length);
          const col = k % accentEvery === 0 ? starterAccentRgb : starterRgb;
          instances.push({
            x: cur.x,
            z: cur.z,
            yaw,
            trigger,
            fallDur: starterFallDur,
            restTilt: 1.29,
            scaleW: sTileW,
            scaleH: sTileH,
            scaleT: sTileT,
            sideR: col[0], sideG: col[1], sideB: col[2],
            revealR: col[0], revealG: col[1], revealB: col[2],
            kind: 'starter',
          });
        }
        if (chainIndices.length > 1) {
          starterChains.push({
            indices: chainIndices,
            dists: chainDists,
            h: sTileH,
            t: sTileT,
          });
        }
      };

      // ─── Act 1 & 2: Physically matched starter chains per fall pattern ───
      if (wave === 'fan_cascade') {
        const splitterEntryZ = backZ - 2.25;
        apexZ = splitterEntryZ;
        const starterLen = 30;
        const pts: Array<{ x: number; z: number }> = [];
        for (let k = 0; k < starterLen; k++) {
          const u = k / (starterLen - 1);
          const z = splitterEntryZ - (1 - u) * ((starterLen - 1) * sStep);
          const x = Math.sin(u * Math.PI * 1.2) * 0.92 * (1 - u * 0.9);
          pts.push({ x, z });
        }
        addStarterChain(pts, true, 0.012, 0.168);

        // Tightly set 12-tier fan splitter bridging seamlessly into the full width of the field
        const tiers = 12;
        const splitStartZ = splitterEntryZ + sStep * 0.95;
        const splitEndZ = backZ - Math.max(0.16, stepZ * 0.9);
        for (let tr = 0; tr < tiers; tr++) {
          const f = tr / (tiers - 1);
          const z = splitStartZ + f * (splitEndZ - splitStartZ);
          const halfSpan = 0.22 + f * (worldW * 0.495 - 0.22);
          const count = Math.max(3, Math.round(3 + f * 54));
          for (let m = 0; m < count; m++) {
            const s = count === 1 ? 0 : (m / (count - 1)) * 2 - 1;
            const x = s * halfSpan;
            const prevHalf = Math.max(0.08, halfSpan - (worldW * 0.495) / (tiers * 1.05));
            const dx = x - s * prevHalf;
            const dz = Math.max(0.09, (splitEndZ - splitStartZ) / tiers);
            const yaw = Math.atan2(dx * 0.68, dz);
            const trig = 0.168 + f * 0.094 + Math.abs(s) * 0.012;
            const col = tr % 2 === 0 ? splitterRgb : starterRgb;
            const pW = Math.max(0.105, tileW * 1.52);
            const pH = pW * 1.85;
            instances.push({
              x,
              z,
              yaw,
              trigger: trig,
              fallDur: 0.017,
              restTilt: 1.30,
              scaleW: pW,
              scaleH: pH,
              scaleT: pH * 0.15,
              sideR: col[0], sideG: col[1], sideB: col[2],
              revealR: col[0], revealG: col[1], revealB: col[2],
              kind: 'splitter',
            });
          }
        }
      } else if (wave === 'double_split') {
        apexZ = 0;
        const leftPts: Array<{ x: number; z: number }> = [];
        const rightPts: Array<{ x: number; z: number }> = [];
        const nPts = 24;
        const runLen = (nPts - 1) * sStep;
        for (let k = 0; k < nPts; k++) {
          const u = k / (nPts - 1);
          const lx = -worldW * 0.5 - runLen + u * (runLen - sStep * 0.6);
          const lz = Math.sin(u * Math.PI * 1.25) * 0.72 * (1 - u * 0.85);
          leftPts.push({ x: lx, z: lz });
          rightPts.push({ x: -lx, z: -lz });
        }
        addStarterChain(leftPts, true, 0.012, 0.175);
        addStarterChain(rightPts, false, 0.012, 0.175);
      } else if (wave === 'spiral_in' || wave === 's_snake' || wave === 'diagonal') {
        const entryX = -worldW * 0.5 + stepX * 1.5;
        const entryZ = backZ - 0.18;
        apexZ = entryZ;
        const pts: Array<{ x: number; z: number }> = [];
        const nPts = 24;
        const runLen = (nPts - 1) * sStep;
        for (let k = 0; k < nPts; k++) {
          const u = k / (nPts - 1);
          const x = entryX - (1 - u) * (runLen * 0.62) + Math.sin(u * Math.PI) * 0.28;
          const z = entryZ - (1 - u) * (runLen * 0.78);
          pts.push({ x, z });
        }
        addStarterChain(pts, true, 0.012, 0.175);
      } else {
        apexZ = 0;
        const pts: Array<{ x: number; z: number }> = [];
        const nPts = 24;
        const runLen = (nPts - 1) * sStep;
        for (let k = 0; k < nPts; k++) {
          const u = k / (nPts - 1);
          const z = backZ - runLen + u * runLen;
          const x = Math.sin(u * Math.PI * 1.2) * 0.42 * (1 - u);
          pts.push({ x, z });
        }
        addStarterChain(pts, true, 0.012, 0.175);
      }

      // ─── Act 3: Dense full-resolution portrait domino field with real wave yaw! ───
      for (let rz = 0; rz < rows; rz++) {
        const wz = (rz - (rows - 1) * 0.5) * stepZ;
        const v = rz / Math.max(1, rows - 1);
        for (let cx = 0; cx < cols; cx++) {
          const wx = (cx - (cols - 1) * 0.5) * stepX;
          const u = cx / Math.max(1, cols - 1);
          const i = rz * cols + cx;
          const o = i * 4;
          const r = data[o] / 255;
          const g = data[o + 1] / 255;
          const b = data[o + 2] / 255;
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          let rr = r, rg = g, rb = b;
          if (colorMode === 'two_tone') {
            const bw = lum > 0.48 ? 0.94 : 0.08;
            rr = bw; rg = bw; rb = bw;
          } else if (colorMode === 'neon_indigo') {
            rr = Math.min(1, lum * 0.55 + 0.06);
            rg = Math.min(1, lum * 0.62 + 0.08);
            rb = Math.min(1, lum * 0.98 + 0.18);
          }

          const jitter = ((rz * 37 + cx * 71) % 13) / 1400;
          let fieldT = v;
          let yaw = 0;
          let startT = 0.258;
          let spanT = 0.67;
          let tileFallDur = 0.018;

          if (wave === 's_snake') {
            // Genuine crisp single serpentine ribbon (~10–12 non-overlapping horizontal lanes)
            // instead of 8–12 overlapping rows falling simultaneously!
            const numBands = Math.max(6, Math.min(12, Math.round(rows / 11)));
            const bandF = (rz / Math.max(1, rows)) * numBands;
            const bandIdx = Math.min(numBands - 1, Math.floor(bandF));
            const rowInBand = bandF - bandIdx;
            const evenBand = bandIdx % 2 === 0;
            const along = evenBand ? u : 1 - u;
            const turnZone = Math.max(0, (along - 0.88) / 0.12);
            const bandPhase = along * 0.95 + turnZone * rowInBand * 0.05;
            fieldT = (bandIdx + bandPhase) / numBands;
            const straightYaw = evenBand ? Math.PI * 0.5 : -Math.PI * 0.5;
            yaw = THREE.MathUtils.lerp(straightYaw, 0, turnZone * 0.82);
            startT = 0.180;
            spanT = 0.75;
            tileFallDur = 0.015;
          } else if (wave === 'spiral_in') {
            const ring = Math.min(cx, rz, cols - 1 - cx, rows - 1 - rz);
            const maxRing = Math.max(1, Math.floor(Math.min(cols, rows) * 0.5));
            const topD = rz - ring;
            const botD = rows - 1 - ring - rz;
            const leftD = cx - ring;
            const rightD = cols - 1 - ring - cx;
            const wLen = Math.max(1, cols - 1 - ring * 2);
            const hLen = Math.max(1, rows - 1 - ring * 2);
            const perim = 2 * (wLen + hLen);
            let frac = 0;
            if (topD === 0) {
              frac = leftD / perim;
              yaw = Math.PI * 0.5;
            } else if (rightD === 0) {
              frac = (wLen + topD) / perim;
              yaw = 0;
            } else if (botD === 0) {
              frac = (wLen + hLen + rightD) / perim;
              yaw = -Math.PI * 0.5;
            } else {
              frac = (wLen * 2 + hLen + botD) / perim;
              yaw = Math.PI;
            }
            const rNorm = ring / maxRing;
            const ringProgress = 1 - Math.pow(1 - rNorm, 1.55);
            const ringWidth = 1.55 * Math.pow(Math.max(0.05, 1 - rNorm), 0.55) / maxRing;
            fieldT = Math.min(1, ringProgress + frac * ringWidth * 0.92);
            startT = 0.185;
            spanT = 0.72;
          } else if (wave === 'double_split') {
            const fromSide = Math.min(u, 1 - u) * 2;
            const vSpread = Math.abs(v - 0.5) * 2;
            fieldT = Math.min(1, fromSide * 0.82 + vSpread * 0.18);
            yaw = u < 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5;
            startT = 0.185;
            spanT = 0.71;
          } else if (wave === 'radial') {
            // Physically connected radial wave emanating straight from the starter impact at (0, backZ)!
            const originZ = -worldD * 0.5;
            const maxRad = Math.hypot(worldW * 0.5, worldD);
            const dx = wx;
            const dz = wz - originZ;
            fieldT = Math.min(1, Math.hypot(dx, dz) / Math.max(0.1, maxRad));
            yaw = Math.atan2(dx, Math.max(0.05, dz));
            startT = 0.180;
            spanT = 0.72;
          } else if (wave === 'diagonal') {
            fieldT = Math.min(1, u * 0.45 + v * 0.55);
            yaw = Math.atan2(worldW, worldD);
            startT = 0.185;
            spanT = 0.71;
          } else {
            fieldT = Math.min(1, v * 0.92 + Math.abs(u - 0.5) * 0.10);
            yaw = 0;
          }

          instances.push({
            x: wx,
            z: wz,
            yaw,
            trigger: startT + fieldT * spanT + (wave === 's_snake' ? jitter * 0.35 : jitter),
            fallDur: tileFallDur,
            restTilt,
            scaleW: tileW,
            scaleH: tileH,
            scaleT: tileT,
            sideR: neutralRgb[0], sideG: neutralRgb[1], sideB: neutralRgb[2],
            revealR: rr, revealG: rg, revealB: rb,
            kind: 'field',
          });
        }
      }

      ensureScene(ctx.width, ctx.height, floorId);
      if (keyLight) {
        const spanX = Math.max(worldW * 0.65 + 4, activeWave === 'double_split' ? worldW * 0.5 + 8 : 0);
        const spanZ = Math.max(worldD * 0.65 + 6, activeWave === 'fan_cascade' ? worldD * 0.5 + 11 : worldD * 0.5 + 8);
        keyLight.shadow.camera.left = -spanX;
        keyLight.shadow.camera.right = spanX;
        keyLight.shadow.camera.top = spanZ;
        keyLight.shadow.camera.bottom = -spanZ - 3;
        keyLight.shadow.camera.far = Math.max(64, spanZ * 3.5);
        keyLight.shadow.camera.updateProjectionMatrix();
      }
      rebuildMesh(floorId);
      lastClackIdx = 0;
      nextLiveClackTime = -1;
      lastStarterIdx = -1;
      lastObservedAudioTime = -1;
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, params, isPreview }) => {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const floorId = curFloor ?? ((params.floor as DominoFloor) || 'wood_gym');
      if (!ctx || instances.length === 0) {
        return { eyebrowText: 'DOMINOMOSAIC 3D', headlineText: 'READY' };
      }
      if (!renderer || !scene || !camera) {
        ensureScene(w, h, floorId);
        rebuildMesh(floorId);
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
        const spec = FLOOR_SPECS[floorId];
        const hasCustomBg = Boolean(config.sceneBgColor && config.sceneBgColor !== 'auto');
        const bgHex = hasCustomBg ? config.sceneBgColor : spec.bg;
        const fogHex = hasCustomBg ? config.sceneBgColor : spec.fog;
        if (scene.background instanceof THREE.Color) {
          scene.background.set(bgHex);
        } else {
          bgScratch.set(bgHex);
          scene.background = bgScratch;
        }
        if (scene.fog instanceof THREE.Fog) {
          scene.fog.color.set(fogHex);
        }
        if (floorMesh) {
          const fm = floorMesh.material as THREE.MeshStandardMaterial;
          const nextMap = hasCustomBg ? null : floorTex;
          if (fm.map !== nextMap) {
            fm.map = nextMap;
            fm.needsUpdate = true;
          }
          if (hasCustomBg) {
            fm.color.set(config.sceneBgColor);
          } else {
            fm.color.set('#ffffff');
          }
        }
      }

      const activeDur = Math.max(0.2, durationSec - holdSec);
      const rawP = isPreview ? 1 : Math.max(0, Math.min(1, timeSec / activeDur));
      const allSettledNow = isPreview || rawP >= 0.999;
      uActiveProg.value = isPreview ? 1.0 : rawP;
      let fallenCount = allSettledNow ? instances.length : 0;

      // Skip redundant CPU matrix uploads when static preview or final hold is already rendered
      if (dominoMesh && !((isPreview && lastRenderedPreview) || (allSettledNow && lastRenderedSettled))) {
        if (tiltScratch.length !== instances.length) {
          tiltScratch = new Float32Array(instances.length);
        }
        fallenCount = 0;
        for (let i = 0; i < instances.length; i++) {
          const it = instances[i];
          if (allSettledNow) {
            tiltScratch[i] = it.restTilt;
            continue;
          }
          const local = Math.max(0, Math.min(1, (rawP - it.trigger) / it.fallDur));

          // Authentic gravity-accelerated tipping curve:
          // starter hits neighbor at local = 0.50 (~22.5°), then exact rigid-body contact clamp prevents clipping!
          let tilt = 0;
          if (local > 0 && local < 1) {
            const curve =
              it.kind === 'starter'
                ? 0.22 * local + 0.78 * local * local
                : 0.38 * local + 0.62 * local * local;
            tilt = curve * it.restTilt;
          } else if (local >= 1) {
            if (it.kind === 'starter') {
              tilt = it.restTilt;
            } else {
              const since = rawP - it.trigger - it.fallDur;
              const bounce = Math.exp(-since * 32) * Math.sin(since * 85) * 0.024;
              tilt = it.restTilt + bounce;
            }
          }
          tiltScratch[i] = tilt;
        }

        // Exact back-to-front rigid-body contact constraint on starter chains:
        // H * sin(theta - phi) + T = d * cos(phi) -> zero interpenetration, textbook shingled cascade!
        if (!allSettledNow) {
          for (let c = 0; c < starterChains.length; c++) {
            const ch = starterChains[c];
            for (let k = ch.indices.length - 2; k >= 0; k--) {
              const curIdx = ch.indices[k];
              const nextIdx = ch.indices[k + 1];
              const phi = tiltScratch[nextIdx];
              tiltScratch[curIdx] = clampDominoTiltToFrontNeighbor(
                tiltScratch[curIdx],
                phi,
                ch.dists[k],
                ch.t,
                ch.h,
              );
            }
          }
        }

        for (let i = 0; i < instances.length; i++) {
          const it = instances[i];
          const tilt = tiltScratch[i];
          if (tilt >= it.restTilt * 0.78) fallenCount++;

          dummy.position.set(it.x, 0, it.z);
          dummy.rotation.set(tilt, it.yaw, 0);
          dummy.scale.set(it.scaleW, it.scaleH, it.scaleT);
          dummy.updateMatrix();
          dominoMesh.setMatrixAt(i, dummy.matrix);
        }
        dominoMesh.instanceMatrix.needsUpdate = true;
        lastRenderedPreview = isPreview;
        lastRenderedSettled = allSettledNow;
      }

      // ─── C¹-Continuous 3-Act Drone Choreography (ZERO jumps between acts!) ───
      const camZoom = Number(params.camZoom ?? 1.0);
      const isPortrait = h > w * 1.1;
      const aspect = w / Math.max(1, h);
      const tanHalfFov = Math.tan(THREE.MathUtils.degToRad((camera?.fov ?? 36) * 0.5));
      const safeW = isPortrait ? 0.78 : 0.72;
      const safeH = isPortrait ? 0.50 : 0.60;
      const dW = (worldW * 0.5) / (tanHalfFov * aspect * safeW);
      const dH = (worldD * 0.5) / (tanHalfFov * safeH);
      const fitDist = Math.max(dW, dH);
      const finalDist = fitDist / Math.max(0.75, Math.min(1.4, camZoom));
      updateCameraAndFogBounds(finalDist);

      const smooth = (t: number) => {
        const c = Math.max(0, Math.min(1, t));
        return c * c * (3 - 2 * c);
      };
      const smoother = (t: number) => {
        const c = Math.max(0, Math.min(1, t));
        return c * c * c * (c * (c * 6 - 15) + 10);
      };
      // Sample the starter tip EXACTLY by simulation time rawP (never eased ahead/behind!)
      // so the actively falling dominoes stay dead-center in frame throughout Act 1!
      const sampleStarterByTime = (tRaw: number) => {
        const len = starterPath.length;
        if (len === 0) return { x: 0, z: apexZ };
        if (tRaw <= starterPath[0].t) return { x: starterPath[0].x, z: starterPath[0].z };
        if (tRaw >= starterPath[len - 1].t) return { x: starterPath[len - 1].x, z: starterPath[len - 1].z };
        for (let i = 0; i < len - 1; i++) {
          const a = starterPath[i];
          const b = starterPath[i + 1];
          if (tRaw >= a.t && tRaw <= b.t) {
            const f = (tRaw - a.t) / Math.max(1e-5, b.t - a.t);
            return {
              x: THREE.MathUtils.lerp(a.x, b.x, f),
              z: THREE.MathUtils.lerp(a.z, b.z, f),
            };
          }
        }
        return { x: starterPath[len - 1].x, z: starterPath[len - 1].z };
      };

      const act1End = activeWave === 'fan_cascade' ? 0.168 : 0.175;
      const act2End = activeWave === 'fan_cascade' ? 0.268 : 0.270;

      const evalAct1 = (tProg: number, outPos: THREE.Vector3, outLook: THREE.Vector3) => {
        const tip = sampleStarterByTime(Math.min(tProg, act1End));
        const u = Math.max(0, Math.min(1, tProg / act1End));
        if (activeWave === 'fan_cascade') {
          // Macro close-up locked right onto the falling domino tip -> gently widens into the pyramid!
          outPos.set(
            tip.x + THREE.MathUtils.lerp(1.25, 2.2, u * u),
            THREE.MathUtils.lerp(1.38, 2.35, u * u),
            tip.z + THREE.MathUtils.lerp(1.55, 1.95, u * u),
          );
          outLook.set(
            tip.x,
            0.20,
            tip.z - THREE.MathUtils.lerp(0.10, -0.15, u),
          );
          return;
        }
        if (activeWave === 'double_split') {
          outPos.set(
            tip.x + THREE.MathUtils.lerp(1.35, 1.85, u),
            THREE.MathUtils.lerp(1.55, 2.95, u * u),
            tip.z + THREE.MathUtils.lerp(1.95, 2.45, u),
          );
          outLook.set(tip.x, 0.20, tip.z);
          return;
        }
        // s_snake, spiral_in, diagonal, radial: locked tightly onto the active corner starter tip
        outPos.set(
          tip.x + THREE.MathUtils.lerp(1.25, 1.75, u),
          THREE.MathUtils.lerp(1.42, 2.45, u * u),
          tip.z + THREE.MathUtils.lerp(1.60, 1.95, u),
        );
        outLook.set(tip.x, 0.20, tip.z - 0.12);
      };

      const act2Y =
        activeWave === 's_snake'
          ? Math.max(finalDist * 0.86, dW * 0.96)
          : Math.max(Math.min(finalDist * 0.84, 34), dW * 0.92);
      const act2Z =
        activeWave === 's_snake'
          ? Math.max(4.5, worldD * 0.36)
          : Math.max(5.5, worldD * 0.44);
      act2EndPosScratch.set(
        activeWave === 'double_split' || activeWave === 's_snake' ? 0 : activeWave === 'spiral_in' ? 2.4 : 2.8,
        act2Y,
        act2Z,
      );
      act2EndLookScratch.set(0, 0.05, activeWave === 'fan_cascade' ? -worldD * 0.06 : 0);

      if (isPreview) {
        camPosScratch.set(0, finalDist, 0.01);
        lookAtScratch.set(0, 0.02, 0);
      } else {
        // Overlapping C¹/C² cross-fades eliminate dead-stops at act1End and whips at act2End
        evalAct1(rawP, a1PosScratch, a1LookScratch);
        finalPosScratch.set(0, finalDist * 0.99, 0.08);
        finalLookScratch.set(0, 0.0, 0.0);

        const b1Start = act1End - 0.03;
        const b1Span = Math.max(0.06, act2End - act1End + 0.01);
        const b1 = smooth((rawP - b1Start) / b1Span);

        const b2Start = act2End - 0.05;
        const b2Span = Math.max(0.12, 0.96 - b2Start);
        const b2 = smoother((rawP - b2Start) / b2Span);

        camPosScratch.copy(a1PosScratch).lerp(act2EndPosScratch, b1).lerp(finalPosScratch, b2);
        lookAtScratch.copy(a1LookScratch).lerp(act2EndLookScratch, b1).lerp(finalLookScratch, b2);
      }

      camera!.position.copy(camPosScratch);
      camera!.lookAt(lookAtScratch);
      renderer!.render(scene!, camera!);
      ctx.drawImage(renderer!.domElement, 0, 0, w, h);

      const isReveal = rawP >= 0.999;
      const midLabel =
        activeWave === 's_snake'
          ? 'S-SNAKE WAVE'
          : activeWave === 'spiral_in'
            ? 'CENTER SPIRAL'
            : activeWave === 'double_split'
              ? 'DOUBLE SPLIT'
              : activeWave === 'radial'
                ? '360° RIPPLE'
                : activeWave === 'diagonal'
                  ? 'DIAGONAL CASCADE'
                  : 'PYRAMID SPLIT';
      return {
        eyebrowText: `${fallenCount.toLocaleString('en-US')} / ${instances.length.toLocaleString('en-US')} DOMINOES`,
        headlineText: isReveal
          ? 'CHAIN COMPLETE'
          : rawP < act1End
            ? activeWave === 'double_split'
              ? 'DOUBLE START'
              : 'TILE 1 STARTED'
            : rawP < act2End
              ? midLabel
              : `${Math.round(rawP * 100)}% FALLEN`,
        highlightHeadline: isReveal,
        milestonePop: isReveal ? Math.max(0, 1 - (timeSec - activeDur) * 2.8) : 0,
      };
    },
    onLiveAudioTick: ({ prevTime, curTime, durationSec, holdSec, soundVol, params }) => {
      if (soundVol <= 1 || instances.length === 0) return;
      const activeDur = Math.max(0.2, durationSec - holdSec);
      if (curTime >= activeDur - 0.04) return;
      const ctx = getLiveAudioContext();
      if (!ctx) return;
      const noiseBuf = getDominoNoiseBuffer(ctx);
      const prog = curTime / activeDur;
      const prevProg = prevTime / activeDur;
      const vol = soundVol / 100;
      const isWood = (curFloor ?? ((params.floor as DominoFloor) || 'wood_gym')) === 'wood_gym';

      // Reset indices on loop, rewind, OR pause+seek backward!
      if (curTime < prevTime || (lastObservedAudioTime >= 0 && curTime < lastObservedAudioTime - 0.05)) {
        lastStarterIdx = -1;
        lastClackIdx = 0;
        nextLiveClackTime = -1;
      }
      lastObservedAudioTime = curTime;

      const maxStarterT = activeWave === 'fan_cascade' ? 0.168 : 0.175;
      if (starterPath.length > 0 && lastStarterIdx < starterPath.length - 1) {
        // EXACT 1-to-1 synchronized domino hit clack for every falling starter tile!
        for (let k = Math.max(0, lastStarterIdx + 1); k < starterPath.length; k++) {
          const hitT = starterPath[k].t;
          if (hitT <= prog && hitT >= prevProg - 0.025) {
            const jit = 0.88 + (((k * 37) % 19) / 19) * 0.28;
            scheduleDominoClack(ctx, noiseBuf, ctx.currentTime, Math.min(0.165, vol * 0.145), jit, isWood ? 1.0 : 0.0);
            lastStarterIdx = k;
          } else if (hitT > prog) {
            break;
          }
        }
      }
      if (prog < maxStarterT) return;

      // Seamless handoff into jittered splitter & full-field cascade (<= 24 Hz, matching offline!)
      if (nextLiveClackTime < 0 || curTime >= nextLiveClackTime) {
        const isSplit = activeWave === 'fan_cascade' && prog < 0.268;
        const fieldU = Math.max(0, Math.min(1, (prog - (activeWave === 'fan_cascade' ? 0.26 : 0.175)) / 0.72));
        const rate = Math.min(
          24,
          isSplit
            ? 14 + Math.max(0, Math.min(1, (prog - 0.168) / 0.10)) * 10
            : 16 + Math.sin(fieldU * Math.PI) * 8,
        );
        const jit = 0.82 + (((lastClackIdx * 53 + 11) % 29) / 29) * 0.42;
        const amp = Math.min(0.15, vol * (isSplit ? 0.12 : 0.11));
        const woodWt = isWood ? (isSplit ? 0.55 : 0.28) : 0.0;
        scheduleDominoClack(ctx, noiseBuf, ctx.currentTime, amp, jit, woodWt);
        const stepDt = Math.max(0.03, (1 / rate) * (0.72 + (((lastClackIdx * 17) % 11) / 11) * 0.56));
        nextLiveClackTime = curTime + stepDt;
        lastClackIdx++;
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 392.0),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol, params }) =>
      renderOfflineDominoAudio({
        durationSec,
        holdSec,
        soundVol,
        starterTimes: starterPath.map((s) => s.t),
        isFan: activeWave === 'fan_cascade',
        isWoodFloor: (curFloor ?? ((params.floor as DominoFloor) || 'wood_gym')) === 'wood_gym',
      }),
    dispose: () => {
      if (scene && renderer) {
        disposeSceneAndRenderer({
          scene,
          renderer,
          sharedTextures: floorTex ? [floorTex] : [],
        });
      }
      envRT?.dispose();
      pmrem?.dispose();
      renderer = null;
      pmrem = null;
      envRT = null;
      scene = null;
      camera = null;
      floorMesh = null;
      floorTex = null;
      hemiLight = null;
      keyLight = null;
      rimLight = null;
      dominoMesh = null;
      dominoGeo = null;
      dominoMat = null;
      instances = [];
      starterPath = [];
      starterChains = [];
      tiltScratch = new Float32Array(0);
      curFloor = null;
      lastClackIdx = 0;
      nextLiveClackTime = -1;
      lastStarterIdx = -1;
      lastObservedAudioTime = -1;
      lastRenderedPreview = false;
      lastRenderedSettled = false;
    },
  };
}

export const DOMINO_MOSAIC_LAB: LabDefinition = {
  id: 'dominomosaic',
  studyId: 'dominomosaic',
  displayName: 'DominoMosaic 3D',
  shortName: 'DominoMosaic',
  badge: 'Cadena Realista 3D',
  accent: '#6366f1',
  emptyTitle: 'Espacio de trabajo DominoMosaic 3D',
  emptyDescription:
    'Cadena realista estilo Hevesh5: inicia con una fila curva de dominó, dispara un abanico piramidal y derriba miles de fichas brillantes sobre piso de madera para revelar tu foto.',
  generateLabel: 'Armar dominó 3D',
  compareRightTitle: 'FALLEN DOMINOES',
  exportPrefix: 'dominomosaic',
  subjectNoun: 'mosaico de dominó',
  defaultTopText: 'CAN YOU GUESS\nIT FALLING?',
  defaultWatermark: '@dominomosaic.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#e5ddd0',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: 'auto',
  defaultHoldSec: 4.0,
  defaultSoundVol: 75,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 520,
  rebuildKeys: ['cols', 'colorMode', 'floor', 'wave'],
  defaultParams: {
    cols: 120,
    colorMode: 'full_color',
    floor: 'wood_gym',
    wave: 'fan_cascade',
    activeDuration: 45,
    camZoom: 1.0,
  },
  controls: [
    {
      kind: 'select',
      key: 'floor',
      label: 'Escenario / piso',
      options: [
        { value: 'wood_gym', label: 'Madera estudio (estilo Hevesh5)' },
        { value: 'concrete_studio', label: 'Concreto galería' },
        { value: 'slate_dark', label: 'Pizarra oscura' },
      ],
    },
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
      label: 'Fichas por fila (densidad)',
      min: 48,
      max: 160,
      step: 4,
    },
    {
      kind: 'select',
      key: 'wave',
      label: 'Tipo de caída',
      options: [
        { value: 'fan_cascade', label: 'Abanico piramidal (Hevesh5)' },
        { value: 's_snake', label: 'Serpiente en S (zig-zag)' },
        { value: 'spiral_in', label: 'Espiral hacia el centro' },
        { value: 'double_split', label: 'Doble choque lateral' },
        { value: 'radial', label: 'Onda expansiva 360° (radial)' },
        { value: 'diagonal', label: 'Cascada diagonal (45°)' },
      ],
    },
    {
      kind: 'slider',
      key: 'activeDuration',
      label: 'Duración animación',
      min: 14,
      max: 90,
      step: 1,
      unit: 's',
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
