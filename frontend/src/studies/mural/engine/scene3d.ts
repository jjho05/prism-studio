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

const MAX_HOUSES = 20000;
const MAX_PENTHOUSES = 6400;
const MAX_TINACOS = 6800;
const MAX_SOLAR = 2600;
const MAX_TREES = 2800;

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
  hillRock: string;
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
    skyZenith: '#3f72a6',
    skyMid: '#80b0d6',
    skyHorizon: '#dbe6ef',
    sunColor: '#fff6e6',
    sunIntensity: 2.45,
    sunDir: [36, 36, 26],
    hemiSky: '#bad6ef',
    hemiGround: '#6e6253',
    hemiIntensity: 1.18,
    fogColor: '#cedee9',
    fogNear: 58,
    fogFar: 162,
    hillBase: '#5d4d3e',
    hillDry: '#837059',
    hillRock: '#433c36',
    hillScrub: '#363d2b',
    cloudColor: '#f6f8fc',
    cloudOpacity: 0.48,
    nightGlow: 0.0,
    exposure: 1.05,
    houseSwatches: [
      '#f1f2ee',
      '#e7eae7',
      '#d5d8db',
      '#ece6da',
      '#f4f4f1',
      '#c2ced6',
      '#d19c85',
      '#bccfc6',
      '#e4d8b8',
      '#adb3b8',
      '#dde2e6',
      '#cbbaa9',
    ],
    treeSwatches: ['#283222', '#334029', '#3f492e', '#20291c', '#4a5334'],
  },
  golden_sunset: {
    skyZenith: '#273660',
    skyMid: '#a06975',
    skyHorizon: '#f5b87e',
    sunColor: '#ffbe7c',
    sunIntensity: 2.55,
    sunDir: [-40, 16, 20],
    hemiSky: '#eda38a',
    hemiGround: '#543e33',
    hemiIntensity: 1.0,
    fogColor: '#dfab84',
    fogNear: 54,
    fogFar: 155,
    hillBase: '#534036',
    hillDry: '#805e47',
    hillRock: '#3a302d',
    hillScrub: '#3a3b27',
    cloudColor: '#ffd4ae',
    cloudOpacity: 0.56,
    nightGlow: 0.16,
    exposure: 1.04,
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
    treeSwatches: ['#2b3421', '#384026', '#21291c', '#434627'],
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
    fogNear: 60,
    fogFar: 158,
    hillBase: '#272933',
    hillDry: '#3a3744',
    hillRock: '#1e1f26',
    hillScrub: '#1c2620',
    cloudColor: '#566c96',
    cloudOpacity: 0.24,
    nightGlow: 1.0,
    exposure: 1.14,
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
    sunIntensity: 2.42,
    sunDir: [28, 38, 30],
    hemiSky: '#a4defc',
    hemiGround: '#5f7452',
    hemiIntensity: 1.24,
    fogColor: '#c3e2f1',
    fogNear: 64,
    fogFar: 170,
    hillBase: '#415d39',
    hillDry: '#677f4c',
    hillRock: '#4b4e48',
    hillScrub: '#2e4a2b',
    cloudColor: '#f8fcff',
    cloudOpacity: 0.56,
    nightGlow: 0.0,
    exposure: 1.05,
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
 * Multi-peak Sierra de Guadalupe topography with crisp eroded volcanic ravines & ridgelines.
 */
function getHillHeight(x: number, z: number): number {
  const slopeT = Math.max(0, Math.min(1, (29 - z) / 48.0));
  let y = Math.pow(slopeT, 1.18) * 12.2;

  y += Math.sin(x * 0.048 + 0.3) * 0.52 + Math.cos(z * 0.09 - x * 0.03) * 0.32;
  y += Math.sin(x * 0.14 + z * 0.13) * 0.12;

  const mountainFade = smoothstep(-14.0, -25.0, z);
  if (mountainFade > 0.0001) {
    const warpX = x + Math.sin(z * 0.19) * 1.4;
    const mainDx = (warpX + 5.0) / 14.5;
    const mainDz = (z + 33.5) / 11.8;
    const mainPeak = Math.exp(-(mainDx * mainDx + mainDz * mainDz)) * 10.6;

    const leftDx = (warpX + 31.5) / 12.5;
    const leftDz = (z + 34.5) / 11.5;
    const leftPeak = Math.exp(-(leftDx * leftDx + leftDz * leftDz)) * 9.8;

    const rightDx = (warpX - 19.5) / 21.0;
    const rightDz = (z + 33.0) / 12.5;
    const rightRidge = Math.exp(-(rightDx * rightDx + rightDz * rightDz)) * 5.8;

    const farRDx = (warpX - 42.0) / 14.0;
    const farRDz = (z + 35.0) / 12.0;
    const farRPeak = Math.exp(-(farRDx * farRDx + farRDz * farRDz)) * 4.5;

    // Multi-octave eroded volcanic ravines (stronger on slopes for real sunlit ridge shadows)
    const gullies =
      Math.sin(x * 0.34 + z * 0.24 + Math.cos(z * 0.45) * 0.6) * 0.44 +
      Math.cos(x * 0.22 - z * 0.42) * 0.32 +
      Math.sin(x * 0.68 - z * 0.21) * 0.18 +
      Math.cos(x * 1.15 + z * 0.85) * 0.09;

    y += (mainPeak + leftPeak + rightRidge + farRPeak + gullies) * mountainFade;
  }

  return y;
}

/** Synthesizes a subtle outdoor equirectangular sky-to-earth reflection map for realistic glass/metal. */
function createOutdoorEnvTexture(palette: EnvPalette): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0.0, palette.skyZenith);
  grad.addColorStop(0.38, palette.skyMid);
  grad.addColorStop(0.50, palette.skyHorizon);
  grad.addColorStop(0.54, palette.hillDry);
  grad.addColorStop(1.0, palette.hemiGround);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 64);

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
        sky += uSunCol * (pow(sunAmt, 34.0) * 0.22 + pow(sunAmt, 240.0) * 0.70);

        // Crisp drifting high-altitude clouds with sunlit rim
        if (h > 0.04 && uCloudOpacity > 0.01) {
          vec2 uv = dir.xz / (h + 0.20) * 1.65 + vec2(uTime * 0.011, uTime * 0.004);
          float c1 = skyFbm(uv);
          float c2 = skyFbm(uv * 2.45 - vec2(uTime * 0.008, 3.1));
          float c3 = skyNoise(uv * 6.2 + vec2(4.7, 1.3));
          float density = smoothstep(0.49, 0.72, c1 * 0.68 + c2 * 0.24 + c3 * 0.12);
          float shade = smoothstep(0.44, 0.74, skyFbm(uv + vec2(0.16, 0.11)));
          float horizonFade = smoothstep(0.05, 0.18, h) * (1.0 - smoothstep(0.75, 0.98, h) * 0.22);
          vec3 cloudDark = mix(uMid, uCloudCol, 0.66);
          vec3 cloudTint = mix(cloudDark, uCloudCol, 0.36 + 0.64 * (1.0 - shade));
          cloudTint = mix(cloudTint, uSunCol, pow(sunAmt, 6.0) * 0.30);
          sky = mix(sky, cloudTint, density * horizonFade * uCloudOpacity);
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const geo = new THREE.SphereGeometry(210, 28, 18);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

function createTerrainTexture(palette: EnvPalette): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(90210);

  ctx.fillStyle = palette.hillBase;
  ctx.fillRect(0, 0, 1024, 1024);

  // Eroded trails, dry rocky patches & chaparral bands
  for (let i = 0; i < 2800; i++) {
    const x = rng() * 1024;
    const y = rng() * 1024;
    const r = 6 + rng() * 32;
    const p = rng();
    ctx.fillStyle = p > 0.62 ? palette.hillDry : p > 0.30 ? palette.hillScrub : palette.hillRock;
    ctx.globalAlpha = 0.05 + rng() * 0.16;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.28 + rng() * 0.55), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 0.14;
  ctx.strokeStyle = '#181411';
  for (let i = 0; i < 240; i++) {
    const x = rng() * 1024;
    const y = rng() * 1024;
    ctx.lineWidth = 0.8 + rng() * 2.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + (rng() - 0.5) * 60, y + 20 + rng() * 40, x + (rng() - 0.5) * 80, y + 50 + rng() * 70);
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
  for (let i = 0; i < 26000; i++) {
    const x = rng() * 1024;
    const y = rng() * 1024;
    const sz = 0.8 + rng() * 2.6;
    const pick = rng();
    if (pick > 0.74) {
      ctx.fillStyle = 'rgba(222, 204, 180, 0.14)';
      ctx.fillRect(x, y, sz, sz * 0.8);
    } else if (pick > 0.24) {
      ctx.fillStyle = palette.hillScrub;
      ctx.globalAlpha = 0.38 + rng() * 0.42;
      ctx.beginPath();
      ctx.arc(x, y, sz * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = 'rgba(18, 16, 13, 0.30)';
      ctx.fillRect(x, y, sz, sz);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Corrugated galvanized metal texture for neighborhood market/sports domes ("domos"). */
function createDomeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c8d0d6';
  ctx.fillRect(0, 0, 256, 256);

  // Fine sheet-metal corrugation ribs
  for (let x = 0; x < 256; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(55,62,70,0.16)';
    ctx.fillRect(x, 0, 2, 256);
  }
  // Structural arch panel seams
  ctx.strokeStyle = 'rgba(42,48,56,0.28)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  // Subtle grime darkening near lower eaves
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, 'rgba(30,34,40,0.18)');
  grad.addColorStop(0.25, 'rgba(30,34,40,0.0)');
  grad.addColorStop(0.75, 'rgba(30,34,40,0.0)');
  grad.addColorStop(1.0, 'rgba(30,34,40,0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Organic bumpy tree foliage cluster geometry (replaces plain low-poly icosahedron rocks). */
function createOrganicTreeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.24, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = 0.86 + Math.sin(x * 22.0 + z * 19.0) * 0.12 + Math.cos(y * 18.0 - x * 14.0) * 0.08;
    pos.setXYZ(i, x * n, y * n * 0.88, z * n);
  }
  geo.computeVertexNormals();
  return geo;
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
  private pmrem: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private envTexMap: Partial<Record<MuralEnvironment, THREE.CanvasTexture>> = {};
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

  private solarMesh: THREE.InstancedMesh;
  private solarMat: THREE.MeshStandardMaterial;

  private warehouseGroup: THREE.Group;
  private domeTex: THREE.CanvasTexture | null = null;
  private domeMat: THREE.MeshStandardMaterial | null = null;

  private treeMesh: THREE.InstancedMesh;
  private treeMat: THREE.MeshStandardMaterial;

  private muralTex: THREE.Texture;
  private currentEnv: MuralEnvironment = 'cdmx_hill';
  private currentDensity: HouseDensity = 'dense';
  private currentAspect: CanvasAspect = '9:16';
  private currentHouseCount = 0;
  private disposed = false;
  private contextLost = false;
  private onRestoreRenderCallback: (() => void) | null = null;
  private onContextLostBound = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };
  private onContextRestoredBound = () => {
    this.contextLost = false;
    if (this.disposed) return;
    Object.values(this.terrainTexMap).forEach((t) => {
      if (t) t.needsUpdate = true;
    });
    Object.values(this.envTexMap).forEach((t) => {
      if (t) t.needsUpdate = true;
    });
    if (this.domeTex) this.domeTex.needsUpdate = true;
    if (this.muralTex) this.muralTex.needsUpdate = true;
    this.houseUniforms.uMuralTex.value = this.muralTex;
    this.applyEnvironmentPalette(this.currentEnv);
    this.rebuildNeighborhood(this.currentDensity, this.currentEnv);
    this.onRestoreRenderCallback?.();
  };

  constructor(width: number, height: number, initialEnv: MuralEnvironment = 'cdmx_hill') {
    const palette = ENV_PALETTES[initialEnv];
    this.currentEnv = initialEnv;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound, false);
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = palette.exposure;

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(palette.fogColor, palette.fogNear, palette.fogFar);

    this.camera = new THREE.PerspectiveCamera(SWEET_CAM_FOV, width / Math.max(1, height), 0.5, 310);
    this.sweetCamera = new THREE.PerspectiveCamera(SWEET_CAM_FOV, 1.0, 0.5, 310);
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

    // Outdoor sky-to-ground environment reflection map for subtle glass & sheet-metal glint
    const envEquirect = createOutdoorEnvTexture(palette);
    this.envTexMap[initialEnv] = envEquirect;
    this.envRenderTarget = this.pmrem.fromEquirectangular(envEquirect);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.52;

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
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 155;
    this.sunLight.shadow.camera.left = -46;
    this.sunLight.shadow.camera.right = 46;
    this.sunLight.shadow.camera.top = 36;
    this.sunLight.shadow.camera.bottom = -30;
    this.sunLight.shadow.bias = -0.00028;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);

    // High-resolution terrain spanning foreground valley (z=+52) past eroded volcanic peaks (z=-60)
    const terrainGeo = new THREE.PlaneGeometry(156, 114, 188, 138);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
    const vertCols = new Float32Array(pos.count * 3);
    const colTmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i) - 4.0;
      const y = getHillHeight(x, z);
      pos.setZ(i, z);
      pos.setY(i, y);

      const peakMix = smoothstep(-16.5, -24.0, z);
      const ridgeVar = Math.sin(x * 0.24 + z * 0.31) * 0.12 + Math.cos(x * 0.15 - z * 0.29) * 0.09;
      const urbanTone = 0.40;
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
    // Add slope-dependent basalt rock, volcanic crags & chaparral scrub patches for realistic cones
    this.terrainMat.customProgramCacheKey = () => 'mural-terrain-v8';
    this.terrainMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTerrPos;\nvarying vec3 vTerrNorm;')
        .replace(
          '#include <worldpos_vertex>',
          '#include <worldpos_vertex>\nvTerrPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTerrNorm = normalize(mat3(modelMatrix) * objectNormal);',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vTerrPos;
          varying vec3 vTerrNorm;
          float tHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float tNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(tHash(i), tHash(i + vec2(1.0, 0.0)), f.x),
              mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), f.x),
              f.y
            );
          }`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float slope = 1.0 - clamp(vTerrNorm.y, 0.0, 1.0);
          float onPeak = smoothstep(-16.0, -25.0, vTerrPos.z);
          float crag = tNoise(vTerrPos.xz * 0.65) * 0.6 + tNoise(vTerrPos.xz * 2.1) * 0.4;
          float scrubClump = smoothstep(0.56, 0.80, tNoise(vTerrPos.xz * 0.95 + vec2(7.3, 2.1))) * (1.0 - smoothstep(0.32, 0.56, slope)) * onPeak;
          float basaltMask = smoothstep(0.14, 0.42, slope + (crag - 0.5) * 0.22) * onPeak;
          float highDry = smoothstep(13.0, 23.0, vTerrPos.y);
          float micro = (tHash(floor(vTerrPos.xz * 4.5)) - 0.5) * 0.14;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.58, 0.56, 0.55), basaltMask * 0.68);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.72, 0.48), scrubClump * 0.55);
          diffuseColor.rgb *= (0.94 + crag * 0.16 + micro + highDry * 0.06);`,
        );
    };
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
        roughness: 0.90,
        metalness: 0.04,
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
            vec4 scClip = uSweetViewProj * vec4(vMuralWorldPos, 1.0);
            vec2 scNdc = scClip.xy / max(0.0001, scClip.w);
            vec2 safeHalf = max(vec2(0.001), uMuralHalfExtents);
            vec2 muralUv = (scNdc - uMuralCenterNdc) / (safeHalf * 2.0) + 0.5;
            float inBounds =
              step(0.0, muralUv.x) * step(muralUv.x, 1.0) *
              step(0.0, muralUv.y) * step(muralUv.y, 1.0) *
              step(0.0, scClip.w);
            vec4 projTex = texture2D(uMuralTex, clamp(muralUv, 0.0, 1.0));

            float paintAmt = smoothstep(vPaintOrder - 0.055, vPaintOrder + 0.065, uPaintProgress) * smoothstep(0.0, 0.035, uPaintProgress);
            float waveDiff = uPaintProgress - vPaintOrder;
            float wetActive = smoothstep(0.0, 0.04, uPaintProgress) * (1.0 - smoothstep(0.93, 0.995, uPaintProgress));
            float wetBand = smoothstep(-0.055, 0.018, waveDiff) * (1.0 - smoothstep(0.018, 0.16, waveDiff)) * wetActive;
            float wetEdge = exp(-pow((waveDiff - 0.008) / 0.028, 2.0)) * wetActive;
            vec2 hcUv = (vHouseCenterNdc.xy - uMuralCenterNdc) / (safeHalf * 2.0) + 0.5;
            float hcEdge = min(min(hcUv.x, 1.0 - hcUv.x), min(hcUv.y, 1.0 - hcUv.y));
            float borderKeep = 1.0;
            if (uEdgeFeather > 0.01) {
              float jitter = (vHouseSeed - 0.5) * uEdgeFeather * 0.24;
              borderKeep = step(0.0, hcEdge + jitter) * smoothstep(-0.02, max(0.04, uEdgeFeather * 0.34), hcEdge + jitter);
            }
            float subjectMask = clamp(projTex.a, 0.0, 1.0) * inBounds * paintAmt * borderKeep;

            vec2 hRel = (vHouseCenterNdc.xy - uMuralCenterNdc) / (safeHalf * vec2(1.22, 1.08));
            float diagBias = hRel.x * 0.34 - hRel.y * 0.24;
            float hDist = length(hRel) - diagBias * 0.32 + (vHouseSeed - 0.5) * 0.30;
            float inHaloHouse = mix(
              step(hDist, 1.02) * step(0.0, vHouseCenterNdc.z),
              step(0.0, vHouseCenterNdc.z),
              uFullHillMode
            );
            float haloAmt = uHaloEnabled * inHaloHouse * paintAmt * (1.0 - subjectMask * 0.96);

            // Authentic Mexican "obra negra" exposed terracotta brick side walls on ~16% of unpainted houses
            float isBrickWall = step(0.84, vHouseSeed) * (1.0 - step(0.65, abs(vLocalNorm.y))) * (1.0 - subjectMask);
            vec3 unpaintedCol = mix(vBaseCol, vec3(0.46, 0.21, 0.14), isBrickWall * 0.72);
            vec3 colOut = mix(unpaintedCol, uHaloColor, haloAmt * 0.92);

            float daylightLift = 1.0 - uNightGlow;
            vec3 liftedPaint = projTex.rgb * mix(1.04, 1.16, daylightLift) + vec3(0.016, 0.020, 0.028) * daylightLift;
            colOut = mix(colOut, liftedPaint, subjectMask);
            float wetMask = wetBand * max(subjectMask, haloAmt * 0.55);
            float wetCrest = wetEdge * max(subjectMask, haloAmt * 0.65) * (1.0 - uNightGlow * 0.52);
            colOut = colOut * (1.0 - wetMask * 0.05) + vec3(0.13, 0.15, 0.17) * wetCrest;

            // Multi-scale weathered concrete, corrugated "lamina" metal roofs & recessed reflective windows
            float isRoof = step(0.65, abs(vLocalNorm.y));
            float macroGrain = (muralHash(floor(vMuralWorldPos.xz * 4.5 + vMuralWorldPos.y * 3.0)) - 0.5) * 0.08;
            float fineGrain = (muralHash(floor(vMuralWorldPos.xz * 15.0 + vMuralWorldPos.y * 11.0)) - 0.5) * 0.055;
            float detailMod = 1.0 + macroGrain + fineGrain;
            float windowCut = 1.0;
            float glassMask = 0.0;
            float laminaMask = 0.0;
            float nightLit = 0.0;

            if (isRoof > 0.5) {
              float edge = max(abs(vLocalPos.x), abs(vLocalPos.z));
              float parapet = smoothstep(0.39, 0.48, edge);
              float innerShadow = smoothstep(0.30, 0.40, edge) * (1.0 - parapet);
              float roofPatch = step(0.58, muralHash(vec2(vHouseSeed * 17.3, floor(vLocalPos.x * 4.0)))) * 0.11;
              // Corrugated sheet-metal ("lámina") roof ribbing on ~22% of houses
              float isLamina = step(0.78, fract(vHouseSeed * 13.7));
              float rib = sin(vLocalPos.x * 58.0 + vHouseSeed * 12.0) * 0.075 * isLamina;
              laminaMask = isLamina * (1.0 - parapet);
              detailMod *= (0.98 - innerShadow * 0.22 + parapet * 0.06 - roofPatch + rib);
            } else {
              float faceCoord = abs(vLocalNorm.x) > 0.5 ? vLocalPos.z * vHouseScale.z : vLocalPos.x * vHouseScale.x;
              float depthFromRoof = (0.5 - vLocalPos.y) * vHouseScale.y;
              float floorBand = floor(depthFromRoof / 0.24);
              // Subtle horizontal concrete slab ("losa / cadena") shadow seam between stories
              float slabLine = 1.0 - smoothstep(0.0, 0.04, fract(depthFromRoof / 0.24)) * 0.09;
              float gx = fract(faceCoord * 3.6 + vHouseSeed * 3.7 + floorBand * 0.18);
              float gy = fract(depthFromRoof / 0.24);
              float cellId = floor(faceCoord * 3.6 + vHouseSeed * 3.7) + floorBand * 23.0;
              float winExists = step(0.28, muralHash(vec2(cellId, vHouseSeed * 47.0)));
              float winRect =
                step(0.24, gx) * step(gx, 0.76) *
                step(0.32, gy) * step(gy, 0.78) *
                step(0.08, depthFromRoof) * winExists;
              windowCut = 1.0 - winRect * 0.80;
              glassMask = winRect;
              float floorShade = 0.86 + 0.14 * smoothstep(1.15, 0.0, depthFromRoof);
              // Darken lower wall corners subtly for grounded crevice AO
              float cornerAo = 1.0 - smoothstep(0.36, 0.5, abs(abs(vLocalNorm.x) > 0.5 ? vLocalPos.z : vLocalPos.x)) * 0.10;
              detailMod *= floorShade * slabLine * cornerAo;
              if (uNightGlow > 0.01 && winRect > 0.5) {
                nightLit = step(0.56, muralHash(vec2(cellId * 3.7, vHouseSeed * 97.0))) * uNightGlow;
                nightLit *= mix(1.0, 0.22, subjectMask);
              }
            }

            float realism = clamp(uRealism, 0.0, 1.0);
            float finalWin = mix(windowCut, mix(1.0, windowCut, 0.12 + 0.52 * realism), subjectMask);
            float finalMod = mix(detailMod, mix(1.0, detailMod, 0.18 + 0.70 * realism), subjectMask);
            float depthTint = mix(1.0, isRoof > 0.5 ? 1.05 : 0.89, 0.28 + 0.60 * realism);
            diffuseColor.rgb = colOut * finalMod * finalWin * depthTint;`,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>
            // Reflective window glass panes, slightly shinier corrugated metal roofs & wet-paint leading sheen
            roughnessFactor = mix(roughnessFactor, 0.14, glassMask * 0.88);
            roughnessFactor = mix(roughnessFactor, 0.44, laminaMask * 0.72);
            roughnessFactor = mix(roughnessFactor, 0.22, wetMask * 0.76);`,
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
    this.houseMat = makeHouseMat('mural-hillside-houses-v8');
    this.houseMesh = new THREE.InstancedMesh(this.houseGeo, this.houseMat, MAX_HOUSES);
    this.houseMesh.castShadow = true;
    this.houseMesh.receiveShadow = true;
    this.houseMesh.frustumCulled = false;
    this.houseGeo.setAttribute('aBaseCol', new THREE.InstancedBufferAttribute(new Float32Array(MAX_HOUSES * 3), 3));
    this.houseGeo.setAttribute('aPaintOrder', new THREE.InstancedBufferAttribute(new Float32Array(MAX_HOUSES), 1));
    this.houseGeo.setAttribute('aHouseSeed', new THREE.InstancedBufferAttribute(new Float32Array(MAX_HOUSES), 1));
    this.scene.add(this.houseMesh);

    this.penthouseGeo = new THREE.BoxGeometry(1, 1, 1);
    this.penthouseMat = makeHouseMat('mural-hillside-penthouses-v8');
    this.penthouseMesh = new THREE.InstancedMesh(this.penthouseGeo, this.penthouseMat, MAX_PENTHOUSES);
    this.penthouseMesh.castShadow = false;
    this.penthouseMesh.receiveShadow = true;
    this.penthouseMesh.frustumCulled = false;
    this.penthouseGeo.setAttribute('aBaseCol', new THREE.InstancedBufferAttribute(new Float32Array(MAX_PENTHOUSES * 3), 3));
    this.penthouseGeo.setAttribute('aPaintOrder', new THREE.InstancedBufferAttribute(new Float32Array(MAX_PENTHOUSES), 1));
    this.penthouseGeo.setAttribute('aHouseSeed', new THREE.InstancedBufferAttribute(new Float32Array(MAX_PENTHOUSES), 1));
    this.scene.add(this.penthouseMesh);

    // Rooftop water tanks ("tinacos") — 8-sided rounded silhouette
    const tinacoGeo = new THREE.CylinderGeometry(0.044, 0.046, 0.088, 8);
    this.tinacoMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.06,
    });
    this.tinacoMesh = new THREE.InstancedMesh(tinacoGeo, this.tinacoMat, MAX_TINACOS);
    this.tinacoMesh.castShadow = false;
    this.tinacoMesh.receiveShadow = true;
    this.tinacoMesh.frustumCulled = false;
    this.scene.add(this.tinacoMesh);

    // Rooftop solar water heaters / collector panels (iconic modern Mexican skyline detail!)
    const solarGeo = new THREE.BoxGeometry(0.17, 0.024, 0.12);
    this.solarMat = new THREE.MeshStandardMaterial({
      color: '#1b3048',
      roughness: 0.34,
      metalness: 0.58,
    });
    this.solarMesh = new THREE.InstancedMesh(solarGeo, this.solarMat, MAX_SOLAR);
    this.solarMesh.castShadow = false;
    this.solarMesh.receiveShadow = true;
    this.solarMesh.frustumCulled = false;
    this.scene.add(this.solarMesh);

    // Subtle white arched neighborhood market/sports domes ("domos") in lower valley like Doom photo
    this.warehouseGroup = this.createValleyLandmarks();
    this.scene.add(this.warehouseGroup);

    // Organic displaced foliage clusters
    const treeGeo = createOrganicTreeGeometry();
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

  private createValleyLandmarks(): THREE.Group {
    const group = new THREE.Group();
    const domeTex = createDomeTexture();
    this.domeTex = domeTex;
    const domeMat = new THREE.MeshStandardMaterial({
      map: domeTex,
      color: '#cdd4da',
      roughness: 0.58,
      metalness: 0.32,
      side: THREE.DoubleSide,
    });
    this.domeMat = domeMat;
    const interiorMat = new THREE.MeshStandardMaterial({
      color: '#80858a',
      roughness: 0.92,
      metalness: 0.04,
    });

    // Placed on the lower flanking valley outside the hero mural center, scaled like real canchas/mercados
    const specs: Array<{ x: number; z: number; rx: number; rz: number; h: number; rot: number }> = [
      { x: -18.5, z: 26.8, rx: 0.96, rz: 0.62, h: 0.40, rot: 0.34 },
      { x: 18.8, z: 26.2, rx: 0.90, rz: 0.58, h: 0.38, rot: 0.34 },
      { x: -26.8, z: 22.4, rx: 1.02, rz: 0.64, h: 0.42, rot: 0.34 },
    ];
    for (const s of specs) {
      const unit = new THREE.Group();
      const gy = getHillHeight(s.x, s.z);
      unit.position.set(s.x, gy, s.z);
      unit.rotation.y = s.rot;

      // Solid light-concrete courtyard base seated cleanly flush under the canopy eaves
      const baseGeo = new THREE.BoxGeometry(s.rx * 1.90, s.h * 0.62 + 0.6, s.rz * 1.88);
      const baseMesh = new THREE.Mesh(baseGeo, interiorMat);
      baseMesh.position.y = (s.h * 0.62 - 0.6) * 0.5;
      baseMesh.receiveShadow = true;
      unit.add(baseMesh);

      // Corrugated steel arched canopy with capped gable ends so no black holes appear at oblique angles
      const geo = new THREE.CylinderGeometry(s.rz, s.rz, s.rx * 2, 18, 1, false, 0, Math.PI);
      geo.rotateZ(Math.PI / 2);
      const mesh = new THREE.Mesh(geo, domeMat);
      mesh.position.y = s.h * 0.62;
      mesh.scale.set(1, s.h / s.rz, 1);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      unit.add(mesh);

      group.add(unit);
    }
    return group;
  }

  public getHouseCount(): number {
    return this.currentHouseCount;
  }

  public getDomCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public setOnContextRestored(cb: (() => void) | null): void {
    this.onRestoreRenderCallback = cb;
  }

  public isContextLost(): boolean {
    if (this.contextLost) return true;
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
    const isPow2 =
      (alphaMaskCanvas.width & (alphaMaskCanvas.width - 1)) === 0 &&
      (alphaMaskCanvas.height & (alphaMaskCanvas.height - 1)) === 0;
    const canMipmap = Boolean(this.renderer.capabilities.isWebGL2) || isPow2;
    tex.generateMipmaps = canMipmap;
    tex.minFilter = canMipmap ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
    this.muralTex = tex;
    this.houseUniforms.uMuralTex.value = tex;
  }

  public clearMuralSource(): void {
    if (this.disposed) return;
    if (this.muralTex) this.muralTex.dispose();
    this.muralTex = createPlaceholderTexture();
    this.houseUniforms.uMuralTex.value = this.muralTex;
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

    let envEquirect = this.envTexMap[env];
    if (!envEquirect) {
      envEquirect = createOutdoorEnvTexture(palette);
      this.envTexMap[env] = envEquirect;
    }
    this.envRenderTarget?.dispose();
    this.envRenderTarget = this.pmrem.fromEquirectangular(envEquirect);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = env === 'night_city' ? 0.35 : 0.52;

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

    if (this.domeMat) {
      this.domeMat.color.set(
        env === 'night_city' ? '#606d80' : env === 'golden_sunset' ? '#d9beab' : '#cdd4da',
      );
    }
  }

  private rebuildNeighborhood(density: HouseDensity, env: MuralEnvironment): void {
    this.currentDensity = density;
    const palette = ENV_PALETTES[env];
    const rng = makeRng(density === 'ultra' ? 7731 : density === 'dense' ? 4219 : 1337);

    const step = density === 'ultra' ? 0.56 : density === 'dense' ? 0.65 : 0.80;
    const streetAngle = 0.34;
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
    let slIdx = 0;
    let trIdx = 0;

    const rawWaves: number[] = [];
    const penthouseParents: number[] = [];
    const projTmp = new THREE.Vector3();

    const vCoords: number[] = [];
    for (let v = -36, r = 0; v <= 68; r++) {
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
      const rowBend = Math.sin(v * 0.085) * 1.1;
      for (let c = 0; c < uCoords.length && hIdx < MAX_HOUSES; c++) {
        const u = uCoords[c] + rowBend;

        const wx = u * cosA - v * sinA + (rng() - 0.5) * step * 0.16;
        const wz = u * sinA + v * cosA + (rng() - 0.5) * step * 0.16;

        const rawCurve =
          Math.sin(wx * 0.12 + 0.5) * 1.4 +
          Math.cos(wx * 0.28 - 0.4) * 0.7 +
          Math.sin(wx * 0.05) * 0.9;
        const centerBoost = Math.exp(-Math.pow(wx / 14.0, 2)) * 2.2;
        const maxBackZ = -21.8 + rawCurve - centerBoost;
        if (wz < maxBackZ || wz > 50.0 || Math.abs(wx) > 48.0) continue;

        // Leave tiny footprints around arched valley domes so houses never clip through them
        if (
          Math.hypot(wx + 18.5, wz - 26.8) < 1.35 ||
          Math.hypot(wx - 18.8, wz - 26.2) < 1.25 ||
          Math.hypot(wx + 26.8, wz - 22.4) < 1.45
        ) {
          continue;
        }

        const gy = getHillHeight(wx, wz);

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

        // Screen-space radial wave around hero center in sweetCamera NDC + organic street wobble
        projTmp.set(wx, gy + visibleH * 0.5, wz).applyMatrix4(this.sweetViewProj);
        const sx = projTmp.x;
        const sy = projTmp.y + 0.08;
        const organic =
          Math.sin(sx * 4.8 + sy * 2.6) * 0.08 +
          Math.cos(sy * 5.2 - sx * 3.1) * 0.06 +
          (rng() - 0.5) * 0.14;
        rawWaves.push(Math.hypot(sx * 0.95, sy * 1.05) + organic);
        const seed = rng();
        seedAttr.setX(hIdx, seed);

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
          penthouseParents.push(hIdx);
          pSeedAttr.setX(phIdx, seed);
          phIdx++;
        }

        if (tnIdx < MAX_TINACOS && rng() < 0.34) {
          const ox = (rng() - 0.5) * w * 0.52;
          const oz = (rng() - 0.5) * d * 0.52;
          const rx = ox * Math.cos(rotY) - oz * Math.sin(rotY);
          const rz = ox * Math.sin(rotY) + oz * Math.cos(rotY);
          dummy.position.set(wx + rx, gy + visibleH + 0.044, wz + rz);
          dummy.rotation.set(0, rng() * Math.PI * 2, 0);
          const ts = 0.76 + rng() * 0.38;
          dummy.scale.set(ts, ts, ts);
          dummy.updateMatrix();
          this.tinacoMesh.setMatrixAt(tnIdx, dummy.matrix);
          colorTmp.set(rng() > 0.18 ? '#1c212b' : '#9b8e7e'); // Matte black + weathered beige Rotoplas tanks
          this.tinacoMesh.setColorAt(tnIdx, colorTmp);
          tnIdx++;
        }

        // Angled solar water heater panel on ~14% of rooftops
        if (slIdx < MAX_SOLAR && rng() < 0.14) {
          const ox = (rng() - 0.5) * w * 0.36;
          const oz = (rng() - 0.5) * d * 0.36;
          const rx = ox * Math.cos(rotY) - oz * Math.sin(rotY);
          const rz = ox * Math.sin(rotY) + oz * Math.cos(rotY);
          dummy.position.set(wx + rx, gy + visibleH + 0.042, wz + rz);
          dummy.rotation.set(0.38, rotY + (rng() - 0.5) * 0.2, 0);
          const ss = 0.8 + rng() * 0.45;
          dummy.scale.set(ss, 1, ss);
          dummy.updateMatrix();
          this.solarMesh.setMatrixAt(slIdx, dummy.matrix);
          slIdx++;
        }

        hIdx++;
      }
    }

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

    // Exact empirical percentile ranking eliminates any end-of-timeline clamping / slam!
    const order = new Int32Array(hIdx);
    for (let i = 0; i < hIdx; i++) order[i] = i;
    order.sort((a, b) => rawWaves[a] - rawWaves[b]);
    const denom = Math.max(1, hIdx - 1);
    const normalizedOrders = new Float32Array(hIdx);
    for (let rank = 0; rank < hIdx; rank++) {
      const idx = order[rank];
      const val = 0.02 + (rank / denom) * 0.90;
      normalizedOrders[idx] = val;
      paintOrderAttr.setX(idx, val);
    }
    for (let p = 0; p < phIdx; p++) {
      pPaintOrderAttr.setX(p, normalizedOrders[penthouseParents[p]]);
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

    this.solarMesh.count = slIdx;
    this.solarMesh.instanceMatrix.needsUpdate = true;

    this.treeMesh.count = trIdx;
    this.treeMesh.instanceMatrix.needsUpdate = true;
    if (this.treeMesh.instanceColor) this.treeMesh.instanceColor.needsUpdate = true;
  }

  public screenToMuralUv(normX: number, normY: number): { u: number; v: number } | null {
    const ndcX = normX * 2 - 1;
    const ndcY = -(normY * 2 - 1);
    const cx = this.houseUniforms.uMuralCenterNdc.value.x;
    const cy = this.houseUniforms.uMuralCenterNdc.value.y;
    const hx = this.houseUniforms.uMuralHalfExtents.value.x;
    const hy = this.houseUniforms.uMuralHalfExtents.value.y;
    if (hx <= 0.001 || hy <= 0.001) return null;

    // Project cursor ray against the 3D terrain hillside so picking stays accurate at any orbit/zoom
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hits = raycaster.intersectObject(this.terrainMesh, false);
    if (hits.length > 0) {
      const sweetPt = hits[0].point.clone().applyMatrix4(this.houseUniforms.uSweetViewProj.value);
      const u = (sweetPt.x - cx) / (hx * 2) + 0.5;
      const v = 1 - ((sweetPt.y - cy) / (hy * 2) + 0.5);
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) return { u, v };
      return null;
    }

    const liveDist = this.camera.position.distanceTo(LOOK_TARGET);
    const sweetDist = SWEET_CAM_POS.distanceTo(LOOK_TARGET);
    const halfLiveSpanY = liveDist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const halfSweetSpanY = sweetDist * Math.tan(THREE.MathUtils.degToRad(SWEET_CAM_FOV * 0.5));
    const scaleY = halfLiveSpanY / Math.max(0.001, halfSweetSpanY);
    const scaleX = scaleY * this.camera.aspect;
    const sweetNdcX = ndcX * scaleX;
    const sweetNdcY = ndcY * scaleY;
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

    const baseVec = new THREE.Vector3().subVectors(SWEET_CAM_POS, LOOK_TARGET);
    const baseRadius = baseVec.length();
    const baseAzimuth = Math.atan2(baseVec.x, baseVec.z);
    const baseElevation = Math.asin(Math.max(-0.98, Math.min(0.98, baseVec.y / baseRadius)));

    // Preserve consistent vertical hillside framing across 9:16, 1:1, and 16:9
    // (wider formats reveal more neighboring hillside horizontally instead of zooming/cropping the mural).
    const aspectDistFactor =
      this.currentAspect === '9:16' ? 1.24 : this.currentAspect === '1:1' ? 1.20 : 1.18;
    const baseFov =
      this.currentAspect === '9:16' ? 45 : this.currentAspect === '1:1' ? 43.5 : 42.5;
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

    const isFullHill = config.coverageMode === 'full_hill';
    const imgAspect = muralWorldW / Math.max(0.01, muralWorldH);
    const scale = Math.max(0.4, Math.min(2.2, config.muralScale));

    if (isFullHill) {
      const refDist = baseRadius * aspectDistFactor;
      const liveHalfTanY = Math.tan(THREE.MathUtils.degToRad(baseFov * 0.5));
      const sweetHalfTanY = Math.tan(THREE.MathUtils.degToRad(SWEET_CAM_FOV * 0.5));
      const spanRatioY = (refDist * liveHalfTanY) / (baseRadius * sweetHalfTanY);
      const spanRatioX = spanRatioY * (this.currentAspect === '9:16' ? 9 / 16 : this.currentAspect === '16:9' ? 16 / 9 : 1);

      const ridgePoint = new THREE.Vector3(0, getHillHeight(0, -23.0) + 1.2, -23.0);
      ridgePoint.project(this.sweetCamera);
      const isContain = config.fitMode === 'contain';
      const hillTopNdc = isContain
        ? Math.min(0.46, Math.max(0.24, ridgePoint.y + 0.04))
        : Math.min(0.75, Math.max(0.28, ridgePoint.y + 0.08));
      const hillBotNdc = isContain ? -spanRatioY * 0.86 : -spanRatioY * 1.46;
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

    // Explicit user sky/backdrop override stays locked regardless of environment preset switches
    const hasCustomSky = Boolean(config.sceneBgColor && config.sceneBgColor !== 'auto');
    const fog = this.scene.fog as THREE.Fog;
    if (hasCustomSky) {
      const base = new THREE.Color(config.sceneBgColor);
      const mid = base.clone().lerp(new THREE.Color('#ffffff'), 0.08);
      const horizon = base.clone().lerp(new THREE.Color('#ffffff'), 0.16);
      this.skyDome.uniforms.uZenith.value.copy(base);
      this.skyDome.uniforms.uMid.value.copy(mid);
      this.skyDome.uniforms.uHorizon.value.copy(horizon);
      this.skyDome.uniforms.uCloudOpacity.value = 0.06;
      fog.color.copy(horizon);
    } else {
      const envPal = ENV_PALETTES[config.environment];
      this.skyDome.uniforms.uZenith.value.set(envPal.skyZenith);
      this.skyDome.uniforms.uMid.value.set(envPal.skyMid);
      this.skyDome.uniforms.uHorizon.value.set(envPal.skyHorizon);
      this.skyDome.uniforms.uCloudOpacity.value = envPal.cloudOpacity;
      fog.color.set(envPal.fogColor);
    }

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.disposed = true;
    this.onRestoreRenderCallback = null;
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound, false);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound, false);
    Object.values(this.terrainTexMap).forEach((t) => t?.dispose());
    this.terrainTexMap = {};
    Object.values(this.envTexMap).forEach((t) => t?.dispose());
    this.envTexMap = {};
    this.domeTex?.dispose();
    this.domeTex = null;
    this.domeMat = null;
    this.envRenderTarget?.dispose();
    this.envRenderTarget = null;
    this.pmrem.dispose();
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
    ? `${houseCount.toLocaleString('en-US')} HOUSES · 100%`
    : config.muralMode === 'orbit'
      ? 'FINDING THE SECRET ANGLE'
      : config.muralMode === 'paint'
        ? `PAINTING ${houseCount.toLocaleString('en-US')} HOUSES`
        : 'ALIGNING & PAINTING';

  const headlineText = isReveal
    ? 'MURAL COMPLETE'
    : config.muralMode === 'orbit'
      ? `ALIGNMENT ${pose.headlinePct}%`
      : `${pose.headlinePct}% COMPLETE`;

  drawScene3dTextOverlay(ctx, w, h, {
    topText: config.topText,
    showCounters: config.showCounters,
    eyebrowText,
    headlineText,
    highlightHeadline: isReveal,
    watermark: config.watermark,
    milestonePop: pose.milestonePop,
    textColor: config.overlayTextColor,
    strokeColor: config.overlayStrokeColor,
    accentColor: config.overlayAccentColor,
  });
}
