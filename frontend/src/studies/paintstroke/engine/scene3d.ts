import * as THREE from 'three';
import { drawScene3dTextOverlay } from '../../../shared/overlay3d';
import {
  applyPerspectiveCameraFraming,
  type CameraFramingPreset,
} from '../../../shared/StudioCameraControl';
import { disposeSceneAndRenderer } from '../../../shared/threeDispose';

const PAINT_CAMERA_PRESETS: Record<CanvasAspect, CameraFramingPreset> = {
  '9:16': { fov: 42, lookY: -0.04, offsetY: 0.24, offsetZ: 7.75 },
  '1:1': { fov: 42, lookY: -0.04, offsetY: 0.20, offsetZ: 6.20 },
  '16:9': { fov: 42, lookY: -0.03, offsetY: 0.17, offsetZ: 5.75 },
};
import type {
  BrushPose3D,
  CanvasAspect,
  PaintStyle,
  SceneEnvironment,
  StudioConfig,
  TimelinePhase,
} from '../types/paint';

function createWoodTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b98856';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 220; i++) {
    const x = Math.random() * 512;
    const w = 1 + Math.random() * 3.5;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(92, 54, 24, 0.16)' : 'rgba(235, 198, 152, 0.14)';
    ctx.fillRect(x, 0, w, 512);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStudioWallTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#5a635e');
  grad.addColorStop(0.55, '#464d4a');
  grad.addColorStop(1, '#313634');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle soft bokeh / studio atmosphere patches
  for (let i = 0; i < 45; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 20 + Math.random() * 60;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, i % 3 === 0 ? 'rgba(218, 195, 162, 0.08)' : 'rgba(130, 155, 165, 0.07)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPaintbrushGroup(): { group: THREE.Group; bristleTipMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  // Local origin (0,0,0) = very tip of bristles touching canvas; handle extends along +Z (and slightly up)
  const tipGroup = new THREE.Group();
  tipGroup.rotation.x = Math.PI / 2; // Align cone/cylinder along Z so tip sits at Z=0

  // Painted bristle tip (color dynamically matches active stroke)
  const bristleTipMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    roughness: 0.55,
    metalness: 0.05,
  });
  const tipGeo = new THREE.ConeGeometry(0.052, 0.16, 14);
  tipGeo.translate(0, -0.08, 0); // Apex sits at (0, 0, 0) after rotation
  // Flip cone so apex points toward -Z (canvas)
  const tipMesh = new THREE.Mesh(tipGeo, bristleTipMat);
  tipMesh.rotation.x = Math.PI;
  tipMesh.castShadow = true;
  tipGroup.add(tipMesh);

  // Base bristles (natural cream/brown)
  const bristleBaseMat = new THREE.MeshStandardMaterial({ color: 0xd6c7b2, roughness: 0.78 });
  const baseGeo = new THREE.CylinderGeometry(0.055, 0.050, 0.14, 14);
  const baseMesh = new THREE.Mesh(baseGeo, bristleBaseMat);
  baseMesh.position.y = 0.21;
  baseMesh.castShadow = true;
  tipGroup.add(baseMesh);

  // Metal ferrule
  const ferruleMat = new THREE.MeshStandardMaterial({ color: 0xdce2e8, metalness: 0.88, roughness: 0.22 });
  const ferruleGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.26, 14);
  const ferruleMesh = new THREE.Mesh(ferruleGeo, ferruleMat);
  ferruleMesh.position.y = 0.41;
  ferruleMesh.castShadow = true;
  tipGroup.add(ferruleMesh);

  // Turned wooden handle
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x6b3218, roughness: 0.42, metalness: 0.05 });
  const handleGeo = new THREE.CylinderGeometry(0.028, 0.056, 1.45, 14);
  const handleMesh = new THREE.Mesh(handleGeo, handleMat);
  handleMesh.position.y = 1.26;
  handleMesh.castShadow = true;
  tipGroup.add(handleMesh);

  group.add(tipGroup);
  return { group, bristleTipMat };
}

export class PaintStrokeScene3D {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private wallMesh: THREE.Mesh;

  private easelTiltGroup: THREE.Group;
  private mastMesh: THREE.Mesh;
  private topClampMesh: THREE.Mesh;
  private trayMesh: THREE.Mesh;
  private legLeftMesh: THREE.Mesh;
  private legRightMesh: THREE.Mesh;
  private knobLeft: THREE.Mesh;
  private knobRight: THREE.Mesh;
  private paintDabsGroup: THREE.Group;

  private canvasBox: THREE.Mesh;
  private canvasFrontMat: THREE.MeshStandardMaterial;
  private canvasTex: THREE.CanvasTexture | null = null;
  private canvasTexW = 0;
  private canvasTexH = 0;
  private revealPlane: THREE.Mesh;
  private revealMat: THREE.MeshStandardMaterial;

  private brush: THREE.Group;
  private bristleTipMat: THREE.MeshStandardMaterial;

  private woodTex: THREE.CanvasTexture;
  private wallTex: THREE.CanvasTexture;
  private easelWoodMat: THREE.MeshStandardMaterial;

  private currentEnvKey = '';
  private currentAspect: CanvasAspect = '9:16';
  private lastWorldW = 3.2;
  private lastWorldH = 3.2;
  private lastCameraZoom = 1.0;
  private lastEndGlide = 0;
  private lastTexRevision = -1;
  private lastRevealSourceCanvas: HTMLCanvasElement | null = null;
  private lastRevealStyle: PaintStyle | undefined = undefined;
  private contextLost = false;
  private onRestoreRenderCallback?: () => void;
  private onContextLostBound = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };
  private onContextRestoredBound = () => {
    this.contextLost = false;
    this.woodTex.needsUpdate = true;
    this.wallTex.needsUpdate = true;
    if (this.revealMat.map) this.revealMat.map.needsUpdate = true;
    if (this.canvasTex) this.canvasTex.needsUpdate = true;
    this.lastRevealSourceCanvas = null;
    this.lastRevealStyle = undefined;
    this.lastTexRevision = -1;
    this.currentEnvKey = '';
    this.onRestoreRenderCallback?.();
  };

  constructor(width = 1080, height = 1920) {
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
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound, false);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#3b423f');

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    this.camera.position.set(0.0, 0.22, 8.15);
    this.camera.lookAt(0, -0.06, 0);

    // Neutral balanced studio lighting so painted artwork + monochrome inputs stay accurate
    const hemi = new THREE.HemisphereLight(0xffffff, 0x303238, 0.95);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfffdf9, 1.72);
    key.position.set(3.8, 5.5, 6.2);
    key.castShadow = true;
    key.shadow.mapSize.width = 2048;
    key.shadow.mapSize.height = 2048;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 20;
    const d = 4.5;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0006;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xdbeafe, 0.45);
    rim.position.set(-4.5, 2.5, 3.0);
    this.scene.add(rim);

    this.woodTex = createWoodTexture();
    this.wallTex = createStudioWallTexture();

    // Background atelier wall
    const wallGeo = new THREE.PlaneGeometry(36, 36);
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.wallTex,
      roughness: 0.95,
    });
    this.wallMesh = new THREE.Mesh(wallGeo, wallMat);
    this.wallMesh.position.set(0, 0, -4.8);
    this.wallMesh.receiveShadow = true;
    this.scene.add(this.wallMesh);

    // Easel assembly (tilted slightly back like reference photo)
    this.easelTiltGroup = new THREE.Group();
    this.easelTiltGroup.rotation.x = -0.14;
    this.easelTiltGroup.position.set(0, -0.1, 0);
    this.scene.add(this.easelTiltGroup);

    this.easelWoodMat = new THREE.MeshStandardMaterial({
      map: this.woodTex,
      roughness: 0.72,
      metalness: 0.02,
    });

    // Central vertical wooden mast behind canvas
    this.mastMesh = new THREE.Mesh(new THREE.BoxGeometry(0.68, 7.6, 0.14), this.easelWoodMat);
    this.mastMesh.position.set(0, 0.1, -0.12);
    this.mastMesh.castShadow = true;
    this.mastMesh.receiveShadow = true;
    this.easelTiltGroup.add(this.mastMesh);

    // Top clamp block
    this.topClampMesh = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.24, 0.24), this.easelWoodMat);
    this.topClampMesh.position.set(0, 1.6, -0.02);
    this.topClampMesh.castShadow = true;
    this.easelTiltGroup.add(this.topClampMesh);

    // A-frame wooden legs below tray
    this.legLeftMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.2, 0.14), this.easelWoodMat);
    this.legLeftMesh.position.set(-1.15, -3.2, -0.12);
    this.legLeftMesh.rotation.z = -0.16;
    this.easelTiltGroup.add(this.legLeftMesh);

    this.legRightMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.2, 0.14), this.easelWoodMat);
    this.legRightMesh.position.set(1.15, -3.2, -0.12);
    this.legRightMesh.rotation.z = 0.16;
    this.easelTiltGroup.add(this.legRightMesh);

    // Lower wooden tray / shelf (with black knobs and dried paint smudges!)
    this.trayMesh = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.24, 0.42), this.easelWoodMat);
    this.trayMesh.position.set(0, -1.62, 0.08);
    this.trayMesh.castShadow = true;
    this.trayMesh.receiveShadow = true;
    this.easelTiltGroup.add(this.trayMesh);

    const knobMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.45, metalness: 0.15 });
    const knobGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.10, 7);
    knobGeo.rotateX(Math.PI / 2);
    this.knobLeft = new THREE.Mesh(knobGeo, knobMat);
    this.knobLeft.position.set(-0.34, -2.02, 0.02);
    this.knobRight = new THREE.Mesh(knobGeo, knobMat);
    this.knobRight.position.set(0.34, -2.02, 0.02);
    this.easelTiltGroup.add(this.knobLeft, this.knobRight);

    // Tiny dried paint dabs on the wooden tray (exact nod to the reference photo!)
    this.paintDabsGroup = new THREE.Group();
    const dabColors = [0x1d4ed8, 0x0f172a, 0xd97706, 0xe11d48, 0xf5f5f4];
    const dabXs = [-1.45, -1.1, -0.45, 0.72, 1.32];
    for (let i = 0; i < dabColors.length; i++) {
      const dab = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.02, 0.11),
        new THREE.MeshStandardMaterial({ color: dabColors[i], roughness: 0.5 }),
      );
      dab.position.set(dabXs[i], -1.495, 0.18);
      dab.rotation.y = i * 0.4;
      this.paintDabsGroup.add(dab);
    }
    this.easelTiltGroup.add(this.paintDabsGroup);

    // Stretched Canvas Box (unit 1x1x0.08 scaled dynamically)
    const sideMat = new THREE.MeshStandardMaterial({ color: 0xeae5da, roughness: 0.85 });
    this.canvasFrontMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.01,
    });
    const canvasMats = [sideMat, sideMat, sideMat, sideMat, this.canvasFrontMat, sideMat];
    this.canvasBox = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.08), canvasMats);
    this.canvasBox.castShadow = true;
    this.canvasBox.receiveShadow = true;
    this.easelTiltGroup.add(this.canvasBox);

    // Optional HD photo reveal overlay matched in lighting response to canvasFrontMat
    this.revealMat = new THREE.MeshStandardMaterial({
      transparent: true,
      opacity: 0,
      roughness: 0.78,
      metalness: 0.01,
    });
    this.revealPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.revealMat);
    this.revealPlane.position.z = 0.043;
    this.easelTiltGroup.add(this.revealPlane);

    // 3D Paintbrush inside easel local space (aligns 1:1 with canvas coords)
    const builtBrush = createPaintbrushGroup();
    this.brush = builtBrush.group;
    this.bristleTipMat = builtBrush.bristleTipMat;
    this.easelTiltGroup.add(this.brush);
  }

  public getDomCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public isContextLost(): boolean {
    return this.contextLost;
  }

  public setOnContextRestored(cb?: () => void): void {
    this.onRestoreRenderCallback = cb;
  }

  private updateCameraFraming(
    aspect: CanvasAspect,
    worldW: number,
    worldH: number,
    cameraZoom = this.lastCameraZoom,
    endGlide = this.lastEndGlide,
  ): void {
    const safeZoom = Math.max(0.8, Math.min(1.5, Number.isFinite(cameraZoom) ? cameraZoom : 1.0));
    const glide = Math.max(0, Math.min(1, Number.isFinite(endGlide) ? endGlide : 0));
    this.currentAspect = aspect;
    this.lastWorldW = worldW;
    this.lastWorldH = worldH;
    this.lastCameraZoom = safeZoom;
    this.lastEndGlide = glide;

    const preset = PAINT_CAMERA_PRESETS[aspect];
    const sizeBoost = Math.max(
      1,
      worldH / 3.25,
      worldW / (aspect === '9:16' ? 3.2 : 4.0),
    );
    applyPerspectiveCameraFraming(this.camera, preset, sizeBoost, safeZoom);

    if (glide > 0.0005) {
      const basePosY = this.camera.position.y;
      const basePosZ = this.camera.position.z;
      const camScale = sizeBoost / safeZoom;
      const baseDist = Math.hypot(preset.offsetY * camScale, preset.offsetZ * camScale);
      const tanHalfV = Math.tan(THREE.MathUtils.degToRad(preset.fov * 0.5));
      const tanHalfH = tanHalfV * Math.max(0.3, this.camera.aspect);
      const fillW = aspect === '9:16' ? 0.88 : aspect === '1:1' ? 0.72 : 0.62;
      const fillH = aspect === '9:16' ? 0.58 : aspect === '1:1' ? 0.62 : 0.66;
      const fitDist = Math.max(
        (worldW * 0.5) / (fillW * tanHalfH),
        (worldH * 0.5) / (fillH * tanHalfV),
      );
      const endDist = Math.min(baseDist, fitDist / Math.max(0.9, Math.min(1.16, safeZoom)));
      const endLookY = -0.06;
      const endPosY = endLookY + endDist * Math.sin(0.10);
      const endPosZ = endDist * Math.cos(0.10);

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
      this.lastWorldW,
      this.lastWorldH,
      this.lastCameraZoom,
      this.lastEndGlide,
    );
  }

  public setRevealPhotoSource(sourceCanvas: HTMLCanvasElement, paintStyle?: PaintStyle): void {
    if (
      this.revealMat.map &&
      this.lastRevealSourceCanvas === sourceCanvas &&
      this.lastRevealStyle === paintStyle
    ) {
      return;
    }
    if (this.revealMat.map) this.revealMat.map.dispose();

    let texSource = sourceCanvas;
    if (paintStyle === 'charcoal_sketch') {
      const mono = document.createElement('canvas');
      mono.width = sourceCanvas.width;
      mono.height = sourceCanvas.height;
      const mCtx = mono.getContext('2d');
      if (mCtx) {
        mCtx.drawImage(sourceCanvas, 0, 0);
        const img = mCtx.getImageData(0, 0, mono.width, mono.height);
        const d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
          d[i] = Math.round(32 + lum * 212);
          d[i + 1] = Math.round(28 + lum * 207);
          d[i + 2] = Math.round(24 + lum * 198);
        }
        mCtx.putImageData(img, 0, 0);
        texSource = mono;
      }
    }

    const tex = new THREE.CanvasTexture(texSource);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.revealMat.map = tex;
    this.revealMat.needsUpdate = true;
    this.lastRevealSourceCanvas = sourceCanvas;
    this.lastRevealStyle = paintStyle;
  }

  public clearSourceTextures(): void {
    this.lastRevealSourceCanvas = null;
    this.lastRevealStyle = undefined;
    if (this.revealMat.map) {
      this.revealMat.map.dispose();
      this.revealMat.map = null;
      this.revealMat.needsUpdate = true;
    }
    if (this.canvasTex) {
      this.canvasTex.dispose();
      this.canvasTex = null;
      this.canvasTexW = 0;
      this.canvasTexH = 0;
      this.canvasFrontMat.map = null;
      this.canvasFrontMat.needsUpdate = true;
    }
  }

  private updatePaintTexture(paintCanvas: HTMLCanvasElement, revision?: number): void {
    if (
      !this.canvasTex ||
      this.canvasTex.image !== paintCanvas ||
      this.canvasTexW !== paintCanvas.width ||
      this.canvasTexH !== paintCanvas.height
    ) {
      if (this.canvasTex) this.canvasTex.dispose();
      this.canvasTex = null;
      this.canvasTexW = 0;
      this.canvasTexH = 0;
      this.canvasTex = new THREE.CanvasTexture(paintCanvas);
      this.canvasTex.colorSpace = THREE.SRGBColorSpace;
      this.canvasTex.minFilter = THREE.LinearFilter;
      this.canvasTex.generateMipmaps = false;
      this.canvasTexW = paintCanvas.width;
      this.canvasTexH = paintCanvas.height;
      this.canvasFrontMat.map = this.canvasTex;
      this.canvasFrontMat.needsUpdate = true;
      if (revision !== undefined) this.lastTexRevision = revision;
    } else if (revision === undefined || revision !== this.lastTexRevision) {
      this.canvasTex.needsUpdate = true;
      if (revision !== undefined) this.lastTexRevision = revision;
    }
  }

  private applyEnvironment(env: SceneEnvironment, sceneBgColor: string, easelColor: string): void {
    const key = `${env}|${sceneBgColor}|${easelColor}`;
    if (this.currentEnvKey === key) return;
    this.currentEnvKey = key;

    const wallMat = this.wallMesh.material as THREE.MeshStandardMaterial;

    if (env === 'art_studio') {
      const bg = sceneBgColor !== 'auto' ? sceneBgColor : '#464d4a';
      this.scene.background = new THREE.Color(bg);
      wallMat.map = sceneBgColor === 'auto' ? this.wallTex : null;
      wallMat.color.set(sceneBgColor === 'auto' ? '#ffffff' : bg);
      this.easelWoodMat.map = easelColor === 'auto' ? this.woodTex : null;
      this.easelWoodMat.color.set(easelColor === 'auto' ? '#ffffff' : easelColor);
    } else if (env === 'warm_atelier') {
      const bg = sceneBgColor !== 'auto' ? sceneBgColor : '#3a2e25';
      this.scene.background = new THREE.Color(bg);
      wallMat.map = null;
      wallMat.color.set(bg);
      this.easelWoodMat.map = easelColor === 'auto' ? this.woodTex : null;
      this.easelWoodMat.color.set(easelColor === 'auto' ? '#a67546' : easelColor);
    } else if (env === 'clean_gallery') {
      const bg = sceneBgColor !== 'auto' ? sceneBgColor : '#e6e2d8';
      this.scene.background = new THREE.Color(bg);
      wallMat.map = null;
      wallMat.color.set(bg);
      this.easelWoodMat.map = easelColor === 'auto' ? this.woodTex : null;
      this.easelWoodMat.color.set(easelColor === 'auto' ? '#d4b48c' : easelColor);
    } else {
      // dark_studio
      const bg = sceneBgColor !== 'auto' ? sceneBgColor : '#121318';
      this.scene.background = new THREE.Color(bg);
      wallMat.map = null;
      wallMat.color.set(bg);
      this.easelWoodMat.map = null;
      this.easelWoodMat.color.set(easelColor === 'auto' ? '#3a2b22' : easelColor);
    }

    wallMat.needsUpdate = true;
    this.easelWoodMat.needsUpdate = true;
  }

  public renderFrame(params: {
    config: StudioConfig;
    paintCanvas: HTMLCanvasElement;
    canvasWorldW: number;
    canvasWorldH: number;
    revealProgress: number;
    phase: TimelinePhase;
    brushPose: BrushPose3D;
    texRevision?: number;
  }): void {
    if (this.contextLost) return;
    const dom = this.renderer.domElement;
    if (dom.width <= 0 || dom.height <= 0) return;

    const { config, paintCanvas, canvasWorldW, canvasWorldH, revealProgress, phase, brushPose, texRevision } = params;

    const nextZoom = Math.max(0.8, Math.min(1.5, config.cameraZoom ?? 1.0));
    const nextEndGlide = phase === 'reveal' ? Math.max(0, Math.min(1, revealProgress)) : 0;
    if (
      Math.abs(canvasWorldW - this.lastWorldW) > 0.005 ||
      Math.abs(canvasWorldH - this.lastWorldH) > 0.005 ||
      Math.abs(nextZoom - this.lastCameraZoom) > 0.002 ||
      Math.abs(nextEndGlide - this.lastEndGlide) > 0.001
    ) {
      this.updateCameraFraming(this.currentAspect, canvasWorldW, canvasWorldH, nextZoom, nextEndGlide);
    }

    this.applyEnvironment(config.environment, config.sceneBgColor, config.easelColor);

    // Fit canvas, tray, top clamp, and knobs around canvasWorldW x canvasWorldH
    this.canvasBox.scale.set(canvasWorldW, canvasWorldH, 1);
    this.revealPlane.scale.set(canvasWorldW, canvasWorldH, 1);
    this.topClampMesh.position.set(0, canvasWorldH * 0.5 + 0.11, -0.02);

    const trayY = -canvasWorldH * 0.5 - 0.12;
    const trayW = Math.max(3.6, canvasWorldW + 0.85);
    this.trayMesh.scale.set(trayW / 4.3, 1, 1);
    this.trayMesh.position.set(0, trayY, 0.08);
    this.knobLeft.position.set(-0.34, trayY - 0.42, 0.02);
    this.knobRight.position.set(0.34, trayY - 0.42, 0.02);
    this.paintDabsGroup.position.set(0, trayY - (-1.62), 0);
    this.legLeftMesh.position.set(-trayW * 0.27, trayY - 1.55, -0.12);
    this.legRightMesh.position.set(trayW * 0.27, trayY - 1.55, -0.12);

    this.updatePaintTexture(paintCanvas, texRevision);

    if (config.revealFinalPhoto && phase === 'reveal') {
      this.revealMat.opacity = Math.min(1, Math.max(0, revealProgress));
      this.revealPlane.visible = true;
    } else {
      this.revealMat.opacity = 0;
      this.revealPlane.visible = false;
    }

    // Update 3D Brush pose & bristle paint color
    this.brush.visible = brushPose.visible;
    this.brush.position.set(brushPose.x, brushPose.y, brushPose.z);
    this.brush.rotation.set(brushPose.tiltX, brushPose.spinY * 0.04, brushPose.tiltZ);
    const [br, bg, bb] = brushPose.bristleColor;
    this.bristleTipMat.color.setRGB(br / 255, bg / 255, bb / 255, THREE.SRGBColorSpace);

    this.renderer.render(this.scene, this.camera);
  }

  public screenToCanvasUv(normX: number, normY: number): { nx: number; ny: number } | null {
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

  public dispose(): void {
    try {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound, false);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound, false);
      this.canvasTex = null;
      this.canvasTexW = 0;
      this.canvasTexH = 0;
      this.lastRevealSourceCanvas = null;
      this.lastRevealStyle = undefined;
      disposeSceneAndRenderer({
        scene: this.scene,
        renderer: this.renderer,
        sharedTextures: [this.woodTex, this.wallTex],
      });
    } catch {
      // ignore teardown errors
    }
  }
}

export function compositePaintSceneWithOverlay(params: {
  targetCanvas: HTMLCanvasElement;
  webglCanvas: HTMLCanvasElement;
  config: StudioConfig;
  currentStrokes: number;
  stageName: string;
  detailPct: number;
  phase: TimelinePhase;
  revealProgress: number;
  milestonePop?: number;
}): void {
  const {
    targetCanvas,
    webglCanvas,
    config,
    currentStrokes,
    stageName,
    detailPct,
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

  const CANVAS_STAGE_EN: Readonly<Record<string, string>> = {
    'Boceto / Aguada': 'UNDERPAINTING / WASH',
    'Bloqueo de Masas': 'MASS BLOCK-IN',
    'Volumen y Capas': 'VOLUME & LAYERS',
    'Detalles Finos': 'FINE DETAILS',
    'Acabado Fiel': 'FINAL POLISH',
    'OBRA TERMINADA': 'ARTWORK COMPLETE',
    'Obra terminada': 'ARTWORK COMPLETE',
    'Lienzo en blanco': 'BLANK CANVAS',
    'Obra progresiva': 'PROGRESSIVE PAINTING',
    'Desde el centro': 'FROM CENTER',
    'Barrido gradual': 'GRADUAL SWEEP',
    'Por tonos': 'BY TONES',
    'CALCULANDO PINCELADAS…': 'COMPUTING STROKES…',
  };
  const canvasStageLabel = (CANVAS_STAGE_EN[stageName] ?? stageName).toUpperCase();
  const isRevealHeadline = phase === 'reveal' && config.revealFinalPhoto && revealProgress > 0.6;
  const headlineText = isRevealHeadline
    ? 'REVEALED!'
    : phase === 'pause' || phase === 'reveal'
      ? `${detailPct}% · ${canvasStageLabel}`
      : `${detailPct}% PAINTED`;

  drawScene3dTextOverlay(ctx, w, h, {
    topText: config.topText,
    showCounters: config.showCounters,
    eyebrowText: `${currentStrokes} ${currentStrokes === 1 ? 'STROKE' : 'STROKES'}`,
    headlineText,
    highlightHeadline: phase === 'reveal',
    watermark: config.watermark,
    milestonePop,
  });
}
