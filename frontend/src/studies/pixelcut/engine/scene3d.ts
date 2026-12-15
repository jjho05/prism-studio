import * as THREE from 'three';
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
  // Unit 1x1x1 beveled tile centered at (0,0,0) so every cut block catches light/shadow at any grid density
  const half = 0.455;
  const shape = new THREE.Shape();
  shape.moveTo(-half, -half);
  shape.lineTo(half, -half);
  shape.lineTo(half, half);
  shape.lineTo(-half, half);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.91,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.045,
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
  private pixelMat: THREE.MeshPhysicalMaterial;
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
  private currentEnvKey = '';
  private currentMaterial: BlockMaterial | null = null;
  private contextLost = false;
  private onContextLostBound = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };
  private onContextRestoredBound = () => {
    this.contextLost = false;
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
    this.camera.position.set(0.0, 9.2, 8.2);
    this.camera.lookAt(0, -0.2, 0);

    // Lighting
    const hemi = new THREE.HemisphereLight(0xfff8eb, 0x3b4d2b, 0.85);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff5e4, 2.0);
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

    const boxGeo = createBeveledPixelGeometry();
    this.pixelMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.55,
      metalness: 0.02,
      clearcoat: 0.15,
    });
    this.instancedPixels = new THREE.InstancedMesh(boxGeo, this.pixelMat, MAX_INSTANCES);
    this.instancedPixels.castShadow = true;
    this.instancedPixels.receiveShadow = true;
    this.slabGroup.add(this.instancedPixels);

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

  public setSize(width: number, height: number, aspect: CanvasAspect): void {
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // Frame entire wooden table + legs + grass + potted plants comfortably inside the shot
    if (aspect === '9:16') {
      this.camera.fov = 44;
      this.camera.position.set(0.0, 9.2, 8.2);
      this.camera.lookAt(0, -0.2, 0);
    } else if (aspect === '1:1') {
      this.camera.fov = 40;
      this.camera.position.set(0.0, 7.2, 6.2);
      this.camera.lookAt(0, -0.1, 0);
    } else {
      this.camera.fov = 38;
      this.camera.position.set(0.0, 6.4, 5.6);
      this.camera.lookAt(0, -0.1, 0);
    }
    this.camera.updateProjectionMatrix();
  }

  public setSourceTexture(sourceCanvas: HTMLCanvasElement): void {
    if (this.revealMat.map) {
      this.revealMat.map.dispose();
    }
    const tex = new THREE.CanvasTexture(sourceCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.revealMat.map = tex;
    this.revealMat.needsUpdate = true;
    this.cachedGridKey = '';
    this.cachedColors = null;
  }

  public clearSourceTexture(): void {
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
    revealProgress: number;
    phase: TimelinePhase;
    knifePose: KnifePose;
  }): void {
    const {
      config,
      sampledImage,
      slabWidth,
      slabDepth,
      xEdges,
      zEdges,
      activeCut,
      cutProgress,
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
    this.revealPlane.scale.set(slabWidth, slabDepth, 1);

    const cols = xEdges.length - 1;
    const rows = zEdges.length - 1;

    // Update instanced pixel grid if edges changed
    const gridKey = `${cols}x${rows}:${xEdges.length}:${zEdges.length}:${sampledImage.width}x${sampledImage.height}`;
    if (this.cachedGridKey !== gridKey || !this.cachedColors) {
      this.cachedColors = sampleGridByEdges(sampledImage, xEdges, zEdges);
      this.cachedGridKey = gridKey;
    }

    const total = Math.min(MAX_INSTANCES, cols * rows);
    this.instancedPixels.count = total;

    const minCell = Math.min(slabWidth / cols, slabDepth / rows);
    const tFine = Math.min(1, Math.max(cols, rows) / 64);
    const gapRatio = 0.055 + 0.135 * tFine;
    const gap = Math.min(0.036, minCell * gapRatio);

    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const z0 = (zEdges[r] - 0.5) * slabDepth;
      const z1 = (zEdges[r + 1] - 0.5) * slabDepth;
      const zCenter = (z0 + z1) * 0.5;
      const d = Math.max(0.002, (z1 - z0) - (rows > 1 ? gap : 0));

      for (let c = 0; c < cols; c++) {
        if (idx >= total) break;
        const x0 = (xEdges[c] - 0.5) * slabWidth;
        const x1 = (xEdges[c + 1] - 0.5) * slabWidth;
        const xCenter = (x0 + x1) * 0.5;
        const w = Math.max(0.002, (x1 - x0) - (cols > 1 ? gap : 0));

        this.dummy.position.set(xCenter, SLAB_HEIGHT / 2, zCenter);
        this.dummy.scale.set(w, SLAB_HEIGHT, d);
        this.dummy.updateMatrix();
        this.instancedPixels.setMatrixAt(idx, this.dummy.matrix);

        const cOff = idx * 3;
        this.colorObj.setRGB(
          this.cachedColors[cOff],
          this.cachedColors[cOff + 1],
          this.cachedColors[cOff + 2],
        );
        this.instancedPixels.setColorAt(idx, this.colorObj);
        idx++;
      }
    }
    this.instancedPixels.instanceMatrix.needsUpdate = true;
    if (this.instancedPixels.instanceColor) {
      this.instancedPixels.instanceColor.needsUpdate = true;
    }

    // Subtle squash bounce right when knife slices through
    let squashY = 1.0;
    if (activeCut && cutProgress > 0.35 && cutProgress < 0.7) {
      const t = (cutProgress - 0.35) / 0.35;
      squashY = 1.0 - Math.sin(t * Math.PI) * 0.04;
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

    if (this.contextLost) return;
    const dom = this.renderer.domElement;
    if (dom.width <= 0 || dom.height <= 0) return;
    this.renderer.render(this.scene, this.camera);
  }

  public isContextLost(): boolean {
    return this.contextLost;
  }

  public dispose(): void {
    try {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound, false);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound, false);
      this.woodTex.dispose();
      this.grassTex.dispose();
      if (this.revealMat.map) this.revealMat.map.dispose();
      this.revealMat.dispose();
      this.revealPlane.geometry.dispose();
      this.pixelMat.dispose();
      this.instancedPixels.geometry.dispose();
      this.renderer.dispose();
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
  if (!ctx) return;

  const w = targetCanvas.width;
  const h = targetCanvas.height;

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(webglCanvas, 0, 0, w, h);

  const scale = Math.min(w, h) / 1080;

  // Top Title ("CAN YOU GUESS WHAT THIS IS?")
  const lines = (config.topText || '').split('\n').filter((l) => l.trim().length > 0);
  if (lines.length > 0) {
    ctx.save();
    const fontSize = Math.round(72 * scale);
    ctx.font = `900 ${fontSize}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4, Math.round(14 * scale));
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 16 * scale;
    ctx.shadowOffsetY = 4 * scale;

    const startY = h * 0.16;
    const lineHeight = fontSize * 1.12;
    lines.forEach((line, i) => {
      const y = startY + i * lineHeight;
      ctx.strokeText(line, w / 2, y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(line, w / 2, y);
    });
    ctx.restore();
  }

  // Bottom Counters ("15 CUTS" / "72 PIXELS") with pop highlight on round pauses
  if (config.showCounters) {
    ctx.save();
    const popScale = 1 + milestonePop * 0.14;
    const cutsY = h * 0.72;
    const pxY = cutsY + Math.round(64 * scale);

    ctx.translate(w / 2, (cutsY + pxY) * 0.5);
    ctx.scale(popScale, popScale);
    ctx.translate(-w / 2, -(cutsY + pxY) * 0.5);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 12 * scale;
    ctx.shadowOffsetY = 3 * scale;

    const cutsFont = Math.round(44 * scale);
    ctx.font = `900 ${cutsFont}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.lineWidth = Math.max(3, Math.round(10 * scale));
    const cutsText = `${currentCuts} ${currentCuts === 1 ? 'CUT' : 'CUTS'}`;
    ctx.strokeText(cutsText, w / 2, cutsY);
    ctx.fillStyle = milestonePop > 0.25 ? '#fef08a' : '#ffffff';
    ctx.fillText(cutsText, w / 2, cutsY);

    const pxFont = Math.round(64 * scale);
    ctx.font = `900 ${pxFont}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.lineWidth = Math.max(4, Math.round(13 * scale));
    const pxText =
      phase === 'reveal' && config.revealFinalPhoto && revealProgress > 0.6
        ? 'REVEALED!'
        : `${currentPixels.toLocaleString()} ${currentPixels === 1 ? 'PIXEL' : 'PIXELS'}`;
    ctx.strokeText(pxText, w / 2, pxY);
    ctx.fillStyle =
      phase === 'reveal' && revealProgress > 0.6
        ? '#fde047'
        : milestonePop > 0.25
          ? '#fef08a'
          : '#ffffff';
    ctx.fillText(pxText, w / 2, pxY);
    ctx.restore();
  }

  // Optional Watermark (crisp outline + shadow so it reads cleanly over grass/flowers/bright backgrounds)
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
    ctx.strokeText(wmText, w / 2, h * 0.86);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.fillText(wmText, w / 2, h * 0.86);
    ctx.restore();
  }
}
