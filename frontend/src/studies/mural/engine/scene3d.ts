import * as THREE from 'three';
import { drawScene3dTextOverlay } from '../../../shared/overlay3d';
import { disposeSceneAndRenderer } from '../../../shared/threeDispose';
import type {
  CanvasAspect,
  HouseDensity,
  MuralCameraPose,
  MuralEnvironment,
  StudioConfig,
} from '../types/mural';

const MAX_HOUSES = 16800;
const MAX_PENTHOUSES = 5600;
const MAX_TINACOS = 6000;
const MAX_TREES = 2400;

interface EnvPalette {
  skyZenith: string;
  skyMid: string;
  skyHorizon: string;
  sunColor: string;
  sunIntensity: number;
  sunDir: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  hillBase: string;
  hillDry: string;
  hillScrub: string;
  cloudColor: string;
  cloudOpacity: number;
  nightGlow: number;
  exposure: number;
  houseSwatches: string[];
  treeSwatches: string[];
}

const ENV_PALETTES: Record<MuralEnvironment, EnvPalette> = {
  cdmx_hill: {
    // Crisp high-altitude CDMX daylight haze matching Sierra de Guadalupe photography
    skyZenith: '#4275a8',
    skyMid: '#82b0d4',
    skyHorizon: '#d9e5ef',
    sunColor: '#fff9ef',
    sunIntensity: 2.35,
    sunDir: [34, 38, 28],
    hemiSky: '#c0dbf2',
    hemiGround: '#6f6557',
    hemiIntensity: 1.28,
    fogColor: '#d0dfe9',
    fogNear: 82,
    fogFar: 185,
    hillBase: '#5d4d3e',
    hillDry: '#7f6c56',
    hillScrub: '#373e2c',
    cloudColor: '#f5f8fc',
    cloudOpacity: 0.48,
    nightGlow: 0.0,
    exposure: 1.07,
    // Predominantly sunlit chalk-white, pale gray, cool concrete, plus subtle terracotta/blue accents
    houseSwatches: [
      '#f2f3f0',
      '#e9ece9',
      '#d5d9dc',
      '#ece7dc',
      '#f5f5f2',
      '#c2ced6',
      '#d19c85',
      '#bccfc6',
      '#e4d8b8',
      '#adb3b8',
      '#dde2e6',
      '#cbbaa9',
    ],
    treeSwatches: ['#2a3423', '#35412a', '#3f492e', '#222b1e', '#485032'],
  },
  golden_sunset: {
    skyZenith: '#2b3b68',
    skyMid: '#9f6b76',
    skyHorizon: '#f5b980',
    sunColor: '#ffc285',
    sunIntensity: 2.45,
    sunDir: [-38, 18, 22],
    hemiSky: '#eba58d',
    hemiGround: '#594237',
    hemiIntensity: 1.06,
    fogColor: '#e2ad85',
    fogNear: 76,
    fogFar: 175,
    hillBase: '#534036',
    hillDry: '#7c5b46',
    hillScrub: '#3a3b27',
    cloudColor: '#ffd4b0',
    cloudOpacity: 0.52,
    nightGlow: 0.14,
    exposure: 1.05,
    houseSwatches: [
      '#f4e8d9',
      '#ded0c2',
      '#f0dcc7',
      '#cbbec4',
      '#dc9273',
      '#bcc2b3',
      '#e9cc9d',
      '#b3a6a1',
    ],
    treeSwatches: ['#2c3522', '#3a4127', '#232b1d', '#444628'],
  },
  night_city: {
    skyZenith: '#0f1d3b',
    skyMid: '#213863',
    skyHorizon: '#45618a',
    sunColor: '#a8c6ed',
    sunIntensity: 1.15,
    sunDir: [20, 34, 28],
    hemiSky: '#5273aa',
    hemiGround: '#322b3b',
    hemiIntensity: 0.96,
    fogColor: '#2d4161',
    fogNear: 76,
    fogFar: 175,
    hillBase: '#272933',
    hillDry: '#3a3744',
    hillScrub: '#1c2620',
    cloudColor: '#566c96',
    cloudOpacity: 0.24,
    nightGlow: 1.0,
    exposure: 1.15,
    houseSwatches: [
      '#a4adbe',
      '#8892a2',
      '#aca79e',
      '#7a8ea8',
      '#9c756a',
      '#748a84',
      '#a69d83',
      '#737b8a',
    ],
    treeSwatches: ['#18261e', '#203125', '#131f17', '#243628'],
  },
  coastal_hill: {
    skyZenith: '#1674bc',
    skyMid: '#48a4de',
    skyHorizon: '#c9eafa',
    sunColor: '#fffbe8',
    sunIntensity: 2.38,
    sunDir: [28, 38, 30],
    hemiSky: '#a4defc',
    hemiGround: '#5f7452',
    hemiIntensity: 1.28,
    fogColor: '#c3e2f1',
    fogNear: 82,
    fogFar: 185,
    hillBase: '#415d39',
    hillDry: '#637c48',
    hillScrub: '#2e4a2b',
    cloudColor: '#f8fcff',
    cloudOpacity: 0.54,
    nightGlow: 0.0,
    exposure: 1.06,
    houseSwatches: [
      '#f5f2eb',
      '#daecf5',
      '#f4d69d',
      '#ed9f7c',
      '#bae2cf',
      '#dfe5eb',
      '#f2c6c6',
      '#c7d4e8',
    ],
    treeSwatches: ['#254b27', '#325f2d', '#3f6d34', '#1f3e22'],
  },
};

// Telephoto aerial drone vantage point matching CDMX / Ecatepec macromural composition:
// Bright hazy sky (~20%), multi-peak volcanic sierra (~16%), giant sweeping hillside mural (~42%), dense valley (~22%).
const LOOK_TARGET = new THREE.Vector3(0, 8.9, -7.5);
const SWEET_CAM_POS = new THREE.Vector3(0, 14.8, 56.0);
const SWEET_CAM_FOV = 30.5;

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Multi-peak Sierra de Guadalupe topography:
 *  - z in [+48 .. +8]: gentle wide urban valley plain
 *  - z in [+8 .. -21]: smooth amphitheater hillside densely carpeted with thousands of houses
 *  - z in [-21 .. -54]: rugged twin/triple volcanic domes rising seamlessly behind the ridge
 */
function getHillHeight(x: number, z: number): number {
  const slopeT = Math.max(0, Math.min(1, (29 - z) / 48.0));
  let y = Math.pow(slopeT, 1.18) * 12.2;

  // Natural gentle amphitheater curve so the hillside wraps around the viewer
  y += Math.sin(x * 0.048 + 0.3) * 0.52 + Math.cos(z * 0.09 - x * 0.03) * 0.32;
  y += Math.sin(x * 0.14 + z * 0.13) * 0.12;

  const mountainFade = smoothstep(-14.0, -25.0, z);
  if (mountainFade > 0.0001) {
    // Main central-left volcanic dome (just like reference photo!)
    const mainDx = (x + 5.0) / 14.5;
    const mainDz = (z + 33.5) / 11.8;
    const mainPeak = Math.exp(-(mainDx * mainDx + mainDz * mainDz)) * 10.6;

    // Secondary steeper left peak with saddle valley between them
    const leftDx = (x + 31.5) / 12.5;
    const leftDz = (z + 34.5) / 11.5;
    const leftPeak = Math.exp(-(leftDx * leftDx + leftDz * leftDz)) * 9.8;

    // Long eastern sloping volcanic ridge trailing right
    const rightDx = (x - 19.5) / 21.0;
    const rightDz = (z + 33.0) / 12.5;
    const rightRidge = Math.exp(-(rightDx * rightDx + rightDz * rightDz)) * 5.8;

    // Far eastern shoulder dome
    const farRDx = (x - 42.0) / 14.0;
    const farRDz = (z + 35.0) / 12.0;
    const farRPeak = Math.exp(-(farRDx * farRDx + farRDz * farRDz)) * 4.5;

    // Eroded volcanic gullies and crags along the slopes
    const gullies =
      Math.sin(x * 0.34 + z * 0.24) * 0.36 +
      Math.cos(x * 0.21 - z * 0.42) * 0.28 +
      Math.sin(x * 0.62 - z * 0.18) * 0.14;

    y += (mainPeak + leftPeak + rightRidge + farRPeak + gullies) * mountainFade;
  }

  return y;
}

function createSkyDome(palette: EnvPalette): {
  mesh: THREE.Mesh;
  uniforms: {
    uZenith: { value: THREE.Color };
    uMid: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunCol: { value: THREE.Color };
    uCloudCol: { value: THREE.Color };
    uCloudOpacity: { value: number };
    uTime: { value: number };
  };
} {
  const uniforms = {
    uZenith: { value: new THREE.Color(palette.skyZenith) },
    uMid: { value: new THREE.Color(palette.skyMid) },
    uHorizon: { value: new THREE.Color(palette.skyHorizon) },
    uSunDir: { value: new THREE.Vector3(...palette.sunDir).normalize() },
    uSunCol: { value: new THREE.Color(palette.sunColor) },
    uCloudCol: { value: new THREE.Color(palette.cloudColor) },
    uCloudOpacity: { value: palette.cloudOpacity },
    uTime: { value: 0.0 },
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      uniform vec3 uCloudCol;
      uniform float uCloudOpacity;
      uniform float uTime;
      varying vec3 vDir;

      float skyHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float skyNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = skyHash(i);
        float b = skyHash(i + vec2(1.0, 0.0));
        float c = skyHash(i + vec2(0.0, 1.0));
        float d = skyHash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float skyFbm(vec2 p) {
        float v = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 4; i++) {
          v += amp * skyNoise(p);
          p = p * 2.04 + vec2(1.7, 9.2);
          amp *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 sky = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
        sky = mix(sky, uZenith, smoothstep(0.20, 0.72, h));
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        sky += uSunCol * (pow(sunAmt, 42.0) * 0.20 + pow(sunAmt, 260.0) * 0.68);

        // Soft drifting high-altitude clouds across the CDMX sky
        if (h > 0.04 && uCloudOpacity > 0.01) {
          vec2 uv = dir.xz / (h + 0.22) * 1.45 + vec2(uTime * 0.011, uTime * 0.004);
          float c1 = skyFbm(uv);
          float c2 = skyFbm(uv * 2.1 - vec2(uTime * 0.008, 3.1));
          float density = smoothstep(0.47, 0.78, c1 * 0.78 + c2 * 0.28);
          float horizonFade = smoothstep(0.05, 0.20, h) * (1.0 - smoothstep(0.75, 0.98, h) * 0.25);
          vec3 cloudTint = mix(uCloudCol, uSunCol, pow(sunAmt, 8.0) * 0.25);
          sky = mix(sky, cloudTint, density * horizonFade * uCloudOpacity);
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const geo = new THREE.SphereGeometry(200, 28, 18);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/** High-resolution volcanic soil, eroded dirt gullies & fine chaparral texture. */
function createTerrainTexture(palette: EnvPalette): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(90210);

  ctx.fillStyle = palette.hillBase;
  ctx.fillRect(0, 0, 1024, 1024);

  // Eroded volcanic trails & warm ochre/dusty streaks
  for (let i = 0; i < 2400; i++) {
    const x = rng() * 1024;
    const y = rng() * 1024;
    const r = 6 + rng() * 30;
    ctx.fillStyle = rng() > 0.45 ? palette.hillDry : palette.hillScrub;
    ctx.globalAlpha = 0.05 + rng() * 0.14;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.3 + rng() * 0.55), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle rocky fissures
  ctx.globalAlpha = 0.12;
  ctx.strokeStyle = '#1e1915';
  for (let i = 0; i < 180; i++) {
    const x = rng() * 1024;
    const y = rng() * 1024;
    ctx.lineWidth = 1 + rng() * 2.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + (rng() - 0.5) * 60, y + 20 + rng() * 40, x + (rng() - 0.5) * 80, y + 50 + rng() * 70);
    ctx.stroke();
  }

  // Ultra-dense chaparral scrub speckles matching aerial mountain photography
  ctx.globalAlpha = 1;
  for (let i = 0; i < 22000; i++) {
    const x = rng() * 1024;
    const y = rng() * 1024;
    const sz = 0.9 + rng() * 2.8;
    const pick = rng();
    if (pick > 0.74) {
      ctx.fillStyle = 'rgba(222, 204, 180, 0.14)';
      ctx.fillRect(x, y, sz, sz * 0.8);
    } else if (pick > 0.24) {
      ctx.fillStyle = palette.hillScrub;
      ctx.globalAlpha = 0.36 + rng() * 0.42;
      ctx.beginPath();
      ctx.arc(x, y, sz * 0.58, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = 'rgba(18, 16, 13, 0.28)';
      ctx.fillRect(x, y, sz, sz);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface HouseShaderUniforms {
  uMuralTex: { value: THREE.Texture };
  uSweetViewProj: { value: THREE.Matrix4 };
  uMuralCenterNdc: { value: THREE.Vector2 };
  uMuralHalfExtents: { value: THREE.Vector2 };
  uPaintProgress: { value: number };
  uRealism: { value: number };
  uEdgeFeather: { value: number };
  uFullHillMode: { value: number };
  uHaloEnabled: { value: number };
  uHaloColor: { value: THREE.Color };
  uNightGlow: { value: number };
}

function createPlaceholderTexture(): THREE.DataTexture {
  const data = new Uint8Array([255, 255, 255, 0]);
  const tex = new THREE.DataTexture(data, 1, 1);
  tex.needsUpdate = true;
  return tex;
}

export class MuralScene3D {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sweetCamera: THREE.PerspectiveCamera;
  private sweetViewProj = new THREE.Matrix4();

  private skyDome: ReturnType<typeof createSkyDome>;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private terrainMesh: THREE.Mesh;
  private terrainMat: THREE.MeshStandardMaterial;
  private terrainTexMap: Partial<Record<MuralEnvironment, THREE.CanvasTexture>> = {};

  private houseMesh: THREE.InstancedMesh;
  private houseGeo: THREE.BoxGeometry;
  private houseMat: THREE.MeshStandardMaterial;
  private houseUniforms: HouseShaderUniforms;

  private penthouseMesh: THREE.InstancedMesh;
  private penthouseGeo: THREE.BoxGeometry;
  private penthouseMat: THREE.MeshStandardMaterial;

  private tinacoMesh: THREE.InstancedMesh;
  private tinacoMat: THREE.MeshStandardMaterial;

  private treeMesh: THREE.InstancedMesh;
  private treeMat: THREE.MeshStandardMaterial;

  private muralTex: THREE.Texture;
  private currentEnv: MuralEnvironment = 'cdmx_hill';
  private currentDensity: HouseDensity = 'dense';
  private currentAspect: CanvasAspect = '9:16';
  private currentHouseCount = 0;
  private disposed = false;

  constructor(width: number, height: number, initialEnv: MuralEnvironment = 'cdmx_hill') {
    const palette = ENV_PALETTES[initialEnv];
    this.currentEnv = initialEnv;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = palette.exposure;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(palette.fogColor, palette.fogNear, palette.fogFar);

    this.camera = new THREE.PerspectiveCamera(SWEET_CAM_FOV, width / Math.max(1, height), 0.5, 300);
    this.sweetCamera = new THREE.PerspectiveCamera(SWEET_CAM_FOV, 1.0, 0.5, 300);
    this.sweetCamera.position.copy(SWEET_CAM_POS);
    this.sweetCamera.lookAt(LOOK_TARGET);
    this.sweetCamera.updateMatrixWorld(true);
    this.sweetCamera.updateProjectionMatrix();
    this.sweetViewProj.multiplyMatrices(
      this.sweetCamera.projectionMatrix,
      this.sweetCamera.matrixWorldInverse,
    );

    this.skyDome = createSkyDome(palette);
    this.scene.add(this.skyDome.mesh);

    this.hemiLight = new THREE.HemisphereLight(
      palette.hemiSky,
      palette.hemiGround,
      palette.hemiIntensity,
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(palette.sunColor, palette.sunIntensity);
    this.sunLight.position.set(...palette.sunDir);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 8;
    this.sunLight.shadow.camera.far = 155;
    this.sunLight.shadow.camera.left = -52;
    this.sunLight.shadow.camera.right = 52;
    this.sunLight.shadow.camera.top = 38;
    this.sunLight.shadow.camera.bottom = -32;
    this.sunLight.shadow.bias = -0.0004;
    this.scene.add(this.sunLight);

    // Wide terrain spanning foreground valley (z=+52) past triple volcanic peaks (z=-60)
    const terrainGeo = new THREE.PlaneGeometry(156, 114, 152, 112);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
    const vertCols = new Float32Array(pos.count * 3);
    const colTmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i) - 4.0; // span z: -61 .. +53
      const y = getHillHeight(x, z);
      pos.setZ(i, z);
      pos.setY(i, y);

      // Urban ground stays cool dark asphalt/concrete shadow so tight alleys pop cleanly;
      // mountain ridges keep dry sunlit volcanic rock & scrub variation.
      const peakMix = smoothstep(-16.5, -24.0, z);
      const ridgeVar = Math.sin(x * 0.24 + z * 0.31) * 0.1 + Math.cos(x * 0.15 - z * 0.29) * 0.08;
      const urbanTone = 0.42;
      const peakTone = 0.96 + ridgeVar;
      const t = urbanTone + (peakTone - urbanTone) * peakMix;
      colTmp.setRGB(t, t * 0.98, t * 0.94);
      vertCols[i * 3] = colTmp.r;
      vertCols[i * 3 + 1] = colTmp.g;
      vertCols[i * 3 + 2] = colTmp.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(vertCols, 3));
    terrainGeo.computeVertexNormals();

    const terrainTex = createTerrainTexture(palette);
    this.terrainTexMap[initialEnv] = terrainTex;
    this.terrainMat = new THREE.MeshStandardMaterial({
      map: terrainTex,
      vertexColors: true,
      roughness: 0.98,
      metalness: 0.0,
    });
    this.terrainMesh = new THREE.Mesh(terrainGeo, this.terrainMat);
    this.terrainMesh.receiveShadow = true;
    this.scene.add(this.terrainMesh);

    this.muralTex = createPlaceholderTexture();

    this.houseUniforms = {
      uMuralTex: { value: this.muralTex },
      uSweetViewProj: { value: this.sweetViewProj },
      uMuralCenterNdc: { value: new THREE.Vector2(0.0, -0.10) },
      uMuralHalfExtents: { value: new THREE.Vector2(0.62, 0.56) },
      uPaintProgress: { value: 1.0 },
      uRealism: { value: 0.62 },
      uEdgeFeather: { value: 0.0 },
      uFullHillMode: { value: 1.0 },
      uHaloEnabled: { value: 1.0 },
      uHaloColor: { value: new THREE.Color('#2596e8') },
      uNightGlow: { value: palette.nightGlow },
    };

    const makeHouseMat = (cacheKey: string) => {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.87,
        metalness: 0.02,
      });
      const uniformsRef = this.houseUniforms;
      mat.customProgramCacheKey = () => cacheKey;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uMuralTex = uniformsRef.uMuralTex;
        shader.uniforms.uSweetViewProj = uniformsRef.uSweetViewProj;
        shader.uniforms.uMuralCenterNdc = uniformsRef.uMuralCenterNdc;
        shader.uniforms.uMuralHalfExtents = uniformsRef.uMuralHalfExtents;
        shader.uniforms.uPaintProgress = uniformsRef.uPaintProgress;
        shader.uniforms.uRealism = uniformsRef.uRealism;
        shader.uniforms.uEdgeFeather = uniformsRef.uEdgeFeather;
        shader.uniforms.uFullHillMode = uniformsRef.uFullHillMode;
        shader.uniforms.uHaloEnabled = uniformsRef.uHaloEnabled;
        shader.uniforms.uHaloColor = uniformsRef.uHaloColor;
        shader.uniforms.uNightGlow = uniformsRef.uNightGlow;

        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
            attribute vec3 aBaseCol;
            attribute float aPaintOrder;
            attribute float aHouseSeed;
            varying vec3 vMuralWorldPos;
            varying vec3 vHouseCenterNdc;
            varying vec3 vLocalPos;
            varying vec3 vLocalNorm;
            varying vec3 vBaseCol;
            varying vec3 vHouseScale;
            varying float vPaintOrder;
            varying float vHouseSeed;
            uniform mat4 uSweetViewProj;`,
          )
          .replace(
            '#include <worldpos_vertex>',
            `#include <worldpos_vertex>
            vec4 muralWp = vec4(transformed, 1.0);
            vec4 houseCenterWp = vec4(0.0, 0.28, 0.0, 1.0);
            vec3 hScale = vec3(1.0);
            #ifdef USE_INSTANCING
              muralWp = instanceMatrix * muralWp;
              houseCenterWp = instanceMatrix * houseCenterWp;
              hScale = vec3(
                length(instanceMatrix[0].xyz),
                length(instanceMatrix[1].xyz),
                length(instanceMatrix[2].xyz)
              );
            #endif
            muralWp = modelMatrix * muralWp;
            houseCenterWp = modelMatrix * houseCenterWp;
            vec4 hcClip = uSweetViewProj * houseCenterWp;
            vHouseCenterNdc = vec3(hcClip.xy / max(0.0001, hcClip.w), hcClip.w);
            vMuralWorldPos = muralWp.xyz;
            vLocalPos = position;
            vLocalNorm = normal;
            vBaseCol = aBaseCol;
            vHouseScale = hScale;
            vPaintOrder = aPaintOrder;
            vHouseSeed = aHouseSeed;`,
          );

        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform sampler2D uMuralTex;
            uniform mat4 uSweetViewProj;
            uniform vec2 uMuralCenterNdc;
            uniform vec2 uMuralHalfExtents;
            uniform float uPaintProgress;
            uniform float uRealism;
            uniform float uEdgeFeather;
            uniform float uFullHillMode;
            uniform float uHaloEnabled;
            uniform vec3 uHaloColor;
            uniform float uNightGlow;
            varying vec3 vMuralWorldPos;
            varying vec3 vHouseCenterNdc;
            varying vec3 vLocalPos;
            varying vec3 vLocalNorm;
            varying vec3 vBaseCol;
            varying vec3 vHouseScale;
            varying float vPaintOrder;
            varying float vHouseSeed;

            float muralHash(vec2 p) {
              return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
            }`,
          )
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            // Per-pixel anamorphic camera-space projection from sweet spot
            vec4 scClip = uSweetViewProj * vec4(vMuralWorldPos, 1.0);
            vec2 scNdc = scClip.xy / max(0.0001, scClip.w);
            vec2 safeHalf = max(vec2(0.001), uMuralHalfExtents);
            vec2 muralUv = (scNdc - uMuralCenterNdc) / (safeHalf * 2.0) + 0.5;
            float inBounds = mix(
              step(0.0, muralUv.x) * step(muralUv.x, 1.0) *
              step(0.0, muralUv.y) * step(muralUv.y, 1.0) *
              step(0.0, scClip.w),
              step(0.0, scClip.w),
              uFullHillMode
            );
            vec4 projTex = texture2D(uMuralTex, clamp(muralUv, 0.0, 1.0));

            float paintAmt = smoothstep(vPaintOrder - 0.04, vPaintOrder + 0.025, uPaintProgress);
            // Organic stepped house-by-house border fade (disabled at 0 in full-hillside mode unless user raises it)
            vec2 hcUv = (vHouseCenterNdc.xy - uMuralCenterNdc) / (safeHalf * 2.0) + 0.5;
            float hcEdge = min(min(hcUv.x, 1.0 - hcUv.x), min(hcUv.y, 1.0 - hcUv.y));
            float borderKeep = 1.0;
            if (uEdgeFeather > 0.01) {
              float jitter = (vHouseSeed - 0.5) * uEdgeFeather * 0.24;
              borderKeep = step(0.0, hcEdge + jitter) * smoothstep(-0.02, max(0.04, uEdgeFeather * 0.34), hcEdge + jitter);
            }
            float subjectMask = clamp(projTex.a, 0.0, 1.0) * inBounds * paintAmt * borderKeep;

            // Halo: in full-hill mode, paints remaining transparent/flanking hillside houses cleanly;
            // in hero-center mode, forms the classic Ecatepec blue diagonal backing cluster around the figure.
            vec2 hRel = (vHouseCenterNdc.xy - uMuralCenterNdc) / (safeHalf * vec2(1.22, 1.08));
            float diagBias = hRel.x * 0.34 - hRel.y * 0.24;
            float hDist = length(hRel) - diagBias * 0.32 + (vHouseSeed - 0.5) * 0.30;
            float inHaloHouse = mix(
              step(hDist, 1.02) * step(0.0, vHouseCenterNdc.z),
              step(0.0, vHouseCenterNdc.z),
              uFullHillMode
            );
            float haloAmt = uHaloEnabled * inHaloHouse * paintAmt * (1.0 - subjectMask * 0.96);

            vec3 colOut = mix(vBaseCol, uHaloColor, haloAmt * 0.92);
            // Realistic sunlit latex paint black-point floor (dark sky pixels never look like soot holes in noon sun)
            float daylightLift = 1.0 - uNightGlow;
            vec3 liftedPaint = projTex.rgb * mix(1.04, 1.16, daylightLift) + vec3(0.016, 0.020, 0.028) * daylightLift;
            colOut = mix(colOut, liftedPaint, subjectMask);

            // Fine concrete stucco, crisp parapet rooftop shadows, and tiny architectural windows
            float isRoof = step(0.65, abs(vLocalNorm.y));
            float grain = (muralHash(floor(vMuralWorldPos.xz * 12.0 + vMuralWorldPos.y * 8.0)) - 0.5) * 0.085;
            float detailMod = 1.0 + grain;
            float windowCut = 1.0;
            float nightLit = 0.0;

            if (isRoof > 0.5) {
              float edge = max(abs(vLocalPos.x), abs(vLocalPos.z));
              float parapet = smoothstep(0.39, 0.48, edge);
              float innerShadow = smoothstep(0.30, 0.40, edge) * (1.0 - parapet);
              float roofPatch = step(0.62, muralHash(vec2(vHouseSeed * 17.3, floor(vLocalPos.x * 3.0)))) * 0.08;
              detailMod *= (0.98 - innerShadow * 0.18 + parapet * 0.05 - roofPatch);
            } else {
              float faceCoord = abs(vLocalNorm.x) > 0.5 ? vLocalPos.z * vHouseScale.z : vLocalPos.x * vHouseScale.x;
              float depthFromRoof = (0.5 - vLocalPos.y) * vHouseScale.y;
              float floorBand = floor(depthFromRoof / 0.24);
              float gx = fract(faceCoord * 3.6 + vHouseSeed * 3.7 + floorBand * 0.18);
              float gy = fract(depthFromRoof / 0.24);
              float cellId = floor(faceCoord * 3.6 + vHouseSeed * 3.7) + floorBand * 23.0;
              float winExists = step(0.28, muralHash(vec2(cellId, vHouseSeed * 47.0)));
              float winRect =
                step(0.24, gx) * step(gx, 0.76) *
                step(0.32, gy) * step(gy, 0.78) *
                step(0.08, depthFromRoof) * winExists;
              windowCut = 1.0 - winRect * 0.80;
              float floorShade = 0.90 + 0.10 * smoothstep(1.1, 0.0, depthFromRoof);
              detailMod *= floorShade;
              if (uNightGlow > 0.01 && winRect > 0.5) {
                nightLit = step(0.56, muralHash(vec2(cellId * 3.7, vHouseSeed * 97.0))) * uNightGlow;
                nightLit *= mix(1.0, 0.22, subjectMask);
              }
            }

            float realism = clamp(uRealism, 0.0, 1.0);
            // Keep painted faces ultra crisp while preserving authentic concrete & subtle windows
            float finalWin = mix(windowCut, mix(1.0, windowCut, 0.12 + 0.52 * realism), subjectMask);
            float finalMod = mix(detailMod, mix(1.0, detailMod, 0.18 + 0.68 * realism), subjectMask);
            float depthTint = mix(1.0, isRoof > 0.5 ? 1.04 : 0.91, 0.26 + 0.58 * realism);
            diffuseColor.rgb = colOut * finalMod * finalWin * depthTint;`,
          )
          .replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
            totalEmissiveRadiance += vec3(1.0, 0.72, 0.34) * nightLit * 1.65;`,
          );
      };
      return mat;
    };

    this.houseGeo = new THREE.BoxGeometry(1, 1, 1);
    this.houseMat = makeHouseMat('mural-hillside-houses-v6');
    this.houseMesh = new THREE.InstancedMesh(this.houseGeo, this.houseMat, MAX_HOUSES);
    this.houseMesh.castShadow = true;
    this.houseMesh.receiveShadow = true;
    this.houseMesh.frustumCulled = false;
    this.houseGeo.setAttribute('aBaseCol', new THREE.InstancedBufferAttribute(new Float32Array(MAX_HOUSES * 3), 3));
    this.houseGeo.setAttribute('aPaintOrder', new THREE.InstancedBufferAttribute(new Float32Array(MAX_HOUSES), 1));
    this.houseGeo.setAttribute('aHouseSeed', new THREE.InstancedBufferAttribute(new Float32Array(MAX_HOUSES), 1));
    this.scene.add(this.houseMesh);

    // Rooftop "cuartitos de azotea" / stair towers sharing the same anamorphic projection shader!
    this.penthouseGeo = new THREE.BoxGeometry(1, 1, 1);
    this.penthouseMat = makeHouseMat('mural-hillside-penthouses-v6');
    this.penthouseMesh = new THREE.InstancedMesh(this.penthouseGeo, this.penthouseMat, MAX_PENTHOUSES);
    this.penthouseMesh.castShadow = false;
    this.penthouseMesh.receiveShadow = true;
    this.penthouseMesh.frustumCulled = false;
    this.penthouseGeo.setAttribute('aBaseCol', new THREE.InstancedBufferAttribute(new Float32Array(MAX_PENTHOUSES * 3), 3));
    this.penthouseGeo.setAttribute('aPaintOrder', new THREE.InstancedBufferAttribute(new Float32Array(MAX_PENTHOUSES), 1));
    this.penthouseGeo.setAttribute('aHouseSeed', new THREE.InstancedBufferAttribute(new Float32Array(MAX_PENTHOUSES), 1));
    this.scene.add(this.penthouseMesh);

    // Miniature Rotoplas-style rooftop water tanks ("tinacos")
    const tinacoGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.082, 6);
    this.tinacoMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.65,
      metalness: 0.08,
    });
    this.tinacoMesh = new THREE.InstancedMesh(tinacoGeo, this.tinacoMat, MAX_TINACOS);
    this.tinacoMesh.castShadow = false;
    this.tinacoMesh.receiveShadow = true;
    this.tinacoMesh.frustumCulled = false;
    this.scene.add(this.tinacoMesh);

    // Dense organic olive/pine tree clusters along avenues & courtyards
    const treeGeo = new THREE.IcosahedronGeometry(0.24, 0);
    this.treeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0.0,
    });
    this.treeMesh = new THREE.InstancedMesh(treeGeo, this.treeMat, MAX_TREES);
    this.treeMesh.castShadow = false;
    this.treeMesh.receiveShadow = true;
    this.treeMesh.frustumCulled = false;
    this.scene.add(this.treeMesh);

    this.rebuildNeighborhood(this.currentDensity, this.currentEnv);
  }

  public getHouseCount(): number {
    return this.currentHouseCount;
  }

  public getDomCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public isContextLost(): boolean {
    try {
      return this.renderer.getContext().isContextLost();
    } catch {
      return true;
    }
  }

  public setSize(width: number, height: number, aspect: CanvasAspect): void {
    this.currentAspect = aspect;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  public setMuralSource(alphaMaskCanvas: HTMLCanvasElement, _muralWorldW: number, _muralWorldH: number): void {
    if (this.disposed) return;
    if (this.muralTex) this.muralTex.dispose();
    const tex = new THREE.CanvasTexture(alphaMaskCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this.muralTex = tex;
    this.houseUniforms.uMuralTex.value = tex;
  }

  private applyEnvironmentPalette(env: MuralEnvironment): void {
    const palette = ENV_PALETTES[env];
    this.currentEnv = env;

    this.renderer.toneMappingExposure = palette.exposure;
    this.skyDome.uniforms.uZenith.value.set(palette.skyZenith);
    this.skyDome.uniforms.uMid.value.set(palette.skyMid);
    this.skyDome.uniforms.uHorizon.value.set(palette.skyHorizon);
    this.skyDome.uniforms.uSunDir.value.set(...palette.sunDir).normalize();
    this.skyDome.uniforms.uSunCol.value.set(palette.sunColor);
    this.skyDome.uniforms.uCloudCol.value.set(palette.cloudColor);
    this.skyDome.uniforms.uCloudOpacity.value = palette.cloudOpacity;

    this.hemiLight.color.set(palette.hemiSky);
    this.hemiLight.groundColor.set(palette.hemiGround);
    this.hemiLight.intensity = palette.hemiIntensity;

    this.sunLight.color.set(palette.sunColor);
    this.sunLight.intensity = palette.sunIntensity;
    this.sunLight.position.set(...palette.sunDir);

    const fog = this.scene.fog as THREE.Fog;
    fog.color.set(palette.fogColor);
    fog.near = palette.fogNear;
    fog.far = palette.fogFar;

    this.houseUniforms.uNightGlow.value = palette.nightGlow;

    let tTex = this.terrainTexMap[env];
    if (!tTex) {
      tTex = createTerrainTexture(palette);
      this.terrainTexMap[env] = tTex;
    }
    this.terrainMat.map = tTex;
    this.terrainMat.needsUpdate = true;
  }

  private rebuildNeighborhood(density: HouseDensity, env: MuralEnvironment): void {
    this.currentDensity = density;
    const palette = ENV_PALETTES[env];
    const rng = makeRng(density === 'ultra' ? 7731 : density === 'dense' ? 4219 : 1337);

    // Fine authentic aerial scale (~5k / ~9k / ~13k tightly packed houses!)
    const step = density === 'ultra' ? 0.56 : density === 'dense' ? 0.65 : 0.80;
    const streetAngle = 0.34; // Diagonal Ecatepec avenue angle sweeping uphill-right
    const cosA = Math.cos(streetAngle);
    const sinA = Math.sin(streetAngle);

    const dummy = new THREE.Object3D();
    const colorTmp = new THREE.Color();

    const baseColAttr = this.houseGeo.attributes.aBaseCol as THREE.InstancedBufferAttribute;
    const paintOrderAttr = this.houseGeo.attributes.aPaintOrder as THREE.InstancedBufferAttribute;
    const seedAttr = this.houseGeo.attributes.aHouseSeed as THREE.InstancedBufferAttribute;

    const pBaseColAttr = this.penthouseGeo.attributes.aBaseCol as THREE.InstancedBufferAttribute;
    const pPaintOrderAttr = this.penthouseGeo.attributes.aPaintOrder as THREE.InstancedBufferAttribute;
    const pSeedAttr = this.penthouseGeo.attributes.aHouseSeed as THREE.InstancedBufferAttribute;

    let hIdx = 0;
    let phIdx = 0;
    let tnIdx = 0;
    let trIdx = 0;

    // Cumulative alleys for authentic diagonal street canyons slicing across the hillside
    const vCoords: number[] = [];
    for (let v = -36, r = 0; v <= 56; r++) {
      vCoords.push(v);
      v += step + (r % 8 === 7 ? step * 0.42 : 0);
    }
    const uCoords: number[] = [];
    for (let u = -54, c = 0; u <= 54; c++) {
      uCoords.push(u);
      u += step + (c % 7 === 6 ? step * 0.48 : 0);
    }

    for (let r = 0; r < vCoords.length && hIdx < MAX_HOUSES; r++) {
      const v = vCoords[r];
      // Slight gentle wave bend per row so avenues feel organic rather than laser-ruled
      const rowBend = Math.sin(v * 0.085) * 1.1;
      for (let c = 0; c < uCoords.length && hIdx < MAX_HOUSES; c++) {
        const u = uCoords[c] + rowBend;

        const wx = u * cosA - v * sinA + (rng() - 0.5) * step * 0.16;
        const wz = u * sinA + v * cosA + (rng() - 0.5) * step * 0.16;

        // Scalloped natural upper treeline wrapping high up around the volcanic slopes
        // Keep central amphitheater bay climbing slightly higher so tall murals never clip at the crown
        const rawCurve =
          Math.sin(wx * 0.12 + 0.5) * 1.4 +
          Math.cos(wx * 0.28 - 0.4) * 0.7 +
          Math.sin(wx * 0.05) * 0.9;
        const centerBoost = Math.exp(-Math.pow(wx / 14.0, 2)) * 2.2;
        const maxBackZ = -21.8 + rawCurve - centerBoost;
        if (wz < maxBackZ || wz > 42.0 || Math.abs(wx) > 48.0) continue;

        const gy = getHillHeight(wx, wz);

        // Realistic green tree pockets & dusty courtyard lots (kept ultra rare in mural center)
        const distCenter = Math.hypot(wx * 0.65, (wz + 3.0) * 0.82);
        const isValleyFore = wz > 9.0;
        const vacantProb = distCenter < 15 ? 0.008 : isValleyFore ? 0.12 : 0.055;
        if (rng() < vacantProb) {
          if (trIdx < MAX_TREES && rng() < 0.86) {
            const tufts = isValleyFore ? 3 : 2;
            for (let t = 0; t < tufts && trIdx < MAX_TREES; t++) {
              const s = isValleyFore ? 0.72 + rng() * 0.85 : 0.45 + rng() * 0.5;
              dummy.position.set(
                wx + (rng() - 0.5) * step * 0.8,
                gy + s * 0.16,
                wz + (rng() - 0.5) * step * 0.8,
              );
              dummy.rotation.set(rng() * 0.2, rng() * Math.PI * 2, rng() * 0.2);
              dummy.scale.set(s * (1.0 + rng() * 0.45), s * (0.62 + rng() * 0.45), s * (1.0 + rng() * 0.45));
              dummy.updateMatrix();
              this.treeMesh.setMatrixAt(trIdx, dummy.matrix);
              colorTmp.set(palette.treeSwatches[Math.floor(rng() * palette.treeSwatches.length)]);
              this.treeMesh.setColorAt(trIdx, colorTmp);
              trIdx++;
            }
          }
          continue;
        }

        // Authentic flat-roofed concrete Mexican micro-houses with rich story variation
        const w = step * (0.76 + rng() * 0.26);
        const d = step * (0.74 + rng() * 0.28);
        const tallPick = rng();
        const visibleH =
          (tallPick < 0.07 ? 0.96 : tallPick < 0.36 ? 0.62 : tallPick < 0.78 ? 0.42 : 0.28) *
          (0.84 + rng() * 0.32);
        const sinkDepth = 2.6;
        const rotY = streetAngle + (rng() - 0.5) * 0.10;

        dummy.position.set(wx, gy - sinkDepth + (visibleH + sinkDepth) * 0.5, wz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(w, visibleH + sinkDepth, d);
        dummy.updateMatrix();
        this.houseMesh.setMatrixAt(hIdx, dummy.matrix);

        colorTmp.set(palette.houseSwatches[Math.floor(rng() * palette.houseSwatches.length)]);
        const hr = colorTmp.r;
        const hg = colorTmp.g;
        const hb = colorTmp.b;
        baseColAttr.setXYZ(hIdx, hr, hg, hb);

        const ndx = wx / 24.0;
        const ndz = (wz + 3.0) / 18.0;
        const wave = Math.min(
          0.95,
          Math.max(0.02, Math.hypot(ndx, ndz) * 0.60 + ((wz + 21) / 60) * 0.24 + rng() * 0.15),
        );
        paintOrderAttr.setX(hIdx, wave);
        const seed = rng();
        seedAttr.setX(hIdx, seed);

        // Occasional rooftop "cuartito de azotea" / stair box on ~30% of houses for authentic silhouette!
        if (phIdx < MAX_PENTHOUSES && rng() < 0.30) {
          const pw = w * (0.34 + rng() * 0.26);
          const pd = d * (0.32 + rng() * 0.28);
          const ph = 0.12 + rng() * 0.16;
          const ox = (rng() - 0.5) * (w - pw) * 0.7;
          const oz = (rng() - 0.5) * (d - pd) * 0.7;
          const rpx = ox * Math.cos(rotY) - oz * Math.sin(rotY);
          const rpz = ox * Math.sin(rotY) + oz * Math.cos(rotY);
          dummy.position.set(wx + rpx, gy + visibleH + ph * 0.5, wz + rpz);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(pw, ph, pd);
          dummy.updateMatrix();
          this.penthouseMesh.setMatrixAt(phIdx, dummy.matrix);
          pBaseColAttr.setXYZ(phIdx, hr * 0.94, hg * 0.94, hb * 0.94);
          pPaintOrderAttr.setX(phIdx, wave);
          pSeedAttr.setX(phIdx, seed);
          phIdx++;
        }

        // Tiny rooftop tinacos on ~34% of houses
        if (tnIdx < MAX_TINACOS && rng() < 0.34) {
          const ox = (rng() - 0.5) * w * 0.52;
          const oz = (rng() - 0.5) * d * 0.52;
          const rx = ox * Math.cos(rotY) - oz * Math.sin(rotY);
          const rz = ox * Math.sin(rotY) + oz * Math.cos(rotY);
          dummy.position.set(wx + rx, gy + visibleH + 0.04, wz + rz);
          dummy.rotation.set(0, rng() * Math.PI * 2, 0);
          const ts = 0.75 + rng() * 0.38;
          dummy.scale.set(ts, ts, ts);
          dummy.updateMatrix();
          this.tinacoMesh.setMatrixAt(tnIdx, dummy.matrix);
          colorTmp.set(rng() > 0.25 ? '#161a22' : '#cdd4dc');
          this.tinacoMesh.setColorAt(tnIdx, colorTmp);
          tnIdx++;
        }

        hIdx++;
      }
    }

    // Subtle olive scrub tucked smoothly along the upper foothill transition
    while (trIdx < MAX_TREES) {
      const tx = (rng() - 0.5) * 92;
      const edgeZ = -21.8 + Math.sin(tx * 0.12 + 0.5) * 1.6;
      const tz = edgeZ - 0.3 - rng() * 5.2;
      const gy = getHillHeight(tx, tz);
      const s = 0.32 + rng() * 0.48;
      dummy.position.set(tx, gy + s * 0.12, tz);
      dummy.rotation.set(rng() * 0.2, rng() * Math.PI * 2, rng() * 0.2);
      dummy.scale.set(s * (1.1 + rng() * 0.5), s * (0.45 + rng() * 0.32), s * (1.1 + rng() * 0.5));
      dummy.updateMatrix();
      this.treeMesh.setMatrixAt(trIdx, dummy.matrix);
      colorTmp.set(palette.treeSwatches[Math.floor(rng() * palette.treeSwatches.length)]);
      this.treeMesh.setColorAt(trIdx, colorTmp);
      trIdx++;
    }

    this.currentHouseCount = hIdx;
    this.houseMesh.count = hIdx;
    this.houseMesh.instanceMatrix.needsUpdate = true;
    baseColAttr.needsUpdate = true;
    paintOrderAttr.needsUpdate = true;
    seedAttr.needsUpdate = true;

    this.penthouseMesh.count = phIdx;
    this.penthouseMesh.instanceMatrix.needsUpdate = true;
    pBaseColAttr.needsUpdate = true;
    pPaintOrderAttr.needsUpdate = true;
    pSeedAttr.needsUpdate = true;

    this.tinacoMesh.count = tnIdx;
    this.tinacoMesh.instanceMatrix.needsUpdate = true;
    if (this.tinacoMesh.instanceColor) this.tinacoMesh.instanceColor.needsUpdate = true;

    this.treeMesh.count = trIdx;
    this.treeMesh.instanceMatrix.needsUpdate = true;
    if (this.treeMesh.instanceColor) this.treeMesh.instanceColor.needsUpdate = true;
  }

  public screenToMuralUv(normX: number, normY: number): { u: number; v: number } | null {
    const ndcX = normX * 2 - 1;
    const ndcY = -(normY * 2 - 1);
    const liveDist = this.camera.position.distanceTo(LOOK_TARGET);
    const sweetDist = SWEET_CAM_POS.distanceTo(LOOK_TARGET);
    const halfLiveSpanY = liveDist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const halfSweetSpanY = sweetDist * Math.tan(THREE.MathUtils.degToRad(SWEET_CAM_FOV * 0.5));
    const scaleY = halfLiveSpanY / Math.max(0.001, halfSweetSpanY);
    const scaleX = scaleY * this.camera.aspect;
    const sweetNdcX = ndcX * scaleX;
    const sweetNdcY = ndcY * scaleY;
    const cx = this.houseUniforms.uMuralCenterNdc.value.x;
    const cy = this.houseUniforms.uMuralCenterNdc.value.y;
    const hx = this.houseUniforms.uMuralHalfExtents.value.x;
    const hy = this.houseUniforms.uMuralHalfExtents.value.y;
    if (hx <= 0.001 || hy <= 0.001) return null;
    const u = (sweetNdcX - cx) / (hx * 2) + 0.5;
    const vFromBottom = (sweetNdcY - cy) / (hy * 2) + 0.5;
    const v = 1 - vFromBottom;
    if (u < 0 || u > 1 || v < 0 || v > 1) return null;
    return { u, v };
  }

  public renderFrame(params: {
    config: StudioConfig;
    pose: MuralCameraPose;
    muralWorldW: number;
    muralWorldH: number;
  }): void {
    if (this.disposed || this.isContextLost()) return;
    const { config, pose, muralWorldW, muralWorldH } = params;

    if (config.environment !== this.currentEnv) {
      this.applyEnvironmentPalette(config.environment);
      this.rebuildNeighborhood(config.houseDensity, config.environment);
    } else if (config.houseDensity !== this.currentDensity) {
      this.rebuildNeighborhood(config.houseDensity, config.environment);
    }

    this.skyDome.uniforms.uTime.value = pose.timeSec;

    // First position live camera so we know the exact visible hillside viewport bounds for adaptive mapping!
    const baseVec = new THREE.Vector3().subVectors(SWEET_CAM_POS, LOOK_TARGET);
    const baseRadius = baseVec.length();
    const baseAzimuth = Math.atan2(baseVec.x, baseVec.z);
    const baseElevation = Math.asin(Math.max(-0.98, Math.min(0.98, baseVec.y / baseRadius)));

    const aspectDistFactor =
      this.currentAspect === '9:16' ? 1.24 : this.currentAspect === '16:9' ? 0.90 : 0.98;
    const baseFov =
      this.currentAspect === '9:16' ? 45 : this.currentAspect === '16:9' ? 30.5 : SWEET_CAM_FOV;
    const safeZoom = Math.max(0.8, Math.min(1.5, config.cameraZoom || 1.0));

    const radius = (baseRadius * aspectDistFactor * pose.distScale) / safeZoom;
    const azimuth = baseAzimuth + pose.yawOffsetRad;
    const elevation = Math.max(0.05, Math.min(0.85, baseElevation + pose.pitchOffsetRad));

    const cx = LOOK_TARGET.x + Math.cos(elevation) * Math.sin(azimuth) * radius;
    const cy = LOOK_TARGET.y + Math.sin(elevation) * radius;
    const cz = LOOK_TARGET.z + Math.cos(elevation) * Math.cos(azimuth) * radius;

    this.camera.fov = baseFov;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(LOOK_TARGET);
    this.camera.updateProjectionMatrix();

    // Adaptive hillside projection:
    // - 'full_hill': maps the mural across 100% of the visible slope (bottom edge up to the actual volcanic ridge,
    //   left edge to right edge!), respecting fitMode ('cover' fills every single house, 'contain' keeps full image!).
    // - 'hero_center': classic Ecatepec / Dr. Simi centered figure framed by unpainted houses + blue halo.
    const isFullHill = config.coverageMode === 'full_hill';
    const imgAspect = muralWorldW / Math.max(0.01, muralWorldH);
    const scale = Math.max(0.4, Math.min(2.2, config.muralScale));

    if (isFullHill) {
      // Measure exact visible hillside box in SWEET_CAM NDC coordinates for the current aspect ratio
      const refDist = baseRadius * aspectDistFactor;
      const liveHalfTanY = Math.tan(THREE.MathUtils.degToRad(baseFov * 0.5));
      const sweetHalfTanY = Math.tan(THREE.MathUtils.degToRad(SWEET_CAM_FOV * 0.5));
      const spanRatioY = (refDist * liveHalfTanY) / (baseRadius * sweetHalfTanY);
      const spanRatioX = spanRatioY * (this.currentAspect === '9:16' ? 9 / 16 : this.currentAspect === '16:9' ? 16 / 9 : 1);

      // Project actual top ridge of central houses through sweetCamera so mural reaches cleanly past the ridge
      const ridgePoint = new THREE.Vector3(0, getHillHeight(0, -23.0) + 1.2, -23.0);
      ridgePoint.project(this.sweetCamera);
      const hillTopNdc = Math.min(0.75, Math.max(0.28, ridgePoint.y + 0.08));
      // Foreground houses sit closer to camera than LOOK_TARGET, so extend bottom slightly further in sweet NDC
      const hillBotNdc = -spanRatioY * 1.46;
      const hillH = Math.max(0.8, hillTopNdc - hillBotNdc);
      const hillW = spanRatioX * 2.22;
      const centerY = (hillTopNdc + hillBotNdc) * 0.5;

      let halfW = hillW * 0.5;
      let halfH = hillH * 0.5;
      if (config.fitMode === 'cover') {
        const boxAspect = hillW / Math.max(0.01, hillH);
        if (imgAspect > boxAspect) {
          halfH = hillH * 0.5;
          halfW = halfH * imgAspect;
        } else {
          halfW = hillW * 0.5;
          halfH = halfW / imgAspect;
        }
      } else if (config.fitMode === 'contain') {
        const boxAspect = hillW / Math.max(0.01, hillH);
        if (imgAspect > boxAspect) {
          halfW = hillW * 0.5;
          halfH = halfW / imgAspect;
        } else {
          halfH = hillH * 0.5;
          halfW = halfH * imgAspect;
        }
      }
      // 'stretch' maps directly onto exact hillW x hillH so literally 100% of every house is painted!
      this.houseUniforms.uMuralHalfExtents.value.set(halfW * scale, halfH * scale);
      this.houseUniforms.uMuralCenterNdc.value.set(0.0, centerY);
    } else {
      const maxSpanW = 1.48 * scale;
      const maxSpanH = 1.06 * scale;
      let halfW = maxSpanH * imgAspect * 0.5;
      let halfH = maxSpanH * 0.5;
      if (halfW * 2 > maxSpanW) {
        halfW = maxSpanW * 0.5;
        halfH = halfW / imgAspect;
      }
      this.houseUniforms.uMuralHalfExtents.value.set(halfW, halfH);
      this.houseUniforms.uMuralCenterNdc.value.set(0.0, -0.11);
    }

    this.houseUniforms.uPaintProgress.value = pose.paintProgress;
    this.houseUniforms.uRealism.value = config.facadeRealism;
    this.houseUniforms.uEdgeFeather.value = config.edgeFeather;
    this.houseUniforms.uFullHillMode.value = isFullHill ? 1.0 : 0.0;
    this.houseUniforms.uHaloEnabled.value = config.haloEnabled ? 1.0 : 0.0;
    this.houseUniforms.uHaloColor.value.set(config.haloColor || '#2596e8');

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.disposed = true;
    Object.values(this.terrainTexMap).forEach((t) => t?.dispose());
    this.terrainTexMap = {};
    disposeSceneAndRenderer({
      scene: this.scene,
      renderer: this.renderer,
      sharedTextures: [this.muralTex],
    });
  }
}

export function compositeMuralSceneWithOverlay(params: {
  targetCanvas: HTMLCanvasElement;
  webglCanvas: HTMLCanvasElement;
  config: StudioConfig;
  pose: MuralCameraPose;
  houseCount: number;
}): void {
  const { targetCanvas, webglCanvas, config, pose, houseCount } = params;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  const w = targetCanvas.width;
  const h = targetCanvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(webglCanvas, 0, 0, w, h);

  const isReveal = pose.phase === 'reveal';
  const eyebrowText = isReveal
    ? `${houseCount.toLocaleString('en-US')} CASAS · 100%`
    : config.muralMode === 'orbit'
      ? 'BUSCANDO EL ÁNGULO SECRETO'
      : config.muralMode === 'paint'
        ? `PINTANDO ${houseCount.toLocaleString('en-US')} CASAS`
        : 'ALINEANDO & PINTANDO';

  const headlineText = isReveal
    ? 'MURAL COMPLETADO'
    : config.muralMode === 'orbit'
      ? `ALINEACIÓN ${pose.headlinePct}%`
      : `${pose.headlinePct}% COMPLETADO`;

  drawScene3dTextOverlay(ctx, w, h, {
    topText: config.topText,
    showCounters: config.showCounters,
    eyebrowText,
    headlineText,
    highlightHeadline: isReveal,
    watermark: config.watermark,
    milestonePop: pose.milestonePop,
  });
}
