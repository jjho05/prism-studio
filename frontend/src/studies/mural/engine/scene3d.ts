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

const MAX_HOUSES = 3200;
const MAX_TINACOS = 1600;
const MAX_TREES = 700;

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
  streetColor: string;
  nightGlow: number;
  exposure: number;
  houseSwatches: string[];
  treeSwatches: string[];
}

const ENV_PALETTES: Record<MuralEnvironment, EnvPalette> = {
  cdmx_hill: {
    skyZenith: '#3a74ae',
    skyMid: '#76a7d3',
    skyHorizon: '#d3e3f0',
    sunColor: '#fff6e5',
    sunIntensity: 2.35,
    sunDir: [28, 34, 24],
    hemiSky: '#a8d0f5',
    hemiGround: '#756652',
    hemiIntensity: 1.05,
    fogColor: '#cddde9',
    fogNear: 52,
    fogFar: 122,
    hillBase: '#5d4d3e',
    hillDry: '#7b6852',
    hillScrub: '#3d4530',
    streetColor: '#4e4d49',
    nightGlow: 0.0,
    exposure: 1.05,
    houseSwatches: [
      '#ebece9',
      '#d5d8da',
      '#ebe5d8',
      '#c2ced6',
      '#d49d85',
      '#c1d4cb',
      '#e5d7ae',
      '#aab0b5',
      '#f2f3f0',
      '#c9b8a8',
    ],
    treeSwatches: ['#2f3d28', '#3c4a2e', '#465232', '#263322'],
  },
  golden_sunset: {
    skyZenith: '#2c3d6b',
    skyMid: '#a16b78',
    skyHorizon: '#f5b77c',
    sunColor: '#ffbe7d',
    sunIntensity: 2.5,
    sunDir: [-38, 17, 18],
    hemiSky: '#e89d84',
    hemiGround: '#4e3b31',
    hemiIntensity: 0.92,
    fogColor: '#e2ab82',
    fogNear: 48,
    fogFar: 118,
    hillBase: '#503d34',
    hillDry: '#7a5943',
    hillScrub: '#3a3b28',
    streetColor: '#453b38',
    nightGlow: 0.12,
    exposure: 1.04,
    houseSwatches: [
      '#f0e2d2',
      '#d8c3b4',
      '#ebd5be',
      '#c2b8be',
      '#d98b6c',
      '#b7bdae',
      '#e8c996',
      '#a89b96',
    ],
    treeSwatches: ['#2d3623', '#3b4228', '#222b1e', '#454829'],
  },
  night_city: {
    skyZenith: '#081022',
    skyMid: '#13223e',
    skyHorizon: '#2a3c58',
    sunColor: '#9dbce8',
    sunIntensity: 0.95,
    sunDir: [22, 32, 24],
    hemiSky: '#3b5685',
    hemiGround: '#242029',
    hemiIntensity: 0.72,
    fogColor: '#1f2e47',
    fogNear: 45,
    fogFar: 110,
    hillBase: '#212229',
    hillDry: '#312f38',
    hillScrub: '#18211c',
    streetColor: '#1b1d24',
    nightGlow: 1.0,
    exposure: 1.08,
    houseSwatches: [
      '#8d96a6',
      '#747d8e',
      '#9c968d',
      '#687b92',
      '#8c675d',
      '#647873',
      '#948b72',
      '#5f6672',
    ],
    treeSwatches: ['#121d17', '#18261d', '#0f1913', '#1c2b20'],
  },
  coastal_hill: {
    skyZenith: '#1672b8',
    skyMid: '#48a4de',
    skyHorizon: '#c5e8f8',
    sunColor: '#fffbe8',
    sunIntensity: 2.4,
    sunDir: [24, 38, 28],
    hemiSky: '#98dbff',
    hemiGround: '#596e4d',
    hemiIntensity: 1.12,
    fogColor: '#c0e1f0',
    fogNear: 54,
    fogFar: 128,
    hillBase: '#3f5b37',
    hillDry: '#617a47',
    hillScrub: '#2e4a2b',
    streetColor: '#56595b',
    nightGlow: 0.0,
    exposure: 1.04,
    houseSwatches: [
      '#f4f1ea',
      '#d8ebf4',
      '#f2d398',
      '#eb9b78',
      '#b7e0cc',
      '#dce2e8',
      '#f0c2c2',
      '#c3d1e6',
    ],
    treeSwatches: ['#254b27', '#325f2d', '#3f6d34', '#1f3e22'],
  },
};

const LOOK_TARGET = new THREE.Vector3(0, 6.4, -3.5);
const SWEET_CAM_POS = new THREE.Vector3(0, 15.6, 29.8);
const SWEET_CAM_FOV = 38;

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function getHillHeight(x: number, z: number): number {
  // Base rising hillside across inhabited colonia (z: +20 down to -12)
  const slopeT = Math.max(0, Math.min(1, (20 - z) / 32.0));
  let y = Math.pow(slopeT, 1.1) * 11.4;

  // Gentle organic valley & ridge undulations
  y += Math.sin(x * 0.075 + 0.35) * 0.58 + Math.cos(z * 0.13 - x * 0.045) * 0.38;
  y += Math.sin(x * 0.21 + z * 0.17) * 0.14;

  // Dramatic volcanic background hills ("Sierra de Guadalupe" silhouette) behind z < -11
  if (z < -9) {
    const mainDx = (x + 2.2) / 15.5;
    const mainDz = (z + 22.8) / 11.2;
    const mainPeak = Math.exp(-(mainDx * mainDx + mainDz * mainDz)) * 12.6;

    const leftDx = (x + 27.5) / 14.5;
    const leftDz = (z + 24.5) / 12.0;
    const leftPeak = Math.exp(-(leftDx * leftDx + leftDz * leftDz)) * 10.6;

    const rightDx = (x - 19.5) / 18.5;
    const rightDz = (z + 22.5) / 11.5;
    const rightRidge = Math.exp(-(rightDx * rightDx + rightDz * rightDz)) * 6.8;

    const backCrag =
      (Math.sin(x * 0.32 + z * 0.28) * 0.45 + Math.cos(x * 0.19 - z * 0.41) * 0.35) *
      Math.max(0, Math.min(1, (-10 - z) / 10));

    y += mainPeak + leftPeak + rightRidge + backCrag;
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
        vec3 sky = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
        sky = mix(sky, uZenith, smoothstep(0.22, 0.85, h));
        float sunAmt = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
        sky += uSunCol * (pow(sunAmt, 36.0) * 0.28 + pow(sunAmt, 240.0) * 0.85);
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const geo = new THREE.SphereGeometry(148, 28, 18);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

function createTerrainTexture(palette: EnvPalette): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(90210);

  ctx.fillStyle = palette.hillBase;
  ctx.fillRect(0, 0, 512, 512);

  // Dusty gravel / dry hillside patches
  for (let i = 0; i < 650; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 6 + rng() * 24;
    ctx.fillStyle = rng() > 0.45 ? palette.hillDry : palette.hillScrub;
    ctx.globalAlpha = 0.08 + rng() * 0.14;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.55 + rng() * 0.5), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine rocky & dry shrub speckles
  ctx.globalAlpha = 1;
  for (let i = 0; i < 4200; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const sz = 1 + rng() * 2.8;
    ctx.fillStyle =
      rng() > 0.58 ? 'rgba(220, 200, 175, 0.12)' : rng() > 0.28 ? palette.hillScrub : 'rgba(28, 24, 20, 0.18)';
    ctx.fillRect(x, y, sz, sz);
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

    this.camera = new THREE.PerspectiveCamera(44, width / Math.max(1, height), 0.2, 220);
    this.sweetCamera = new THREE.PerspectiveCamera(SWEET_CAM_FOV, 1.0, 0.5, 220);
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
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 110;
    this.sunLight.shadow.camera.left = -36;
    this.sunLight.shadow.camera.right = 36;
    this.sunLight.shadow.camera.top = 34;
    this.sunLight.shadow.camera.bottom = -28;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    // Terrain mesh (colonia slope + volcanic background hills)
    const terrainGeo = new THREE.PlaneGeometry(86, 62, 108, 78);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
    const vertCols = new Float32Array(pos.count * 3);
    const colTmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i) - 5.0; // span z: -36 .. +26
      const y = getHillHeight(x, z);
      pos.setZ(i, z);
      pos.setY(i, y);

      // Darken street-level valley floor subtly while keeping upper volcanic peaks dusty olive-brown
      const isPeak = z < -11.5;
      const tone = isPeak ? 0.92 + Math.sin(x * 0.25 + z * 0.35) * 0.08 : 0.72;
      colTmp.setRGB(tone, tone * 0.98, tone * 0.94);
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
      roughness: 0.96,
      metalness: 0.0,
    });
    this.terrainMesh = new THREE.Mesh(terrainGeo, this.terrainMat);
    this.terrainMesh.receiveShadow = true;
    this.scene.add(this.terrainMesh);

    // Placeholder mural texture until image is bound
    this.muralTex = createPlaceholderTexture();

    this.houseUniforms = {
      uMuralTex: { value: this.muralTex },
      uSweetViewProj: { value: this.sweetViewProj },
      uMuralCenterNdc: { value: new THREE.Vector2(0.0, 0.04) },
      uMuralHalfExtents: { value: new THREE.Vector2(0.36, 0.36) },
      uPaintProgress: { value: 1.0 },
      uRealism: { value: 0.72 },
      uHaloEnabled: { value: 1.0 },
      uHaloColor: { value: new THREE.Color('#2596e8') },
      uNightGlow: { value: palette.nightGlow },
    };

    this.houseGeo = new THREE.BoxGeometry(1, 1, 1);
    this.houseMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.02,
    });

    const uniformsRef = this.houseUniforms;
    this.houseMat.customProgramCacheKey = () => 'mural-hillside-houses-v1';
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
          attribute float aHaloMask;
          attribute float aHouseSeed;
          varying vec3 vMuralWorldPos;
          varying vec3 vLocalPos;
          varying vec3 vLocalNorm;
          varying vec3 vBaseCol;
          varying vec3 vHouseScale;
          varying float vPaintOrder;
          varying float vHaloMask;
          varying float vHouseSeed;`,
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vec4 muralWp = vec4(transformed, 1.0);
          vec3 hScale = vec3(1.0);
          #ifdef USE_INSTANCING
            muralWp = instanceMatrix * muralWp;
            hScale = vec3(
              length(instanceMatrix[0].xyz),
              length(instanceMatrix[1].xyz),
              length(instanceMatrix[2].xyz)
            );
          #endif
          muralWp = modelMatrix * muralWp;
          vMuralWorldPos = muralWp.xyz;
          vLocalPos = position;
          vLocalNorm = normal;
          vBaseCol = aBaseCol;
          vHouseScale = hScale;
          vPaintOrder = aPaintOrder;
          vHaloMask = aHaloMask;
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
          varying vec3 vLocalPos;
          varying vec3 vLocalNorm;
          varying vec3 vBaseCol;
          varying vec3 vHouseScale;
          varying float vPaintOrder;
          varying float vHaloMask;
          varying float vHouseSeed;

          float muralHash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
          }`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // Anamorphic projection from exact sweet-spot camera
          vec4 scClip = uSweetViewProj * vec4(vMuralWorldPos, 1.0);
          vec2 scNdc = scClip.xy / max(0.0001, scClip.w);
          vec2 muralUv = (scNdc - uMuralCenterNdc) / max(vec2(0.0001), uMuralHalfExtents * 2.0) + 0.5;
          float inBounds =
            step(0.0, muralUv.x) * step(muralUv.x, 1.0) *
            step(0.0, muralUv.y) * step(muralUv.y, 1.0) *
            step(0.0, scClip.w);
          vec4 projTex = texture2D(uMuralTex, clamp(muralUv, 0.0, 1.0));

          float paintAmt = smoothstep(vPaintOrder - 0.04, vPaintOrder + 0.025, uPaintProgress);
          float subjectMask = clamp(projTex.a, 0.0, 1.0) * inBounds * paintAmt;

          // Authentic Mexican colonia backing halo behind the painted subject
          float haloAmt = uHaloEnabled * vHaloMask * paintAmt * (1.0 - subjectMask * 0.92);
          vec3 colOut = mix(vBaseCol, uHaloColor, haloAmt * 0.88);
          colOut = mix(colOut, projTex.rgb, subjectMask);

          // Procedural concrete stucco, parapet lip, recessed dark windows & night lights
          float isRoof = step(0.65, abs(vLocalNorm.y));
          float grain = (muralHash(floor(vMuralWorldPos.xz * 7.5 + vMuralWorldPos.y * 5.0)) - 0.5) * 0.14;
          float detailMod = 1.0 + grain;
          float windowCut = 1.0;
          float nightLit = 0.0;

          if (isRoof > 0.5) {
            float edge = max(abs(vLocalPos.x), abs(vLocalPos.z));
            float parapet = smoothstep(0.38, 0.48, edge);
            // Slightly weathered concrete roofs, crisp dark lip shadow inside parapet
            float innerShadow = smoothstep(0.32, 0.41, edge) * (1.0 - parapet);
            detailMod *= (0.93 - innerShadow * 0.18 + parapet * 0.06);
          } else {
            // Vertical concrete walls with floor bands and dark recessed windows/doors
            float faceCoord = abs(vLocalNorm.x) > 0.5 ? vLocalPos.z * vHouseScale.z : vLocalPos.x * vHouseScale.x;
            float wy = (vLocalPos.y + 0.5) * vHouseScale.y;
            float gx = fract(faceCoord * 1.45 + vHouseSeed * 2.1);
            float gy = fract(wy * 1.25);
            float cellId = floor(faceCoord * 1.45 + vHouseSeed * 2.1) + floor(wy * 1.25) * 13.0;
            float winExists = step(0.32, muralHash(vec2(cellId, vHouseSeed * 37.0)));
            float winRect =
              step(0.26, gx) * step(gx, 0.74) *
              step(0.32, gy) * step(gy, 0.76) *
              step(0.45, wy) * winExists;
            windowCut = 1.0 - winRect * 0.80;
            // Subtle shadow at base plinth and floor line
            float floorShade = 0.84 + 0.16 * smoothstep(0.0, 0.35, vLocalPos.y + 0.5);
            detailMod *= floorShade;
            if (uNightGlow > 0.01 && winRect > 0.5) {
              nightLit = step(0.62, muralHash(vec2(cellId * 3.1, vHouseSeed * 91.0))) * uNightGlow;
            }
          }

          float realism = clamp(uRealism, 0.0, 1.0);
          float unpaintedWeight = 1.0 - subjectMask;
          // Unpainted houses always keep crisp windows; painted mural blends windows/concrete by realism slider
          float finalWin = mix(windowCut, mix(1.0, windowCut, 0.18 + 0.82 * realism), subjectMask);
          float finalMod = mix(detailMod, mix(1.0, detailMod, 0.20 + 0.80 * realism), subjectMask);
          // Tiny extra darkening along lower house walls for depth even on bright painted figures
          float depthTint = mix(1.0, isRoof > 0.5 ? 1.0 : 0.90, 0.3 + 0.7 * realism * (1.0 - unpaintedWeight * 0.0));
          diffuseColor.rgb = colOut * finalMod * finalWin * depthTint;
          diffuseColor.rgb += vec3(1.0, 0.78, 0.42) * nightLit * 1.35;`,
        );
    };

    this.houseMesh = new THREE.InstancedMesh(this.houseGeo, this.houseMat, MAX_HOUSES);
    this.houseMesh.castShadow = true;
    this.houseMesh.receiveShadow = true;
    this.houseMesh.frustumCulled = false;

    // Pre-allocate custom per-instance attributes
    this.houseGeo.setAttribute('aBaseCol', new THREE.InstancedBufferAttribute(new Float32Array(MAX_HOUSES * 3), 3));
    this.houseGeo.setAttribute('aPaintOrder', new THREE.InstancedBufferAttribute(new Float32Array(MAX_HOUSES), 1));
    this.houseGeo.setAttribute('aHaloMask', new THREE.InstancedBufferAttribute(new Float32Array(MAX_HOUSES), 1));
    this.houseGeo.setAttribute('aHouseSeed', new THREE.InstancedBufferAttribute(new Float32Array(MAX_HOUSES), 1));
    this.scene.add(this.houseMesh);

    // Rooftop Rotoplas-style water tanks ("tinacos")
    const tinacoGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.17, 7);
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

    // Hillside olive/pine trees
    const treeGeo = new THREE.DodecahedronGeometry(0.45, 0);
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

  public setMuralSource(alphaMaskCanvas: HTMLCanvasElement, muralWorldW: number, muralWorldH: number): void {
    if (this.disposed) return;
    if (this.muralTex) this.muralTex.dispose();
    const tex = new THREE.CanvasTexture(alphaMaskCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this.muralTex = tex;
    this.houseUniforms.uMuralTex.value = tex;

    // Fit mural aspect cleanly inside the sweet-spot canonical NDC frame
    const aspect = muralWorldW / Math.max(0.01, muralWorldH);
    const maxSpan = 0.72;
    let halfW = maxSpan * 0.5;
    let halfH = maxSpan * 0.5;
    if (aspect >= 1) {
      halfH = halfW / aspect;
    } else {
      halfW = halfH * aspect;
    }
    this.houseUniforms.uMuralHalfExtents.value.set(halfW, halfH);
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

    const step = density === 'ultra' ? 0.96 : density === 'dense' ? 1.16 : 1.46;
    const streetAngle = 0.2;
    const cosA = Math.cos(streetAngle);
    const sinA = Math.sin(streetAngle);

    const dummy = new THREE.Object3D();
    const colorTmp = new THREE.Color();

    const baseColAttr = this.houseGeo.attributes.aBaseCol as THREE.InstancedBufferAttribute;
    const paintOrderAttr = this.houseGeo.attributes.aPaintOrder as THREE.InstancedBufferAttribute;
    const haloMaskAttr = this.houseGeo.attributes.aHaloMask as THREE.InstancedBufferAttribute;
    const seedAttr = this.houseGeo.attributes.aHouseSeed as THREE.InstancedBufferAttribute;

    let hIdx = 0;
    let tnIdx = 0;
    let trIdx = 0;

    const uMin = -28;
    const uMax = 28;
    const vMin = -18;
    const vMax = 24;

    const rows = Math.floor((vMax - vMin) / step);
    const cols = Math.floor((uMax - uMin) / step);

    for (let r = 0; r < rows && hIdx < MAX_HOUSES; r++) {
      // Narrow sloped cross streets every ~5 rows
      const rowStreetGap = r % 5 === 0 ? 0.42 : 0;
      const v = vMin + r * step + rowStreetGap;
      for (let c = 0; c < cols && hIdx < MAX_HOUSES; c++) {
        // Sloped diagonal barrio avenues every ~5 columns
        const colStreetGap = c % 5 === 0 ? 0.48 : 0;
        const u = uMin + c * step + colStreetGap;

        const wx = u * cosA - v * sinA + (rng() - 0.5) * 0.22;
        const wz = u * sinA + v * cosA + (rng() - 0.5) * 0.22;

        // Keep neighborhood inside hillside footprint below volcanic ridge peaks
        const maxBackZ = -10.8 + Math.sin(wx * 0.14) * 1.4 - (Math.abs(wx) > 15 ? 1.8 : 0);
        if (wz < maxBackZ || wz > 20.5 || Math.abs(wx) > 29.5) continue;

        const gy = getHillHeight(wx, wz);

        // Occasional courtyard / empty lot (rarer right in the central mural face)
        const distCenter = Math.hypot(wx * 0.85, (wz + 1.5) * 1.05);
        const vacantProb = distCenter < 10 ? 0.03 : 0.11;
        if (rng() < vacantProb) {
          if (trIdx < MAX_TREES && rng() < 0.72) {
            const s = 0.7 + rng() * 0.75;
            dummy.position.set(wx, gy + s * 0.36, wz);
            dummy.rotation.set(rng() * 0.2, rng() * Math.PI * 2, rng() * 0.2);
            dummy.scale.set(s * (0.9 + rng() * 0.4), s * (0.85 + rng() * 0.45), s * (0.9 + rng() * 0.4));
            dummy.updateMatrix();
            this.treeMesh.setMatrixAt(trIdx, dummy.matrix);
            colorTmp.set(palette.treeSwatches[Math.floor(rng() * palette.treeSwatches.length)]);
            this.treeMesh.setColorAt(trIdx, colorTmp);
            trIdx++;
          }
          continue;
        }

        // Authentic flat-roofed concrete Mexican house proportions
        const w = step * (0.72 + rng() * 0.26);
        const d = step * (0.70 + rng() * 0.26);
        const stories = rng() < 0.16 ? 2.15 : rng() < 0.62 ? 1.38 : 0.92;
        const h = stories * (0.68 + rng() * 0.22);
        const sinkDepth = 0.95;

        dummy.position.set(wx, gy - sinkDepth + (h + sinkDepth) * 0.5, wz);
        dummy.rotation.set(0, streetAngle + (rng() - 0.5) * 0.09, 0);
        dummy.scale.set(w, h + sinkDepth, d);
        dummy.updateMatrix();
        this.houseMesh.setMatrixAt(hIdx, dummy.matrix);

        // Unpainted colonia palette
        colorTmp.set(palette.houseSwatches[Math.floor(rng() * palette.houseSwatches.length)]);
        baseColAttr.setXYZ(hIdx, colorTmp.r, colorTmp.g, colorTmp.b);

        // Organic radial + slight top-down paint wave
        const ndx = wx / 14.0;
        const ndz = (wz + 1.5) / 13.0;
        const wave = Math.min(0.95, Math.max(0.02, (Math.hypot(ndx, ndz) * 0.62 + (wz + 12) / 36 * 0.28 + rng() * 0.14)));
        paintOrderAttr.setX(hIdx, wave);

        // Backing accent halo cluster (like bright blue houses around Doom / Dr. Simi!)
        const haloEllipse = Math.hypot((wx - 0.2) / 11.4, (wz + 2.6) / 8.8);
        const haloNoise = Math.sin(wx * 0.36 + wz * 0.29) * 0.16 + (rng() - 0.5) * 0.22;
        const haloMask = haloEllipse + haloNoise < 0.92 ? 1.0 - Math.max(0, haloEllipse - 0.55) * 0.85 : 0.0;
        haloMaskAttr.setX(hIdx, Math.max(0, Math.min(1, haloMask)));

        seedAttr.setX(hIdx, rng());

        // Rooftop water tank ("tinaco") on ~42% of houses
        if (tnIdx < MAX_TINACOS && rng() < 0.42) {
          const txOff = (rng() - 0.5) * w * 0.46;
          const tzOff = (rng() - 0.5) * d * 0.46;
          const rx = txOff * Math.cos(streetAngle) - tzOff * Math.sin(streetAngle);
          const rz = txOff * Math.sin(streetAngle) + tzOff * Math.cos(streetAngle);
          dummy.position.set(wx + rx, gy + h + 0.085, wz + rz);
          dummy.rotation.set(0, rng() * Math.PI * 2, 0);
          const ts = 0.72 + rng() * 0.38;
          dummy.scale.set(ts, ts, ts);
          dummy.updateMatrix();
          this.tinacoMesh.setMatrixAt(tnIdx, dummy.matrix);
          colorTmp.set(rng() > 0.28 ? '#181c24' : '#c9d1d9');
          this.tinacoMesh.setColorAt(tnIdx, colorTmp);
          tnIdx++;
        }

        hIdx++;
      }
    }

    // Extra volcanic hill scrub bushes along the ridge line behind the colonia
    while (trIdx < MAX_TREES) {
      const tx = (rng() - 0.5) * 64;
      const tz = -11.2 - rng() * 14.5;
      const gy = getHillHeight(tx, tz);
      const s = 0.55 + rng() * 0.95;
      dummy.position.set(tx, gy + s * 0.24, tz);
      dummy.rotation.set(rng() * 0.3, rng() * Math.PI * 2, rng() * 0.3);
      dummy.scale.set(s * (1.0 + rng() * 0.5), s * (0.62 + rng() * 0.4), s * (1.0 + rng() * 0.5));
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
    haloMaskAttr.needsUpdate = true;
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

    // Update mural scale keeping original image aspect locked
    const imgAspect = muralWorldW / Math.max(0.01, muralWorldH);
    const span = 0.62 * Math.max(0.55, Math.min(1.4, config.muralScale));
    let halfW = span * 0.5;
    let halfH = span * 0.5;
    if (imgAspect >= 1) {
      halfH = halfW / imgAspect;
    } else {
      halfW = halfH * imgAspect;
    }
    this.houseUniforms.uMuralHalfExtents.value.set(halfW, halfH);
    this.houseUniforms.uMuralCenterNdc.value.set(0.0, 0.05);
    this.houseUniforms.uPaintProgress.value = pose.paintProgress;
    this.houseUniforms.uRealism.value = config.facadeRealism;
    this.houseUniforms.uHaloEnabled.value = config.haloEnabled ? 1.0 : 0.0;
    this.houseUniforms.uHaloColor.value.set(config.haloColor || '#2596e8');

    // Compute camera orbiting around LOOK_TARGET relative to sweet-spot spherical ray
    const baseVec = new THREE.Vector3().subVectors(SWEET_CAM_POS, LOOK_TARGET);
    const baseRadius = baseVec.length();
    const baseAzimuth = Math.atan2(baseVec.x, baseVec.z);
    const baseElevation = Math.asin(Math.max(-0.98, Math.min(0.98, baseVec.y / baseRadius)));

    const aspectDistFactor =
      this.currentAspect === '9:16' ? 1.12 : this.currentAspect === '16:9' ? 0.98 : 1.0;
    const baseFov =
      this.currentAspect === '9:16' ? 49 : this.currentAspect === '16:9' ? 37 : 41;
    const safeZoom = Math.max(0.8, Math.min(1.5, config.cameraZoom || 1.0));

    const radius = (baseRadius * aspectDistFactor * pose.distScale) / safeZoom;
    const azimuth = baseAzimuth + pose.yawOffsetRad;
    const elevation = Math.max(0.09, Math.min(1.18, baseElevation + pose.pitchOffsetRad));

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
