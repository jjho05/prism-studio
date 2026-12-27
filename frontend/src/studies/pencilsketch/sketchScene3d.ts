import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { disposeObject3DTree, disposeSceneAndRenderer } from '../../shared/threeDispose';

export type SketchEnvironment3D =
  | 'sketchbook_spiral'
  | 'giant_poster'
  | 'open_journal'
  | 'clipboard_wood'
  | 'flat_sheet';

export type SketchDeskSurface = 'oak_wood' | 'dark_walnut' | 'studio_slate' | 'white_marble';

export type SketchCameraMode = 'artist_macro' | 'overhead_desk' | 'hero_angle' | 'orbit_reveal';

interface DeskSpec {
  bg: string;
  fog: string;
  baseHex: string;
  grainHex: string;
  seamHex: string;
  roughness: number;
}

const DESK_SPECS: Record<SketchDeskSurface, DeskSpec> = {
  oak_wood: {
    bg: '#1c1814',
    fog: '#1c1814',
    baseHex: '#b9936a',
    grainHex: '#96704b',
    seamHex: '#735336',
    roughness: 0.56,
  },
  dark_walnut: {
    bg: '#120e0b',
    fog: '#120e0b',
    baseHex: '#4b3324',
    grainHex: '#372419',
    seamHex: '#251710',
    roughness: 0.48,
  },
  studio_slate: {
    bg: '#111419',
    fog: '#111419',
    baseHex: '#262c36',
    grainHex: '#1f242d',
    seamHex: '#181c24',
    roughness: 0.72,
  },
  white_marble: {
    bg: '#d9dce2',
    fog: '#d9dce2',
    baseHex: '#eceae4',
    grainHex: '#c8c6c0',
    seamHex: '#a8a6a2',
    roughness: 0.28,
  },
};

function makeDeskTexture(surface: SketchDeskSurface): THREE.CanvasTexture {
  const spec = DESK_SPECS[surface];
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = spec.baseHex;
  ctx.fillRect(0, 0, s, s);

  if (surface === 'oak_wood' || surface === 'dark_walnut') {
    const planks = 6;
    const ph = s / planks;
    for (let p = 0; p < planks; p++) {
      const y = p * ph;
      const tint = ((p * 41) % 13) - 6;
      ctx.fillStyle = tint >= 0 ? `rgba(255,236,208,${tint * 0.011})` : `rgba(20,10,4,${-tint * 0.015})`;
      ctx.fillRect(0, y, s, ph);

      ctx.strokeStyle = spec.grainHex;
      for (let g = 0; g < 22; g++) {
        const gy = y + ((g + 0.5) / 22) * ph;
        ctx.globalAlpha = 0.16 + ((g * 7 + p) % 5) * 0.04;
        ctx.lineWidth = 0.8 + ((g + p) % 3) * 0.55;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(
          s * 0.32,
          gy + Math.sin(g * 1.1 + p * 0.7) * 3.8,
          s * 0.68,
          gy - Math.cos(g * 0.8 + p) * 3.8,
          s,
          gy,
        );
        ctx.stroke();
      }
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = spec.seamHex;
      ctx.fillRect(0, y, s, 1.5);
      ctx.globalAlpha = 1;
    }
  } else if (surface === 'white_marble') {
    for (let v = 0; v < 18; v++) {
      ctx.strokeStyle = v % 3 === 0 ? spec.seamHex : spec.grainHex;
      ctx.globalAlpha = v % 3 === 0 ? 0.22 : 0.14;
      ctx.lineWidth = 0.9 + (v % 4) * 0.8;
      let y = ((v * 31) % s);
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 24; x <= s; x += 24) {
        y += Math.sin(x * 0.025 + v * 2.1) * 9 + Math.cos(x * 0.06 - v) * 4;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else {
    // Matte architectural slate micro-grain
    for (let i = 0; i < 1400; i++) {
      const rx = ((i * 73.13) % 1) * s;
      const ry = ((i * 151.7) % 1) * s;
      const rad = 6 + (i % 34);
      ctx.fillStyle = i % 2 === 0 ? spec.grainHex : spec.seamHex;
      ctx.globalAlpha = 0.07;
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.4, 3.4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makePageEdgeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e7dfd0';
  ctx.fillRect(0, 0, 16, 128);
  for (let y = 0; y < 128; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(92,76,56,0.22)' : 'rgba(255,252,244,0.35)';
    ctx.fillRect(0, y, 16, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLeftDotPageTexture(paperHex: string, isDark: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = paperHex;
  ctx.fillRect(0, 0, 512, 512);
  // Subtle gutter shadow along right edge (where page enters binding)
  const g = ctx.createLinearGradient(390, 0, 512, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, isDark ? 'rgba(0,0,0,0.45)' : 'rgba(55,42,26,0.24)');
  ctx.fillStyle = g;
  ctx.fillRect(390, 0, 122, 512);

  // Subtle classic dot grid
  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(95,82,64,0.22)';
  for (let y = 32; y < 490; y += 28) {
    for (let x = 28; x < 480; x += 28) {
      ctx.beginPath();
      ctx.arc(x, y, 1.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

interface HexPencilRig {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  leadMat: THREE.MeshStandardMaterial;
}

function createHexPencilRig(barrelHex: string, leadHex: string, scale = 1.0): HexPencilRig {
  const g = new THREE.Group();
  const r = 0.088 * scale;
  const tipLen = 0.34 * scale;
  const leadLen = 0.11 * scale;
  const bodyLen = 2.65 * scale;
  const ferruleLen = 0.24 * scale;
  const eraserLen = 0.19 * scale;

  // Local origin (0, 0, 0) = EXACT sharp graphite tip; pencil extends along +Y!
  const leadGeo = new THREE.ConeGeometry(r * 0.32, leadLen, 8);
  const leadMat = new THREE.MeshStandardMaterial({
    color: leadHex,
    roughness: 0.36,
    metalness: 0.22,
  });
  const lead = new THREE.Mesh(leadGeo, leadMat);
  // Rotate so cone apex touches (0, 0, 0) pointing downward along -Y
  lead.rotation.x = Math.PI;
  lead.position.y = leadLen * 0.5;
  lead.castShadow = true;
  g.add(lead);

  // Shaved pale basswood cone (frustum between lead base & hexagonal body)
  const woodGeo = new THREE.CylinderGeometry(r * 0.99, r * 0.32, tipLen - leadLen, 10);
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#e6cea6',
    roughness: 0.78,
    metalness: 0.0,
  });
  const wood = new THREE.Mesh(woodGeo, woodMat);
  wood.position.y = leadLen + (tipLen - leadLen) * 0.5;
  wood.castShadow = true;
  g.add(wood);

  // Hexagonal painted cedar barrel
  const bodyGeo = new THREE.CylinderGeometry(r, r, bodyLen, 6);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: barrelHex,
    roughness: 0.34,
    metalness: 0.08,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = tipLen + bodyLen * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Brushed aluminum/brass ferrule collar
  const ferGeo = new THREE.CylinderGeometry(r * 1.03, r * 1.03, ferruleLen, 14);
  const ferMat = new THREE.MeshStandardMaterial({
    color: '#c9cdd4',
    roughness: 0.24,
    metalness: 0.86,
  });
  const fer = new THREE.Mesh(ferGeo, ferMat);
  fer.position.y = tipLen + bodyLen + ferruleLen * 0.5;
  fer.castShadow = true;
  g.add(fer);

  // Soft coral eraser cap
  const erGeo = new THREE.CylinderGeometry(r * 0.92, r * 0.95, eraserLen, 12);
  const erMat = new THREE.MeshStandardMaterial({
    color: '#e38b87',
    roughness: 0.86,
    metalness: 0.0,
  });
  const er = new THREE.Mesh(erGeo, erMat);
  er.position.y = tipLen + bodyLen + ferruleLen + eraserLen * 0.5;
  er.castShadow = true;
  g.add(er);

  return { group: g, bodyMat, leadMat };
}

function createHexPencil3D(barrelHex: string, leadHex: string, scale = 1.0): THREE.Group {
  return createHexPencilRig(barrelHex, leadHex, scale).group;
}

function createBulldogClip3D(): THREE.Group {
  const g = new THREE.Group();
  const blackSteel = new THREE.MeshStandardMaterial({
    color: '#1b1d22',
    roughness: 0.35,
    metalness: 0.65,
  });
  const chrome = new THREE.MeshStandardMaterial({
    color: '#d4d8df',
    roughness: 0.22,
    metalness: 0.92,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.28), blackSteel);
  body.position.y = 0.07;
  body.castShadow = true;
  g.add(body);

  const wireGeo = new THREE.TorusGeometry(0.14, 0.018, 6, 14, Math.PI * 1.25);
  const w1 = new THREE.Mesh(wireGeo, chrome);
  w1.position.set(-0.08, 0.16, 0.02);
  w1.rotation.set(Math.PI * 0.42, 0.12, 0.3);
  w1.castShadow = true;
  g.add(w1);

  const w2 = new THREE.Mesh(wireGeo, chrome);
  w2.position.set(0.08, 0.16, 0.02);
  w2.rotation.set(Math.PI * 0.42, -0.12, 0.3);
  w2.castShadow = true;
  g.add(w2);
  return g;
}

export class SketchScene3DController {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private deskMesh: THREE.Mesh;
  private deskMat: THREE.MeshStandardMaterial;
  private envGroup: THREE.Group;
  private colorRackGroup: THREE.Group;
  private rackSlots: Array<{ group: THREE.Group; paletteIdx: number }> = [];
  private pencilRig: HexPencilRig | null = null;
  private pencilBarrelHex = '';
  private pencilLeadHex = '';
  private lastActivePaletteIdx = -1;
  private swapLift = 0;
  private lastRenderTimeSec = -1;
  private sheetTex: THREE.CanvasTexture | null = null;
  private pageEdgeTex: THREE.CanvasTexture;
  private deskTexMap = new Map<SketchDeskSurface, THREE.CanvasTexture>();

  private lastBuildKey = '';
  private lastRackKey = '';
  private lastDeskKey = '';
  private sheetW = 4.0;
  private sheetH = 4.6;
  private basePageY = 0.34;
  private currentEnv: SketchEnvironment3D = 'sketchbook_spiral';

  constructor() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#1c1814');
    this.scene.fog = new THREE.Fog('#1c1814', 18, 42);

    this.camera = new THREE.PerspectiveCamera(36, 9 / 16, 0.1, 80);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.55;

    this.hemiLight = new THREE.HemisphereLight('#fff7eb', '#3b3228', 0.92);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#fff4e2', 1.65);
    this.keyLight.position.set(-5.5, 11.5, 5.2);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 28;
    const d = 7.5;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight('#c6dcff', 0.52);
    this.fillLight.position.set(6.5, 5.5, -5.0);
    this.scene.add(this.fillLight);

    this.pageEdgeTex = makePageEdgeTexture();

    this.deskMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.56,
      metalness: 0.04,
    });
    this.deskMesh = new THREE.Mesh(new THREE.PlaneGeometry(42, 42), this.deskMat);
    this.deskMesh.rotation.x = -Math.PI * 0.5;
    this.deskMesh.position.y = 0;
    this.deskMesh.receiveShadow = true;
    this.scene.add(this.deskMesh);

    this.envGroup = new THREE.Group();
    this.scene.add(this.envGroup);

    this.colorRackGroup = new THREE.Group();
    this.scene.add(this.colorRackGroup);
  }

  private getDeskTexture(surface: SketchDeskSurface): THREE.CanvasTexture {
    let t = this.deskTexMap.get(surface);
    if (!t) {
      t = makeDeskTexture(surface);
      this.deskTexMap.set(surface, t);
    }
    return t;
  }

  /** Subtle realistic parabolic paper curl offset matching the mesh vertices identically. */
  public getArchOffset(px: number, py: number): number {
    const cx = Math.max(0, Math.min(1, px));
    const cy = Math.max(0, Math.min(1, py));
    if (this.currentEnv === 'sketchbook_spiral') {
      // Arch smoothly away from twin-wire spine + delicate bottom-right page lift
      const spineArch = Math.sin(Math.pow(cx, 0.72) * Math.PI) * 0.068;
      const corner = Math.max(0, cx - 0.65) * Math.max(0, cy - 0.65) * 0.24;
      return spineArch + corner;
    }
    if (this.currentEnv === 'open_journal') {
      // Classic open stitched book gull-wing arch away from left gutter
      const arch = Math.sin(Math.pow(cx, 0.65) * Math.PI * 0.92) * 0.14;
      const corner = Math.max(0, cx - 0.70) * Math.max(0, cy - 0.70) * 0.18;
      return arch + corner;
    }
    if (this.currentEnv === 'clipboard_wood') {
      const lift = Math.pow(cy, 2.2) * 0.032 + Math.max(0, cx - 0.6) * Math.max(0, cy - 0.6) * 0.14;
      return lift;
    }
    // giant_poster slight flatness with subtle paper wave
    return Math.sin(cx * Math.PI) * Math.sin(cy * Math.PI) * 0.018;
  }

  private makeCurvedSheetGeometry(sw: number, sh: number): THREE.PlaneGeometry {
    const geo = new THREE.PlaneGeometry(sw, sh, 28, 22);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const ly = pos.getY(i);
      const px = lx / sw + 0.5;
      const py = 0.5 - ly / sh;
      pos.setZ(i, this.getArchOffset(px, py));
    }
    geo.computeVertexNormals();
    return geo;
  }

  private rebuildEnvironment(
    env: SketchEnvironment3D,
    aspect: number,
    paperHex: string,
    isDarkPaper: boolean,
    showProps: boolean,
    drawingCanvas: HTMLCanvasElement,
  ): void {
    // Dispose previous environment meshes cleanly while keeping shared desk/edge textures alive
    const sharedKeep = new Set<THREE.Texture>([this.pageEdgeTex]);
    disposeObject3DTree(this.envGroup, sharedKeep);
    this.envGroup.clear();
    this.currentEnv = env;

    // Always allocate a fresh CanvasTexture when rebuilding so WebGL2 immutable texStorage2D
    // never keeps stale pixels from a previous image with different aspect/dimensions!
    if (this.sheetTex) {
      this.sheetTex.dispose();
      this.sheetTex = null;
    }

    // Normalize page world dimensions cleanly from image aspect
    const baseH = env === 'giant_poster' ? 4.45 : env === 'open_journal' ? 3.85 : 3.95;
    let sh = baseH;
    let sw = sh * aspect;
    const maxW = env === 'open_journal' ? 3.55 : env === 'giant_poster' ? 4.85 : 4.25;
    if (sw > maxW) {
      sw = maxW;
      sh = sw / aspect;
    }
    this.sheetW = sw;
    this.sheetH = sh;

    this.sheetTex = new THREE.CanvasTexture(drawingCanvas);
    this.sheetTex.colorSpace = THREE.SRGBColorSpace;
    this.sheetTex.anisotropy = 8;
    this.sheetTex.needsUpdate = true;

    const sheetMat = new THREE.MeshStandardMaterial({
      map: this.sheetTex,
      roughness: 0.90,
      metalness: 0.0,
    });

    if (env === 'sketchbook_spiral') {
      const coverT = 0.075;
      const stackH = 0.28;
      // Dedicated cream paper binding strip on the LEFT so holes & spiral wires NEVER touch the drawing!
      const gutterW = 0.36;
      this.basePageY = coverT + stackH + 0.008;

      const coverMat = new THREE.MeshStandardMaterial({
        color: '#25262b',
        roughness: 0.82,
        metalness: 0.06,
      });
      const cover = new THREE.Mesh(
        new THREE.BoxGeometry(sw + gutterW + 0.44, coverT, sh + 0.40),
        coverMat,
      );
      cover.position.set(-gutterW * 0.5 - 0.06, coverT * 0.5, 0);
      cover.castShadow = true;
      cover.receiveShadow = true;
      this.envGroup.add(cover);

      // Layered cream page block extending leftward underneath the binding gutter
      const edgeMat = new THREE.MeshStandardMaterial({
        map: this.pageEdgeTex,
        color: paperHex,
        roughness: 0.92,
      });
      const topStubMat = new THREE.MeshStandardMaterial({
        color: paperHex,
        roughness: 0.9,
      });
      const block = new THREE.Mesh(
        new THREE.BoxGeometry(sw + gutterW + 0.04, stackH, sh + 0.04),
        [edgeMat, edgeMat, topStubMat, topStubMat, edgeMat, edgeMat],
      );
      block.position.set(-gutterW * 0.5, coverT + stackH * 0.5, 0);
      block.castShadow = true;
      block.receiveShadow = true;
      this.envGroup.add(block);

      // Matching left binding paper strip at page top Y (curved smoothly at seam with the drawing sheet)
      const stripGeo = new THREE.PlaneGeometry(gutterW + 0.02, sh, 4, 22);
      const stripPos = stripGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < stripPos.count; i++) {
        // Right edge of strip meets px=0 of live drawing sheet -> arch height 0
        stripPos.setZ(i, 0.002);
      }
      stripGeo.computeVertexNormals();
      const stripMesh = new THREE.Mesh(stripGeo, topStubMat);
      stripMesh.rotation.x = -Math.PI * 0.5;
      stripMesh.position.set(-sw * 0.5 - gutterW * 0.5, this.basePageY, 0);
      stripMesh.receiveShadow = true;
      stripMesh.castShadow = true;
      this.envGroup.add(stripMesh);

      // Live slightly-arched top drawing sheet cleanly occupying [-sw/2, +sw/2] (zero coil overlap!)
      const sheet = new THREE.Mesh(this.makeCurvedSheetGeometry(sw, sh), sheetMat);
      sheet.rotation.x = -Math.PI * 0.5;
      sheet.position.set(0, this.basePageY, 0);
      sheet.receiveShadow = true;
      sheet.castShadow = true;
      this.envGroup.add(sheet);

      // Punched holes + black metal twin-wire spiral loops housed strictly inside the blank left gutter
      const holeMat = new THREE.MeshBasicMaterial({ color: '#141416' });
      const wireMat = new THREE.MeshStandardMaterial({
        color: '#181a1f',
        roughness: 0.25,
        metalness: 0.90,
      });
      const holeX = -sw * 0.5 - gutterW * 0.50;
      const holeGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.014, 10);
      const wireGeo = new THREE.TorusGeometry(0.145, 0.020, 8, 22, Math.PI * 1.44);
      const loopCount = Math.max(14, Math.min(26, Math.round(sh * 5.2)));
      for (let i = 0; i < loopCount; i++) {
        const z = -sh * 0.45 + (i / (loopCount - 1)) * sh * 0.90;
        const hole = new THREE.Mesh(holeGeo, holeMat);
        hole.position.set(holeX, this.basePageY + 0.008, z);
        this.envGroup.add(hole);

        const loop = new THREE.Mesh(wireGeo, wireMat);
        loop.position.set(holeX - 0.145, this.basePageY - 0.045, z);
        loop.rotation.y = 0;
        loop.rotation.z = -0.62;
        loop.castShadow = true;
        this.envGroup.add(loop);
      }

      // Studio desk props around the notebook (spare pencils live in colorRackGroup)
      if (showProps) {
        // White vinyl eraser in cobalt sleeve
        const eraserGroup = new THREE.Group();
        const erBlock = new THREE.Mesh(
          new THREE.BoxGeometry(0.46, 0.22, 0.96),
          new THREE.MeshStandardMaterial({ color: '#f3f2ed', roughness: 0.78 }),
        );
        erBlock.position.y = 0.11;
        erBlock.castShadow = true;
        eraserGroup.add(erBlock);
        const sleeve = new THREE.Mesh(
          new THREE.BoxGeometry(0.48, 0.235, 0.62),
          new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.52 }),
        );
        sleeve.position.set(0, 0.11, 0.16);
        sleeve.castShadow = true;
        eraserGroup.add(sleeve);
        eraserGroup.position.set(sw * 0.5 + 0.68, 0, sh * 0.32);
        eraserGroup.rotation.y = -0.34;
        this.envGroup.add(eraserGroup);

        // Metal pencil sharpener
        const sharp = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.24, 0.32),
          new THREE.MeshStandardMaterial({ color: '#b4bac4', roughness: 0.24, metalness: 0.88 }),
        );
        sharp.position.set(-sw * 0.5 - 0.72, 0.12, sh * 0.34);
        sharp.rotation.y = 0.42;
        sharp.castShadow = true;
        this.envGroup.add(sharp);
      }
    } else if (env === 'giant_poster') {
      const boardH = 0.15;
      this.basePageY = boardH + 0.012;

      const boardMat = new THREE.MeshStandardMaterial({
        color: '#8f6942',
        roughness: 0.72,
      });
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(sw * 1.18, boardH, sh * 1.16),
        boardMat,
      );
      board.position.y = boardH * 0.5;
      board.castShadow = true;
      board.receiveShadow = true;
      this.envGroup.add(board);

      const sheet = new THREE.Mesh(this.makeCurvedSheetGeometry(sw, sh), sheetMat);
      sheet.rotation.x = -Math.PI * 0.5;
      sheet.position.y = this.basePageY;
      sheet.receiveShadow = true;
      sheet.castShadow = true;
      this.envGroup.add(sheet);

      // 4 angled drafting tape strips
      const tapeMat = new THREE.MeshStandardMaterial({
        color: '#e8dec2',
        roughness: 0.84,
        transparent: true,
        opacity: 0.76,
      });
      const tapeGeo = new THREE.BoxGeometry(0.72, 0.01, 0.22);
      const corners: Array<[number, number, number]> = [
        [-sw * 0.48, -sh * 0.48, 0.78],
        [sw * 0.48, -sh * 0.48, -0.78],
        [-sw * 0.48, sh * 0.48, -0.78],
        [sw * 0.48, sh * 0.48, 0.78],
      ];
      for (const [cx, cz, rot] of corners) {
        const tape = new THREE.Mesh(tapeGeo, tapeMat);
        tape.position.set(cx, this.basePageY + 0.018, cz);
        tape.rotation.y = rot;
        this.envGroup.add(tape);
      }

      // 2 bulldog binder clips at top edge (clamping cleanly outside paper drawing area)
      const cL = createBulldogClip3D();
      cL.position.set(-sw * 0.28, boardH + 0.015, -sh * 0.5 - 0.12);
      this.envGroup.add(cL);
      const cR = createBulldogClip3D();
      cR.position.set(sw * 0.28, boardH + 0.015, -sh * 0.5 - 0.12);
      this.envGroup.add(cR);

      if (showProps) {
        // Wooden millimeter drafting ruler along bottom board margin
        const ruler = new THREE.Mesh(
          new THREE.BoxGeometry(sw * 0.86, 0.045, 0.34),
          new THREE.MeshStandardMaterial({ color: '#d8b683', roughness: 0.58 }),
        );
        ruler.position.set(0, boardH + 0.025, sh * 0.5 + 0.28);
        ruler.rotation.y = -0.025;
        ruler.castShadow = true;
        this.envGroup.add(ruler);

        // Blending stump (tortillón)
        const stump = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.008, 1.55, 10),
          new THREE.MeshStandardMaterial({ color: '#dfd9cc', roughness: 0.94 }),
        );
        stump.position.set(sw * 0.5 + 0.32, boardH + 0.055, sh * 0.14);
        stump.rotation.set(Math.PI * 0.5, 0, -0.22);
        stump.castShadow = true;
        this.envGroup.add(stump);
      }
    } else if (env === 'open_journal') {
      const coverT = 0.085;
      const stackH = 0.24;
      this.basePageY = coverT + stackH + 0.008;

      // Rich saddle-leather hardcover framing double-page spread
      const leather = new THREE.MeshStandardMaterial({
        color: '#3f2218',
        roughness: 0.68,
        metalness: 0.04,
      });
      const cover = new THREE.Mesh(
        new THREE.BoxGeometry(sw * 2 + 0.38, coverT, sh + 0.36),
        leather,
      );
      cover.position.set(-sw * 0.5 - 0.015, coverT * 0.5, 0);
      cover.castShadow = true;
      cover.receiveShadow = true;
      this.envGroup.add(cover);

      // Left & right page blocks placed symmetrically side-by-side across the spine
      const edgeMat = new THREE.MeshStandardMaterial({ map: this.pageEdgeTex, color: paperHex, roughness: 0.92 });
      const stubMat = new THREE.MeshStandardMaterial({ color: paperHex, roughness: 0.9 });
      const lBlock = new THREE.Mesh(
        new THREE.BoxGeometry(sw, stackH, sh),
        [edgeMat, edgeMat, stubMat, stubMat, edgeMat, edgeMat],
      );
      lBlock.position.set(-sw - 0.03, coverT + stackH * 0.5, 0);
      lBlock.castShadow = true;
      lBlock.receiveShadow = true;
      this.envGroup.add(lBlock);

      const rBlock = new THREE.Mesh(
        new THREE.BoxGeometry(sw, stackH, sh),
        [edgeMat, edgeMat, stubMat, stubMat, edgeMat, edgeMat],
      );
      rBlock.position.set(0, coverT + stackH * 0.5, 0);
      rBlock.castShadow = true;
      rBlock.receiveShadow = true;
      this.envGroup.add(rBlock);

      // Left arched dot-grid companion page (clamped >= 0 to avoid Math.pow(-eps) NaN!)
      const lGeo = new THREE.PlaneGeometry(sw, sh, 20, 14);
      const lPos = lGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < lPos.count; i++) {
        const px = Math.max(0, Math.min(1, 0.5 - lPos.getX(i) / sw));
        const py = Math.max(0, Math.min(1, 0.5 - lPos.getY(i) / sh));
        lPos.setZ(i, Math.sin(Math.pow(px, 0.65) * Math.PI * 0.92) * 0.14 + Math.max(0, px - 0.7) * Math.max(0, py - 0.7) * 0.12);
      }
      lGeo.computeVertexNormals();
      const leftMat = new THREE.MeshStandardMaterial({
        map: makeLeftDotPageTexture(paperHex, isDarkPaper),
        roughness: 0.90,
      });
      const lSheet = new THREE.Mesh(lGeo, leftMat);
      lSheet.rotation.x = -Math.PI * 0.5;
      lSheet.position.set(-sw - 0.03, this.basePageY, 0);
      lSheet.receiveShadow = true;
      lSheet.castShadow = true;
      this.envGroup.add(lSheet);

      // Right live drawing sheet centered at (0, 0)
      const rSheet = new THREE.Mesh(this.makeCurvedSheetGeometry(sw, sh), sheetMat);
      rSheet.rotation.x = -Math.PI * 0.5;
      rSheet.position.set(0, this.basePageY, 0);
      rSheet.receiveShadow = true;
      rSheet.castShadow = true;
      this.envGroup.add(rSheet);

      // Crimson silk ribbon bookmark centered inside the spine gutter (flush with page bottom, clear of curved pages)
      const ribbon = new THREE.Mesh(
        new THREE.BoxGeometry(0.052, 0.012, sh * 0.90),
        new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.65 }),
      );
      ribbon.position.set(-sw * 0.5 - 0.015, this.basePageY + 0.026, sh * 0.05);
      ribbon.rotation.y = 0;
      ribbon.castShadow = true;
      this.envGroup.add(ribbon);
    } else {
      // clipboard_wood
      const boardT = 0.14;
      this.basePageY = boardT + 0.015;
      const clipBoard = new THREE.Mesh(
        new THREE.BoxGeometry(sw + 0.55, boardT, sh + 0.85),
        new THREE.MeshStandardMaterial({ color: '#aa7a4c', roughness: 0.54 }),
      );
      clipBoard.position.set(0, boardT * 0.5, -0.12);
      clipBoard.castShadow = true;
      clipBoard.receiveShadow = true;
      this.envGroup.add(clipBoard);

      const sheet = new THREE.Mesh(this.makeCurvedSheetGeometry(sw, sh), sheetMat);
      sheet.rotation.x = -Math.PI * 0.5;
      sheet.position.y = this.basePageY;
      sheet.receiveShadow = true;
      sheet.castShadow = true;
      this.envGroup.add(sheet);

      // Brushed steel spring clipboard clamp at top edge
      const steel = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.92 });
      const clampBase = new THREE.Mesh(new THREE.BoxGeometry(sw * 0.46, 0.08, 0.34), steel);
      clampBase.position.set(0, boardT + 0.055, -sh * 0.5 - 0.16);
      clampBase.castShadow = true;
      this.envGroup.add(clampBase);
      const clampJaw = new THREE.Mesh(new THREE.BoxGeometry(sw * 0.42, 0.05, 0.28), steel);
      clampJaw.position.set(0, boardT + 0.12, -sh * 0.5 - 0.09);
      clampJaw.rotation.x = 0.14;
      clampJaw.castShadow = true;
      this.envGroup.add(clampJaw);
    }
  }

  /**
   * Builds the desk pencil rack independently from `envGroup` so toggling
   * `color_pencil` or switching palettes never rebuilds `sheetTex`.
   */
  private rebuildPencilRack(
    env: SketchEnvironment3D,
    showProps: boolean,
    usesColor: boolean,
    paletteHexes: string[],
    isPortrait: boolean,
  ): void {
    disposeObject3DTree(this.colorRackGroup);
    this.colorRackGroup.clear();
    this.rackSlots = [];
    if (!showProps) return;

    const sw = this.sheetW;
    const sh = this.sheetH;

    if (usesColor && paletteHexes.length >= 2) {
      const count = paletteHexes.length;
      const scale = isPortrait ? 0.56 : 0.64;
      const r = 0.088 * scale;
      const totalLen = (0.34 + 2.65 + 0.24 + 0.19) * scale;
      const pitch = isPortrait ? 0.132 : 0.175;
      const span = (count - 1) * pitch;

      // Slim dark walnut rest bar cradling the colored pencils cleanly
      const barH = 0.036;
      const barMat = new THREE.MeshStandardMaterial({
        color: '#2d2018',
        roughness: 0.62,
        metalness: 0.04,
      });
      const slotMat = new THREE.MeshStandardMaterial({ color: '#140f0b', roughness: 0.85 });

      if (isPortrait) {
        // Horizontal rack in the clean desk band above the sketchbook (never collides with bottom overlay text)
        const xCenter = env === 'open_journal' ? -sw * 0.32 : 0;
        const tipX = xCenter - totalLen * 0.5;
        const zClear = env === 'clipboard_wood' ? 1.08 : env === 'giant_poster' ? 0.98 : 0.92;
        const zCenter = -sh * 0.5 - zClear;

        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, barH, span + 0.24), barMat);
        bar.position.set(tipX + totalLen * 0.58, barH * 0.5, zCenter);
        bar.castShadow = true;
        bar.receiveShadow = true;
        this.colorRackGroup.add(bar);

        const slotGeo = new THREE.BoxGeometry(0.15, 0.008, r * 1.15);
        for (let i = 0; i < count; i++) {
          const pz = zCenter - span * 0.5 + i * pitch;
          const groove = new THREE.Mesh(slotGeo, slotMat);
          groove.position.set(tipX + totalLen * 0.58, barH + 0.002, pz);
          this.colorRackGroup.add(groove);

          const hex = paletteHexes[i];
          const pencil = createHexPencil3D(hex, hex, scale);
          pencil.position.set(tipX, barH + r, pz);
          // Rotate local +Y shaft along +X (tips pointing neatly left)
          pencil.rotation.set(0, 0, -Math.PI * 0.5);
          this.colorRackGroup.add(pencil);
          this.rackSlots.push({ group: pencil, paletteIdx: i });
        }
        return;
      }

      const tipZ = env === 'sketchbook_spiral' ? -sh * 0.48 : -sh * 0.36;
      const spiralWideClear = env === 'sketchbook_spiral' && sh * 0.80 - 0.54 < totalLen;
      const xStart =
        env === 'giant_poster'
          ? sw * 0.5 + 0.56
          : env === 'clipboard_wood'
            ? sw * 0.5 + 0.48
            : spiralWideClear
              ? sw * 0.5 + 1.14
              : sw * 0.5 + 0.46;
      const xCenter = xStart + span * 0.5;

      const bar = new THREE.Mesh(new THREE.BoxGeometry(span + 0.30, barH, 0.14), barMat);
      bar.position.set(xCenter, barH * 0.5, tipZ + totalLen * 0.58);
      bar.castShadow = true;
      bar.receiveShadow = true;
      this.colorRackGroup.add(bar);

      // Subtle slot grooves under each pencil so picked-up empty slots read clearly
      const slotGeo = new THREE.BoxGeometry(r * 1.15, 0.008, 0.15);
      for (let i = 0; i < count; i++) {
        const px = xCenter - span * 0.5 + i * pitch;
        const groove = new THREE.Mesh(slotGeo, slotMat);
        groove.position.set(px, barH + 0.002, tipZ + totalLen * 0.58);
        this.colorRackGroup.add(groove);

        const hex = paletteHexes[i];
        const pencil = createHexPencil3D(hex, hex, scale);
        pencil.position.set(px, barH + r, tipZ);
        pencil.rotation.set(Math.PI * 0.5, 0, 0);
        this.colorRackGroup.add(pencil);
        this.rackSlots.push({ group: pencil, paletteIdx: i });
      }
      return;
    }

    // Classic monochrome studio spare pencil props matching each environment
    if (env === 'sketchbook_spiral') {
      const pen6b = createHexPencil3D('#1f2937', '#101216', 0.96);
      pen6b.position.set(sw * 0.5 + 0.55, 0.088, -sh * 0.30);
      pen6b.rotation.set(Math.PI * 0.5, 0, 0.14);
      this.colorRackGroup.add(pen6b);

      const pen2h = createHexPencil3D('#2563eb', '#334155', 0.92);
      pen2h.position.set(sw * 0.5 + 0.88, 0.088, -sh * 0.16);
      pen2h.rotation.set(Math.PI * 0.5, 0, -0.09);
      this.colorRackGroup.add(pen2h);
    } else if (env === 'open_journal') {
      const spare = createHexPencil3D('#78350f', '#1c1917', 0.94);
      spare.position.set(sw * 0.5 + 0.54, 0.088, 0.2);
      spare.rotation.set(Math.PI * 0.5, 0, -0.18);
      this.colorRackGroup.add(spare);
    } else if (env === 'clipboard_wood') {
      const spare = createHexPencil3D('#eab308', '#1f2937', 0.94);
      spare.position.set(sw * 0.5 + 0.62, 0.088, 0.25);
      spare.rotation.set(Math.PI * 0.5, 0, 0.12);
      this.colorRackGroup.add(spare);
    }
  }

  public render(opts: {
    targetCanvas: HTMLCanvasElement;
    drawingCanvas: HTMLCanvasElement;
    drawingDirty: boolean;
    env: SketchEnvironment3D;
    deskSurface: SketchDeskSurface;
    cameraMode: SketchCameraMode;
    cameraZoom: number;
    bgOverrideHex: string;
    paperHex: string;
    isDarkPaper: boolean;
    aspect: number;
    showProps: boolean;
    showPencil: boolean;
    hasStrokes: boolean;
    usesColor?: boolean;
    paletteHexes?: string[];
    activePaletteIdx?: number;
    pencilBarrelHex: string;
    pencilLeadHex: string;
    tipNormX: number;
    tipNormY: number;
    pencilLift: number;
    velX?: number;
    velY?: number;
    speedNorm?: number;
    rawP: number;
    timeSec: number;
    isPreview: boolean;
  }): void {
    const w = opts.targetCanvas.width;
    const h = opts.targetCanvas.height;
    if (this.renderer.domElement.width !== w || this.renderer.domElement.height !== h) {
      this.renderer.setSize(w, h, false);
    }

    // Update desk material & background color (honoring Auto-vs-Fixed color override)
    const hasCustomBg = Boolean(opts.bgOverrideHex && opts.bgOverrideHex !== 'auto');
    const deskKey = `${opts.deskSurface}|${hasCustomBg ? opts.bgOverrideHex : 'auto'}`;
    if (deskKey !== this.lastDeskKey) {
      const spec = DESK_SPECS[opts.deskSurface];
      if (hasCustomBg) {
        this.deskMat.map = null;
        this.deskMat.color.set(opts.bgOverrideHex);
        this.deskMat.roughness = 0.78;
        this.scene.background = new THREE.Color(opts.bgOverrideHex);
        this.scene.fog = new THREE.Fog(opts.bgOverrideHex, 18, 42);
      } else {
        this.deskMat.map = this.getDeskTexture(opts.deskSurface);
        this.deskMat.color.set('#ffffff');
        this.deskMat.roughness = spec.roughness;
        this.scene.background = new THREE.Color(spec.bg);
        this.scene.fog = new THREE.Fog(spec.fog, 18, 42);
      }
      this.deskMat.needsUpdate = true;
      this.lastDeskKey = deskKey;
    }

    const isPortrait = h > w * 1.1;
    const usesColor = Boolean(opts.usesColor);
    const paletteHexes = opts.paletteHexes ?? [];
    const activePaletteIdx = opts.activePaletteIdx ?? -1;
    const paletteKey = usesColor ? paletteHexes.join(',') : '';

    // Rebuild 3D geometry AND recreate CanvasTexture whenever env, aspect, tex dims, paper or props change
    const buildKey = `${opts.env}|${opts.aspect.toFixed(3)}|${opts.drawingCanvas.width}x${opts.drawingCanvas.height}|${opts.paperHex}|${opts.isDarkPaper ? 1 : 0}|${opts.showProps ? 1 : 0}`;
    if (buildKey !== this.lastBuildKey) {
      this.rebuildEnvironment(
        opts.env,
        opts.aspect,
        opts.paperHex,
        opts.isDarkPaper,
        opts.showProps,
        opts.drawingCanvas,
      );
      this.lastBuildKey = buildKey;
    } else if (opts.drawingDirty && this.sheetTex) {
      this.sheetTex.needsUpdate = true;
    }

    // Rebuild pencil rack separately so toggling color mode never destroys `sheetTex`
    const rackKey = `${opts.env}|${this.sheetW.toFixed(3)}|${this.sheetH.toFixed(3)}|${opts.showProps ? 1 : 0}|${usesColor ? 1 : 0}|${isPortrait ? 1 : 0}|${paletteKey}`;
    if (rackKey !== this.lastRackKey) {
      this.rebuildPencilRack(opts.env, opts.showProps, usesColor, paletteHexes, isPortrait);
      this.lastRackKey = rackKey;
    }

    // Ensure active 3D pencil rig exists and update its barrel/lead colors IN-PLACE
    if (!this.pencilRig) {
      this.pencilRig = createHexPencilRig(opts.pencilBarrelHex, opts.pencilLeadHex, 1.0);
      this.pencilBarrelHex = opts.pencilBarrelHex;
      this.pencilLeadHex = opts.pencilLeadHex;
      this.scene.add(this.pencilRig.group);
    } else {
      if (this.pencilBarrelHex !== opts.pencilBarrelHex) {
        this.pencilRig.bodyMat.color.set(opts.pencilBarrelHex);
        this.pencilBarrelHex = opts.pencilBarrelHex;
      }
      if (this.pencilLeadHex !== opts.pencilLeadHex) {
        this.pencilRig.leadMat.color.set(opts.pencilLeadHex);
        this.pencilLeadHex = opts.pencilLeadHex;
      }
    }

    // Track brief lift-and-swap animation when changing colored pencil hue
    const isSeek =
      opts.isPreview ||
      this.lastRenderTimeSec < 0 ||
      opts.timeSec < this.lastRenderTimeSec ||
      Math.abs(opts.timeSec - this.lastRenderTimeSec) > 0.35;
    if (isSeek) {
      this.swapLift = 0;
    } else {
      const dt = Math.max(0, Math.min(0.1, opts.timeSec - this.lastRenderTimeSec));
      this.swapLift = Math.max(0, this.swapLift - dt * 3.8);
      if (
        usesColor &&
        opts.hasStrokes &&
        this.lastActivePaletteIdx >= 0 &&
        activePaletteIdx >= 0 &&
        activePaletteIdx !== this.lastActivePaletteIdx
      ) {
        this.swapLift = 1.0;
      }
    }
    this.lastRenderTimeSec = opts.timeSec;
    this.lastActivePaletteIdx = activePaletteIdx;
    const swapArc = Math.sin(this.swapLift * Math.PI) * 0.72 * Math.min(1, Math.max(0, opts.pencilLift * 4));

    const showLivePencil =
      opts.showPencil && !opts.isPreview && opts.rawP > 0 && opts.rawP < 0.996 && opts.hasStrokes;
    this.pencilRig.group.visible = showLivePencil;

    // Hide the active color's slot in the rack while the artist is actively holding that pencil
    for (let i = 0; i < this.rackSlots.length; i++) {
      const slot = this.rackSlots[i];
      slot.group.visible = !(showLivePencil && usesColor && slot.paletteIdx === activePaletteIdx);
    }

    const totalLift = opts.pencilLift + swapArc;
    const tipX = (opts.tipNormX - 0.5) * this.sheetW;
    const tipZ = (opts.tipNormY - 0.5) * this.sheetH;
    const tipY = this.basePageY + this.getArchOffset(opts.tipNormX, opts.tipNormY) + totalLift * 0.65;
    if (showLivePencil) {
      this.pencilRig.group.position.set(tipX, tipY, tipZ);
      // Classic right-handed grip with softer wobble (zeroed when lifted/stopped) & gentle velocity lean
      const penDown = Math.max(0, 1 - totalLift * 1.45);
      const speedNorm = Math.max(0, Math.min(1, opts.speedNorm ?? 0));
      const wob = Math.sin(opts.timeSec * 12.5) * (0.018 * penDown * speedNorm);
      const biasZ = THREE.MathUtils.clamp((opts.velX ?? 0) * 0.14, -0.18, 0.18);
      const biasX = THREE.MathUtils.clamp(-(opts.velY ?? 0) * 0.14, -0.18, 0.18);
      const swapTilt = -swapArc * 0.24;
      this.pencilRig.group.rotation.set(
        -0.34 + biasX + wob * 0.6,
        0.16,
        -0.62 + biasZ + swapTilt + wob,
      );
    }

    // Parametric camera framing guaranteeing clean top/bottom title margins on 9:16, 1:1, and 16:9
    const canvasAspect = w / Math.max(1, h);
    this.camera.aspect = canvasAspect;
    this.camera.updateProjectionMatrix();

    const tanHalfV = Math.tan(THREE.MathUtils.degToRad(36 * 0.5));
    const tanHalfH = tanHalfV * canvasAspect;
    const fillH = isPortrait ? 0.39 : 0.49;
    const fillW = isPortrait ? 0.78 : 0.72;
    const showColorRack = opts.showProps && usesColor && paletteHexes.length >= 2;
    const rackSpan = showColorRack ? (paletteHexes.length - 1) * 0.175 : 0;
    const spiralWideClear = opts.env === 'sketchbook_spiral' && this.sheetH * 0.80 - 0.54 < 3.42 * 0.64;
    const extraRackW =
      showColorRack && !isPortrait
        ? Math.max(0.75, (spiralWideClear ? 1.14 : 0.46) + rackSpan - 0.55)
        : 0;
    const frameW =
      (opts.env === 'open_journal'
        ? this.sheetW * 2.08
        : opts.env === 'sketchbook_spiral'
          ? this.sheetW + 1.2
          : this.sheetW * 1.16) + extraRackW;
    const distByH = (this.sheetH * 0.5) / (tanHalfV * fillH);
    const distByW = (frameW * 0.5) / (tanHalfH * fillW);
    const heroDist = Math.max(distByH, distByW) / Math.max(0.55, opts.cameraZoom);

    const lookCenter = new THREE.Vector3(
      opts.env === 'open_journal'
        ? -this.sheetW * 0.14 + extraRackW * 0.28
        : extraRackW * 0.32,
      this.basePageY,
      isPortrait ? (showColorRack ? 0.52 : 0.34) : 0.28,
    );

    if (opts.isPreview || opts.cameraMode === 'overhead_desk') {
      const drift = opts.isPreview ? 0 : Math.sin(opts.timeSec * 0.35) * 0.14;
      this.camera.position.set(lookCenter.x + drift, heroDist * 0.99, lookCenter.z + heroDist * 0.11);
      this.camera.lookAt(lookCenter);
    } else if (opts.cameraMode === 'hero_angle') {
      const sway = Math.sin(opts.timeSec * 0.32) * 0.24;
      this.camera.position.set(lookCenter.x - 1.55 + sway, heroDist * 0.80, lookCenter.z + heroDist * 0.60);
      this.camera.lookAt(lookCenter);
    } else if (opts.cameraMode === 'orbit_reveal') {
      const ang = -0.46 + opts.rawP * 0.92;
      const dist = heroDist * (0.94 + 0.06 * Math.sin(opts.rawP * Math.PI));
      this.camera.position.set(
        lookCenter.x + Math.sin(ang) * dist * 0.48,
        dist * 0.82,
        lookCenter.z + Math.cos(ang) * dist * 0.56,
      );
      this.camera.lookAt(lookCenter);
    } else {
      // artist_macro (default): silky C2-continuous motorized slider glide (zero stroke-jump shaking!)
      // Never snaps to raw pencil coordinates; frames the entire drawing gracefully from start to finish.
      const p = Math.max(0, Math.min(1, opts.rawP));
      const smoother = (a: number, b: number, x: number) => {
        const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
        return t * t * t * (t * (t * 6 - 15) + 10);
      };
      const u = smoother(0.0, 0.90, p);
      // Smooth quadratic Bezier camera slider arc: gentle 3/4 start -> subtle right-center -> clean hero overhead
      const p0 = new THREE.Vector3(lookCenter.x - 0.95, heroDist * 0.76, lookCenter.z + heroDist * 0.44);
      const p1 = new THREE.Vector3(lookCenter.x + 0.65, heroDist * 0.89, lookCenter.z + heroDist * 0.34);
      const p2 = new THREE.Vector3(lookCenter.x, heroDist * 0.98, lookCenter.z + heroDist * 0.20);
      const inv = 1 - u;
      this.camera.position.set(
        inv * inv * p0.x + 2 * inv * u * p1.x + u * u * p2.x,
        inv * inv * p0.y + 2 * inv * u * p1.y + u * u * p2.y,
        inv * inv * p0.z + 2 * inv * u * p1.z + u * u * p2.z,
      );
      const tStart = new THREE.Vector3(lookCenter.x, this.basePageY, lookCenter.z - 0.14);
      const curTarget = tStart.lerp(lookCenter, smoother(0.0, 0.75, p));
      this.camera.lookAt(curTarget);
    }

    this.renderer.render(this.scene, this.camera);
    const ctx2d = opts.targetCanvas.getContext('2d');
    if (ctx2d) {
      ctx2d.clearRect(0, 0, w, h);
      ctx2d.drawImage(this.renderer.domElement, 0, 0, w, h);
    }
  }

  public dispose(): void {
    disposeSceneAndRenderer({
      scene: this.scene,
      renderer: this.renderer,
      sharedTextures: [
        ...this.deskTexMap.values(),
        this.pageEdgeTex,
        ...(this.sheetTex ? [this.sheetTex] : []),
      ],
    });
    this.deskTexMap.clear();
    this.rackSlots = [];
    this.pencilRig = null;
    this.envRT.dispose();
    this.pmrem.dispose();
    this.sheetTex = null;
  }
}
