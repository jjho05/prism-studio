import * as THREE from 'three';
import { drawScene3dTextOverlay } from '../../../shared/overlay3d';
import {
  applyPerspectiveCameraFraming,
  type CameraFramingPreset,
} from '../../../shared/StudioCameraControl';
import { disposeSceneAndRenderer } from '../../../shared/threeDispose';
import type {
  BrushPose3D,
  CanvasAspect,
  PaintStyle,
  PaletteAnchorsLocal,
  PaletteMixState,
  PaletteSwatch,
  SceneEnvironment,
  StudioConfig,
  TimelinePhase,
} from '../types/paint';

const PAINT_CAMERA_PRESETS: Record<CanvasAspect, CameraFramingPreset> = {
  // Consistent vertical breathing room across 9:16, 1:1, and 16:9 so easel + tray + palette + titles never crowd/clip
  '9:16': { fov: 42, lookY: -0.34, offsetY: 0.30, offsetZ: 9.25 },
  '1:1': { fov: 42, lookY: -0.18, offsetY: 0.24, offsetZ: 8.35 },
  '16:9': { fov: 42, lookY: -0.16, offsetY: 0.22, offsetZ: 7.95 },
};

const DEFAULT_STUDIO_SWATCHES: PaletteSwatch[] = [
  { id: 0, rgb: [244, 240, 232], hex: '#f4f0e8', weight: 0.16 },
  { id: 1, rgb: [234, 179, 8], hex: '#eab308', weight: 0.12 },
  { id: 2, rgb: [217, 119, 6], hex: '#d97706', weight: 0.13 },
  { id: 3, rgb: [190, 48, 56], hex: '#be3038', weight: 0.12 },
  { id: 4, rgb: [42, 130, 88], hex: '#2a8258', weight: 0.11 },
  { id: 5, rgb: [29, 78, 216], hex: '#1d4ed8', weight: 0.14 },
  { id: 6, rgb: [92, 62, 42], hex: '#5c3e2a', weight: 0.11 },
  { id: 7, rgb: [20, 22, 28], hex: '#14161c', weight: 0.11 },
];

// Local coordinates (palette XY plane, face normal +Z) for the 8 impasto mounds around the outer rim
const PALETTE_DAB_LOCAL_COORDS: ReadonlyArray<{ x: number; y: number; rot: number }> = [
  { x: -0.78, y: 0.26, rot: 0.3 },
  { x: -0.46, y: 0.50, rot: 1.1 },
  { x: -0.06, y: 0.57, rot: 0.7 },
  { x: 0.34, y: 0.53, rot: 2.0 },
  { x: 0.69, y: 0.38, rot: 1.5 },
  { x: 0.87, y: 0.08, rot: 2.4 },
  { x: 0.79, y: -0.25, rot: 0.4 },
  { x: 0.48, y: -0.45, rot: 1.9 },
];
const PALETTE_PUDDLE_LOCAL = { x: 0.06, y: -0.04, z: 0.056 };

function createSeededRand(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createWoodTexture(): THREE.CanvasTexture {
  const rand = createSeededRand(101);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b98856';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 240; i++) {
    const x = rand() * 512;
    const w = 1 + rand() * 3.5;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(92, 54, 24, 0.16)' : 'rgba(235, 198, 152, 0.14)';
    ctx.fillRect(x, 0, w, 512);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPaletteWoodTextures(): {
  colorTex: THREE.CanvasTexture;
  bumpTex: THREE.CanvasTexture;
  roughTex: THREE.CanvasTexture;
} {
  const rand = createSeededRand(777);
  const size = 512;

  const colorC = document.createElement('canvas');
  colorC.width = size;
  colorC.height = size;
  const cCtx = colorC.getContext('2d')!;

  const bumpC = document.createElement('canvas');
  bumpC.width = size;
  bumpC.height = size;
  const bCtx = bumpC.getContext('2d')!;

  const roughC = document.createElement('canvas');
  roughC.width = size;
  roughC.height = size;
  const rCtx = roughC.getContext('2d')!;

  // Warm seasoned birch/walnut base gradient
  const baseGrad = cCtx.createLinearGradient(0, 0, size, size);
  baseGrad.addColorStop(0, '#c69362');
  baseGrad.addColorStop(0.5, '#b27b48');
  baseGrad.addColorStop(1, '#8c5a30');
  cCtx.fillStyle = baseGrad;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#929292';
  rCtx.fillRect(0, 0, size, size);

  // Curved organic grain lines sweeping along the kidney contour
  const knot1 = { x: 168, y: 245, r: 34 };
  const knot2 = { x: 378, y: 170, r: 24 };
  const evalWarp = (x: number, y: number): number => {
    let dy = Math.sin(x * 0.012) * 14 + Math.cos(x * 0.025 + y * 0.008) * 6;
    const d1 = Math.hypot(x - knot1.x, y - knot1.y);
    if (d1 < knot1.r * 3.2) {
      dy += ((y - knot1.y) / (d1 + 12)) * Math.exp(-d1 / (knot1.r * 1.4)) * 28;
    }
    const d2 = Math.hypot(x - knot2.x, y - knot2.y);
    if (d2 < knot2.r * 3.0) {
      dy += ((y - knot2.y) / (d2 + 12)) * Math.exp(-d2 / (knot2.r * 1.3)) * 18;
    }
    return dy;
  };

  for (let row = -20; row < size + 40; row += 3) {
    const shade = rand();
    const dark = shade > 0.45;
    cCtx.strokeStyle = dark
      ? `rgba(74, 41, 18, ${0.11 + rand() * 0.14})`
      : `rgba(232, 194, 148, ${0.08 + rand() * 0.10})`;
    cCtx.lineWidth = 1.2 + rand() * 2.4;
    cCtx.beginPath();
    bCtx.strokeStyle = dark ? 'rgba(64, 64, 64, 0.25)' : 'rgba(180, 180, 180, 0.20)';
    bCtx.lineWidth = cCtx.lineWidth * 0.9;
    bCtx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const y = row + evalWarp(x, row);
      if (x === 0) {
        cCtx.moveTo(x, y);
        bCtx.moveTo(x, y);
      } else {
        cCtx.lineTo(x, y);
        bCtx.lineTo(x, y);
      }
    }
    cCtx.stroke();
    bCtx.stroke();
  }

  // Subtle wood knots
  for (const k of [knot1, knot2]) {
    const kg = cCtx.createRadialGradient(k.x, k.y, 2, k.x, k.y, k.r);
    kg.addColorStop(0, 'rgba(54, 28, 12, 0.72)');
    kg.addColorStop(0.5, 'rgba(92, 52, 24, 0.34)');
    kg.addColorStop(1, 'rgba(140, 88, 48, 0)');
    cCtx.fillStyle = kg;
    cCtx.beginPath();
    cCtx.ellipse(k.x, k.y, k.r * 1.15, k.r * 0.72, 0.2, 0, Math.PI * 2);
    cCtx.fill();

    const bg = bCtx.createRadialGradient(k.x, k.y, 2, k.x, k.y, k.r);
    bg.addColorStop(0, 'rgba(40, 40, 40, 0.5)');
    bg.addColorStop(1, 'rgba(128, 128, 128, 0)');
    bCtx.fillStyle = bg;
    bCtx.beginPath();
    bCtx.arc(k.x, k.y, k.r, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Translucent linseed-oil patina sheen in central mixing zone (darker + glossier)
  const patina = cCtx.createRadialGradient(size * 0.53, size * 0.52, 18, size * 0.53, size * 0.52, 155);
  patina.addColorStop(0, 'rgba(84, 52, 26, 0.26)');
  patina.addColorStop(0.55, 'rgba(116, 78, 42, 0.14)');
  patina.addColorStop(1, 'rgba(0, 0, 0, 0)');
  cCtx.fillStyle = patina;
  cCtx.fillRect(0, 0, size, size);

  const rPatina = rCtx.createRadialGradient(size * 0.53, size * 0.52, 20, size * 0.53, size * 0.52, 165);
  rPatina.addColorStop(0, 'rgba(46, 46, 46, 0.72)');
  rPatina.addColorStop(0.7, 'rgba(90, 90, 90, 0.4)');
  rPatina.addColorStop(1, 'rgba(146, 146, 146, 0)');
  rCtx.fillStyle = rPatina;
  rCtx.fillRect(0, 0, size, size);

  const colorTex = new THREE.CanvasTexture(colorC);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = 4;
  const bumpTex = new THREE.CanvasTexture(bumpC);
  bumpTex.anisotropy = 4;
  const roughTex = new THREE.CanvasTexture(roughC);
  roughTex.anisotropy = 4;
  return { colorTex, bumpTex, roughTex };
}

function createLinenWeaveTextures(): {
  bumpTex: THREE.CanvasTexture;
  roughTex: THREE.CanvasTexture;
} {
  const size = 256;
  const bC = document.createElement('canvas');
  bC.width = size;
  bC.height = size;
  const bCtx = bC.getContext('2d')!;
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);

  const rC = document.createElement('canvas');
  rC.width = size;
  rC.height = size;
  const rCtx = rC.getContext('2d')!;
  rCtx.fillStyle = '#c4c4c4';
  rCtx.fillRect(0, 0, size, size);

  // Subtle woven warp/weft canvas tooth
  for (let y = 0; y < size; y += 4) {
    const shade = y % 8 === 0 ? 'rgba(210,210,210,0.22)' : 'rgba(60,60,60,0.18)';
    bCtx.fillStyle = shade;
    bCtx.fillRect(0, y, size, 2);
    rCtx.fillStyle = y % 8 === 0 ? 'rgba(220,220,220,0.15)' : 'rgba(140,140,140,0.12)';
    rCtx.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += 4) {
    const shade = x % 8 === 0 ? 'rgba(220,220,220,0.22)' : 'rgba(55,55,55,0.18)';
    bCtx.fillStyle = shade;
    bCtx.fillRect(x, 0, 2, size);
  }

  const bumpTex = new THREE.CanvasTexture(bC);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(4, 4);
  const roughTex = new THREE.CanvasTexture(rC);
  roughTex.wrapS = THREE.RepeatWrapping;
  roughTex.wrapT = THREE.RepeatWrapping;
  roughTex.repeat.set(4, 4);
  return { bumpTex, roughTex };
}

function createBrushHandleWoodTexture(): THREE.CanvasTexture {
  const rand = createSeededRand(303);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#5a2612');
  grad.addColorStop(0.55, '#7c381a');
  grad.addColorStop(1, '#3b180b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 120; i++) {
    const x = rand() * 256;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(28, 10, 4, 0.24)' : 'rgba(196, 118, 66, 0.14)';
    ctx.fillRect(x, 0, 1 + rand() * 2, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createBristleHairTextures(): {
  albedoTex: THREE.CanvasTexture;
  bumpTex: THREE.CanvasTexture;
} {
  const rand = createSeededRand(505);
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f2f0ec';
  ctx.fillRect(0, 0, 128, 128);

  const b = document.createElement('canvas');
  b.width = 128;
  b.height = 128;
  const bCtx = b.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 128, 128);

  for (let i = 0; i < 96; i++) {
    const x = (i / 96) * 128 + (rand() - 0.5) * 1.4;
    const tone = Math.round(196 + rand() * 58);
    ctx.fillStyle = `rgb(${tone}, ${tone}, ${Math.max(180, tone - 4)})`;
    ctx.fillRect(x, 0, 1.1 + rand() * 0.9, 128);

    const bTone = Math.round(60 + rand() * 145);
    bCtx.fillStyle = `rgb(${bTone}, ${bTone}, ${bTone})`;
    bCtx.fillRect(x, 0, 1.0 + rand() * 0.8, 128);
  }

  const albedoTex = new THREE.CanvasTexture(c);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  const bumpTex = new THREE.CanvasTexture(b);
  return { albedoTex, bumpTex };
}

function createStudioWallTexture(): THREE.CanvasTexture {
  const rand = createSeededRand(909);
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

  for (let i = 0; i < 45; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 20 + rand() * 60;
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

/**
 * Builds a classic kidney-shaped artist mixing palette with beveled edges
 * and an elliptical thumb cutout, with normalized UVs so woodgrain curves naturally.
 */
function buildKidneyPaletteGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-1.02, -0.10);
  shape.bezierCurveTo(-1.08, 0.28, -0.78, 0.62, -0.32, 0.69);
  shape.bezierCurveTo(0.22, 0.78, 0.86, 0.66, 1.04, 0.24);
  shape.bezierCurveTo(1.18, -0.12, 1.00, -0.58, 0.56, -0.66);
  shape.bezierCurveTo(0.24, -0.71, 0.02, -0.50, -0.22, -0.50);
  shape.bezierCurveTo(-0.46, -0.50, -0.62, -0.66, -0.84, -0.56);
  shape.bezierCurveTo(-1.00, -0.48, -0.99, -0.30, -1.02, -0.10);

  // Elliptical thumb hole
  const hole = new THREE.Path();
  hole.absellipse(-0.63, -0.24, 0.145, 0.11, 0, Math.PI * 2, true, -0.32);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.044,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 4,
    curveSegments: 36,
  });

  // Normalize UVs across the palette face bounding box so woodgrain & patina align cleanly
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const dx = Math.max(1e-4, bb.max.x - bb.min.x);
  const dy = Math.max(1e-4, bb.max.y - bb.min.y);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) - bb.min.x) / dx, (pos.getY(i) - bb.min.y) / dy);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/** Organic sculpted paint mound geometry with flattened base and swirled impasto peak. */
function buildPaintMoundGeometry(seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.115, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const angle = Math.atan2(y, x);
    const radial = Math.hypot(x, y);
    const wobble =
      1.0 +
      0.16 * Math.sin(angle * 3.0 + seed) +
      0.09 * Math.cos(angle * 5.0 - seed * 1.3);
    x *= wobble * 1.08;
    y *= wobble * 0.90;
    if (z < 0) {
      z = 0; // Flush contact on wooden palette
    } else {
      // Sculpted squeezed-from-tube swirl crest
      const crest = Math.sin(radial * 18.0 + angle + seed) * 0.011;
      z = z * 0.62 + crest;
    }
    pos.setXYZ(i, x, y, Math.max(0, z));
  }
  geo.computeVertexNormals();
  return geo;
}

interface PaintbrushHandle {
  group: THREE.Group;
  tuftPivot: THREE.Group;
  tuftGeo: THREE.BufferGeometry;
  tuftVertexT: Float32Array;
  lastRgb: [number, number, number];
  handleWoodTex: THREE.CanvasTexture;
  hairAlbedoTex: THREE.CanvasTexture;
  hairBumpTex: THREE.CanvasTexture;
}

function createPaintbrushGroup(): PaintbrushHandle {
  const group = new THREE.Group();
  const tipGroup = new THREE.Group();
  tipGroup.rotation.x = Math.PI / 2; // Align +Y along +Z so tip sits at (0,0,0)

  const handleWoodTex = createBrushHandleWoodTexture();
  const { albedoTex: hairAlbedoTex, bumpTex: hairBumpTex } = createBristleHairTextures();

  // Sculpted artist bristle tuft with per-vertex tip-to-base color blend + splay flex pivot
  const tuftPivot = new THREE.Group();
  const tuftProfile = [
    new THREE.Vector2(0.002, 0.0),
    new THREE.Vector2(0.022, 0.03),
    new THREE.Vector2(0.044, 0.09),
    new THREE.Vector2(0.056, 0.16),
    new THREE.Vector2(0.058, 0.24),
    new THREE.Vector2(0.053, 0.30),
  ];
  const tuftGeo = new THREE.LatheGeometry(tuftProfile, 22);
  const posAttr = tuftGeo.attributes.position as THREE.BufferAttribute;
  const vertCount = posAttr.count;
  const colors = new Float32Array(vertCount * 3);
  const tuftVertexT = new Float32Array(vertCount);
  for (let i = 0; i < vertCount; i++) {
    const t = Math.max(0, Math.min(1, posAttr.getY(i) / 0.30));
    tuftVertexT[i] = t;
    colors[i * 3] = 0.86;
    colors[i * 3 + 1] = 0.79;
    colors[i * 3 + 2] = 0.68;
  }
  tuftGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const tuftMat = new THREE.MeshPhysicalMaterial({
    map: hairAlbedoTex,
    bumpMap: hairBumpTex,
    bumpScale: 0.014,
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.02,
    clearcoat: 0.46,
    clearcoatRoughness: 0.22,
  });
  const tuftMesh = new THREE.Mesh(tuftGeo, tuftMat);
  tuftMesh.castShadow = true;
  tuftPivot.add(tuftMesh);
  tipGroup.add(tuftPivot);

  // Crimped metallic ferrule with raised crimp rings
  const ferruleMat = new THREE.MeshStandardMaterial({
    color: 0xe2e7ec,
    metalness: 0.92,
    roughness: 0.20,
  });
  const ferruleMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.054, 0.30, 20), ferruleMat);
  ferruleMesh.position.y = 0.44;
  ferruleMesh.castShadow = true;
  tipGroup.add(ferruleMesh);

  for (const ry of [0.34, 0.46, 0.56]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0575, 0.0055, 8, 22), ferruleMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    tipGroup.add(ring);
  }

  // Turned lacquered hardwood artist handle with classic belly taper
  const handleProfile = [
    new THREE.Vector2(0.055, 0.58),
    new THREE.Vector2(0.064, 0.78),
    new THREE.Vector2(0.061, 1.05),
    new THREE.Vector2(0.048, 1.48),
    new THREE.Vector2(0.032, 1.98),
    new THREE.Vector2(0.020, 2.28),
    new THREE.Vector2(0.001, 2.34),
  ];
  const handleMat = new THREE.MeshPhysicalMaterial({
    map: handleWoodTex,
    roughness: 0.32,
    metalness: 0.04,
    clearcoat: 0.62,
    clearcoatRoughness: 0.22,
  });
  const handleMesh = new THREE.Mesh(new THREE.LatheGeometry(handleProfile, 18), handleMat);
  handleMesh.castShadow = true;
  tipGroup.add(handleMesh);

  group.add(tipGroup);
  return {
    group,
    tuftPivot,
    tuftGeo,
    tuftVertexT,
    lastRgb: [-1, -1, -1],
    handleWoodTex,
    hairAlbedoTex,
    hairBumpTex,
  };
}

function updateBristleVertexColors(handle: PaintbrushHandle, rgb: [number, number, number]): void {
  const [lr, lg, lb] = handle.lastRgb;
  if (
    Math.abs(rgb[0] - lr) < 1 &&
    Math.abs(rgb[1] - lg) < 1 &&
    Math.abs(rgb[2] - lb) < 1
  ) {
    return;
  }
  handle.lastRgb = [rgb[0], rgb[1], rgb[2]];

  const tipCol = new THREE.Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
  const baseCol = new THREE.Color().setRGB(0.86, 0.79, 0.68, THREE.SRGBColorSpace);
  const attr = handle.tuftGeo.attributes.color as THREE.BufferAttribute;
  const vt = handle.tuftVertexT;

  for (let i = 0; i < vt.length; i++) {
    const t = vt[i];
    // Rich saturated wet pigment covering the tip (0..0.46), feathering into natural cream bristles
    const mix = t <= 0.42 ? 0 : t >= 0.82 ? 1 : (t - 0.42) / 0.40;
    const smoothMix = mix * mix * (3 - 2 * mix);
    attr.setXYZ(
      i,
      tipCol.r + (baseCol.r - tipCol.r) * smoothMix,
      tipCol.g + (baseCol.g - tipCol.g) * smoothMix,
      tipCol.b + (baseCol.b - tipCol.b) * smoothMix,
    );
  }
  attr.needsUpdate = true;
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

  // Sculpted 3D wooden artist palette
  private paletteGroup: THREE.Group;
  private paletteBodyMesh: THREE.Mesh;
  private paletteMounds: Array<{ mesh: THREE.Mesh; mat: THREE.MeshPhysicalMaterial }> = [];
  private mixPuddleCanvas: HTMLCanvasElement;
  private mixPuddleCtx: CanvasRenderingContext2D;
  private mixPuddleTex: THREE.CanvasTexture;
  private lastMixDipId = -1;
  private lastMixQuant = -1;
  private paletteWoodTex: THREE.CanvasTexture;
  private paletteBumpTex: THREE.CanvasTexture;
  private paletteRoughTex: THREE.CanvasTexture;
  private cachedAnchors: PaletteAnchorsLocal | null = null;
  private currentPaletteSwatches: PaletteSwatch[] = DEFAULT_STUDIO_SWATCHES;

  private canvasBox: THREE.Mesh;
  private canvasFrontMat: THREE.MeshPhysicalMaterial;
  private linenBumpTex: THREE.CanvasTexture;
  private linenRoughTex: THREE.CanvasTexture;
  private canvasTex: THREE.CanvasTexture | null = null;
  private canvasTexW = 0;
  private canvasTexH = 0;
  private revealPlane: THREE.Mesh;
  private revealMat: THREE.MeshStandardMaterial;

  private brushHandle: PaintbrushHandle;

  private woodTex: THREE.CanvasTexture;
  private wallTex: THREE.CanvasTexture;
  private easelWoodMat: THREE.MeshStandardMaterial;

  private currentEnvKey = '';
  private currentAspect: CanvasAspect = '9:16';
  private lastWorldW = 3.2;
  private lastWorldH = 3.2;
  private lastCameraZoom = 1.0;
  private lastEndGlide = 0;
  private lastStyleKey = '';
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
    this.paletteWoodTex.needsUpdate = true;
    this.paletteBumpTex.needsUpdate = true;
    this.paletteRoughTex.needsUpdate = true;
    this.linenBumpTex.needsUpdate = true;
    this.linenRoughTex.needsUpdate = true;
    this.mixPuddleTex.needsUpdate = true;
    this.brushHandle.handleWoodTex.needsUpdate = true;
    this.brushHandle.hairAlbedoTex.needsUpdate = true;
    this.brushHandle.hairBumpTex.needsUpdate = true;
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
    this.camera.position.set(0.0, 0.22, 8.95);
    this.camera.lookAt(0, -0.26, 0);

    // Neutral balanced studio lighting so painted artwork & glossy impasto mounds read crisply
    const hemi = new THREE.HemisphereLight(0xffffff, 0x303238, 0.96);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfffdf9, 1.76);
    key.position.set(4.0, 5.8, 6.4);
    key.castShadow = true;
    key.shadow.mapSize.width = 2048;
    key.shadow.mapSize.height = 2048;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 24;
    const d = 6.2;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.00045;
    key.shadow.normalBias = 0.018;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xdbeafe, 0.50);
    rim.position.set(-4.5, 2.8, 3.6);
    this.scene.add(rim);

    this.woodTex = createWoodTexture();
    this.wallTex = createStudioWallTexture();
    const palTex = createPaletteWoodTextures();
    this.paletteWoodTex = palTex.colorTex;
    this.paletteBumpTex = palTex.bumpTex;
    this.paletteRoughTex = palTex.roughTex;
    const linen = createLinenWeaveTextures();
    this.linenBumpTex = linen.bumpTex;
    this.linenRoughTex = linen.roughTex;

    // Background atelier wall
    const wallGeo = new THREE.PlaneGeometry(42, 42);
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.wallTex,
      roughness: 0.95,
    });
    this.wallMesh = new THREE.Mesh(wallGeo, wallMat);
    this.wallMesh.position.set(0, 0, -5.2);
    this.wallMesh.receiveShadow = true;
    this.scene.add(this.wallMesh);

    // Easel assembly (tilted slightly back)
    this.easelTiltGroup = new THREE.Group();
    this.easelTiltGroup.rotation.x = -0.14;
    this.easelTiltGroup.position.set(0, -0.08, 0);
    this.scene.add(this.easelTiltGroup);

    this.easelWoodMat = new THREE.MeshStandardMaterial({
      map: this.woodTex,
      roughness: 0.72,
      metalness: 0.02,
    });

    // Dynamic central vertical wooden mast behind canvas (unit height scaled to fit tall canvases!)
    this.mastMesh = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.0, 0.14), this.easelWoodMat);
    this.mastMesh.position.set(0, 0.0, -0.12);
    this.mastMesh.castShadow = true;
    this.mastMesh.receiveShadow = true;
    this.easelTiltGroup.add(this.mastMesh);

    this.topClampMesh = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.24, 0.24), this.easelWoodMat);
    this.topClampMesh.position.set(0, 1.6, -0.02);
    this.topClampMesh.castShadow = true;
    this.easelTiltGroup.add(this.topClampMesh);

    this.legLeftMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.4, 0.14), this.easelWoodMat);
    this.legLeftMesh.position.set(-1.15, -3.2, -0.12);
    this.legLeftMesh.rotation.z = -0.16;
    this.easelTiltGroup.add(this.legLeftMesh);

    this.legRightMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.4, 0.14), this.easelWoodMat);
    this.legRightMesh.position.set(1.15, -3.2, -0.12);
    this.legRightMesh.rotation.z = 0.16;
    this.easelTiltGroup.add(this.legRightMesh);

    this.trayMesh = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.24, 0.44), this.easelWoodMat);
    this.trayMesh.position.set(0, -1.62, 0.09);
    this.trayMesh.castShadow = true;
    this.trayMesh.receiveShadow = true;
    this.easelTiltGroup.add(this.trayMesh);

    const knobMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.45, metalness: 0.15 });
    const knobGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.10, 8);
    knobGeo.rotateX(Math.PI / 2);
    this.knobLeft = new THREE.Mesh(knobGeo, knobMat);
    this.knobLeft.position.set(-0.34, -2.02, 0.02);
    this.knobRight = new THREE.Mesh(knobGeo, knobMat);
    this.knobRight.position.set(0.34, -2.02, 0.02);
    this.easelTiltGroup.add(this.knobLeft, this.knobRight);

    // Sculpted wooden artist mixing palette (replaces the old 5 tray cubes!)
    this.paletteGroup = new THREE.Group();
    const paletteMat = new THREE.MeshPhysicalMaterial({
      map: this.paletteWoodTex,
      bumpMap: this.paletteBumpTex,
      bumpScale: 0.018,
      roughnessMap: this.paletteRoughTex,
      roughness: 0.62,
      metalness: 0.02,
      clearcoat: 0.22,
      clearcoatRoughness: 0.36,
    });
    this.paletteBodyMesh = new THREE.Mesh(buildKidneyPaletteGeometry(), paletteMat);
    this.paletteBodyMesh.castShadow = true;
    this.paletteBodyMesh.receiveShadow = true;
    this.paletteGroup.add(this.paletteBodyMesh);

    // 8 organically sculpted glossy impasto paint mounds around outer rim
    for (let i = 0; i < PALETTE_DAB_LOCAL_COORDS.length; i++) {
      const anchor = PALETTE_DAB_LOCAL_COORDS[i];
      const sw = DEFAULT_STUDIO_SWATCHES[i];
      const mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(sw.hex),
        roughness: 0.24,
        metalness: 0.0,
        clearcoat: 0.72,
        clearcoatRoughness: 0.18,
      });
      const mesh = new THREE.Mesh(buildPaintMoundGeometry(i * 1.7 + 0.4), mat);
      mesh.position.set(anchor.x, anchor.y, 0.052);
      mesh.rotation.z = anchor.rot;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.paletteGroup.add(mesh);
      this.paletteMounds.push({ mesh, mat });
    }

    // Dynamic 256×256 wet-paint mixing puddle disc in the open center of the wooden palette
    this.mixPuddleCanvas = document.createElement('canvas');
    this.mixPuddleCanvas.width = 256;
    this.mixPuddleCanvas.height = 256;
    this.mixPuddleCtx = this.mixPuddleCanvas.getContext('2d')!;
    this.mixPuddleTex = new THREE.CanvasTexture(this.mixPuddleCanvas);
    this.mixPuddleTex.colorSpace = THREE.SRGBColorSpace;
    this.resetMixPuddle();

    const puddleGeo = new THREE.CircleGeometry(0.42, 36);
    puddleGeo.scale(1.12, 0.86, 1);
    const puddleMat = new THREE.MeshPhysicalMaterial({
      map: this.mixPuddleTex,
      transparent: true,
      roughness: 0.18,
      metalness: 0.0,
      clearcoat: 0.86,
      clearcoatRoughness: 0.14,
      depthWrite: false,
    });
    const puddleMesh = new THREE.Mesh(puddleGeo, puddleMat);
    puddleMesh.position.set(PALETTE_PUDDLE_LOCAL.x, PALETTE_PUDDLE_LOCAL.y, PALETTE_PUDDLE_LOCAL.z);
    puddleMesh.receiveShadow = true;
    this.paletteGroup.add(puddleMesh);

    this.easelTiltGroup.add(this.paletteGroup);

    // Stretched Canvas Box with subtle woven linen bump + oil wet sheen
    const sideMat = new THREE.MeshStandardMaterial({ color: 0xeae5da, roughness: 0.86 });
    this.canvasFrontMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.01,
      bumpMap: this.linenBumpTex,
      bumpScale: 0.014,
      roughnessMap: this.linenRoughTex,
      clearcoat: 0.14,
      clearcoatRoughness: 0.36,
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
      roughness: 0.74,
      metalness: 0.01,
    });
    this.revealPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.revealMat);
    this.revealPlane.position.z = 0.043;
    this.easelTiltGroup.add(this.revealPlane);

    // Upgraded 3D Paintbrush inside easel local space
    this.brushHandle = createPaintbrushGroup();
    this.easelTiltGroup.add(this.brushHandle.group);

    this.layoutPaletteAndEasel(this.lastWorldW, this.lastWorldH);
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

  public setPaletteSwatches(swatches: PaletteSwatch[]): void {
    const list = swatches.length > 0 ? swatches : DEFAULT_STUDIO_SWATCHES;
    this.currentPaletteSwatches = list;
    for (let i = 0; i < this.paletteMounds.length; i++) {
      const m = this.paletteMounds[i];
      if (i < list.length) {
        const sw = list[i];
        m.mesh.visible = true;
        m.mat.color.setRGB(sw.rgb[0] / 255, sw.rgb[1] / 255, sw.rgb[2] / 255, THREE.SRGBColorSpace);
        const wScale = 0.88 + Math.min(0.32, sw.weight * 1.45);
        m.mesh.scale.set(wScale, wScale, 0.90 + wScale * 0.14);
      } else {
        m.mesh.visible = false;
      }
    }
    this.resetMixPuddle();
  }

  public resetPaletteToDefault(): void {
    this.setPaletteSwatches(DEFAULT_STUDIO_SWATCHES);
  }

  public resetMixPuddle(): void {
    const ctx = this.mixPuddleCtx;
    ctx.clearRect(0, 0, 256, 256);
    // Subtle translucent linseed-oil sheen with faint dried atelier pigment hints
    const base = ctx.createRadialGradient(128, 128, 8, 128, 128, 118);
    base.addColorStop(0, 'rgba(130, 96, 60, 0.24)');
    base.addColorStop(0.65, 'rgba(92, 68, 44, 0.16)');
    base.addColorStop(1, 'rgba(92, 68, 44, 0)');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);

    // Light sheen ring
    ctx.strokeStyle = 'rgba(255, 248, 232, 0.12)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(128, 124, 62, 50, 0.25, 0.4, Math.PI * 1.55);
    ctx.stroke();

    this.lastMixDipId = -1;
    this.lastMixQuant = -1;
    this.mixPuddleTex.needsUpdate = true;
  }

  public updateMixPuddle(
    fromRgb: [number, number, number],
    toRgb: [number, number, number],
    mixT: number,
    dabIdx = 0,
    dipId = 0,
  ): void {
    const quant = Math.round(Math.max(0, Math.min(1, mixT)) * 12);
    if (dipId === this.lastMixDipId && quant === this.lastMixQuant) return;
    if (dipId < this.lastMixDipId) {
      // User scrubbed backwards — reset cleanly so smears match current playback position
      this.resetMixPuddle();
    }
    this.lastMixDipId = dipId;
    this.lastMixQuant = quant;

    const ctx = this.mixPuddleCtx;
    const t = quant / 12;
    const r = Math.round(fromRgb[0] + (toRgb[0] - fromRgb[0]) * t);
    const g = Math.round(fromRgb[1] + (toRgb[1] - fromRgb[1]) * t);
    const b = Math.round(fromRgb[2] + (toRgb[2] - fromRgb[2]) * t);

    const cx = 128 + Math.sin(dipId * 2.1 + dabIdx * 0.7) * 26;
    const cy = 128 + Math.cos(dipId * 1.7 + dabIdx * 0.9) * 20;
    const ang = t * Math.PI * 4.2 + dipId * 0.8;
    const rad = 18 + Math.sin(t * Math.PI) * 24;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad * 0.78;

    const smear = ctx.createRadialGradient(px, py, 2, px, py, 32);
    smear.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.62)`);
    smear.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.28)`);
    smear.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = smear;
    ctx.beginPath();
    ctx.ellipse(px, py, 34, 24, ang, 0, Math.PI * 2);
    ctx.fill();

    // Wet highlight streak
    ctx.strokeStyle = `rgba(${Math.min(255, r + 42)}, ${Math.min(255, g + 42)}, ${Math.min(255, b + 42)}, 0.16)`;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 0.85, ang - 0.55, ang + 0.25);
    ctx.stroke();

    this.mixPuddleTex.needsUpdate = true;
  }

  private getBaseCameraMetrics(aspect: CanvasAspect, worldW: number, worldH: number): {
    sizeBoost: number;
    baseHalfW: number;
    baseHalfH: number;
    preset: CameraFramingPreset;
  } {
    const preset = PAINT_CAMERA_PRESETS[aspect];
    const sizeBoost = Math.max(
      1,
      worldH / 3.25,
      worldW / (aspect === '9:16' ? 3.2 : 4.0),
    );
    const camZ = preset.offsetZ * sizeBoost;
    const tanHalfV = Math.tan(THREE.MathUtils.degToRad(preset.fov * 0.5));
    const camAspect = Math.max(0.3, this.camera.aspect);
    const baseHalfH = camZ * tanHalfV;
    const baseHalfW = baseHalfH * camAspect;
    return { sizeBoost, baseHalfW, baseHalfH, preset };
  }

  private layoutPaletteAndEasel(worldW: number, worldH: number): void {
    const aspect = this.currentAspect;
    const { sizeBoost, baseHalfW, baseHalfH, preset } = this.getBaseCameraMetrics(aspect, worldW, worldH);

    // Canvas & tray & dynamic mast height
    this.canvasBox.scale.set(worldW, worldH, 1);
    this.revealPlane.scale.set(worldW, worldH, 1);
    this.topClampMesh.position.set(0, worldH * 0.5 + 0.11, -0.02);

    const trayY = -worldH * 0.5 - 0.12;
    const trayW = Math.max(3.6, worldW + 0.85);
    this.trayMesh.scale.set(trayW / 4.3, 1, 1);
    this.trayMesh.position.set(0, trayY, 0.09);
    this.knobLeft.position.set(-0.34, trayY - 0.42, 0.02);
    this.knobRight.position.set(0.34, trayY - 0.42, 0.02);
    this.legLeftMesh.position.set(-trayW * 0.27, trayY - 1.55, -0.12);
    this.legRightMesh.position.set(trayW * 0.27, trayY - 1.55, -0.12);

    const mastTop = worldH * 0.5 + 1.35;
    const mastBottom = trayY - 3.6;
    const mastH = Math.max(5.5, mastTop - mastBottom);
    this.mastMesh.scale.set(1, mastH, 1);
    this.mastMesh.position.set(0, (mastTop + mastBottom) * 0.5, -0.12);

    // Scale linen weave repeat uniformly with canvas dimensions
    const repX = Math.max(2.5, worldW * 1.45);
    const repY = Math.max(2.5, worldH * 1.45);
    this.linenBumpTex.repeat.set(repX, repY);
    this.linenRoughTex.repeat.set(repX, repY);

    // Frustum-safe placement of the sculpted wooden artist palette (clear in 9:16, 1:1, 16:9!)
    const palNativeHalfW = 1.12;
    const palNativeHalfH = 0.72;
    const easelY = this.easelTiltGroup.position.y;
    const depthOffset = 0.50;
    const depthScale = Math.max(0.75, (preset.offsetZ * sizeBoost - depthOffset) / (preset.offsetZ * sizeBoost));
    const visHalfW = baseHalfW * depthScale;
    const visHalfH = baseHalfH * depthScale;

    if (aspect === '9:16') {
      // Dock cleanly below the bottom counters & above the watermark so text, canvas, and palette all stay readable
      const maxScaleW = (visHalfW * 1.48) / (palNativeHalfW * 2);
      const palScale = Math.max(0.54, Math.min(0.70, maxScaleW));
      const pHalfW = palNativeHalfW * palScale;
      const desiredX = Math.min(visHalfW * 0.88 - pHalfW, worldW * 0.16);
      const safeX = Math.max(-visHalfW * 0.88 + pHalfW, desiredX);
      const bottomLimit = preset.lookY - easelY - visHalfH * 0.88 + palNativeHalfH * palScale * 0.72;
      const desiredY = Math.max(bottomLimit, trayY - 1.12 * palScale - 0.18);
      this.paletteGroup.scale.setScalar(palScale);
      this.paletteGroup.position.set(safeX, desiredY, depthOffset);
      this.paletteGroup.rotation.set(-0.52, -0.10, 0.04);
    } else if (aspect === '1:1') {
      // Dock lower-right beside the easel tray with minimal overlap over the artwork
      const rightGap = Math.max(0.6, visHalfW - worldW * 0.5);
      const palScale = Math.max(0.54, Math.min(0.86, rightGap * 0.84));
      const pHalfW = palNativeHalfW * palScale;
      const x = Math.min(visHalfW * 0.94 - pHalfW, worldW * 0.5 + pHalfW * 0.86 + 0.14);
      const y = trayY + 0.24 * palScale;
      this.paletteGroup.scale.setScalar(palScale);
      this.paletteGroup.position.set(x, y, depthOffset * 0.82);
      this.paletteGroup.rotation.set(-0.46, -0.24, 0.04);
    } else {
      // 16:9: wide studio stage — display palette prominently beside the right edge of the canvas
      const rightGap = Math.max(0.8, visHalfW - worldW * 0.5);
      const palScale = Math.max(0.68, Math.min(1.06, (rightGap * 0.78) / palNativeHalfW));
      const pHalfW = palNativeHalfW * palScale;
      const x = Math.min(visHalfW * 0.92 - pHalfW, worldW * 0.5 + pHalfW + 0.34);
      const y = trayY + 0.58 * palScale;
      this.paletteGroup.scale.setScalar(palScale);
      this.paletteGroup.position.set(x, y, depthOffset * 0.78);
      this.paletteGroup.rotation.set(-0.38, -0.28, 0.03);
    }

    // Recompute exact easel-local coordinates of all 8 paint mounds, mixing puddle & outward normal
    this.paletteGroup.updateMatrix();
    const mat = this.paletteGroup.matrix;
    const dabs = PALETTE_DAB_LOCAL_COORDS.map((c) => {
      const v = new THREE.Vector3(c.x, c.y, 0.095).applyMatrix4(mat);
      return { x: v.x, y: v.y, z: v.z };
    });
    const puddle = new THREE.Vector3(
      PALETTE_PUDDLE_LOCAL.x,
      PALETTE_PUDDLE_LOCAL.y,
      PALETTE_PUDDLE_LOCAL.z + 0.015,
    ).applyMatrix4(mat);
    const nVec = new THREE.Vector3(0, 0, 1).transformDirection(mat).normalize();
    this.cachedAnchors = {
      dabs,
      puddle: { x: puddle.x, y: puddle.y, z: puddle.z },
      normal: { x: nVec.x, y: nVec.y, z: nVec.z },
    };
  }

  public getPaletteAnchors(): PaletteAnchorsLocal | null {
    if (!this.cachedAnchors) {
      this.layoutPaletteAndEasel(this.lastWorldW, this.lastWorldH);
    }
    return this.cachedAnchors;
  }

  private updateCameraFraming(
    aspect: CanvasAspect,
    worldW: number,
    worldH: number,
    cameraZoom = this.lastCameraZoom,
    endGlide = this.lastEndGlide,
    timeSec = 0,
    cameraBias?: { x: number; y: number },
  ): void {
    const safeZoom = Math.max(0.8, Math.min(1.5, Number.isFinite(cameraZoom) ? cameraZoom : 1.0));
    const glide = Math.max(0, Math.min(1, Number.isFinite(endGlide) ? endGlide : 0));
    this.currentAspect = aspect;
    this.lastWorldW = worldW;
    this.lastWorldH = worldH;
    this.lastCameraZoom = safeZoom;
    this.lastEndGlide = glide;

    const { sizeBoost, preset } = this.getBaseCameraMetrics(aspect, worldW, worldH);
    applyPerspectiveCameraFraming(this.camera, preset, sizeBoost, safeZoom);

    // Subtle living studio camera breathing + active-zone tracking (clamped so palette stays safe)
    const breatheFade = 1 - glide;
    if (breatheFade > 0.01) {
      const bX = Math.sin(timeSec * 0.52) * 0.032 * breatheFade;
      const bY = Math.cos(timeSec * 0.37) * 0.022 * breatheFade;
      const tX = Math.max(-0.14, Math.min(0.14, (cameraBias?.x ?? 0) * breatheFade));
      const tY = Math.max(-0.10, Math.min(0.10, (cameraBias?.y ?? 0) * breatheFade));
      this.camera.position.x += bX + tX * 0.65;
      this.camera.position.y += bY + tY * 0.55;
      this.camera.lookAt(tX * 0.45, preset.lookY + tY * 0.45, 0);
    }

    if (glide > 0.0005) {
      const basePosX = this.camera.position.x;
      const basePosY = this.camera.position.y;
      const basePosZ = this.camera.position.z;
      const camScale = sizeBoost / safeZoom;
      const baseDist = Math.hypot(preset.offsetY * camScale, preset.offsetZ * camScale);
      const tanHalfV = Math.tan(THREE.MathUtils.degToRad(preset.fov * 0.5));
      const tanHalfH = tanHalfV * Math.max(0.3, this.camera.aspect);
      const fillW = aspect === '9:16' ? 0.88 : aspect === '1:1' ? 0.72 : 0.62;
      const fillH = aspect === '9:16' ? 0.56 : aspect === '1:1' ? 0.62 : 0.66;
      const fitDist = Math.max(
        (worldW * 0.5) / (fillW * tanHalfH),
        (worldH * 0.5) / (fillH * tanHalfV),
      );
      const endDist = Math.min(baseDist, fitDist / Math.max(0.9, Math.min(1.16, safeZoom)));
      const endLookY = aspect === '9:16' ? -0.10 : -0.06;
      const endPosY = endLookY + endDist * Math.sin(0.10);
      const endPosZ = endDist * Math.cos(0.10);

      const curLookY = preset.lookY + (endLookY - preset.lookY) * glide;
      this.camera.position.set(
        basePosX * (1 - glide),
        basePosY + (endPosY - basePosY) * glide,
        basePosZ + (endPosZ - basePosZ) * glide,
      );
      this.camera.lookAt(0, curLookY, 0);
    }
  }

  public setSize(width: number, height: number, aspect: CanvasAspect): void {
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.currentAspect = aspect;
    this.layoutPaletteAndEasel(this.lastWorldW, this.lastWorldH);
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
    this.resetPaletteToDefault();
  }

  private updatePaintTexture(paintCanvas: HTMLCanvasElement, revision?: number): void {
    if (
      !this.canvasTex ||
      this.canvasTex.image !== paintCanvas ||
      this.canvasTexW !== paintCanvas.width ||
      this.canvasTexH !== paintCanvas.height
    ) {
      if (this.canvasTex) this.canvasTex.dispose();
      this.canvasTex = new THREE.CanvasTexture(paintCanvas);
      this.canvasTex.colorSpace = THREE.SRGBColorSpace;
      const isPow2 =
        (paintCanvas.width & (paintCanvas.width - 1)) === 0 &&
        (paintCanvas.height & (paintCanvas.height - 1)) === 0;
      const canMipmap = Boolean(this.renderer.capabilities.isWebGL2) || isPow2;
      this.canvasTex.generateMipmaps = canMipmap;
      this.canvasTex.minFilter = canMipmap ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
      this.canvasTex.magFilter = THREE.LinearFilter;
      this.canvasTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      this.canvasTexW = paintCanvas.width;
      this.canvasTexH = paintCanvas.height;
      this.canvasFrontMat.map = this.canvasTex;
      this.canvasFrontMat.needsUpdate = true;
      if (revision !== undefined) this.lastTexRevision = revision;
    } else if (revision !== undefined && revision !== this.lastTexRevision) {
      this.canvasTex.needsUpdate = true;
      this.lastTexRevision = revision;
    } else if (revision === undefined) {
      this.canvasTex.needsUpdate = true;
    }
  }

  private applyCanvasMaterialForStyle(style: PaintStyle): void {
    if (this.lastStyleKey === style) return;
    this.lastStyleKey = style;
    if (style === 'oil_impasto') {
      this.canvasFrontMat.bumpScale = 0.014;
      this.canvasFrontMat.roughness = 0.70;
      this.canvasFrontMat.clearcoat = 0.16;
      this.canvasFrontMat.clearcoatRoughness = 0.34;
    } else if (style === 'acrylic_bold') {
      this.canvasFrontMat.bumpScale = 0.009;
      this.canvasFrontMat.roughness = 0.73;
      this.canvasFrontMat.clearcoat = 0.10;
      this.canvasFrontMat.clearcoatRoughness = 0.42;
    } else if (style === 'watercolor') {
      this.canvasFrontMat.bumpScale = 0.006;
      this.canvasFrontMat.roughness = 0.88;
      this.canvasFrontMat.clearcoat = 0.0;
    } else {
      // charcoal_sketch
      this.canvasFrontMat.bumpScale = 0.018;
      this.canvasFrontMat.roughness = 0.92;
      this.canvasFrontMat.clearcoat = 0.0;
    }
    this.canvasFrontMat.needsUpdate = true;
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
    timeSec?: number;
    cameraBias?: { x: number; y: number };
    paletteMix?: PaletteMixState | null;
    disableEndGlide?: boolean;
  }): void {
    if (this.contextLost) return;
    const dom = this.renderer.domElement;
    if (dom.width <= 0 || dom.height <= 0) return;

    const {
      config,
      paintCanvas,
      canvasWorldW,
      canvasWorldH,
      revealProgress,
      phase,
      brushPose,
      texRevision,
      timeSec = 0,
      cameraBias,
      paletteMix,
      disableEndGlide = false,
    } = params;

    const sizeChanged =
      Math.abs(canvasWorldW - this.lastWorldW) > 0.005 ||
      Math.abs(canvasWorldH - this.lastWorldH) > 0.005;
    if (sizeChanged) {
      this.layoutPaletteAndEasel(canvasWorldW, canvasWorldH);
    }

    const nextZoom = Math.max(0.8, Math.min(1.5, config.cameraZoom ?? 1.0));
    const nextEndGlide =
      phase === 'reveal' && !disableEndGlide ? Math.max(0, Math.min(1, revealProgress)) : 0;
    this.updateCameraFraming(
      this.currentAspect,
      canvasWorldW,
      canvasWorldH,
      nextZoom,
      nextEndGlide,
      timeSec,
      cameraBias,
    );

    this.applyEnvironment(config.environment, config.sceneBgColor, config.easelColor);
    this.applyCanvasMaterialForStyle(config.paintStyle);
    this.updatePaintTexture(paintCanvas, texRevision);

    // Update wet-paint mixing puddle when brush actively mixes colors on the wooden palette
    const activeMix = paletteMix ?? brushPose.paletteMix ?? null;
    if (activeMix) {
      this.updateMixPuddle(
        activeMix.fromRgb,
        activeMix.toRgb,
        activeMix.t,
        activeMix.dabIdx,
        activeMix.dipId,
      );
    } else if (phase === 'intro') {
      if (this.lastMixDipId !== -1) this.resetMixPuddle();
    }

    if (config.revealFinalPhoto && phase === 'reveal') {
      this.revealMat.opacity = Math.min(1, Math.max(0, revealProgress));
      this.revealPlane.visible = true;
    } else {
      this.revealMat.opacity = 0;
      this.revealPlane.visible = false;
    }

    // Update 3D Brush pose, tip-to-base bristle pigment blend, and subtle contact splay/flex
    this.brushHandle.group.visible = brushPose.visible;
    if (brushPose.visible) {
      this.brushHandle.group.position.set(brushPose.x, brushPose.y, brushPose.z);
      this.brushHandle.group.rotation.set(brushPose.tiltX, brushPose.spinY, brushPose.tiltZ);
      updateBristleVertexColors(this.brushHandle, brushPose.bristleColor);
      const splay = Math.max(0, Math.min(1, brushPose.bristleSplay ?? 0));
      this.brushHandle.tuftPivot.scale.set(1 + splay * 0.28, 1 - splay * 0.14, 1 + splay * 0.24);
    }

    this.renderer.render(this.scene, this.camera);
  }

  public getSwatchCount(): number {
    return this.currentPaletteSwatches.length;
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
        sharedTextures: [
          this.woodTex,
          this.wallTex,
          this.paletteWoodTex,
          this.paletteBumpTex,
          this.paletteRoughTex,
          this.linenBumpTex,
          this.linenRoughTex,
          this.mixPuddleTex,
          this.brushHandle.handleWoodTex,
          this.brushHandle.hairAlbedoTex,
          this.brushHandle.hairBumpTex,
        ],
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
    'Cargando pigmento': 'LOADING PIGMENT',
    'Mezclando colores': 'MIXING COLORS',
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
