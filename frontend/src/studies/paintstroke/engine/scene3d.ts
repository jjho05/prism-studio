import * as THREE from 'three';
import type {
  BrushPose3D,
  CanvasAspect,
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
  private revealMat: THREE.MeshBasicMaterial;

  private brush: THREE.Group;
  private bristleTipMat: THREE.MeshStandardMaterial;

  private woodTex: THREE.CanvasTexture;
  private wallTex: THREE.CanvasTexture;
  private easelWoodMat: THREE.MeshStandardMaterial;

  private currentEnvKey = '';
  private contextLost = false;
  private onContextLostBound = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };
  private onContextRestoredBound = () => {
    this.contextLost = false;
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
    this.camera.position.set(0.0, 0.35, 8.8);
    this.camera.lookAt(0, -0.05, 0);

    // Warm studio key + soft ambient fill
    const hemi = new THREE.HemisphereLight(0xfffaf2, 0x2b2622, 0.95);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4e0, 1.75);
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

    // Optional HD photo reveal overlay
    this.revealMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 });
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

  public setSize(width: number, height: number, aspect: CanvasAspect): void {
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    if (aspect === '9:16') {
      this.camera.fov = 42;
      this.camera.position.set(0.0, 0.25, 9.35);
      this.camera.lookAt(0, -0.08, 0);
    } else if (aspect === '1:1') {
      this.camera.fov = 40;
      this.camera.position.set(0.0, 0.2, 7.2);
      this.camera.lookAt(0, -0.08, 0);
    } else {
      this.camera.fov = 38;
      this.camera.position.set(0.0, 0.15, 6.4);
      this.camera.lookAt(0, -0.05, 0);
    }
    this.camera.updateProjectionMatrix();
  }

  public setRevealPhotoSource(sourceCanvas: HTMLCanvasElement): void {
    if (this.revealMat.map) this.revealMat.map.dispose();
    const tex = new THREE.CanvasTexture(sourceCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.revealMat.map = tex;
    this.revealMat.needsUpdate = true;
  }

  public clearSourceTextures(): void {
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

  private updatePaintTexture(paintCanvas: HTMLCanvasElement): void {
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
    } else {
      this.canvasTex.needsUpdate = true;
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
  }): void {
    if (this.contextLost) return;
    const dom = this.renderer.domElement;
    if (dom.width <= 0 || dom.height <= 0) return;

    const { config, paintCanvas, canvasWorldW, canvasWorldH, revealProgress, phase, brushPose } = params;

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

    this.updatePaintTexture(paintCanvas);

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
    this.bristleTipMat.color.setRGB(br / 255, bg / 255, bb / 255);

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    try {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound, false);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound, false);
      this.woodTex.dispose();
      this.wallTex.dispose();
      if (this.canvasTex) this.canvasTex.dispose();
      this.canvasTex = null;
      this.canvasTexW = 0;
      this.canvasTexH = 0;
      if (this.revealMat.map) this.revealMat.map.dispose();
      this.revealMat.dispose();
      this.revealPlane.geometry.dispose();
      this.canvasBox.geometry.dispose();
      this.canvasFrontMat.dispose();
      this.renderer.dispose();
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

  const scale = Math.min(w, h) / 1080;

  // Top Title ("CAN YOU GUESS THE PAINTING?")
  const lines = (config.topText || '').split('\n').filter((l) => l.trim().length > 0);
  if (lines.length > 0) {
    ctx.save();
    const fontSize = Math.round(70 * scale);
    ctx.font = `900 ${fontSize}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4, Math.round(14 * scale));
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 16 * scale;
    ctx.shadowOffsetY = 4 * scale;

    const startY = h * 0.13;
    const lineHeight = fontSize * 1.12;
    lines.forEach((line, i) => {
      const y = startY + i * lineHeight;
      ctx.strokeText(line, w / 2, y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(line, w / 2, y);
    });
    ctx.restore();
  }

  // Bottom Counters ("145 STROKES" / "72% DETAIL")
  if (config.showCounters) {
    ctx.save();
    const popScale = 1 + milestonePop * 0.14;
    const strokesY = h * 0.74;
    const detailY = strokesY + Math.round(62 * scale);

    ctx.translate(w / 2, (strokesY + detailY) * 0.5);
    ctx.scale(popScale, popScale);
    ctx.translate(-w / 2, -(strokesY + detailY) * 0.5);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 12 * scale;
    ctx.shadowOffsetY = 3 * scale;

    const stFont = Math.round(42 * scale);
    ctx.font = `900 ${stFont}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.lineWidth = Math.max(3, Math.round(10 * scale));
    const stText = `${currentStrokes} ${currentStrokes === 1 ? 'STROKE' : 'STROKES'}`;
    ctx.strokeText(stText, w / 2, strokesY);
    ctx.fillStyle = milestonePop > 0.25 ? '#fef08a' : '#ffffff';
    ctx.fillText(stText, w / 2, strokesY);

    const dtFont = Math.round(56 * scale);
    ctx.font = `900 ${dtFont}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.lineWidth = Math.max(4, Math.round(12 * scale));
    const dtText =
      phase === 'reveal' && config.revealFinalPhoto && revealProgress > 0.6
        ? 'REVEALED!'
        : phase === 'pause' || phase === 'reveal'
          ? `${detailPct}% · ${stageName.toUpperCase()}`
          : `${detailPct}% PAINTED`;
    ctx.strokeText(dtText, w / 2, detailY);
    ctx.fillStyle =
      phase === 'reveal'
        ? '#fde047'
        : milestonePop > 0.25
          ? '#fef08a'
          : '#ffffff';
    ctx.fillText(dtText, w / 2, detailY);
    ctx.restore();
  }

  // Crisp Outlined Watermark
  if (config.watermark.trim().length > 0) {
    ctx.save();
    const wmText = config.watermark.trim();
    const wmFont = Math.round(32 * scale);
    ctx.font = `800 ${wmFont}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, Math.round(6 * scale));
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 10 * scale;
    ctx.shadowOffsetY = 2 * scale;
    ctx.strokeText(wmText, w / 2, h * 0.87);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.fillText(wmText, w / 2, h * 0.87);
    ctx.restore();
  }
}
