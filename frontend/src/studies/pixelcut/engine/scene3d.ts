import * as THREE from 'three';
import { drawScene3dTextOverlay } from '../../../shared/overlay3d';
import {
  applyPerspectiveCameraFraming,
  type CameraFramingPreset,
} from '../../../shared/StudioCameraControl';
import { disposeSceneAndRenderer } from '../../../shared/threeDispose';
import type {
  BlockMaterial,
  CanvasAspect,
  CutEvent,
  KnifePose,
  SceneEnvironment,
  StudioConfig,
  TimelinePhase,
} from '../types/pixelcut';
import { sampleGridByEdges, type SampledImage } from './pixelSampler';

const PIXELCUT_CAMERA_PRESETS: Record<CanvasAspect, CameraFramingPreset> = {
  '9:16': { fov: 44, lookY: -0.16, offsetY: 7.55, offsetZ: 6.55 },
  '1:1': { fov: 42, lookY: -0.12, offsetY: 7.45, offsetZ: 6.45 },
  '16:9': { fov: 42, lookY: -0.12, offsetY: 7.35, offsetZ: 6.35 },
};

const MAX_INSTANCES = 128 * 128; // 16384 max pixels (supports up to 128x128)
const SLAB_HEIGHT = 0.52;

function createWoodTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c8a986';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 180; i++) {
    const y = Math.random() * 512;
    const h = 1 + Math.random() * 4;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(130, 90, 55, 0.14)' : 'rgba(235, 210, 178, 0.12)';
    ctx.fillRect(0, y, 512, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGrassTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4c6e32';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const len = 4 + Math.random() * 10;
    const shade = Math.random();
    ctx.strokeStyle =
      shade > 0.66 ? '#61883f' : shade > 0.33 ? '#3b5825' : '#739a4b';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 4, y - len);
    ctx.stroke();
  }

  // Tiny white daisy-like flowers
  for (let i = 0; i < 75; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = 'rgba(248, 250, 240, 0.92)';
    ctx.beginPath();
    ctx.arc(x, y, 2.2 + Math.random() * 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(x, y, 1.0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 7);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createKnifeGroup(): THREE.Group {
  const group = new THREE.Group();

  // Blade: tapered metallic profile
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-1.85, 0);
  bladeShape.lineTo(1.85, 0.04);
  bladeShape.quadraticCurveTo(2.15, 0.14, 2.18, 0.44);
  bladeShape.lineTo(-1.85, 0.48);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  bladeGeo.translate(0, 0, -0.016);

  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xe6ebf0,
    metalness: 0.92,
    roughness: 0.16,
  });
  const bladeMesh = new THREE.Mesh(bladeGeo, bladeMat);
  bladeMesh.castShadow = true;
  bladeMesh.receiveShadow = true;
  group.add(bladeMesh);

  // Bolster
  const bolsterGeo = new THREE.BoxGeometry(0.16, 0.34, 0.09);
  const bolsterMat = new THREE.MeshStandardMaterial({
    color: 0xcfd6de,
    metalness: 0.88,
    roughness: 0.22,
  });
  const bolster = new THREE.Mesh(bolsterGeo, bolsterMat);
  bolster.position.set(-1.92, 0.32, 0);
  bolster.castShadow = true;
  group.add(bolster);

  // Walnut Handle
  const handleGeo = new THREE.BoxGeometry(1.1, 0.24, 0.13);
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0x4b2a19,
    metalness: 0.05,
    roughness: 0.55,
  });
  const handle = new THREE.Mesh(handleGeo, handleMat);
  handle.position.set(-2.52, 0.34, 0);
  handle.castShadow = true;
  group.add(handle);

  return group;
}

function createPottedPlant(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const potGeo = new THREE.CylinderGeometry(0.32 * scale, 0.22 * scale, 0.42 * scale, 16);
  const potMat = new THREE.MeshStandardMaterial({ color: 0xb45c3c, roughness: 0.8 });
  const pot = new THREE.Mesh(potGeo, potMat);
  pot.position.y = 0.21 * scale;
  pot.castShadow = true;
  pot.receiveShadow = true;
  g.add(pot);

  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b7a38, roughness: 0.65 });
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const leafGeo = new THREE.ConeGeometry(0.12 * scale, 0.48 * scale, 6);
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set(
      Math.cos(angle) * 0.12 * scale,
      0.52 * scale,
      Math.sin(angle) * 0.12 * scale,
    );
    leaf.rotation.z = Math.cos(angle) * 0.45;
    leaf.rotation.x = Math.sin(angle) * 0.45;
    leaf.castShadow = true;
    g.add(leaf);
  }
  return g;
}

function createBeveledPixelGeometry(): THREE.BufferGeometry {
  // Unit 1x1x1 beveled tile centered at (0,0,0): crisp 3D edges without subpixel chamfer aliasing
  const half = 0.485;
  const shape = new THREE.Shape();
  shape.moveTo(-half, -half);
  shape.lineTo(half, -half);
  shape.lineTo(half, half);
  shape.lineTo(-half, half);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.952,
    bevelEnabled: true,
    bevelThickness: 0.024,
    bevelSize: 0.015,
    bevelSegments: 1,
    curveSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

export class PixelCutScene3D {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private instancedPixels: THREE.InstancedMesh;
  private beveledGeo: THREE.BufferGeometry;
  private cavityAoUniform = { value: 0 };
  private outerThresholdUniform = { value: new THREE.Vector4(-99, 99, -99, 99) };
  private pixelMat: THREE.MeshPhysicalMaterial;
  private innerCoreMesh: THREE.Mesh;
  private innerCoreMat: THREE.MeshBasicMaterial;
  private revealPlane: THREE.Mesh;
  private revealMat: THREE.MeshBasicMaterial;
  private knife: THREE.Group;
  private slabGroup: THREE.Group;
  private tableMesh: THREE.Mesh;
  private tableLegs: THREE.Mesh[] = [];
  private groundMesh: THREE.Mesh;
  private plantsGroup: THREE.Group;
  private dummy = new THREE.Object3D();
  private colorObj = new THREE.Color();

  private woodTex: THREE.CanvasTexture;
  private grassTex: THREE.CanvasTexture;

  private cachedGridKey = '';
  private cachedColors: Float32Array | null = null;
  private lastCutKey = '';
  private instancedPixelsInitialized = false;
  private currentAspect: CanvasAspect = '9:16';
  private lastSlabWidth = 3.2;
  private lastSlabDepth = 3.2;
  private lastCameraZoom = 1.0;
  private lastEndGlide = 0;
  private currentEnvKey = '';
  private currentMaterial: BlockMaterial | null = null;
  private contextLost = false;
  private onRestoreRenderCallback?: () => void;
  private onContextLostBound = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };
  private onContextRestoredBound = () => {
    this.contextLost = false;
    this.woodTex.needsUpdate = true;
    this.grassTex.needsUpdate = true;
    if (this.revealMat.map) {
      this.revealMat.map.needsUpdate = true;
    }
    this.cachedGridKey = '';
    this.lastCutKey = '';
    this.instancedPixelsInitialized = false;
    this.currentEnvKey = '';
    this.onRestoreRenderCallback?.();
  };

  constructor(width = 540, height = 960) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound, false);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#4a6b31');

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 80);
    this.camera.position.set(0.0, 8.1, 7.38);
    this.camera.lookAt(0, -0.18, 0);

    // Neutral balanced studio + daylight lighting so grayscale/neutral blocks render true to preview
    const hemi = new THREE.HemisphereLight(0xffffff, 0x3b4048, 0.9);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfffdf9, 1.92);
    sun.position.set(4.2, 7.5, 4.5);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 20;
    const d = 4.5;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0xdbeafe, 0.45);
    rim.position.set(-4, 3, -4);
    this.scene.add(rim);

    this.woodTex = createWoodTexture();
    this.grassTex = createGrassTexture();

    // Ground
    const groundGeo = new THREE.PlaneGeometry(42, 42);
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.grassTex,
      roughness: 0.95,
    });
    this.groundMesh = new THREE.Mesh(groundGeo, groundMat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.y = -1.65;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    // Table (unit width/depth scaled dynamically to frame any slab aspect)
    const tableGeo = new THREE.BoxGeometry(1, 0.20, 1);
    const tableMat = new THREE.MeshStandardMaterial({
      map: this.woodTex,
      roughness: 0.72,
      metalness: 0.02,
    });
    this.tableMesh = new THREE.Mesh(tableGeo, tableMat);
    this.tableMesh.scale.set(4.5, 1, 3.8);
    this.tableMesh.position.set(0, -0.10, 0);
    this.tableMesh.receiveShadow = true;
    this.tableMesh.castShadow = true;
    this.scene.add(this.tableMesh);

    // Table legs
    const legGeo = new THREE.CylinderGeometry(0.10, 0.08, 1.55, 12);
    const legMat = new THREE.MeshStandardMaterial({ color: 0x222428, roughness: 0.6 });
    const legOffsets: [number, number][] = [
      [-1.95, -1.58],
      [1.95, -1.58],
      [-1.95, 1.58],
      [1.95, 1.58],
    ];
    for (const [lx, lz] of legOffsets) {
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.position.set(lx, -0.88, lz);
      leg.castShadow = true;
      this.tableLegs.push(leg);
      this.scene.add(leg);
    }

    // Potted plants in background sitting on the grass right behind the table's top edge
    this.plantsGroup = new THREE.Group();
    const p1 = createPottedPlant(1.35);
    p1.position.set(-1.35, -1.65, -2.35);
    const p2 = createPottedPlant(1.45);
    p2.position.set(1.42, -1.65, -2.42);
    const p3 = createPottedPlant(1.1);
    p3.position.set(2.15, -1.65, -2.15);
    this.plantsGroup.add(p1, p2, p3);
    this.scene.add(this.plantsGroup);

    // Slab Group (holds instanced pixel cubes + final reveal plane)
    this.slabGroup = new THREE.Group();
    this.scene.add(this.slabGroup);

    this.beveledGeo = createBeveledPixelGeometry();
    this.pixelMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.55,
      metalness: 0.02,
      clearcoat: 0.15,
    });
    this.pixelMat.customProgramCacheKey = () => 'pixelcut-cavity-ao-v2';
    this.pixelMat.onBeforeCompile = (shader) => {
      shader.uniforms.uCavityAO = this.cavityAoUniform;
      shader.uniforms.uOuterThresh = this.outerThresholdUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
uniform vec4 uOuterThresh;
varying float vInteriorSlitMask;`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
#ifdef USE_INSTANCING
  vec3 instCenter = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
  float isOuterX = max(step(0.25, normal.x) * step(uOuterThresh.y, instCenter.x), step(0.25, -normal.x) * step(instCenter.x, uOuterThresh.x));
  float isOuterZ = max(step(0.25, normal.z) * step(uOuterThresh.w, instCenter.z), step(0.25, -normal.z) * step(instCenter.z, uOuterThresh.z));
  float isSteepWall = 1.0 - smoothstep(0.28, 0.72, normal.y);
  vInteriorSlitMask = isSteepWall * (1.0 - max(isOuterX, isOuterZ));
#else
  vInteriorSlitMask = 0.0;
#endif`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uCavityAO;
varying float vInteriorSlitMask;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float slitShadow = vInteriorSlitMask * uCavityAO;
diffuseColor.rgb *= (1.0 - slitShadow * 0.78);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 1.0, slitShadow * 0.85);`,
        )
        .replace(
          '#include <lights_physical_fragment>',
          `#include <lights_physical_fragment>
material.specularColor *= (1.0 - slitShadow * 0.88);
#ifdef USE_CLEARCOAT
  material.clearcoat *= (1.0 - slitShadow * 0.94);
#endif`,
        );
    };
    this.instancedPixels = new THREE.InstancedMesh(this.beveledGeo, this.pixelMat, MAX_INSTANCES);
    this.instancedPixels.castShadow = true;
    this.instancedPixels.receiveShadow = true;
    this.slabGroup.add(this.instancedPixels);

    // Unlit deep-shadow inner core fades in smoothly as grid refines (no pop at maxDim === 8)
    const coreGeo = new THREE.BoxGeometry(1, SLAB_HEIGHT * 0.98, 1);
    this.innerCoreMat = new THREE.MeshBasicMaterial({
      color: 0x050507,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.innerCoreMesh = new THREE.Mesh(coreGeo, this.innerCoreMat);
    this.innerCoreMesh.position.y = SLAB_HEIGHT * 0.492;
    this.innerCoreMesh.castShadow = false;
    this.innerCoreMesh.receiveShadow = false;
    this.innerCoreMesh.visible = false;
    this.slabGroup.add(this.innerCoreMesh);

    // Reveal photo overlay plane (unit 1x1 scaled to slabWidth x slabDepth)
    const revealGeo = new THREE.PlaneGeometry(1, 1);
    this.revealMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
    });
    this.revealPlane = new THREE.Mesh(revealGeo, this.revealMat);
    this.revealPlane.rotation.x = -Math.PI / 2;
    this.revealPlane.position.y = SLAB_HEIGHT + 0.004;
    this.revealPlane.scale.set(3.0, 3.0, 1);
    this.slabGroup.add(this.revealPlane);

    // Knife
    this.knife = createKnifeGroup();
    this.knife.position.set(-4.5, 2.5, 0);
    this.scene.add(this.knife);
  }

  public getDomCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public setOnContextRestored(cb?: () => void): void {
    this.onRestoreRenderCallback = cb;
  }

  private updateCameraFraming(
    aspect: CanvasAspect,
    slabWidth: number,
    slabDepth: number,
    cameraZoom = this.lastCameraZoom,
    endGlide = this.lastEndGlide,
  ): void {
    const safeZoom = Math.max(0.8, Math.min(1.5, Number.isFinite(cameraZoom) ? cameraZoom : 1.0));
    const glide = Math.max(0, Math.min(1, Number.isFinite(endGlide) ? endGlide : 0));
    this.currentAspect = aspect;
    this.lastSlabWidth = slabWidth;
    this.lastSlabDepth = slabDepth;
    this.lastCameraZoom = safeZoom;
    this.lastEndGlide = glide;

    const preset = PIXELCUT_CAMERA_PRESETS[aspect];
    const sizeBoost = Math.max(
      1,
      slabDepth / 2.95,
      slabWidth / (aspect === '9:16' ? 3.5 : 4.35),
    );
    applyPerspectiveCameraFraming(this.camera, preset, sizeBoost, safeZoom);

    if (glide > 0.0005) {
      const basePosY = this.camera.position.y;
      const basePosZ = this.camera.position.z;
      const tanHalfV = Math.tan(THREE.MathUtils.degToRad(preset.fov * 0.5));
      const tanHalfH = tanHalfV * Math.max(0.3, this.camera.aspect);
      const fillW = aspect === '9:16' ? 0.82 : aspect === '1:1' ? 0.72 : 0.60;
      const fillH = aspect === '9:16' ? 0.56 : aspect === '1:1' ? 0.62 : 0.64;
      const fitDist = Math.max(
        (slabWidth * 0.5) / (fillW * tanHalfH),
        (slabDepth * 0.5) / (fillH * tanHalfV),
      );
      const endDist = fitDist / Math.max(0.9, Math.min(1.18, safeZoom));
      const endLookY = SLAB_HEIGHT * 0.45;
      const endPosY = endLookY + endDist * 0.992;
      const endPosZ = endDist * 0.125;

      const curLookY = preset.lookY + (endLookY - preset.lookY) * glide;
      this.camera.position.set(
        0,
        basePosY + (endPosY - basePosY) * glide,
        basePosZ + (endPosZ - basePosZ) * glide,
      );
      this.camera.lookAt(0, curLookY, 0);
    }
  }

  public setSize(width: number, height: number, aspect: CanvasAspect): void {
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.updateCameraFraming(
      aspect,
      this.lastSlabWidth,
      this.lastSlabDepth,
      this.lastCameraZoom,
      this.lastEndGlide,
    );
  }

  private lastSourceCanvasRef: HTMLCanvasElement | null = null;

  public setSourceTexture(sourceCanvas: HTMLCanvasElement): void {
    if (this.lastSourceCanvasRef === sourceCanvas && this.revealMat.map) {
      return;
    }
    this.lastSourceCanvasRef = sourceCanvas;
    if (this.revealMat.map) {
      this.revealMat.map.dispose();
    }
    const tex = new THREE.CanvasTexture(sourceCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const isPow2 =
      (sourceCanvas.width & (sourceCanvas.width - 1)) === 0 &&
      (sourceCanvas.height & (sourceCanvas.height - 1)) === 0;
    const canMipmap = Boolean(this.renderer.capabilities.isWebGL2) || isPow2;
    tex.generateMipmaps = canMipmap;
    tex.minFilter = canMipmap ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.revealMat.map = tex;
    this.revealMat.needsUpdate = true;
    this.cachedGridKey = '';
    this.cachedColors = null;
  }

  public clearSourceTexture(): void {
    this.lastSourceCanvasRef = null;
    if (this.revealMat.map) {
      this.revealMat.map.dispose();
      this.revealMat.map = null;
      this.revealMat.needsUpdate = true;
    }
    this.cachedGridKey = '';
    this.cachedColors = null;
  }

  private applyEnvironment(
    env: SceneEnvironment,
    sceneBgColor: string,
    tableColor: string,
    showGardenProps: boolean,
  ): void {
    const key = `${env}|${sceneBgColor}|${tableColor}|${showGardenProps ? 1 : 0}`;
    if (this.currentEnvKey === key) return;
    this.currentEnvKey = key;

    const tableMat = this.tableMesh.material as THREE.MeshStandardMaterial;
    const groundMat = this.groundMesh.material as THREE.MeshStandardMaterial;

    if (env === 'garden_table') {
      const bg = sceneBgColor !== 'auto' ? sceneBgColor : '#4a6b31';
      this.scene.background = new THREE.Color(bg);
      groundMat.map = showGardenProps ? this.grassTex : null;
      groundMat.color.set(showGardenProps ? '#ffffff' : bg);
      tableMat.map = tableColor === 'auto' ? this.woodTex : null;
      tableMat.color.set(tableColor === 'auto' ? '#ffffff' : tableColor);
      tableMat.roughness = 0.72;
      this.plantsGroup.visible = showGardenProps;
    } else if (env === 'studio_clean') {
      const bg = sceneBgColor !== 'auto' ? sceneBgColor : '#151822';
      this.scene.background = new THREE.Color(bg);
      groundMat.map = null;
      groundMat.color.set(bg).multiplyScalar(0.85);
      tableMat.map = null;
      tableMat.color.set(tableColor === 'auto' ? '#e2e8f0' : tableColor);
      tableMat.roughness = 0.42;
      this.plantsGroup.visible = showGardenProps;
    } else if (env === 'wood_studio') {
      const bg = sceneBgColor !== 'auto' ? sceneBgColor : '#1c1917';
      this.scene.background = new THREE.Color(bg);
      groundMat.map = null;
      groundMat.color.set(bg).multiplyScalar(0.75);
      tableMat.map = tableColor === 'auto' ? this.woodTex : null;
      tableMat.color.set(tableColor === 'auto' ? '#b8895c' : tableColor);
      tableMat.roughness = 0.6;
      this.plantsGroup.visible = showGardenProps;
    } else if (env === 'dark_marble') {
      const bg = sceneBgColor !== 'auto' ? sceneBgColor : '#090a0f';
      this.scene.background = new THREE.Color(bg);
      groundMat.map = null;
      groundMat.color.set(bg).multiplyScalar(0.75);
      tableMat.map = null;
      tableMat.color.set(tableColor === 'auto' ? '#1c2028' : tableColor);
      tableMat.roughness = 0.25;
      this.plantsGroup.visible = showGardenProps;
    } else {
      // pastel_minimal
      const bg = sceneBgColor !== 'auto' ? sceneBgColor : '#e8e4dc';
      this.scene.background = new THREE.Color(bg);
      groundMat.map = null;
      groundMat.color.set(bg).multiplyScalar(0.94);
      tableMat.map = null;
      tableMat.color.set(tableColor === 'auto' ? '#f5f1e8' : tableColor);
      tableMat.roughness = 0.85;
      this.plantsGroup.visible = showGardenProps;
    }
    groundMat.needsUpdate = true;
    tableMat.needsUpdate = true;
  }

  private applyBlockMaterial(matType: BlockMaterial): void {
    if (this.currentMaterial === matType) return;
    this.currentMaterial = matType;

    if (matType === 'clay_matte') {
      this.pixelMat.roughness = 0.65;
      this.pixelMat.metalness = 0.02;
      this.pixelMat.clearcoat = 0.1;
    } else if (matType === 'soap_glossy') {
      this.pixelMat.roughness = 0.18;
      this.pixelMat.metalness = 0.04;
      this.pixelMat.clearcoat = 0.92;
      this.pixelMat.clearcoatRoughness = 0.12;
    } else if (matType === 'marble_stone') {
      this.pixelMat.roughness = 0.28;
      this.pixelMat.metalness = 0.08;
      this.pixelMat.clearcoat = 0.6;
    } else {
      // cake_velvet
      this.pixelMat.roughness = 0.88;
      this.pixelMat.metalness = 0.0;
      this.pixelMat.clearcoat = 0.0;
    }
    this.pixelMat.needsUpdate = true;
  }

  public renderFrame(params: {
    config: StudioConfig;
    sampledImage: SampledImage;
    slabWidth: number;
    slabDepth: number;
    xEdges: number[];
    zEdges: number[];
    activeCut: CutEvent | null;
    cutProgress: number;
    kerfOpen?: number;
    revealProgress: number;
    phase: TimelinePhase;
    knifePose: KnifePose;
  }): void {
    if (this.contextLost) return;
    const dom = this.renderer.domElement;
    if (dom.width <= 0 || dom.height <= 0) return;

    const {
      config,
      sampledImage,
      slabWidth,
      slabDepth,
      xEdges,
      zEdges,
      activeCut,
      cutProgress,
      kerfOpen = 1,
      revealProgress,
      phase,
      knifePose,
    } = params;

    this.applyEnvironment(
      config.environment,
      config.sceneBgColor,
      config.tableColor,
      config.showGardenProps,
    );
    this.applyBlockMaterial(config.material);

    const nextZoom = Math.max(0.8, Math.min(1.5, config.cameraZoom ?? 1.0));
    const nextEndGlide = phase === 'reveal' ? Math.max(0, Math.min(1, revealProgress)) : 0;
    if (
      Math.abs(slabWidth - this.lastSlabWidth) > 0.005 ||
      Math.abs(slabDepth - this.lastSlabDepth) > 0.005 ||
      Math.abs(nextZoom - this.lastCameraZoom) > 0.002 ||
      Math.abs(nextEndGlide - this.lastEndGlide) > 0.001
    ) {
      this.updateCameraFraming(this.currentAspect, slabWidth, slabDepth, nextZoom, nextEndGlide);
    }

    // Resize table + legs smoothly around slab proportions
    const tableW = Math.max(4.4, slabWidth + 1.35);
    const tableD = Math.max(3.6, slabDepth + 1.05);
    this.tableMesh.scale.set(tableW, 1, tableD);
    const legPositions: [number, number][] = [
      [-tableW * 0.43, -tableD * 0.42],
      [tableW * 0.43, -tableD * 0.42],
      [-tableW * 0.43, tableD * 0.42],
      [tableW * 0.43, tableD * 0.42],
    ];
    for (let i = 0; i < this.tableLegs.length; i++) {
      this.tableLegs[i].position.set(legPositions[i][0], -0.88, legPositions[i][1]);
    }
    const plantPushZ = Math.min(0, -(tableD * 0.5 + 0.55) + 2.35);
    this.plantsGroup.position.set(0, 0, plantPushZ);
    this.revealPlane.scale.set(slabWidth, slabDepth, 1);

    // Use post-cut topology smoothly while kerf opens (0 -> 1) so halves part organically without a 1-frame snap
    const animatingKerf = Boolean(activeCut && kerfOpen > 0.001 && kerfOpen < 0.999);
    const renderXEdges = animatingKerf ? activeCut!.xEdgesAfter : xEdges;
    const renderZEdges = animatingKerf ? activeCut!.zEdgesAfter : zEdges;
    const cols = renderXEdges.length - 1;
    const rows = renderZEdges.length - 1;

    // Update instanced pixel grid if edges or geometry changed
    const gridKey = `${cols}x${rows}:${renderXEdges.length}:${renderZEdges.length}:${sampledImage.width}x${sampledImage.height}`;
    if (this.cachedGridKey !== gridKey || !this.cachedColors) {
      this.cachedColors = sampleGridByEdges(sampledImage, renderXEdges, renderZEdges);
      this.cachedGridKey = gridKey;
    }

    const total = Math.min(MAX_INSTANCES, cols * rows);
    const maxDim = Math.max(cols, rows);
    let edgeHash = 2166136261 >>> 0;
    for (let i = 0; i < renderXEdges.length; i++) {
      edgeHash = Math.imul(edgeHash ^ Math.round(renderXEdges[i] * 10000), 16777619) >>> 0;
    }
    for (let i = 0; i < renderZEdges.length; i++) {
      edgeHash = Math.imul(edgeHash ^ Math.round(renderZEdges[i] * 10000), 16777619) >>> 0;
    }
    const kerfKey = animatingKerf ? `|k${Math.round(kerfOpen * 100)}:${activeCut!.axis}:${activeCut!.lineNorm.toFixed(4)}` : '';
    const cutKey = `${cols}x${rows}|${slabWidth.toFixed(3)}x${slabDepth.toFixed(3)}|${edgeHash.toString(16)}|${gridKey}${kerfKey}`;
    const minCell = Math.min(slabWidth / cols, slabDepth / rows);
    const tUltraDense = Math.max(0, Math.min(1, (maxDim - 64) / 64));
    const gapRatio = 0.056 - 0.020 * tUltraDense;
    const gap = Math.min(0.036, minCell * gapRatio);

    // Cavity AO smoothly shadows deep micro-crevices (keeps outer walls & top bright while removing X=0 glare)
    const tAo = Math.max(0, Math.min(1, (maxDim - 8) / 56));
    this.cavityAoUniform.value = tAo * tAo * (3 - 2 * tAo);

    const firstColCenter = ((renderXEdges[0] + renderXEdges[1]) * 0.5 - 0.5) * slabWidth;
    const lastColCenter = ((renderXEdges[cols - 1] + renderXEdges[cols]) * 0.5 - 0.5) * slabWidth;
    const firstRowCenter = ((renderZEdges[0] + renderZEdges[1]) * 0.5 - 0.5) * slabDepth;
    const lastRowCenter = ((renderZEdges[rows - 1] + renderZEdges[rows]) * 0.5 - 0.5) * slabDepth;
    const eps = 0.0005;
    this.outerThresholdUniform.value.set(
      cols > 1 ? firstColCenter + eps : 99,
      cols > 1 ? lastColCenter - eps : -99,
      rows > 1 ? firstRowCenter + eps : 99,
      rows > 1 ? lastRowCenter - eps : -99,
    );

    // Smoothly fade inner cavity core instead of popping visible at maxDim === 8
    const coreT = Math.max(0, Math.min(1, (maxDim - 4) / 8));
    const coreOpacity = coreT * coreT * (3 - 2 * coreT);
    if (coreOpacity > 0.004) {
      const cellW = slabWidth / cols;
      const cellD = slabDepth / rows;
      // Keep >= 0.005 world units behind outer faces to avoid depth-buffer Z-fighting on bright front walls
      const insetX = Math.min(slabWidth * 0.45, gap + Math.min(cellW * 0.72, 0.012));
      const insetZ = Math.min(slabDepth * 0.45, gap + Math.min(cellD * 0.72, 0.012));
      this.innerCoreMesh.scale.set(
        Math.max(0.05, slabWidth - insetX),
        1,
        Math.max(0.05, slabDepth - insetZ),
      );
      this.innerCoreMat.opacity = coreOpacity;
      this.innerCoreMesh.visible = true;
    } else {
      this.innerCoreMat.opacity = 0;
      this.innerCoreMesh.visible = false;
    }

    if (cutKey !== this.lastCutKey || !this.instancedPixelsInitialized) {
      this.instancedPixels.count = total;

      let kerfSplitIdx = -1;
      if (animatingKerf && activeCut) {
        const edgeArr = activeCut.axis === 'x' ? renderXEdges : renderZEdges;
        for (let k = 1; k < edgeArr.length - 1; k++) {
          if (Math.abs(edgeArr[k] - activeCut.lineNorm) < 1e-5) {
            kerfSplitIdx = k;
            break;
          }
        }
      }
      const kerfCloseHalf = animatingKerf ? (1 - kerfOpen) * gap * 0.5 : 0;

      let idx = 0;
      for (let r = 0; r < rows; r++) {
        let z0 = (renderZEdges[r] - 0.5) * slabDepth;
        let z1 = (renderZEdges[r + 1] - 0.5) * slabDepth;
        let zGapLeft = rows > 1 ? gap * 0.5 : 0;
        let zGapRight = rows > 1 ? gap * 0.5 : 0;
        if (kerfSplitIdx > 0 && activeCut?.axis === 'z') {
          if (r === kerfSplitIdx - 1) zGapRight -= kerfCloseHalf;
          if (r === kerfSplitIdx) zGapLeft -= kerfCloseHalf;
        }
        z0 += zGapLeft;
        z1 -= zGapRight;
        const zCenter = (z0 + z1) * 0.5;
        const d = Math.max(0.002, z1 - z0);

        for (let c = 0; c < cols; c++) {
          if (idx >= total) break;
          let x0 = (renderXEdges[c] - 0.5) * slabWidth;
          let x1 = (renderXEdges[c + 1] - 0.5) * slabWidth;
          let xGapLeft = cols > 1 ? gap * 0.5 : 0;
          let xGapRight = cols > 1 ? gap * 0.5 : 0;
          if (kerfSplitIdx > 0 && activeCut?.axis === 'x') {
            if (c === kerfSplitIdx - 1) xGapRight -= kerfCloseHalf;
            if (c === kerfSplitIdx) xGapLeft -= kerfCloseHalf;
          }
          x0 += xGapLeft;
          x1 -= xGapRight;
          const xCenter = (x0 + x1) * 0.5;
          const w = Math.max(0.002, x1 - x0);

          this.dummy.position.set(xCenter, SLAB_HEIGHT / 2, zCenter);
          this.dummy.scale.set(w, SLAB_HEIGHT, d);
          this.dummy.updateMatrix();
          this.instancedPixels.setMatrixAt(idx, this.dummy.matrix);

          const cOff = idx * 3;
          this.colorObj.setRGB(
            this.cachedColors[cOff],
            this.cachedColors[cOff + 1],
            this.cachedColors[cOff + 2],
            THREE.SRGBColorSpace,
          );
          this.instancedPixels.setColorAt(idx, this.colorObj);
          idx++;
        }
      }
      this.instancedPixels.instanceMatrix.needsUpdate = true;
      if (this.instancedPixels.instanceColor) {
        this.instancedPixels.instanceColor.needsUpdate = true;
      }
      this.lastCutKey = cutKey;
      this.instancedPixelsInitialized = true;
    }

    // Material-tuned squash bounce aligned to blade entering slab (~0.38-0.64, peaking at bottom ~0.48)
    const squashAmp =
      config.material === 'marble_stone'
        ? 0
        : config.material === 'soap_glossy'
          ? 0.018
          : config.material === 'cake_velvet'
            ? 0.068
            : 0.036; // clay_matte
    let squashY = 1.0;
    if (squashAmp > 0 && activeCut && cutProgress > 0.38 && cutProgress < 0.64) {
      const t = (cutProgress - 0.38) / 0.26;
      squashY = 1.0 - Math.sin(t * Math.PI) * squashAmp;
    }
    this.slabGroup.scale.set(1, squashY, 1);

    // Slow, smooth reveal plane opacity
    if (config.revealFinalPhoto && phase === 'reveal') {
      this.revealMat.opacity = Math.min(1, Math.max(0, revealProgress));
      this.revealPlane.visible = true;
    } else {
      this.revealMat.opacity = 0;
      this.revealPlane.visible = false;
    }

    // Continuous C1 knife kinematics (zero teleportation between cuts, pauses, or loops)
    this.knife.visible = knifePose.visible;
    this.knife.position.set(knifePose.x, knifePose.y, knifePose.z);
    this.knife.rotation.set(0, knifePose.rotY, knifePose.rotZ);

    this.renderer.render(this.scene, this.camera);
  }

  public screenToSlabUv(normX: number, normY: number): { nx: number; ny: number } | null {
    const ndc = new THREE.Vector2(normX * 2 - 1, -(normY * 2 - 1));
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, this.camera);
    const prevVis = this.revealPlane.visible;
    this.revealPlane.visible = true;
    this.revealPlane.updateMatrixWorld(true);
    const hits = raycaster.intersectObject(this.revealPlane, false);
    this.revealPlane.visible = prevVis;
    if (hits.length === 0 || !hits[0].uv) return null;
    const { x: u, y: v } = hits[0].uv;
    if (u < 0 || u > 1 || v < 0 || v > 1) return null;
    return { nx: u, ny: 1 - v };
  }

  public isContextLost(): boolean {
    return this.contextLost;
  }

  public dispose(): void {
    try {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound, false);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound, false);
      this.beveledGeo.dispose();
      disposeSceneAndRenderer({
        scene: this.scene,
        renderer: this.renderer,
        sharedTextures: [this.woodTex, this.grassTex],
      });
    } catch {
      // ignore teardown errors on window close
    }
  }
}

export function compositeSceneWithOverlay(params: {
  targetCanvas: HTMLCanvasElement;
  webglCanvas: HTMLCanvasElement;
  config: StudioConfig;
  currentCuts: number;
  currentPixels: number;
  phase: TimelinePhase;
  revealProgress: number;
  milestonePop?: number;
}): void {
  const {
    targetCanvas,
    webglCanvas,
    config,
    currentCuts,
    currentPixels,
    phase,
    revealProgress,
    milestonePop = 0,
  } = params;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx || webglCanvas.width <= 0 || webglCanvas.height <= 0) return;

  const w = targetCanvas.width;
  const h = targetCanvas.height;

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(webglCanvas, 0, 0, w, h);

  const isRevealHeadline = phase === 'reveal' && config.revealFinalPhoto && revealProgress > 0.6;
  drawScene3dTextOverlay(ctx, w, h, {
    topText: config.topText,
    showCounters: config.showCounters,
    eyebrowText: `${currentCuts} ${currentCuts === 1 ? 'CUT' : 'CUTS'}`,
    headlineText: isRevealHeadline
      ? 'REVEALED!'
      : `${currentPixels.toLocaleString()} ${currentPixels === 1 ? 'PIXEL' : 'PIXELS'}`,
    highlightHeadline: isRevealHeadline,
    watermark: config.watermark,
    milestonePop,
  });
}
