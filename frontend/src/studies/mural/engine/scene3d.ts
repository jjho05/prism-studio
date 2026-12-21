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

const MAX_HOUSES = 8200;
const MAX_TINACOS = 3200;
const MAX_TREES = 1100;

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
  nightGlow: number;
  exposure: number;
  houseSwatches: string[];
  treeSwatches: string[];
}

const ENV_PALETTES: Record<MuralEnvironment, EnvPalette> = {
  cdmx_hill: {
    skyZenith: '#3b73ab',
    skyMid: '#71a3cf',
    skyHorizon: '#cfe0ee',
    sunColor: '#fff8ec',
    sunIntensity: 2.25,
    sunDir: [26, 36, 30],
    hemiSky: '#b7d7f2',
    hemiGround: '#7a6c5a',
    hemiIntensity: 1.25,
    fogColor: '#c9dae8',
    fogNear: 78,
    fogFar: 175,
    hillBase: '#5d4e40',
    hillDry: '#7b6852',
    hillScrub: '#3e4431',
    nightGlow: 0.0,
    exposure: 1.06,
    houseSwatches: [
      '#eceee9',
      '#d9dcde',
      '#ebe4d7',
      '#c8d4dc',
      '#d6a38d',
      '#c7d8cf',
      '#e5d8b4',
      '#b4b9be',
      '#f2f3f0',
      '#cebfb0',
    ],
    treeSwatches: ['#2f3b26', '#3c482c', '#454f30', '#273220'],
  },
  golden_sunset: {
    skyZenith: '#2c3d6b',
    skyMid: '#9f6a76',
    skyHorizon: '#f5b87e',
    sunColor: '#ffc285',
    sunIntensity: 2.4,
    sunDir: [-36, 18, 22],
    hemiSky: '#eba58d',
    hemiGround: '#594237',
    hemiIntensity: 1.05,
    fogColor: '#e2ad85',
    fogNear: 72,
    fogFar: 165,
    hillBase: '#534036',
    hillDry: '#7c5b46',
    hillScrub: '#3d3d29',
    nightGlow: 0.14,
    exposure: 1.05,
    houseSwatches: [
      '#f2e5d5',
      '#dac6b8',
      '#edd8c2',
      '#c8bcc2',
      '#dc9273',
      '#bcc2b3',
      '#e9cc9d',
      '#afa29d',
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
    hemiIntensity: 0.95,
    fogColor: '#2d4161',
    fogNear: 74,
    fogFar: 170,
    hillBase: '#272933',
    hillDry: '#3a3744',
    hillScrub: '#1c2620',
    nightGlow: 1.0,
    exposure: 1.14,
    houseSwatches: [
      '#9da7b8',
      '#848e9e',
      '#a8a39a',
      '#788ca6',
      '#9c756a',
      '#748a84',
      '#a69d83',
      '#707887',
    ],
    treeSwatches: ['#18261e', '#203125', '#131f17', '#243628'],
  },
  coastal_hill: {
    skyZenith: '#1674bc',
    skyMid: '#48a4de',
    skyHorizon: '#c9eafa',
    sunColor: '#fffbe8',
    sunIntensity: 2.35,
    sunDir: [24, 38, 30],
    hemiSky: '#a4defc',
    hemiGround: '#5f7452',
    hemiIntensity: 1.25,
    fogColor: '#c3e2f1',
    fogNear: 80,
    fogFar: 180,
    hillBase: '#415d39',
    hillDry: '#637c48',
    hillScrub: '#2e4a2b',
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

// Telephoto aerial drone vantage point matching CDMX / Ecatepec macromural composition:
// Top ~22% blue sky, ~16% volcanic domes, ~38% giant painted hillside, bottom dense valley.
const LOOK_TARGET = new THREE.Vector3(0, 8.6, -6.0);
const SWEET_CAM_POS = new THREE.Vector3(0, 14.4, 54.0);
const SWEET_CAM_FOV = 32;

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
 * Seamless 3-zone Sierra de Guadalupe topography:
 *  - z in [+32 .. +8]: gentle urban valley plain rising cleanly toward the slope
 *  - z in [+8 .. -17]: steady climbing amphitheater hillside packed edge-to-edge with houses
 *  - z in [-17 .. -48]: rounded dry volcanic peaks rising smoothly right behind the top row
 */
function getHillHeight(x: number, z: number): number {
  const slopeT = Math.max(0, Math.min(1, (26 - z) / 43.0));
  let y = Math.pow(slopeT, 1.15) * 11.2;

  // Broad amphitheater curvature + gentle organic ripples (no vertical cliffs)
  y += Math.sin(x * 0.055 + 0.35) * 0.48 + Math.cos(z * 0.095 - x * 0.03) * 0.32;
  y += Math.sin(x * 0.16 + z * 0.14) * 0.12;

  // Softly blend in the volcanic peaks starting at z = -13 so houses climb onto the lower apron
  const mountainFade = smoothstep(-12.5, -24.0, z);
  if (mountainFade > 0.0001) {
    const mainDx = (x + 3.5) / 18.0;
    const mainDz = (z + 32.0) / 13.5;
    const mainPeak = Math.exp(-(mainDx * mainDx + mainDz * mainDz)) * 10.6;

    const leftDx = (x + 33.0) / 18.0;
    const leftDz = (z + 33.5) / 14.0;
    const leftPeak = Math.exp(-(leftDx * leftDx + leftDz * leftDz)) * 9.0;

    const rightDx = (x - 24.0) / 23.0;
    const rightDz = (z + 31.5) / 13.5;
    const rightRidge = Math.exp(-(rightDx * rightDx + rightDz * rightDz)) * 6.0;

    const rockyDetail =
      Math.sin(x * 0.28 + z * 0.22) * 0.32 + Math.cos(x * 0.17 - z * 0.35) * 0.25;

    y += (mainPeak + leftPeak + rightRidge + rockyDetail) * mountainFade;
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
  };
} {
  const uniforms = {
    uZenith: { value: new THREE.Color(palette.skyZenith) },
    uMid: { value: new THREE.Color(palette.skyMid) },
    uHorizon: { value: new THREE.Color(palette.skyHorizon) },
    uSunDir: { value: new THREE.Vector3(...palette.sunDir).normalize() },
    uSunCol: { value: new THREE.Color(palette.sunColor) },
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
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 sky = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
        sky = mix(sky, uZenith, smoothstep(0.18, 0.72, h));
        float sunAmt = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
        sky += uSunCol * (pow(sunAmt, 42.0) * 0.24 + pow(sunAmt, 260.0) * 0.75);
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const geo = new THREE.SphereGeometry(190, 28, 18);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/** High-resolution volcanic soil & micro-scrub texture (replaces chunky mountain boulders). */
function createTerrainTexture(palette: EnvPalette): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(90210);

  ctx.fillStyle = palette.hillBase;
  ctx.fillRect(0, 0, 1024, 1024);

  // Soft dry earth, eroded trails & rocky slope patches
  for (let i = 0; i < 1600; i++) {
    const x = rng() * 1024;
    const y = rng() * 1024;
    const r = 8 + rng() * 34;
    ctx.fillStyle = rng() > 0.48 ? palette.hillDry : palette.hillScrub;
    ctx.globalAlpha = 0.06 + rng() * 0.14;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.4 + rng() * 0.55), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine chaparral/scrub dots matching real Sierra de Guadalupe hill texture
  ctx.globalAlpha = 1;
  for (let i = 0; i < 14000; i++) {
    const x = rng() * 1024;
    const y = rng() * 1024;
    const sz = 1 + rng() * 3.2;
    const pick = rng();
    if (pick > 0.72) {
      ctx.fillStyle = 'rgba(218, 198, 172, 0.12)';
      ctx.fillRect(x, y, sz, sz * 0.8);
    } else if (pick > 0.25) {
      ctx.fillStyle = palette.hillScrub;
      ctx.globalAlpha = 0.35 + rng() * 0.4;
      ctx.beginPath();
      ctx.arc(x, y, sz * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = 'rgba(20, 17, 14, 0.24)';
      ctx.fillRect(x, y, sz, sz);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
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

    this.camera = new THREE.PerspectiveCamera(SWEET_CAM_FOV, width / Math.max(1, height), 0.5, 280);
    this.sweetCamera = new THREE.PerspectiveCamera(SWEET_CAM_FOV, 1.0, 0.5, 280);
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
    this.sunLight.shadow.camera.far = 140;
    this.sunLight.shadow.camera.left = -46;
    this.sunLight.shadow.camera.right = 46;
    this.sunLight.shadow.camera.top = 36;
    this.sunLight.shadow.camera.bottom = -28;
    this.sunLight.shadow.bias = -0.00045;
    this.scene.add(this.sunLight);

    // Wide terrain spanning far past foreground edge (z=+48) and past volcanic peaks (z=-54)
    const terrainGeo = new THREE.PlaneGeometry(142, 108, 136, 104);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
    const vertCols = new Float32Array(pos.count * 3);
    const colTmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i) - 3.0; // span z: -57 .. +51 (zero sky leaks at bottom of 9:16!)
      const y = getHillHeight(x, z);
      pos.setZ(i, z);
      pos.setY(i, y);

      // Darken inhabited valley streets slightly so cracks between houses read as dark alleys;
      // keep volcanic peaks bright dry brown/olive with organic shading.
      const peakMix = smoothstep(-13.5, -20.0, z);
      const ridgeVar = Math.sin(x * 0.22 + z * 0.31) * 0.08 + Math.cos(x * 0.14 - z * 0.27) * 0.06;
      const urbanTone = 0.50;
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
      uMuralCenterNdc: { value: new THREE.Vector2(0.0, -0.06) },
      uMuralHalfExtents: { value: new THREE.Vector2(0.36, 0.36) },
      uPaintProgress: { value: 1.0 },
      uRealism: { value: 0.58 },
      uHaloEnabled: { value: 1.0 },
      uHaloColor: { value: new THREE.Color('#2596e8') },
      uNightGlow: { value: palette.nightGlow },
    };

    this.houseGeo = new THREE.BoxGeometry(1, 1, 1);
    this.houseMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.02,
    });

    const uniformsRef = this.houseUniforms;
    this.houseMat.customProgramCacheKey = () => 'mural-hillside-houses-v3';
    this.houseMat.onBeforeCompile = (shader) => {
      shader.uniforms.uMuralTex = uniformsRef.uMuralTex;
      shader.uniforms.uSweetViewProj = uniformsRef.uSweetViewProj;
      shader.uniforms.uMuralCenterNdc = uniformsRef.uMuralCenterNdc;
      shader.uniforms.uMuralHalfExtents = uniformsRef.uMuralHalfExtents;
      shader.uniforms.uPaintProgress = uniformsRef.uPaintProgress;
      shader.uniforms.uRealism = uniformsRef.uRealism;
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
          vec4 houseCenterWp = vec4(0.0, 0.25, 0.0, 1.0);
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
          // Per-pixel anamorphic projection from exact sweet-spot camera
          vec4 scClip = uSweetViewProj * vec4(vMuralWorldPos, 1.0);
          vec2 scNdc = scClip.xy / max(0.0001, scClip.w);
          vec2 safeHalf = max(vec2(0.001), uMuralHalfExtents);
          vec2 muralUv = (scNdc - uMuralCenterNdc) / (safeHalf * 2.0) + 0.5;
          float inBounds =
            step(0.0, muralUv.x) * step(muralUv.x, 1.0) *
            step(0.0, muralUv.y) * step(muralUv.y, 1.0) *
            step(0.0, scClip.w);
          vec4 projTex = texture2D(uMuralTex, clamp(muralUv, 0.0, 1.0));

          float paintAmt = smoothstep(vPaintOrder - 0.04, vPaintOrder + 0.025, uPaintProgress);
          float subjectMask = clamp(projTex.a, 0.0, 1.0) * inBounds * paintAmt;

          // Dynamic diagonal backing halo hugging the ACTUAL mural extents (Ecatepec / Dr. Simi style!)
          // Evaluated per house center so entire neighbor houses flip blue cleanly instead of half-stripes.
          vec2 hRel = (vHouseCenterNdc.xy - uMuralCenterNdc) / (safeHalf * vec2(1.42, 1.18));
          // Slight diagonal street sweep toward upper-right like reference photo
          float diagBias = hRel.x * 0.25 - hRel.y * 0.22;
          float hDist = length(hRel) - diagBias * 0.28 + (vHouseSeed - 0.5) * 0.34;
          float inHaloHouse = step(hDist, 1.04) * step(0.0, vHouseCenterNdc.z);
          float haloAmt = uHaloEnabled * inHaloHouse * paintAmt * (1.0 - subjectMask * 0.96);

          vec3 colOut = mix(vBaseCol, uHaloColor, haloAmt * 0.92);
          // Slight daylight pigment lift on painted mural walls so whites/colors shine cleanly
          vec3 liftedPaint = projTex.rgb * 1.12;
          colOut = mix(colOut, liftedPaint, subjectMask);

          // Procedural concrete stucco, parapet roof edges, crisp dark windows anchored from roofline down
          float isRoof = step(0.65, abs(vLocalNorm.y));
          float grain = (muralHash(floor(vMuralWorldPos.xz * 8.0 + vMuralWorldPos.y * 5.0)) - 0.5) * 0.065;
          float detailMod = 1.0 + grain;
          float windowCut = 1.0;
          float nightLit = 0.0;

          if (isRoof > 0.5) {
            float edge = max(abs(vLocalPos.x), abs(vLocalPos.z));
            float parapet = smoothstep(0.39, 0.48, edge);
            float innerShadow = smoothstep(0.31, 0.40, edge) * (1.0 - parapet);
            detailMod *= (0.97 - innerShadow * 0.14 + parapet * 0.05);
          } else {
            float faceCoord = abs(vLocalNorm.x) > 0.5 ? vLocalPos.z * vHouseScale.z : vLocalPos.x * vHouseScale.x;
            // Measure downward from top roofline so every story has crisp evenly spaced windows (no buried-foundation squish!)
            float depthFromRoof = (0.5 - vLocalPos.y) * vHouseScale.y;
            float floorBand = floor(depthFromRoof / 0.34);
            float gx = fract(faceCoord * 2.35 + vHouseSeed * 3.1 + floorBand * 0.15);
            float gy = fract(depthFromRoof / 0.34);
            float cellId = floor(faceCoord * 2.35 + vHouseSeed * 3.1) + floorBand * 19.0;
            float winExists = step(0.30, muralHash(vec2(cellId, vHouseSeed * 43.0)));
            float winRect =
              step(0.24, gx) * step(gx, 0.76) *
              step(0.30, gy) * step(gy, 0.76) *
              step(0.11, depthFromRoof) * winExists;
            // Crisp architectural window slits cutting cleanly through painted walls
            windowCut = 1.0 - winRect * 0.72;
            float floorShade = 0.92 + 0.08 * smoothstep(1.2, 0.0, depthFromRoof);
            detailMod *= floorShade;
            if (uNightGlow > 0.01 && winRect > 0.5) {
              nightLit = step(0.56, muralHash(vec2(cellId * 3.7, vHouseSeed * 97.0))) * uNightGlow;
              nightLit *= mix(1.0, 0.25, subjectMask);
            }
          }

          float realism = clamp(uRealism, 0.0, 1.0);
          // Unpainted colonia always displays sharp windows & concrete; painted mural blends them by slider
          float finalWin = mix(windowCut, mix(1.0, windowCut, 0.16 + 0.74 * realism), subjectMask);
          float finalMod = mix(detailMod, mix(1.0, detailMod, 0.18 + 0.68 * realism), subjectMask);
          float depthTint = mix(1.0, isRoof > 0.5 ? 1.02 : 0.94, 0.25 + 0.50 * realism);
          diffuseColor.rgb = colOut * finalMod * finalWin * depthTint;`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          totalEmissiveRadiance += vec3(1.0, 0.72, 0.34) * nightLit * 1.65;`,
        );
    };

    this.houseMesh = new THREE.InstancedMesh(this.houseGeo, this.houseMat, MAX_HOUSES);
    this.houseMesh.castShadow = true;
    this.houseMesh.receiveShadow = true;
    this.houseMesh.frustumCulled = false;

    this.houseGeo.setAttribute('aBaseCol', new THREE.InstancedBufferAttribute(new Float32Array(MAX_HOUSES * 3), 3));
    this.houseGeo.setAttribute('aPaintOrder', new THREE.InstancedBufferAttribute(new Float32Array(MAX_HOUSES), 1));
    this.houseGeo.setAttribute('aHouseSeed', new THREE.InstancedBufferAttribute(new Float32Array(MAX_HOUSES), 1));
    this.scene.add(this.houseMesh);

    // Miniature Rotoplas-style rooftop water tanks ("tinacos")
    const tinacoGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.12, 6);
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

    // Low organic valley trees clustered in street gaps & courtyards (never giant mountain boulders!)
    const treeGeo = new THREE.IcosahedronGeometry(0.32, 0);
    this.treeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0.0,
    });
    this.treeMesh = new THREE.InstancedMesh(treeGeo, this.treeMat, MAX_TREES);
    this.treeMesh.castShadow = true;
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

    // Compact, authentic Mexican hillside rooftops packed closely across a wide basin
    const step = density === 'ultra' ? 0.84 : density === 'dense' ? 0.98 : 1.18;
    const streetAngle = 0.21;
    const cosA = Math.cos(streetAngle);
    const sinA = Math.sin(streetAngle);

    const dummy = new THREE.Object3D();
    const colorTmp = new THREE.Color();

    const baseColAttr = this.houseGeo.attributes.aBaseCol as THREE.InstancedBufferAttribute;
    const paintOrderAttr = this.houseGeo.attributes.aPaintOrder as THREE.InstancedBufferAttribute;
    const seedAttr = this.houseGeo.attributes.aHouseSeed as THREE.InstancedBufferAttribute;

    let hIdx = 0;
    let tnIdx = 0;
    let trIdx = 0;

    // Build cumulative row/column coordinates covering past bottom edge of 9:16 & oblique orbit
    const vCoords: number[] = [];
    for (let v = -27, r = 0; v <= 48; r++) {
      vCoords.push(v);
      v += step + (r % 6 === 5 ? step * 0.30 : 0);
    }
    const uCoords: number[] = [];
    for (let u = -44, c = 0; u <= 44; c++) {
      uCoords.push(u);
      u += step + (c % 5 === 4 ? step * 0.34 : 0);
    }

    for (let r = 0; r < vCoords.length && hIdx < MAX_HOUSES; r++) {
      const v = vCoords[r];
      for (let c = 0; c < uCoords.length && hIdx < MAX_HOUSES; c++) {
        const u = uCoords[c];

        const wx = u * cosA - v * sinA + (rng() - 0.5) * step * 0.14;
        const wz = u * sinA + v * cosA + (rng() - 0.5) * step * 0.14;

        // Organic upper treeline hugging the base of the volcanic domes smoothly (zero bare gap!)
        const edgeCurve = Math.sin(wx * 0.11 + 0.6) * 1.4 + Math.cos(wx * 0.24 - 0.5) * 0.7;
        const maxBackZ = -18.5 + edgeCurve;
        if (wz < maxBackZ || wz > 43.0 || Math.abs(wx) > 43.0) continue;

        const gy = getHillHeight(wx, wz);

        // Occasional courtyard / green pocket (kept ultra rare in central mural face)
        const distCenter = Math.hypot(wx * 0.78, (wz + 3.0) * 0.92);
        const isValleyFore = wz > 8.5;
        const vacantProb = distCenter < 12 ? 0.012 : isValleyFore ? 0.10 : 0.055;
        if (rng() < vacantProb) {
          if (trIdx < MAX_TREES && rng() < 0.85) {
            const tufts = isValleyFore ? 2 : 1;
            for (let t = 0; t < tufts && trIdx < MAX_TREES; t++) {
              const s = isValleyFore ? 0.68 + rng() * 0.78 : 0.42 + rng() * 0.45;
              dummy.position.set(
                wx + (rng() - 0.5) * step * 0.55,
                gy + s * 0.20,
                wz + (rng() - 0.5) * step * 0.55,
              );
              dummy.rotation.set(rng() * 0.2, rng() * Math.PI * 2, rng() * 0.2);
              dummy.scale.set(s * (1.0 + rng() * 0.45), s * (0.62 + rng() * 0.4), s * (1.0 + rng() * 0.45));
              dummy.updateMatrix();
              this.treeMesh.setMatrixAt(trIdx, dummy.matrix);
              colorTmp.set(palette.treeSwatches[Math.floor(rng() * palette.treeSwatches.length)]);
              this.treeMesh.setColorAt(trIdx, colorTmp);
              trIdx++;
            }
          }
          continue;
        }

        // Authentic flat-roofed rectangular concrete houses (wider than tall, slight story variation)
        const w = step * (0.78 + rng() * 0.22);
        const d = step * (0.76 + rng() * 0.24);
        const tallPick = rng();
        const visibleH =
          (tallPick < 0.12 ? 1.05 : tallPick < 0.56 ? 0.68 : 0.44) * (0.85 + rng() * 0.30);
        // Deep foundations so sloped hillside houses NEVER float or show bottoms!
        const sinkDepth = 2.8;

        dummy.position.set(wx, gy - sinkDepth + (visibleH + sinkDepth) * 0.5, wz);
        dummy.rotation.set(0, streetAngle + (rng() - 0.5) * 0.08, 0);
        dummy.scale.set(w, visibleH + sinkDepth, d);
        dummy.updateMatrix();
        this.houseMesh.setMatrixAt(hIdx, dummy.matrix);

        colorTmp.set(palette.houseSwatches[Math.floor(rng() * palette.houseSwatches.length)]);
        baseColAttr.setXYZ(hIdx, colorTmp.r, colorTmp.g, colorTmp.b);

        // Radial + top-down organic paint sweep wave
        const ndx = wx / 17.5;
        const ndz = (wz + 3.0) / 14.5;
        const wave = Math.min(
          0.95,
          Math.max(0.02, Math.hypot(ndx, ndz) * 0.60 + ((wz + 17) / 42) * 0.26 + rng() * 0.14),
        );
        paintOrderAttr.setX(hIdx, wave);
        seedAttr.setX(hIdx, rng());

        // Miniature rooftop tinacos on ~38% of houses
        if (tnIdx < MAX_TINACOS && rng() < 0.38) {
          const txOff = (rng() - 0.5) * w * 0.46;
          const tzOff = (rng() - 0.5) * d * 0.46;
          const rx = txOff * Math.cos(streetAngle) - tzOff * Math.sin(streetAngle);
          const rz = txOff * Math.sin(streetAngle) + tzOff * Math.cos(streetAngle);
          dummy.position.set(wx + rx, gy + visibleH + 0.055, wz + rz);
          dummy.rotation.set(0, rng() * Math.PI * 2, 0);
          const ts = 0.72 + rng() * 0.35;
          dummy.scale.set(ts, ts, ts);
          dummy.updateMatrix();
          this.tinacoMesh.setMatrixAt(tnIdx, dummy.matrix);
          colorTmp.set(rng() > 0.25 ? '#1b1f27' : '#d1d5db');
          this.tinacoMesh.setColorAt(tnIdx, colorTmp);
          tnIdx++;
        }

        hIdx++;
      }
    }

    // Subtle low olive shrub clusters tucked strictly along the foothill transition (not chunky dots on peaks)
    while (trIdx < MAX_TREES) {
      const tx = (rng() - 0.5) * 78;
      const edgeZ = -18.5 + Math.sin(tx * 0.11 + 0.6) * 1.4;
      const tz = edgeZ - 0.4 - rng() * 3.8;
      const gy = getHillHeight(tx, tz);
      const s = 0.28 + rng() * 0.42;
      dummy.position.set(tx, gy + s * 0.14, tz);
      dummy.rotation.set(rng() * 0.2, rng() * Math.PI * 2, rng() * 0.2);
      dummy.scale.set(s * (1.1 + rng() * 0.5), s * (0.45 + rng() * 0.3), s * (1.1 + rng() * 0.5));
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

    this.tinacoMesh.count = tnIdx;
    this.tinacoMesh.instanceMatrix.needsUpdate = true;
    if (this.tinacoMesh.instanceColor) this.tinacoMesh.instanceColor.needsUpdate = true;

    this.treeMesh.count = trIdx;
    this.treeMesh.instanceMatrix.needsUpdate = true;
    if (this.treeMesh.instanceColor) this.treeMesh.instanceColor.needsUpdate = true;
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

    // Calibrate projected mural footprint in sweet-spot canonical NDC so 100% of the subject
    // (including crown/forehead!) sits heroically across the hillside houses with zero ridge clip.
    const imgAspect = muralWorldW / Math.max(0.01, muralWorldH);
    const scale = Math.max(0.55, Math.min(1.4, config.muralScale));
    const maxSpanW = 0.88 * scale;
    const maxSpanH = 0.62 * scale;
    let halfW = maxSpanH * imgAspect * 0.5;
    let halfH = maxSpanH * 0.5;
    if (halfW * 2 > maxSpanW) {
      halfW = maxSpanW * 0.5;
      halfH = halfW / imgAspect;
    }
    this.houseUniforms.uMuralHalfExtents.value.set(halfW, halfH);
    // Center below the mountain treeline so full figure stays intact across all houses
    this.houseUniforms.uMuralCenterNdc.value.set(0.0, -0.09);
    this.houseUniforms.uPaintProgress.value = pose.paintProgress;
    this.houseUniforms.uRealism.value = config.facadeRealism;
    this.houseUniforms.uHaloEnabled.value = config.haloEnabled ? 1.0 : 0.0;
    this.houseUniforms.uHaloColor.value.set(config.haloColor || '#2596e8');

    // Orbit around LOOK_TARGET relative to sweet-spot spherical sightline
    const baseVec = new THREE.Vector3().subVectors(SWEET_CAM_POS, LOOK_TARGET);
    const baseRadius = baseVec.length();
    const baseAzimuth = Math.atan2(baseVec.x, baseVec.z);
    const baseElevation = Math.asin(Math.max(-0.98, Math.min(0.98, baseVec.y / baseRadius)));

    // Keep full mural + volcanic sky + dense valley visible across 9:16, 1:1, and 16:9
    const aspectDistFactor =
      this.currentAspect === '9:16' ? 1.18 : this.currentAspect === '16:9' ? 0.94 : 1.0;
    const baseFov =
      this.currentAspect === '9:16' ? 40 : this.currentAspect === '16:9' ? 32 : SWEET_CAM_FOV;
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
