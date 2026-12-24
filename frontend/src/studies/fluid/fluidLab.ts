import * as THREE from 'three';
import { playRevealChord, playSoftClick, renderOfflineImpulseTrack } from '../../shared/lab/audioUtils';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';

type FluidStyle = 'electric_smoke' | 'ink_watercolor' | 'neon_thermal';

const FULLSCREEN_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/** GPU splat pass adding ink dye or velocity impulse (PavelDoGreat MIT Navier-Stokes pattern). */
const SPLAT_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uTarget;
  uniform float uAspect;
  uniform vec2 uPoint;
  uniform vec3 uColor;
  uniform float uRadius;
  void main() {
    vec2 p = vUv - uPoint;
    p.x *= uAspect;
    vec3 splat = exp(-dot(p, p) / max(0.0001, uRadius)) * uColor;
    vec3 base = texture2D(uTarget, vUv).xyz;
    gl_FragColor = vec4(base + splat, 1.0);
  }
`;

/** Curl pass for vorticity confinement so smoke forms crisp swirling eddies. */
const CURL_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uVelocity;
  uniform vec2 uTexelSize;
  void main() {
    float L = texture2D(uVelocity, vUv - vec2(uTexelSize.x, 0.0)).y;
    float R = texture2D(uVelocity, vUv + vec2(uTexelSize.x, 0.0)).y;
    float T = texture2D(uVelocity, vUv + vec2(0.0, uTexelSize.y)).x;
    float B = texture2D(uVelocity, vUv - vec2(0.0, uTexelSize.y)).x;
    gl_FragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
  }
`;

const VORTICITY_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uVelocity;
  uniform sampler2D uCurl;
  uniform vec2 uTexelSize;
  uniform float uCurlStrength;
  uniform float uDt;
  void main() {
    float L = texture2D(uCurl, vUv - vec2(uTexelSize.x, 0.0)).x;
    float R = texture2D(uCurl, vUv + vec2(uTexelSize.x, 0.0)).x;
    float T = texture2D(uCurl, vUv + vec2(0.0, uTexelSize.y)).x;
    float B = texture2D(uCurl, vUv - vec2(0.0, uTexelSize.y)).x;
    float C = texture2D(uCurl, vUv).x;
    vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
    force /= length(force) + 0.0001;
    force *= uCurlStrength * C;
    force.y *= -1.0;
    vec2 vel = texture2D(uVelocity, vUv).xy + force * uDt;
    gl_FragColor = vec4(clamp(vel, -40.0, 40.0), 0.0, 1.0);
  }
`;

const DIVERGENCE_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uVelocity;
  uniform vec2 uTexelSize;
  void main() {
    float L = texture2D(uVelocity, vUv - vec2(uTexelSize.x, 0.0)).x;
    float R = texture2D(uVelocity, vUv + vec2(uTexelSize.x, 0.0)).x;
    float T = texture2D(uVelocity, vUv + vec2(0.0, uTexelSize.y)).y;
    float B = texture2D(uVelocity, vUv - vec2(0.0, uTexelSize.y)).y;
    gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
  }
`;

const PRESSURE_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uPressure;
  uniform sampler2D uDivergence;
  uniform vec2 uTexelSize;
  void main() {
    float L = texture2D(uPressure, vUv - vec2(uTexelSize.x, 0.0)).x;
    float R = texture2D(uPressure, vUv + vec2(uTexelSize.x, 0.0)).x;
    float T = texture2D(uPressure, vUv + vec2(0.0, uTexelSize.y)).x;
    float B = texture2D(uPressure, vUv - vec2(0.0, uTexelSize.y)).x;
    float div = texture2D(uDivergence, vUv).x;
    gl_FragColor = vec4((L + R + B + T - div) * 0.25, 0.0, 0.0, 1.0);
  }
`;

const GRADIENT_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uPressure;
  uniform sampler2D uVelocity;
  uniform vec2 uTexelSize;
  void main() {
    float L = texture2D(uPressure, vUv - vec2(uTexelSize.x, 0.0)).x;
    float R = texture2D(uPressure, vUv + vec2(uTexelSize.x, 0.0)).x;
    float T = texture2D(uPressure, vUv + vec2(0.0, uTexelSize.y)).x;
    float B = texture2D(uPressure, vUv - vec2(0.0, uTexelSize.y)).x;
    vec2 vel = texture2D(uVelocity, vUv).xy - vec2(R - L, T - B);
    gl_FragColor = vec4(vel, 0.0, 1.0);
  }
`;

const ADVECTION_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uVelocity;
  uniform sampler2D uSource;
  uniform vec2 uTexelSize;
  uniform float uDt;
  uniform float uDissipation;
  void main() {
    vec2 vel = texture2D(uVelocity, vUv).xy;
    vec2 coord = clamp(vUv - uDt * vel * uTexelSize, 0.0, 1.0);
    gl_FragColor = uDissipation * texture2D(uSource, coord);
  }
`;

/** Final composition shader blending live Navier-Stokes dye plumes into the warped/sharp real image. */
const DISPLAY_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uDye;
  uniform sampler2D uVelocity;
  uniform sampler2D uPhoto;
  uniform float uReveal;
  uniform float uTurbulence;
  uniform float uTime;
  uniform float uStyle; // 0 = electric_smoke, 1 = ink_watercolor, 2 = neon_thermal
  uniform float uPhotoAspect;
  uniform float uCanvasAspect;

  float hash2(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
      mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  vec3 thermalRamp(float t) {
    vec3 c0 = vec3(0.03, 0.04, 0.14);
    vec3 c1 = vec3(0.05, 0.45, 0.72);
    vec3 c2 = vec3(0.18, 0.90, 0.85);
    vec3 c3 = vec3(0.98, 0.52, 0.14);
    vec3 c4 = vec3(1.00, 0.96, 0.82);
    if (t < 0.25) return mix(c0, c1, t * 4.0);
    if (t < 0.52) return mix(c1, c2, (t - 0.25) / 0.27);
    if (t < 0.78) return mix(c2, c3, (t - 0.52) / 0.26);
    return mix(c3, c4, (t - 0.78) / 0.22);
  }

  void main() {
    vec3 dye = texture2D(uDye, vUv).rgb;
    vec2 vel = texture2D(uVelocity, vUv).xy;

    // Fit photo cleanly inside the frame with comfortable breathing room for top/bottom text
    vec2 centered = vUv - vec2(0.5, 0.52);
    float maxFracW = 0.84;
    float maxFracH = 0.58;
    float drawW = maxFracW;
    float drawH = (drawW * uCanvasAspect) / max(0.2, uPhotoAspect);
    if (drawH > maxFracH) {
      drawH = maxFracH;
      drawW = (drawH * uPhotoAspect) / max(0.2, uCanvasAspect);
    }
    vec2 pUv = centered / vec2(drawW, drawH) + 0.5;
    float inside = step(0.0, pUv.x) * step(pUv.x, 1.0) * step(0.0, pUv.y) * step(pUv.y, 1.0);

    // Fluid-advected UV distortion smoothly settles to 0 as uReveal -> 1
    float swirl = (1.0 - smoothstep(0.18, 0.98, uReveal));
    vec2 nWarp = vec2(
      noise2(vUv * 5.0 + vec2(uTime * 0.45, 1.2)) - 0.5,
      noise2(vUv * 5.0 - vec2(2.7, uTime * 0.38)) - 0.5
    );
    vec2 warpedUv = clamp(pUv + (vel * 0.012 + nWarp * 0.22) * swirl * uTurbulence, 0.0, 1.0);
    vec3 photoCol = texture2D(uPhoto, warpedUv).rgb;

    float lum = dot(photoCol, vec3(0.299, 0.587, 0.114));
    vec3 styledPhoto = uStyle > 1.5 ? thermalRamp(lum) : photoCol;

    // Soft organic ink mask driven by radial smoke + fluid noise
    float nMask = noise2(pUv * 4.5 + vel * 0.18 + vec2(uTime * 0.22, -uTime * 0.16));
    float distEdge = length((pUv - 0.5) * 1.42);
    float revealThreshold = uReveal * 1.48 - distEdge * 0.36 + (nMask - 0.5) * 0.38 * swirl;

    // Smooth feathered edge fade so the photo condenses organically out of swirling smoke (no boxy frame!)
    vec2 edgeD = abs(pUv - 0.5);
    float edgeMask = (1.0 - smoothstep(0.41, 0.50, edgeD.x)) * (1.0 - smoothstep(0.41, 0.50, edgeD.y));
    float photoAlpha = smoothstep(0.18, 0.62, revealThreshold) * inside * mix(edgeMask, 1.0, smoothstep(0.75, 1.0, uReveal) * 0.45);

    // Filmic Reinhard tone-mapping prevents additive dye from ever blowing out to pure white!
    vec3 tonedDye = dye / (vec3(1.0) + dye * 1.45);
    tonedDye = pow(max(tonedDye, vec3(0.0)), vec3(0.92));

    vec3 bgBase = uStyle > 0.5 && uStyle < 1.5 ? vec3(0.95, 0.93, 0.89) : vec3(0.024, 0.032, 0.055);
    vec3 smokeCol = uStyle > 0.5 && uStyle < 1.5
      ? mix(bgBase, bgBase * (1.0 - clamp(tonedDye * 0.65, 0.0, 0.72)), 0.85)
      : bgBase + tonedDye * (0.85 - uReveal * 0.34);

    vec3 outCol = mix(smokeCol, styledPhoto, photoAlpha);
    gl_FragColor = vec4(clamp(outCol, 0.0, 1.0), 1.0);
  }
`;

function createDoubleFbo(
  w: number,
  h: number,
  type: THREE.TextureDataType,
): { read: THREE.WebGLRenderTarget; write: THREE.WebGLRenderTarget; swap: () => void; dispose: () => void } {
  const opts: THREE.RenderTargetOptions = {
    type,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  };
  let read = new THREE.WebGLRenderTarget(w, h, opts);
  let write = new THREE.WebGLRenderTarget(w, h, opts);
  return {
    get read() { return read; },
    get write() { return write; },
    swap: () => {
      const tmp = read;
      read = write;
      write = tmp;
    },
    dispose: () => {
      read.dispose();
      write.dispose();
    },
  };
}

function createFluidRenderer(): LabRendererHandle {
  let renderer: THREE.WebGLRenderer | null = null;
  let quadScene: THREE.Scene | null = null;
  let quadCam: THREE.OrthographicCamera | null = null;
  let quadMesh: THREE.Mesh | null = null;

  let velFbo: ReturnType<typeof createDoubleFbo> | null = null;
  let dyeFbo: ReturnType<typeof createDoubleFbo> | null = null;
  let pressFbo: ReturnType<typeof createDoubleFbo> | null = null;
  let curlFbo: THREE.WebGLRenderTarget | null = null;
  let divFbo: THREE.WebGLRenderTarget | null = null;

  let splatMat: THREE.ShaderMaterial | null = null;
  let curlMat: THREE.ShaderMaterial | null = null;
  let vortMat: THREE.ShaderMaterial | null = null;
  let divMat: THREE.ShaderMaterial | null = null;
  let pressMat: THREE.ShaderMaterial | null = null;
  let gradMat: THREE.ShaderMaterial | null = null;
  let advMat: THREE.ShaderMaterial | null = null;
  let dispMat: THREE.ShaderMaterial | null = null;

  let photoTex: THREE.CanvasTexture | null = null;
  let photoAspect = 1;
  let dominantColors: Array<[number, number, number]> = [
    [0.08, 0.72, 0.92],
    [0.72, 0.25, 0.92],
    [0.98, 0.48, 0.16],
  ];
  let simClock = 0;
  let lastRenderTime = -1;
  let lastSwooshBucket = -1;

  const ensureGl = (w: number, h: number) => {
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
    }
    renderer.setSize(w, h, false);
    renderer.setPixelRatio(1);

    if (!quadScene) {
      const isWebGL2 = renderer.capabilities.isWebGL2;
      const fboType = isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;
      const simRes = 128;
      const dyeRes = 256;

      velFbo = createDoubleFbo(simRes, simRes, fboType);
      pressFbo = createDoubleFbo(simRes, simRes, fboType);
      dyeFbo = createDoubleFbo(dyeRes, dyeRes, fboType);
      curlFbo = new THREE.WebGLRenderTarget(simRes, simRes, {
        type: fboType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
      });
      divFbo = new THREE.WebGLRenderTarget(simRes, simRes, {
        type: fboType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
      });

      quadScene = new THREE.Scene();
      quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

      const mk = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
        new THREE.ShaderMaterial({
          vertexShader: FULLSCREEN_VERT,
          fragmentShader,
          uniforms,
          depthTest: false,
          depthWrite: false,
        });

      splatMat = mk(SPLAT_FRAG, {
        uTarget: { value: null },
        uAspect: { value: 1 },
        uPoint: { value: new THREE.Vector2(0.5, 0.5) },
        uColor: { value: new THREE.Vector3(1, 1, 1) },
        uRadius: { value: 0.02 },
      });
      curlMat = mk(CURL_FRAG, {
        uVelocity: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / simRes, 1 / simRes) },
      });
      vortMat = mk(VORTICITY_FRAG, {
        uVelocity: { value: null },
        uCurl: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / simRes, 1 / simRes) },
        uCurlStrength: { value: 26 },
        uDt: { value: 0.016 },
      });
      divMat = mk(DIVERGENCE_FRAG, {
        uVelocity: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / simRes, 1 / simRes) },
      });
      pressMat = mk(PRESSURE_FRAG, {
        uPressure: { value: null },
        uDivergence: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / simRes, 1 / simRes) },
      });
      gradMat = mk(GRADIENT_FRAG, {
        uPressure: { value: null },
        uVelocity: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / simRes, 1 / simRes) },
      });
      advMat = mk(ADVECTION_FRAG, {
        uVelocity: { value: null },
        uSource: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / simRes, 1 / simRes) },
        uDt: { value: 0.016 },
        uDissipation: { value: 0.98 },
      });
      dispMat = mk(DISPLAY_FRAG, {
        uDye: { value: null },
        uVelocity: { value: null },
        uPhoto: { value: null },
        uReveal: { value: 1 },
        uTurbulence: { value: 1 },
        uTime: { value: 0 },
        uStyle: { value: 0 },
        uPhotoAspect: { value: 1 },
        uCanvasAspect: { value: 1 },
      });

      const geo = new THREE.PlaneGeometry(2, 2);
      quadMesh = new THREE.Mesh(geo, dispMat);
      quadScene.add(quadMesh);
    }
  };

  const blit = (mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) => {
    if (!renderer || !quadScene || !quadCam || !quadMesh) return;
    quadMesh.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  };

  const clearFbos = () => {
    if (!renderer) return;
    renderer.setClearColor(0x000000, 1);
    const targets = [velFbo?.read, velFbo?.write, dyeFbo?.read, dyeFbo?.write, pressFbo?.read, pressFbo?.write, curlFbo, divFbo];
    for (const t of targets) {
      if (!t) continue;
      renderer.setRenderTarget(t);
      renderer.clear();
    }
    renderer.setRenderTarget(null);
    simClock = 0;
  };

  const stepFluid = (dt: number, aspect: number, curlStrength: number) => {
    if (!velFbo || !dyeFbo || !pressFbo || !curlFbo || !divFbo) return;
    if (!splatMat || !curlMat || !vortMat || !divMat || !pressMat || !gradMat || !advMat) return;

    simClock += dt;
    // Inject two counter-rotating artistic ink vortices sampled from the real photo palette
    for (let s = 0; s < 2; s++) {
      const ang = simClock * (s === 0 ? 1.4 : -1.1) + s * Math.PI;
      const px = 0.5 + Math.cos(ang) * 0.24;
      const py = 0.5 + Math.sin(ang * 1.3) * 0.22;
      const dx = -Math.sin(ang) * 18;
      const dy = Math.cos(ang * 1.3) * 18;

      splatMat.uniforms.uAspect.value = aspect;
      splatMat.uniforms.uPoint.value.set(px, py);
      splatMat.uniforms.uColor.value.set(dx, dy, 0);
      splatMat.uniforms.uRadius.value = 0.012;
      splatMat.uniforms.uTarget.value = velFbo.read.texture;
      blit(splatMat, velFbo.write);
      velFbo.swap();

      const col = dominantColors[(Math.floor(simClock * 1.5) + s) % dominantColors.length];
      splatMat.uniforms.uColor.value.set(col[0] * 0.095, col[1] * 0.095, col[2] * 0.095);
      splatMat.uniforms.uRadius.value = 0.011;
      splatMat.uniforms.uTarget.value = dyeFbo.read.texture;
      blit(splatMat, dyeFbo.write);
      dyeFbo.swap();
    }

    curlMat.uniforms.uVelocity.value = velFbo.read.texture;
    blit(curlMat, curlFbo);

    vortMat.uniforms.uVelocity.value = velFbo.read.texture;
    vortMat.uniforms.uCurl.value = curlFbo.texture;
    vortMat.uniforms.uCurlStrength.value = curlStrength;
    vortMat.uniforms.uDt.value = dt;
    blit(vortMat, velFbo.write);
    velFbo.swap();

    divMat.uniforms.uVelocity.value = velFbo.read.texture;
    blit(divMat, divFbo);

    for (let i = 0; i < 8; i++) {
      pressMat.uniforms.uPressure.value = pressFbo.read.texture;
      pressMat.uniforms.uDivergence.value = divFbo.texture;
      blit(pressMat, pressFbo.write);
      pressFbo.swap();
    }

    gradMat.uniforms.uPressure.value = pressFbo.read.texture;
    gradMat.uniforms.uVelocity.value = velFbo.read.texture;
    blit(gradMat, velFbo.write);
    velFbo.swap();

    advMat.uniforms.uVelocity.value = velFbo.read.texture;
    advMat.uniforms.uSource.value = velFbo.read.texture;
    advMat.uniforms.uTexelSize.value.set(1 / 128, 1 / 128);
    advMat.uniforms.uDt.value = dt;
    advMat.uniforms.uDissipation.value = 0.965;
    blit(advMat, velFbo.write);
    velFbo.swap();

    advMat.uniforms.uVelocity.value = velFbo.read.texture;
    advMat.uniforms.uSource.value = dyeFbo.read.texture;
    advMat.uniforms.uTexelSize.value.set(1 / 256, 1 / 256);
    advMat.uniforms.uDissipation.value = 0.952;
    blit(advMat, dyeFbo.write);
    dyeFbo.swap();
  };

  return {
    getBaseDurationSec: (_params, holdSec) => 9.5 + holdSec,
    getSummaryMeta: () => 'Navier-Stokes GPU · 128²',
    getPhaseLabel: (prog, isReveal) =>
      isReveal ? 'Condensación · 100%' : `Simulando fluidos ${Math.round(prog * 100)}%`,
    prepare: (ctx) => {
      ensureGl(ctx.width, ctx.height);
      photoTex?.dispose();
      const src = ctx.processed.preparedCanvas;
      photoAspect = src.width / Math.max(1, src.height);
      photoTex = new THREE.CanvasTexture(src);
      photoTex.colorSpace = THREE.NoColorSpace; // keep direct display values in custom shader
      photoTex.minFilter = THREE.LinearFilter;
      photoTex.magFilter = THREE.LinearFilter;
      photoTex.needsUpdate = true;

      // Sample 4 rich accent hues directly from the real image for authentic smoke tinting
      const sampleC = document.createElement('canvas');
      sampleC.width = 4;
      sampleC.height = 4;
      const sCtx = sampleC.getContext('2d', { willReadFrequently: true });
      if (sCtx) {
        sCtx.drawImage(src, 0, 0, 4, 4);
        const d = sCtx.getImageData(0, 0, 4, 4).data;
        const picked: Array<[number, number, number]> = [];
        for (let i = 0; i < 16; i += 4) {
          const o = i * 4;
          const r = d[o] / 255;
          const g = d[o + 1] / 255;
          const b = d[o + 2] / 255;
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          // Boost saturation of fluid dye so plumes look jewel-toned instead of milky white
          const sr = Math.max(0.06, Math.min(1, lum + (r - lum) * 2.2));
          const sg = Math.max(0.10, Math.min(1, lum + (g - lum) * 2.2));
          const sb = Math.max(0.16, Math.min(1, lum + (b - lum) * 2.2));
          picked.push([sr, sg, sb]);
        }
        dominantColors = [
          picked[0] ?? [0.06, 0.78, 0.95],
          [0.08, 0.72, 0.92],
          picked[2] ?? [0.78, 0.24, 0.95],
          [0.95, 0.42, 0.18],
        ];
      }

      clearFbos();
      // Warm up the Navier-Stokes field so frame 0 already bursts with swirling plumes!
      const aspect = ctx.width / Math.max(1, ctx.height);
      for (let i = 0; i < 20; i++) stepFluid(0.02, aspect, 28);
      lastRenderTime = -1;
      lastSwooshBucket = -1;
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, params, isPreview }) => {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      if (!ctx || !photoTex) {
        return { eyebrowText: 'FLUIDREVEAL', headlineText: 'LISTO' };
      }

      ensureGl(w, h);
      const aspect = w / Math.max(1, h);
      const curlVal = Number(params.vorticity ?? 30);
      const turbVal = Number(params.turbulence ?? 1.0);
      const styleId = (params.style as FluidStyle) || 'electric_smoke';
      const styleNum = styleId === 'ink_watercolor' ? 1 : styleId === 'neon_thermal' ? 2 : 0;

      if (isPreview) {
        // Gentle preview swirl with full crisp image
        stepFluid(0.016, aspect, curlVal);
      } else if (lastRenderTime < 0 || Math.abs(timeSec - lastRenderTime) > 0.25) {
        clearFbos();
        const steps = Math.min(28, 12 + Math.floor(timeSec * 2));
        for (let i = 0; i < steps; i++) stepFluid(0.022, aspect, curlVal);
      } else {
        stepFluid(Math.max(0.012, Math.min(0.032, timeSec - lastRenderTime)), aspect, curlVal);
      }
      lastRenderTime = timeSec;

      const activeDur = Math.max(0.2, durationSec - holdSec);
      const rawP = isPreview ? 1 : Math.max(0, Math.min(1, timeSec / activeDur));
      const easedReveal = isPreview ? 1 : Math.pow(rawP, 1.08);

      if (dispMat && dyeFbo && velFbo) {
        dispMat.uniforms.uDye.value = dyeFbo.read.texture;
        dispMat.uniforms.uVelocity.value = velFbo.read.texture;
        dispMat.uniforms.uPhoto.value = photoTex;
        dispMat.uniforms.uReveal.value = easedReveal;
        dispMat.uniforms.uTurbulence.value = turbVal;
        dispMat.uniforms.uTime.value = simClock;
        dispMat.uniforms.uStyle.value = styleNum;
        dispMat.uniforms.uPhotoAspect.value = photoAspect;
        dispMat.uniforms.uCanvasAspect.value = aspect;
        blit(dispMat, null);
      }

      ctx.drawImage(renderer!.domElement, 0, 0, w, h);

      const isReveal = rawP >= 0.999;
      return {
        eyebrowText: `NAVIER-STOKES · ${Math.round(rawP * 100)}%`,
        headlineText: isReveal ? 'IMAGEN CONDENSADA' : 'REVELANDO EN FLUIDO',
        highlightHeadline: isReveal,
        milestonePop: isReveal ? Math.max(0, 1 - (timeSec - activeDur) * 2.8) : 0,
      };
    },
    onLiveAudioTick: ({ curTime, durationSec, holdSec, soundVol }) => {
      if (soundVol <= 1 || curTime >= durationSec - holdSec) return;
      const bucket = Math.floor(curTime * 4.5);
      if (bucket !== lastSwooshBucket) {
        lastSwooshBucket = bucket;
        playSoftClick({
          freq: 140 + ((bucket * 53) % 120),
          decaySec: 0.22,
          gain: (soundVol / 100) * 0.028,
          type: 'sine',
        });
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 246.94),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol }) =>
      renderOfflineImpulseTrack({
        durationSec,
        holdSec,
        soundVol,
        baseHz: 185,
        eventDensityPerSec: 4.5,
        wave: 'sine',
        chordBaseHz: 246.94,
      }),
    dispose: () => {
      velFbo?.dispose();
      dyeFbo?.dispose();
      pressFbo?.dispose();
      curlFbo?.dispose();
      divFbo?.dispose();
      photoTex?.dispose();
      splatMat?.dispose();
      curlMat?.dispose();
      vortMat?.dispose();
      divMat?.dispose();
      pressMat?.dispose();
      gradMat?.dispose();
      advMat?.dispose();
      dispMat?.dispose();
      quadMesh?.geometry.dispose();
      renderer?.dispose();
      renderer = null;
      quadScene = null;
      quadCam = null;
      quadMesh = null;
      velFbo = null;
      dyeFbo = null;
      pressFbo = null;
      curlFbo = null;
      divFbo = null;
      photoTex = null;
    },
  };
}

export const FLUID_LAB: LabDefinition = {
  id: 'fluid',
  studyId: 'fluid',
  displayName: 'FluidReveal',
  shortName: 'FluidReveal',
  badge: 'Navier-Stokes WebGL',
  accent: '#06b6d4',
  emptyTitle: 'Espacio de trabajo FluidReveal',
  emptyDescription:
    'Simulación GPU de fluidos Navier-Stokes (inspirada en PavelDoGreat): tinta y humo turbulento toman los colores de tu foto y se condensan hasta revelarla. Arrastra una foto, pégala con Cmd/Ctrl+V o prueba un ejemplo.',
  generateLabel: 'Simular fluidos',
  compareRightTitle: 'FLUIDO FINAL',
  exportPrefix: 'fluidreveal',
  subjectNoun: 'simulación fluida',
  defaultTopText: '¿QUÉ APARECE\nEN EL HUMO?',
  defaultWatermark: '@fluidreveal.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#06080f',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: 'auto',
  defaultHoldSec: 3.5,
  defaultSoundVol: 68,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 640,
  rebuildKeys: [],
  defaultParams: {
    style: 'electric_smoke',
    vorticity: 30,
    turbulence: 1.0,
  },
  controls: [
    {
      kind: 'select',
      key: 'style',
      label: 'Estilo visual',
      options: [
        { value: 'electric_smoke', label: 'Humo eléctrico (oscuro)' },
        { value: 'ink_watercolor', label: 'Tinta sobre papel' },
        { value: 'neon_thermal', label: 'Mapa térmico neón' },
      ],
    },
    {
      kind: 'slider',
      key: 'vorticity',
      label: 'Vorticidad (remolinos)',
      min: 10,
      max: 60,
      step: 2,
    },
    {
      kind: 'slider',
      key: 'turbulence',
      label: 'Distorsión inicial',
      min: 0.4,
      max: 1.8,
      step: 0.1,
      format: (v) => `${v.toFixed(1)}×`,
    },
  ],
  createRenderer: createFluidRenderer,
};
