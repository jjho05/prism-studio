import * as THREE from 'three';
import { playRevealChord, playSoftClick, renderOfflineImpulseTrack } from '../../shared/lab/audioUtils';
import { DITHER_METHOD_OPTIONS, quantizeScalarRamp, type DitherMethod } from '../../shared/lab/dither';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';
import { disposeSceneAndRenderer } from '../../shared/threeDispose';
import { wasmBoxBlurSeparable, wasmUnsharp3x3 } from '../../shared/wasm/prismCore';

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
}

const DICE_PALETTES: Record<DiceTheme, DicePalette> = {
  dual_bw: {
    bg: '#0c1214',
    felt: '#152024',
    darkBody: '#0c0e12',
    darkPip: '#f7f5f0',
    lightBody: '#f5f1e8',
    lightPip: '#08090c',
    dual: true,
    roughness: 0.36,
    metalness: 0.04,
  },
  obsidian_white: {
    bg: '#0b0d12',
    felt: '#1a1f29',
    darkBody: '#0c0e13',
    darkPip: '#f7f8fb',
    lightBody: '#0c0e13',
    lightPip: '#f7f8fb',
    dual: false,
    roughness: 0.35,
    metalness: 0.12,
  },
  ivory_black: {
    bg: '#091b18',
    felt: '#12362e',
    darkBody: '#f5f0e6',
    darkPip: '#060709',
    lightBody: '#f5f0e6',
    lightPip: '#060709',
    dual: false,
    roughness: 0.36,
    metalness: 0.04,
  },
  casino_red: {
    bg: '#1c0c10',
    felt: '#2d1219',
    darkBody: '#8e1620',
    darkPip: '#fff8e8',
    lightBody: '#8e1620',
    lightPip: '#fff8e8',
    dual: false,
    roughness: 0.30,
    metalness: 0.08,
  },
  brass_gold: {
    bg: '#14110b',
    felt: '#262015',
    darkBody: '#c9a34c',
    darkPip: '#110e08',
    lightBody: '#c9a34c',
    lightPip: '#110e08',
    dual: false,
    roughness: 0.30,
    metalness: 0.58,
  },
};

/**
 * Calibrated monotonic pip radii in [0..1] face UV coordinates.
 * Face 6 sits at dx=0.255, dy=0.318 so r=0.150 keeps a crisp inter-pip gap while
 * delivering ~42.4% real pip coverage (vs only ~2.3% on face 1).
 */
const PIP_RADII = [0.086, 0.110, 0.120, 0.130, 0.140, 0.150] as const;

interface DiceLevel {
  pips: number; // 1..6
  isLightDie: boolean;
  linLum: number;
  srgbLum: number;
  pipArea: number;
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
    // 6 black dice (1..6 white pips) + 6 white dice (6..1 black pips) = 12 physical levels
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

function sampleDiceGridLuminance(sourceCanvas: HTMLCanvasElement, cols: number, rows: number, bgHex: string): Float32Array {
  const N = cols * rows;
  const tmp = document.createElement('canvas');
  tmp.width = cols;
  tmp.height = rows;
  const tCtx = tmp.getContext('2d', { willReadFrequently: true })!;
  tCtx.fillStyle = bgHex;
  tCtx.fillRect(0, 0, cols, rows);
  tCtx.imageSmoothingEnabled = true;
  tCtx.imageSmoothingQuality = 'high';
  tCtx.drawImage(sourceCanvas, 0, 0, cols, rows);
  const d = tCtx.getImageData(0, 0, cols, rows).data;

  const srgb = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    const r = d[o] / 255;
    const g = d[o + 1] / 255;
    const b = d[o + 2] / 255;
    srgb[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  return srgb;
}

/** Gentle 3x3 unsharp mask so eyes, eyebrows, hair, fur, and crisp text survive downsampling. */
function applyUnsharpMask(lum: Float32Array, cols: number, rows: number, amount = 0.30): Float32Array {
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

/** Separable box blur helper for fast local contrast / backlit shadow recovery. */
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

function quantizeToDice(opts: {
  sourceCanvas: HTMLCanvasElement;
  cols: number;
  ditherMethod: DitherMethod;
  contrast: number;
  theme: DiceTheme;
}): {
  cols: number;
  rows: number;
  pips: Uint8Array;
  polarity: Uint8Array;
  pipAreas: Float32Array;
  order: Float32Array;
} {
  const aspect = opts.sourceCanvas.width / Math.max(1, opts.sourceCanvas.height);
  const clampedAspect = Math.max(0.42, Math.min(2.4, aspect));
  let cols = Math.max(20, Math.min(140, Math.round(opts.cols)));
  let rows = Math.max(16, Math.round(cols / clampedAspect));

  // Keep total dice <= 18,000 so WebGL stays smooth on laptops and mobile GPUs
  const MAX_DICE = 18000;
  if (cols * rows > MAX_DICE) {
    const scale = Math.sqrt(MAX_DICE / (cols * rows));
    cols = Math.max(20, Math.floor(cols * scale));
    rows = Math.max(16, Math.floor(rows * scale));
  }

  const N = cols * rows;
  const pal = DICE_PALETTES[opts.theme];
  const levels = buildDiceLevels(opts.theme);
  const rawSrgb = sampleDiceGridLuminance(opts.sourceCanvas, cols, rows, pal.bg);
  const sharpSrgb = applyUnsharpMask(rawSrgb, cols, rows, 0.34);

  // Adaptive backlit / low-key recovery: large-radius local mean preserves facial features
  // inside dark shadows (black pets, backlit portraits) and bright skies without halos.
  const localRadius = Math.max(4, Math.round(Math.min(cols, rows) * 0.14));
  const localMean = boxBlur(sharpSrgb, cols, rows, localRadius);

  const sorted = Array.from(sharpSrgb).sort((a, b) => a - b);
  const pLo = sorted[Math.floor(N * 0.015)] ?? 0;
  const pMid = sorted[Math.floor(N * 0.50)] ?? 0.5;
  const pHi = sorted[Math.floor(N * 0.985)] ?? 1;
  const span = Math.max(0.24, pHi - pLo);

  // Gentle auto-gamma: lifts underexposed images (e.g. black dog / night scene) and keeps
  // balanced photos neutral. Never crushes dark fur/eyes like full sRGB^2.2 did.
  const autoGamma = pMid < 0.38 ? Math.max(0.62, 0.62 + (pMid / 0.38) * 0.34)
    : pMid > 0.68 ? Math.min(1.22, 1.0 + ((pMid - 0.68) / 0.32) * 0.22)
    : 0.96;

  // Quantize directly in PERCEPTUAL sRGB space against each die face's true perceived sRGB brightness.
  // Eliminates both crushed dark faces AND excessive contrast banding.
  const minSrgb = levels[0].srgbLum;
  const maxSrgb = levels[levels.length - 1].srgbLum;
  const srgbSpan = Math.max(0.08, maxSrgb - minSrgb);

  const vals = new Float32Array(N);
  const stretchBlend = pal.dual ? 0.80 : 0.92;
  const localMix = pal.dual ? 0.30 : 0.36;
  const effectiveContrast = pal.dual ? opts.contrast : opts.theme === 'ivory_black' ? Math.max(opts.contrast, 1.48) : Math.max(opts.contrast, 1.26);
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

  return { cols, rows, pips, polarity, pipAreas, order: new Float32Array(N) };
}

function createDiceMosaicRenderer(): LabRendererHandle {
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let feltMesh: THREE.Mesh | null = null;
  let baseShadowMesh: THREE.Mesh | null = null;
  let dieMesh: THREE.InstancedMesh | null = null;
  let dieGeo: THREE.BoxGeometry | null = null;
  let dieMat: THREE.MeshStandardMaterial | null = null;
  let curTheme: DiceTheme | null = null;

  let gridCols = 0;
  let gridRows = 0;
  let pipsData: Uint8Array = new Uint8Array(0);
  let polarityData: Uint8Array = new Uint8Array(0);
  let pipAreaData: Float32Array = new Float32Array(0);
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
      renderer.toneMappingExposure = 0.98;
    }
    renderer.setSize(w, h, false);
    renderer.setPixelRatio(1);

    if (!scene) {
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(34, w / Math.max(1, h), 0.1, 180);

      // Balanced studio lighting — avoids clipping white dice or washing out black dice
      const hemi = new THREE.HemisphereLight('#fffdf9', '#1e293b', 0.86);
      scene.add(hemi);

      const key = new THREE.DirectionalLight('#fffaf2', 1.38);
      key.position.set(8, 22, 10);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -10;
      key.shadow.camera.right = 10;
      key.shadow.camera.top = 10;
      key.shadow.camera.bottom = -10;
      key.shadow.bias = -0.0005;
      scene.add(key);

      const rim = new THREE.DirectionalLight('#dbeafe', 0.36);
      rim.position.set(-10, 9, -9);
      scene.add(rim);

      const feltGeo = new THREE.PlaneGeometry(60, 60);
      feltGeo.rotateX(-Math.PI / 2);
      const feltMat = new THREE.MeshStandardMaterial({
        color: pal.felt,
        roughness: 0.96,
        metalness: 0.0,
      });
      feltMesh = new THREE.Mesh(feltGeo, feltMat);
      feltMesh.receiveShadow = true;
      scene.add(feltMesh);

      const shadowGeo = new THREE.PlaneGeometry(1, 1);
      shadowGeo.rotateX(-Math.PI / 2);
      const shadowMat = new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      baseShadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      baseShadowMesh.position.y = 0.002;
      scene.add(baseShadowMesh);
    }

    if (camera) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }

    scene.background = new THREE.Color(pal.bg);
    if (feltMesh) {
      (feltMesh.material as THREE.MeshStandardMaterial).color.set(pal.felt);
    }
    if (baseShadowMesh) {
      baseShadowMesh.scale.set(worldW + dieSize * 1.1, 1, worldH + dieSize * 1.1);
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

    const pal = DICE_PALETTES[theme];
    const total = gridCols * gridRows;
    if (total === 0) return;

    dieGeo = new THREE.BoxGeometry(1, 0.72, 1);
    const pipArr = new Float32Array(total);
    const polArr = new Float32Array(total);
    const areaArr = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      pipArr[i] = pipsData[i];
      polArr[i] = polarityData[i];
      areaArr[i] = pipAreaData[i];
    }
    dieGeo.setAttribute('aPip', new THREE.InstancedBufferAttribute(pipArr, 1));
    dieGeo.setAttribute('aPol', new THREE.InstancedBufferAttribute(polArr, 1));
    dieGeo.setAttribute('aArea', new THREE.InstancedBufferAttribute(areaArr, 1));

    const darkBodyLin = new THREE.Color(pal.darkBody);
    const darkPipLin = new THREE.Color(pal.darkPip);
    const lightBodyLin = new THREE.Color(pal.lightBody);
    const lightPipLin = new THREE.Color(pal.lightPip);

    dieMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: pal.roughness,
      metalness: pal.metalness,
    });

    // Pure analytical SDF dice shader:
    // - Zero mipmap bleed across adjacent dice faces
    // - Crisp recessed rounded dimples up close
    // - Automatic analytical area-average anti-aliasing at wide zoom (zero moiré / shimmer)
    dieMat.customProgramCacheKey = () => `dice-sdf-v2-${theme}`;
    dieMat.onBeforeCompile = (shader) => {
      shader.uniforms.uDarkBody = { value: darkBodyLin };
      shader.uniforms.uDarkPip = { value: darkPipLin };
      shader.uniforms.uLightBody = { value: lightBodyLin };
      shader.uniforms.uLightPip = { value: lightPipLin };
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
            // Blend early toward exact analytical pip coverage so dense grids never moiré or stripe
            float subFade = smoothstep(0.065, 0.16, px);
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

          // Subtle molded chamfer bevel around edges (faded early to avoid grid moiré at wide zoom)
          vec2 edgeDist = min(vDieUv, 1.0 - vDieUv);
          float bevel = smoothstep(0.0, 0.055, min(edgeDist.x, edgeDist.y));
          float pxEdge = max(fwidth(vDieUv.x), fwidth(vDieUv.y));
          float bevelFade = 1.0 - smoothstep(0.055, 0.125, pxEdge);
          float edgeMul = mix(1.0, 0.91 + 0.09 * bevel, bevelFade);

          vec3 topCol = mix(bodyCol * edgeMul, pipCol * dimple, pMask);
          vec3 sideCol = bodyCol * (0.76 + 0.14 * clamp(vDieUv.y, 0.0, 1.0));
          diffuseColor.rgb = mix(sideCol, topCol, topMask);`,
        );
    };

    dieMesh = new THREE.InstancedMesh(dieGeo, dieMat, total);
    dieMesh.castShadow = total <= 3200;
    dieMesh.receiveShadow = true;
    scene.add(dieMesh);
  };

  return {
    // Double speed: active drop cut in half from 13.5s to 6.75s
    getBaseDurationSec: (_params, holdSec) => 6.75 + holdSec,
    getSummaryMeta: () =>
      gridCols > 0 ? `${gridCols}×${gridRows} (${(gridCols * gridRows).toLocaleString('en-US')} dados)` : 'Listo',
    getPhaseLabel: (prog, isReveal) =>
      isReveal
        ? `${(gridCols * gridRows).toLocaleString('en-US')} dados · 100%`
        : `Alineando dados ${Math.round(prog * 100)}%`,
    prepare: (ctx, params) => {
      const theme = (params.theme as DiceTheme) || 'dual_bw';
      const q = quantizeToDice({
        sourceCanvas: ctx.processed.preparedCanvas,
        cols: Number(params.cols ?? 96),
        ditherMethod: (params.ditherMethod as DitherMethod) || 'error_diffusion',
        contrast: Number(params.contrast ?? 1.15),
        theme,
      });
      gridCols = q.cols;
      gridRows = q.rows;
      pipsData = q.pips;
      polarityData = q.polarity;
      pipAreaData = q.pipAreas;
      const pattern = (params.pattern as DicePattern) || 'wave';
      const total = gridCols * gridRows;
      orderData = new Float32Array(total);
      diceOffsets = new Float32Array(total);
      for (let r = 0; r < gridRows; r++) {
        for (let c = 0; c < gridCols; c++) {
          const i = r * gridCols + c;
          const u = c / Math.max(1, gridCols - 1);
          const v = r / Math.max(1, gridRows - 1);
          const jitter = ((r * 73 + c * 137) % 19) / 210;
          if (pattern === 'spiral') {
            orderData[i] = Math.min(0.95, Math.hypot(u - 0.5, v - 0.5) * 1.18 + jitter * 0.55);
          } else if (pattern === 'rows') {
            orderData[i] = Math.min(0.95, v * 0.86 + u * 0.1 + jitter * 0.25);
          } else {
            orderData[i] = Math.min(0.95, u * 0.48 + v * 0.42 + jitter);
          }
          diceOffsets[i] = ((r * 31 + c * 97) % 29) / 29;
        }
      }
      dieSize = 11.4 / Math.max(gridCols, gridRows);
      worldW = gridCols * dieSize;
      worldH = gridRows * dieSize;
      ensureScene(ctx.width, ctx.height, theme);
      rebuildDiceMesh(theme);
      lastClickBucket = -1;
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, params, isPreview }) => {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const theme = (params.theme as DiceTheme) || 'dual_bw';
      if (!ctx || gridCols === 0) {
        return { eyebrowText: 'DICEMOSAIC 3D', headlineText: 'LISTO' };
      }

      if (!renderer || !scene || !camera || curTheme !== theme) {
        ensureScene(w, h, theme);
        rebuildDiceMesh(theme);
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
        const pal = DICE_PALETTES[theme];
        const hasCustomBg = Boolean(config.sceneBgColor && config.sceneBgColor !== 'auto');
        if (hasCustomBg) {
          scene.background = new THREE.Color(config.sceneBgColor);
          if (feltMesh) {
            const c = new THREE.Color(config.sceneBgColor);
            const lum = c.r * 0.299 + c.g * 0.587 + c.b * 0.114;
            c.lerp(new THREE.Color(lum > 0.5 ? '#000000' : '#ffffff'), 0.1);
            (feltMesh.material as THREE.MeshStandardMaterial).color.copy(c);
          }
        } else {
          scene.background = new THREE.Color(pal.bg);
          if (feltMesh) {
            (feltMesh.material as THREE.MeshStandardMaterial).color.set(pal.felt);
          }
        }
      }

      const activeDur = Math.max(0.2, durationSec - holdSec);
      const rawP = isPreview ? 1 : Math.max(0, Math.min(1, timeSec / activeDur));
      const total = gridCols * gridRows;
      let settledCount = 0;

      if (dieMesh) {
        // Real dice mosaics pack tightly flush edge-to-edge; prevents subpixel felt gaps from creating plaid moiré lines
        const gapScale = 0.996;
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
            const pop = localT > 0.01 ? Math.min(1, easeOut * 1.06) : 0.001;
            dummy.scale.set(s * pop, s * pop, s * pop);
            dummy.updateMatrix();
            dieMesh.setMatrixAt(i, dummy.matrix);
          }
        }
        dieMesh.instanceMatrix.needsUpdate = true;
      }

      // Fade floor contact shadow with settled dice ratio so 0% table stays clean
      if (baseShadowMesh) {
        const settledFrac = total > 0 ? settledCount / total : 0;
        const shMat = baseShadowMesh.material as THREE.MeshBasicMaterial;
        shMat.opacity = Math.pow(settledFrac, 2.0) * 0.36;
        baseShadowMesh.visible = shMat.opacity > 0.01;
      }

      // Exact perspective camera fit keeping full dice mosaic clear of top question and bottom counter
      const camZoom = Number(params.camZoom ?? 1.0);
      const isPortrait = h > w * 1.1;
      const aspect = w / Math.max(1, h);
      const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(34 * 0.5));
      const safeW = isPortrait ? 0.88 : 0.84;
      const safeH = isPortrait ? 0.47 : 0.54;
      const dW = (worldW * 0.5) / (tanHalfFov * aspect * safeW);
      const dH = (worldH * 0.5) / (tanHalfFov * safeH);
      const baseDist = Math.max(dW, dH);

      const orbitP = isPreview ? 1 : Math.min(1, rawP / 0.92);
      const easedCam = orbitP < 0.5 ? 2 * orbitP * orbitP : 1 - Math.pow(-2 * orbitP + 2, 2) / 2;
      const dist = (baseDist * (1.0 + (1 - easedCam) * 0.08)) / Math.max(0.75, Math.min(1.5, camZoom));
      const yaw = (1 - easedCam) * 0.46;
      const pitch = 0.72 + easedCam * 0.78;
      const lookZ = isPortrait ? worldH * 0.08 : 0.0;

      camera!.position.set(
        Math.sin(yaw) * Math.cos(pitch) * dist,
        Math.sin(pitch) * dist,
        Math.cos(yaw) * Math.cos(pitch) * dist + lookZ,
      );
      camera!.lookAt(0, 0.0, lookZ);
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
      const bucket = Math.floor(curTime * 18);
      if (bucket !== lastClickBucket) {
        lastClickBucket = bucket;
        playSoftClick({
          freq: 760 + ((bucket * 173) % 480),
          decaySec: 0.032,
          gain: (soundVol / 100) * 0.036,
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
        eventDensityPerSec: 18,
        wave: 'square',
        chordBaseHz: 329.63,
      }),
    dispose: () => {
      if (scene && renderer) {
        disposeSceneAndRenderer({
          scene,
          renderer,
        });
      }
      renderer = null;
      scene = null;
      camera = null;
      feltMesh = null;
      baseShadowMesh = null;
      dieMesh = null;
      dieGeo = null;
      dieMat = null;
    },
  };
}

// Keep helper exported in case a future diagnostic compares perceived tone curve
export { linearToSrgb };

export const DICE_MOSAIC_LAB: LabDefinition = {
  id: 'dicemosaic',
  studyId: 'dicemosaic',
  displayName: 'DiceMosaic 3D',
  shortName: 'DiceMosaic',
  badge: 'Dados 1–6 ASMR',
  accent: '#14b8a6',
  emptyTitle: 'Espacio de trabajo DiceMosaic 3D',
  emptyDescription:
    'Convierte cualquier fotografía en hasta 18,000 dados 3D (bicolor blanco/negro de 12 tonos o clásico 1–6) con difusión calibrada y caída ASMR. Arrastra una foto, pégala con Cmd/Ctrl+V o prueba un ejemplo.',
  generateLabel: 'Generar dados 3D',
  compareRightTitle: 'MOSAICO DE DADOS',
  exportPrefix: 'dicemosaic',
  subjectNoun: 'mosaico de dados',
  defaultTopText: '¿ADIVINAS\nLA IMAGEN?',
  defaultWatermark: '@dicemosaic.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#0c1214',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: 'auto',
  defaultHoldSec: 3.5,
  defaultSoundVol: 72,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 720,
  rebuildKeys: ['cols', 'theme', 'ditherMethod', 'contrast', 'pattern'],
  defaultParams: {
    theme: 'dual_bw',
    cols: 96,
    pattern: 'wave',
    ditherMethod: 'error_diffusion',
    contrast: 1.15,
    camZoom: 1.0,
  },
  controls: [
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
      label: 'Algoritmo Dither',
      options: DITHER_METHOD_OPTIONS,
    },
    {
      kind: 'slider',
      key: 'cols',
      label: 'Columnas de dados',
      min: 24,
      max: 140,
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
      max: 1.5,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
  ],
  createRenderer: createDiceMosaicRenderer,
};
