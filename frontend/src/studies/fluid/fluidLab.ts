import * as THREE from 'three';
import { playRevealChord, playSoftClick, renderOfflineImpulseTrack } from '../../shared/lab/audioUtils';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';

type FluidStyle = 'electric_smoke' | 'ink_watercolor' | 'neon_thermal';
type FluidColorMode = 'photo_palette' | 'pavel_colorful';

const FULLSCREEN_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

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

const CLEAR_FRAG = `
  precision mediump float;
  varying vec2 vUv;
  uniform sampler2D uTexture;
  uniform float uValue;
  void main() {
    gl_FragColor = uValue * texture2D(uTexture, vUv);
  }
`;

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
    gl_FragColor = vec4(clamp(vel, -1000.0, 1000.0), 0.0, 1.0);
  }
`;

/** Divergence with PavelDoGreat solid-wall reflection boundary conditions. */
const DIVERGENCE_FRAG = `
  precision mediump float;
  varying vec2 vUv;
  uniform sampler2D uVelocity;
  uniform vec2 uTexelSize;
  void main() {
    vec2 vL = vUv - vec2(uTexelSize.x, 0.0);
    vec2 vR = vUv + vec2(uTexelSize.x, 0.0);
    vec2 vT = vUv + vec2(0.0, uTexelSize.y);
    vec2 vB = vUv - vec2(0.0, uTexelSize.y);
    float L = texture2D(uVelocity, vL).x;
    float R = texture2D(uVelocity, vR).x;
    float T = texture2D(uVelocity, vT).y;
    float B = texture2D(uVelocity, vB).y;
    vec2 C = texture2D(uVelocity, vUv).xy;
    if (vL.x < 0.0) { L = -C.x; }
    if (vR.x > 1.0) { R = -C.x; }
    if (vT.y > 1.0) { T = -C.y; }
    if (vB.y < 0.0) { B = -C.y; }
    gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
  }
`;

const PRESSURE_FRAG = `
  precision mediump float;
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
  precision mediump float;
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

/** Advection with PavelDoGreat physical time-independent decay: result / (1.0 + dissipation * dt). */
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
    vec4 result = texture2D(uSource, coord);
    float decay = 1.0 + uDissipation * uDt;
    gl_FragColor = result / decay;
  }
`;

/** Exact PavelDoGreat bloom prefilter with soft-knee curve. */
const BLOOM_PREFILTER_FRAG = `
  precision mediump float;
  varying vec2 vUv;
  uniform sampler2D uTexture;
  uniform vec3 uCurve;
  uniform float uThreshold;
  void main() {
    vec3 c = texture2D(uTexture, vUv).rgb;
    float br = max(c.r, max(c.g, c.b));
    float rq = clamp(br - uCurve.x, 0.0, uCurve.y);
    rq = uCurve.z * rq * rq;
    c *= max(rq, br - uThreshold) / max(br, 0.0001);
    gl_FragColor = vec4(c, 0.0);
  }
`;

const BLOOM_BLUR_FRAG = `
  precision mediump float;
  varying vec2 vUv;
  uniform sampler2D uTexture;
  uniform vec2 uTexelSize;
  void main() {
    vec4 sum = vec4(0.0);
    sum += texture2D(uTexture, vUv - vec2(uTexelSize.x, 0.0));
    sum += texture2D(uTexture, vUv + vec2(uTexelSize.x, 0.0));
    sum += texture2D(uTexture, vUv + vec2(0.0, uTexelSize.y));
    sum += texture2D(uTexture, vUv - vec2(0.0, uTexelSize.y));
    gl_FragColor = sum * 0.25;
  }
`;

const BLOOM_FINAL_FRAG = `
  precision mediump float;
  varying vec2 vUv;
  uniform sampler2D uTexture;
  uniform vec2 uTexelSize;
  uniform float uIntensity;
  void main() {
    vec4 sum = vec4(0.0);
    sum += texture2D(uTexture, vUv - vec2(uTexelSize.x, 0.0));
    sum += texture2D(uTexture, vUv + vec2(uTexelSize.x, 0.0));
    sum += texture2D(uTexture, vUv + vec2(0.0, uTexelSize.y));
    sum += texture2D(uTexture, vUv - vec2(0.0, uTexelSize.y));
    gl_FragColor = (sum * 0.25) * uIntensity;
  }
`;

/** Exact PavelDoGreat sunrays occlusion mask & 16-tap radial scattering pass. */
const SUNRAYS_MASK_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uTexture;
  void main() {
    vec4 c = texture2D(uTexture, vUv);
    float br = max(c.r, max(c.g, c.b));
    c.a = 1.0 - min(max(br * 20.0, 0.0), 0.8);
    gl_FragColor = c;
  }
`;

const SUNRAYS_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uTexture;
  uniform float uWeight;
  #define ITERATIONS 16
  void main() {
    float Density = 0.3;
    float Decay = 0.95;
    float Exposure = 0.7;
    vec2 coord = vUv;
    vec2 dir = vUv - 0.5;
    dir *= 1.0 / float(ITERATIONS) * Density;
    float illuminationDecay = 1.0;
    float col = texture2D(uTexture, vUv).a;
    for (int i = 0; i < ITERATIONS; i++) {
      coord -= dir;
      float s = texture2D(uTexture, clamp(coord, 0.0, 1.0)).a;
      col += s * illuminationDecay * uWeight;
      illuminationDecay *= Decay;
    }
    gl_FragColor = vec4(col * Exposure, 0.0, 0.0, 1.0);
  }
`;

/** Final composition shader incorporating PavelDoGreat SHADING, BLOOM (+linearToGamma), SUNRAYS & feathered photo reveal. */
const DISPLAY_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uDye;
  uniform sampler2D uVelocity;
  uniform sampler2D uPhoto;
  uniform sampler2D uBloom;
  uniform sampler2D uSunrays;
  uniform vec2 uDyeTexelSize;
  uniform float uShadingEnabled;
  uniform float uBloomEnabled;
  uniform float uSunraysEnabled;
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

  vec3 linearToGamma(vec3 color) {
    color = max(color, vec3(0.0));
    return max(1.055 * pow(color, vec3(0.416666667)) - 0.055, vec3(0.0));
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
    if (uShadingEnabled > 0.5) {
      vec3 lc = texture2D(uDye, vUv - vec2(uDyeTexelSize.x, 0.0)).rgb;
      vec3 rc = texture2D(uDye, vUv + vec2(uDyeTexelSize.x, 0.0)).rgb;
      vec3 tc = texture2D(uDye, vUv + vec2(0.0, uDyeTexelSize.y)).rgb;
      vec3 bc = texture2D(uDye, vUv - vec2(0.0, uDyeTexelSize.y)).rgb;
      float dx = length(rc) - length(lc);
      float dy = length(tc) - length(bc);
      vec3 n = normalize(vec3(dx, dy, length(uDyeTexelSize) * 2.4));
      float diffuse = clamp(dot(n, vec3(0.0, 0.0, 1.0)) + 0.7, 0.7, 1.0);
      dye *= diffuse;
    }

    vec3 bloom = uBloomEnabled > 0.5 ? texture2D(uBloom, vUv).rgb : vec3(0.0);
    if (uSunraysEnabled > 0.5) {
      float rays = clamp(texture2D(uSunrays, vUv).r, 0.35, 1.15);
      dye *= rays;
      bloom *= rays;
    }
    if (uBloomEnabled > 0.5) {
      dye += linearToGamma(bloom) * 0.62;
    }

    // Filmic Reinhard tone-mapping keeps highlights luminous & colorful
    vec3 tonedDye = dye / (vec3(1.0) + dye * 1.15);
    tonedDye = pow(max(tonedDye, vec3(0.0)), vec3(0.92));

    vec2 vel = texture2D(uVelocity, vUv).xy;

    // Fit photo inside frame with breathing room for overlays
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

    float swirl = (1.0 - smoothstep(0.18, 0.98, uReveal));
    vec2 nWarp = vec2(
      noise2(vUv * 5.0 + vec2(uTime * 0.45, 1.2)) - 0.5,
      noise2(vUv * 5.0 - vec2(2.7, uTime * 0.38)) - 0.5
    );
    vec2 warpedUv = clamp(pUv + (vel * 0.01 + nWarp * 0.22) * swirl * uTurbulence, 0.0, 1.0);
    vec3 photoCol = texture2D(uPhoto, warpedUv).rgb;
    float lum = dot(photoCol, vec3(0.299, 0.587, 0.114));
    vec3 styledPhoto = uStyle > 1.5 ? thermalRamp(lum) : photoCol;

    float nMask = noise2(pUv * 4.5 + vel * 0.16 + vec2(uTime * 0.22, -uTime * 0.16));
    float distEdge = length((pUv - 0.5) * 1.42);
    float revealThreshold = uReveal * 1.48 - distEdge * 0.36 + (nMask - 0.5) * 0.38 * swirl;
    vec2 edgeD = abs(pUv - 0.5);
    float edgeMask = (1.0 - smoothstep(0.41, 0.50, edgeD.x)) * (1.0 - smoothstep(0.41, 0.50, edgeD.y));
    float photoAlpha = smoothstep(0.18, 0.62, revealThreshold) * inside * mix(edgeMask, 1.0, smoothstep(0.75, 1.0, uReveal) * 0.45);

    vec3 bgBase = uStyle > 0.5 && uStyle < 1.5 ? vec3(0.95, 0.93, 0.89) : vec3(0.02, 0.025, 0.045);
    vec3 smokeCol = uStyle > 0.5 && uStyle < 1.5
      ? mix(bgBase, bgBase * (1.0 - clamp(tonedDye * 0.72, 0.0, 0.76)), 0.88)
      : bgBase + tonedDye * (1.02 - uReveal * 0.32);

    gl_FragColor = vec4(clamp(mix(smokeCol, styledPhoto, photoAlpha), 0.0, 1.0), 1.0);
  }
`;

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  let r = 0, g = 0, b = 0;
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  switch (i % 6) {
    case 0: r = v; g = t; b = p; break;
    case 1: r = q; g = v; b = p; break;
    case 2: r = p; g = v; b = t; break;
    case 3: r = p; g = q; b = v; break;
    case 4: r = t; g = p; b = v; break;
    case 5: r = v; g = p; b = q; break;
  }
  return [r, g, b];
}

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
  const SIM_RES = 128;
  const DYE_RES = 512;
  const BLOOM_LEVELS = 5;

  let renderer: THREE.WebGLRenderer | null = null;
  let quadScene: THREE.Scene | null = null;
  let quadCam: THREE.OrthographicCamera | null = null;
  let quadMesh: THREE.Mesh | null = null;

  let velFbo: ReturnType<typeof createDoubleFbo> | null = null;
  let dyeFbo: ReturnType<typeof createDoubleFbo> | null = null;
  let pressFbo: ReturnType<typeof createDoubleFbo> | null = null;
  let curlFbo: THREE.WebGLRenderTarget | null = null;
  let divFbo: THREE.WebGLRenderTarget | null = null;
  let bloomFbo: THREE.WebGLRenderTarget | null = null;
  let bloomMips: THREE.WebGLRenderTarget[] = [];
  let sunMaskFbo: THREE.WebGLRenderTarget | null = null;
  let sunFbo: THREE.WebGLRenderTarget | null = null;

  let splatMat: THREE.ShaderMaterial | null = null;
  let clearMat: THREE.ShaderMaterial | null = null;
  let curlMat: THREE.ShaderMaterial | null = null;
  let vortMat: THREE.ShaderMaterial | null = null;
  let divMat: THREE.ShaderMaterial | null = null;
  let pressMat: THREE.ShaderMaterial | null = null;
  let gradMat: THREE.ShaderMaterial | null = null;
  let advMat: THREE.ShaderMaterial | null = null;
  let bloomPreMat: THREE.ShaderMaterial | null = null;
  let bloomBlurMat: THREE.ShaderMaterial | null = null;
  let bloomFinalMat: THREE.ShaderMaterial | null = null;
  let sunMaskMat: THREE.ShaderMaterial | null = null;
  let sunMat: THREE.ShaderMaterial | null = null;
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
  let lastBurstBucket = -1;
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
      const rtOpts: THREE.RenderTargetOptions = {
        type: fboType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false,
      };

      velFbo = createDoubleFbo(SIM_RES, SIM_RES, fboType);
      pressFbo = createDoubleFbo(SIM_RES, SIM_RES, fboType);
      dyeFbo = createDoubleFbo(DYE_RES, DYE_RES, fboType);
      curlFbo = new THREE.WebGLRenderTarget(SIM_RES, SIM_RES, rtOpts);
      divFbo = new THREE.WebGLRenderTarget(SIM_RES, SIM_RES, rtOpts);

      // Pavel bloom pyramid (256 -> 128 -> 64 -> 32 -> 16 -> 8)
      bloomFbo = new THREE.WebGLRenderTarget(256, 256, rtOpts);
      bloomMips = [];
      let bw = 128;
      for (let i = 0; i < BLOOM_LEVELS; i++) {
        bloomMips.push(new THREE.WebGLRenderTarget(bw, bw, rtOpts));
        bw = Math.max(8, bw >> 1);
      }

      sunMaskFbo = new THREE.WebGLRenderTarget(192, 192, rtOpts);
      sunFbo = new THREE.WebGLRenderTarget(192, 192, rtOpts);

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
        uRadius: { value: 0.015 },
      });
      clearMat = mk(CLEAR_FRAG, {
        uTexture: { value: null },
        uValue: { value: 0.8 },
      });
      curlMat = mk(CURL_FRAG, {
        uVelocity: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / SIM_RES, 1 / SIM_RES) },
      });
      vortMat = mk(VORTICITY_FRAG, {
        uVelocity: { value: null },
        uCurl: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / SIM_RES, 1 / SIM_RES) },
        uCurlStrength: { value: 30 },
        uDt: { value: 0.016 },
      });
      divMat = mk(DIVERGENCE_FRAG, {
        uVelocity: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / SIM_RES, 1 / SIM_RES) },
      });
      pressMat = mk(PRESSURE_FRAG, {
        uPressure: { value: null },
        uDivergence: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / SIM_RES, 1 / SIM_RES) },
      });
      gradMat = mk(GRADIENT_FRAG, {
        uPressure: { value: null },
        uVelocity: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / SIM_RES, 1 / SIM_RES) },
      });
      advMat = mk(ADVECTION_FRAG, {
        uVelocity: { value: null },
        uSource: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / SIM_RES, 1 / SIM_RES) },
        uDt: { value: 0.016 },
        uDissipation: { value: 1.0 },
      });
      bloomPreMat = mk(BLOOM_PREFILTER_FRAG, {
        uTexture: { value: null },
        uCurve: { value: new THREE.Vector3(0.18, 0.84, 0.59) },
        uThreshold: { value: 0.45 },
      });
      bloomBlurMat = mk(BLOOM_BLUR_FRAG, {
        uTexture: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / 128, 1 / 128) },
      });
      bloomFinalMat = mk(BLOOM_FINAL_FRAG, {
        uTexture: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / 64, 1 / 64) },
        uIntensity: { value: 0.8 },
      });
      sunMaskMat = mk(SUNRAYS_MASK_FRAG, {
        uTexture: { value: null },
      });
      sunMat = mk(SUNRAYS_FRAG, {
        uTexture: { value: null },
        uWeight: { value: 0.9 },
      });
      dispMat = mk(DISPLAY_FRAG, {
        uDye: { value: null },
        uVelocity: { value: null },
        uPhoto: { value: null },
        uBloom: { value: null },
        uSunrays: { value: null },
        uDyeTexelSize: { value: new THREE.Vector2(1 / DYE_RES, 1 / DYE_RES) },
        uShadingEnabled: { value: 1 },
        uBloomEnabled: { value: 1 },
        uSunraysEnabled: { value: 1 },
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

  const blit = (mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null, clearAdditive = false) => {
    if (!renderer || !quadScene || !quadCam || !quadMesh) return;
    quadMesh.material = mat;
    const prevAuto = renderer.autoClear;
    if (clearAdditive) {
      renderer.autoClear = false;
      mat.transparent = true;
      mat.blending = THREE.AdditiveBlending;
    } else {
      renderer.autoClear = true;
      mat.transparent = false;
      mat.blending = THREE.NoBlending;
    }
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
    renderer.autoClear = prevAuto;
  };

  const splat = (px: number, py: number, dx: number, dy: number, col: [number, number, number], radius: number, aspect: number) => {
    if (!velFbo || !dyeFbo || !splatMat) return;
    splatMat.uniforms.uAspect.value = aspect;
    splatMat.uniforms.uPoint.value.set(px, py);
    splatMat.uniforms.uColor.value.set(dx, dy, 0);
    splatMat.uniforms.uRadius.value = radius;
    splatMat.uniforms.uTarget.value = velFbo.read.texture;
    blit(splatMat, velFbo.write);
    velFbo.swap();

    splatMat.uniforms.uColor.value.set(col[0], col[1], col[2]);
    splatMat.uniforms.uRadius.value = radius * 0.92;
    splatMat.uniforms.uTarget.value = dyeFbo.read.texture;
    blit(splatMat, dyeFbo.write);
    dyeFbo.swap();
  };

  const multipleSplats = (count: number, aspect: number, colorMode: FluidColorMode, seedOffset: number) => {
    for (let i = 0; i < count; i++) {
      const s = seedOffset + i * 1.618;
      const px = 0.14 + (((Math.sin(s * 12.9898) * 43758.5453) % 1) + 1) % 1 * 0.72;
      const py = 0.14 + (((Math.sin(s * 78.233) * 43758.5453) % 1) + 1) % 1 * 0.72;
      const ang = s * 6.283;
      const force = 26;
      const rgb = colorMode === 'pavel_colorful'
        ? hsvToRgb((s * 0.37) % 1, 1.0, 1.0)
        : dominantColors[i % dominantColors.length];
      splat(px, py, Math.cos(ang) * force, Math.sin(ang) * force, [rgb[0] * 0.16, rgb[1] * 0.16, rgb[2] * 0.16], 0.011, aspect);
    }
  };

  const clearFbos = () => {
    if (!renderer) return;
    renderer.setClearColor(0x000000, 1);
    const targets = [
      velFbo?.read, velFbo?.write, dyeFbo?.read, dyeFbo?.write,
      pressFbo?.read, pressFbo?.write, curlFbo, divFbo, bloomFbo, sunMaskFbo, sunFbo,
      ...bloomMips,
    ];
    for (const t of targets) {
      if (!t) continue;
      renderer.setRenderTarget(t);
      renderer.clear();
    }
    renderer.setRenderTarget(null);
    simClock = 0;
  };

  const stepFluid = (dt: number, aspect: number, curlStrength: number, colorMode: FluidColorMode) => {
    if (!velFbo || !dyeFbo || !pressFbo || !curlFbo || !divFbo) return;
    if (!splatMat || !clearMat || !curlMat || !vortMat || !divMat || !pressMat || !gradMat || !advMat) return;

    simClock += dt;
    // Two continuous counter-rotating vortex plumes matching photo colors or Pavel vivid HSV
    for (let s = 0; s < 2; s++) {
      const ang = simClock * (s === 0 ? 1.45 : -1.15) + s * Math.PI;
      const px = 0.5 + Math.cos(ang) * 0.25;
      const py = 0.5 + Math.sin(ang * 1.25) * 0.24;
      const dx = -Math.sin(ang) * 22;
      const dy = Math.cos(ang * 1.25) * 22;
      const col = colorMode === 'pavel_colorful'
        ? hsvToRgb(((simClock * 0.22 + s * 0.48) % 1), 1.0, 1.0)
        : dominantColors[(Math.floor(simClock * 1.4) + s) % dominantColors.length];
      const dyeGain = colorMode === 'pavel_colorful' ? 0.165 : 0.105;
      splat(px, py, dx, dy, [col[0] * dyeGain, col[1] * dyeGain, col[2] * dyeGain], 0.012, aspect);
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

    // PavelDoGreat pressure damping (0.8) prior to Jacobi relaxation
    clearMat.uniforms.uTexture.value = pressFbo.read.texture;
    clearMat.uniforms.uValue.value = 0.8;
    blit(clearMat, pressFbo.write);
    pressFbo.swap();

    for (let i = 0; i < 18; i++) {
      pressMat.uniforms.uPressure.value = pressFbo.read.texture;
      pressMat.uniforms.uDivergence.value = divFbo.texture;
      blit(pressMat, pressFbo.write);
      pressFbo.swap();
    }

    gradMat.uniforms.uPressure.value = pressFbo.read.texture;
    gradMat.uniforms.uVelocity.value = velFbo.read.texture;
    blit(gradMat, velFbo.write);
    velFbo.swap();

    // PavelDoGreat decay = 1.0 + dissipation * dt
    advMat.uniforms.uVelocity.value = velFbo.read.texture;
    advMat.uniforms.uSource.value = velFbo.read.texture;
    advMat.uniforms.uTexelSize.value.set(1 / SIM_RES, 1 / SIM_RES);
    advMat.uniforms.uDt.value = dt;
    advMat.uniforms.uDissipation.value = 0.25;
    blit(advMat, velFbo.write);
    velFbo.swap();

    advMat.uniforms.uVelocity.value = velFbo.read.texture;
    advMat.uniforms.uSource.value = dyeFbo.read.texture;
    advMat.uniforms.uTexelSize.value.set(1 / DYE_RES, 1 / DYE_RES);
    advMat.uniforms.uDissipation.value = 1.05;
    blit(advMat, dyeFbo.write);
    dyeFbo.swap();
  };

  const applyBloomAndSunrays = (enableBloom: boolean, bloomIntensity: number, enableSunrays: boolean, sunWeight: number) => {
    if (!dyeFbo) return;
    if (enableBloom && bloomFbo && bloomMips.length > 0 && bloomPreMat && bloomBlurMat && bloomFinalMat) {
      const threshold = 0.35;
      const knee = threshold * 0.7;
      bloomPreMat.uniforms.uTexture.value = dyeFbo.read.texture;
      bloomPreMat.uniforms.uCurve.value.set(threshold - knee, knee * 2, 0.25 / Math.max(0.001, knee));
      bloomPreMat.uniforms.uThreshold.value = threshold;
      blit(bloomPreMat, bloomMips[0]);

      let last = bloomMips[0];
      for (let i = 1; i < bloomMips.length; i++) {
        const dest = bloomMips[i];
        bloomBlurMat.uniforms.uTexture.value = last.texture;
        bloomBlurMat.uniforms.uTexelSize.value.set(1 / last.width, 1 / last.height);
        blit(bloomBlurMat, dest);
        last = dest;
      }

      for (let i = bloomMips.length - 2; i >= 0; i--) {
        const src = bloomMips[i + 1];
        const dest = bloomMips[i];
        bloomBlurMat.uniforms.uTexture.value = src.texture;
        bloomBlurMat.uniforms.uTexelSize.value.set(1 / src.width, 1 / src.height);
        blit(bloomBlurMat, dest, true);
      }

      bloomFinalMat.uniforms.uTexture.value = bloomMips[0].texture;
      bloomFinalMat.uniforms.uTexelSize.value.set(1 / bloomMips[0].width, 1 / bloomMips[0].height);
      bloomFinalMat.uniforms.uIntensity.value = bloomIntensity;
      blit(bloomFinalMat, bloomFbo);
    }

    if (enableSunrays && sunMaskFbo && sunFbo && sunMaskMat && sunMat) {
      sunMaskMat.uniforms.uTexture.value = dyeFbo.read.texture;
      blit(sunMaskMat, sunMaskFbo);
      sunMat.uniforms.uTexture.value = sunMaskFbo.texture;
      sunMat.uniforms.uWeight.value = sunWeight;
      blit(sunMat, sunFbo);
    }
  };

  return {
    getBaseDurationSec: (_params, holdSec) => 9.8 + holdSec,
    getSummaryMeta: () => `Pavel N-S GPU · ${DYE_RES}²`,
    getPhaseLabel: (prog, isReveal) =>
      isReveal ? 'Condensación · 100%' : `Simulando fluidos ${Math.round(prog * 100)}%`,
    prepare: (ctx, params) => {
      ensureGl(ctx.width, ctx.height);
      photoTex?.dispose();
      const src = ctx.processed.preparedCanvas;
      photoAspect = src.width / Math.max(1, src.height);
      photoTex = new THREE.CanvasTexture(src);
      photoTex.colorSpace = THREE.NoColorSpace;
      photoTex.minFilter = THREE.LinearFilter;
      photoTex.magFilter = THREE.LinearFilter;
      photoTex.needsUpdate = true;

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
          picked.push([
            Math.max(0.06, Math.min(1, lum + (r - lum) * 2.2)),
            Math.max(0.10, Math.min(1, lum + (g - lum) * 2.2)),
            Math.max(0.16, Math.min(1, lum + (b - lum) * 2.2)),
          ]);
        }
        dominantColors = [
          picked[0] ?? [0.06, 0.78, 0.95],
          [0.08, 0.72, 0.92],
          picked[2] ?? [0.78, 0.24, 0.95],
          [0.95, 0.42, 0.18],
        ];
      }

      clearFbos();
      const aspect = ctx.width / Math.max(1, ctx.height);
      const colorMode = (params.colorMode as FluidColorMode) || 'photo_palette';
      multipleSplats(6, aspect, colorMode, 1.3);
      for (let i = 0; i < 18; i++) stepFluid(0.02, aspect, Number(params.vorticity ?? 30), colorMode);
      lastRenderTime = -1;
      lastBurstBucket = -1;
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
      const colorMode = (params.colorMode as FluidColorMode) || 'photo_palette';
      const shading = Boolean(params.shading ?? true);
      const bloom = Boolean(params.bloom ?? true);
      const bloomIntensity = Number(params.bloomIntensity ?? 0.8);
      const sunrays = Boolean(params.sunrays ?? true);

      if (isPreview) {
        stepFluid(0.016, aspect, curlVal, colorMode);
      } else if (lastRenderTime < 0 || Math.abs(timeSec - lastRenderTime) > 0.25) {
        clearFbos();
        multipleSplats(5, aspect, colorMode, 2.7 + timeSec * 0.4);
        const steps = Math.min(26, 12 + Math.floor(timeSec * 2));
        for (let i = 0; i < steps; i++) stepFluid(0.022, aspect, curlVal, colorMode);
      } else {
        const burstBucket = Math.floor(timeSec / 2.2);
        if (burstBucket !== lastBurstBucket && timeSec < durationSec - holdSec - 1.2) {
          lastBurstBucket = burstBucket;
          multipleSplats(3, aspect, colorMode, 11.3 + burstBucket * 3.1);
        }
        stepFluid(Math.max(0.012, Math.min(0.032, timeSec - lastRenderTime)), aspect, curlVal, colorMode);
      }
      lastRenderTime = timeSec;

      applyBloomAndSunrays(bloom, bloomIntensity, sunrays, 0.85);

      const activeDur = Math.max(0.2, durationSec - holdSec);
      const rawP = isPreview ? 1 : Math.max(0, Math.min(1, timeSec / activeDur));
      const easedReveal = isPreview ? 1 : Math.pow(rawP, 1.08);

      if (dispMat && dyeFbo && velFbo && bloomFbo && sunFbo) {
        dispMat.uniforms.uDye.value = dyeFbo.read.texture;
        dispMat.uniforms.uVelocity.value = velFbo.read.texture;
        dispMat.uniforms.uPhoto.value = photoTex;
        dispMat.uniforms.uBloom.value = bloomFbo.texture;
        dispMat.uniforms.uSunrays.value = sunFbo.texture;
        dispMat.uniforms.uShadingEnabled.value = shading ? 1 : 0;
        dispMat.uniforms.uBloomEnabled.value = bloom ? 1 : 0;
        dispMat.uniforms.uSunraysEnabled.value = sunrays ? 1 : 0;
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
      bloomFbo?.dispose();
      sunMaskFbo?.dispose();
      sunFbo?.dispose();
      for (const m of bloomMips) m.dispose();
      bloomMips = [];
      photoTex?.dispose();
      splatMat?.dispose();
      clearMat?.dispose();
      curlMat?.dispose();
      vortMat?.dispose();
      divMat?.dispose();
      pressMat?.dispose();
      gradMat?.dispose();
      advMat?.dispose();
      bloomPreMat?.dispose();
      bloomBlurMat?.dispose();
      bloomFinalMat?.dispose();
      sunMaskMat?.dispose();
      sunMat?.dispose();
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
      bloomFbo = null;
      sunMaskFbo = null;
      sunFbo = null;
      photoTex = null;
    },
  };
}

export const FLUID_LAB: LabDefinition = {
  id: 'fluid',
  studyId: 'fluid',
  displayName: 'FluidReveal',
  shortName: 'FluidReveal',
  badge: 'Pavel N-S WebGL',
  accent: '#06b6d4',
  emptyTitle: 'Espacio de trabajo FluidReveal',
  emptyDescription:
    'Simulación GPU Navier-Stokes basada en PavelDoGreat: shading normalizado, bloom multipaso, sunrays volumétricos, bordes reflectivos y ráfagas HSV/paleta de foto que se condensan en tu imagen.',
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
    colorMode: 'photo_palette',
    vorticity: 30,
    turbulence: 1.0,
    bloomIntensity: 0.8,
    shading: true,
    bloom: true,
    sunrays: true,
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
      kind: 'select',
      key: 'colorMode',
      label: 'Color del fluido',
      options: [
        { value: 'photo_palette', label: 'Paleta de tu foto' },
        { value: 'pavel_colorful', label: 'Espectro HSV (Pavel)' },
      ],
    },
    {
      kind: 'slider',
      key: 'vorticity',
      label: 'Vorticidad (curl)',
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
    {
      kind: 'slider',
      key: 'bloomIntensity',
      label: 'Intensidad Bloom',
      min: 0.2,
      max: 1.6,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
      visibleWhen: (p) => Boolean(p.bloom ?? true),
    },
    {
      kind: 'toggle',
      key: 'shading',
      label: 'Shading líquido 3D',
    },
    {
      kind: 'toggle',
      key: 'bloom',
      label: 'Bloom piramidal',
    },
    {
      kind: 'toggle',
      key: 'sunrays',
      label: 'Sunrays volumétricos',
    },
  ],
  createRenderer: createFluidRenderer,
};
