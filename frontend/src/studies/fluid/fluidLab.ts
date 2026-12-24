import * as THREE from 'three';
import { playRevealChord, playSoftClick, renderOfflineImpulseTrack } from '../../shared/lab/audioUtils';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';

type FluidMode = 'unswirl_photo' | 'ink_paint' | 'ebru_marble';
type FluidPaletteMode = 'photo_true' | 'pavel_accent' | 'obsidian_paper';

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
    vec3 splat = exp(-dot(p, p) / max(0.00002, uRadius)) * uColor;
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

/**
 * Core FluidReveal composition shader:
 * Instead of dumping foggy random blobs over black, the real photograph itself IS the silky liquid!
 * - Mode 0 (unswirl_photo): Multi-pass divergence-free curl-vortex marbling (like reversing ink in glycerol).
 *   100% deterministic at any timestamp, razor-sharp at full export resolution, zero muddy blur!
 * - Mode 1 (ink_paint): Crisp high-res photo colors poured through thin Pavel Navier-Stokes filaments (radius ~0.002).
 * - Mode 2 (ebru_marble): Turkish Ebru comb-rake & sinusoidal vortex striations unwinding smoothly into the photo.
 */
const DISPLAY_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uDye;
  uniform sampler2D uVelocity;
  uniform sampler2D uPhoto;
  uniform sampler2D uBloom;
  uniform vec2 uDyeTexelSize;
  uniform float uMode; // 0 = unswirl_photo, 1 = ink_paint, 2 = ebru_marble
  uniform float uBgStyle; // 0 = dark obsidian, 1 = warm cotton paper
  uniform float uReveal; // 0..1 smooth progress
  uniform float uSwirlAmp; // 0.4..2.0
  uniform float uTime;
  uniform float uShading;
  uniform float uBloomEnabled;
  uniform float uPhotoAspect;
  uniform float uCanvasAspect;
  uniform float uAccentRibbons; // 0..1 Pavel dye ribbons strength

  vec2 mirrorUv(vec2 uv) {
    vec2 m = mod(uv, 2.0);
    return vec2(m.x > 1.0 ? 2.0 - m.x : m.x, m.y > 1.0 ? 2.0 - m.y : m.y);
  }

  // Smooth multi-octave curl-like divergence-free liquid warp (razor-sharp silky ribbons!)
  vec2 curlField(vec2 p, float t, float freq) {
    float a = sin(p.y * freq + t * 0.72) * cos(p.x * (freq * 0.65) - t * 0.51);
    float b = cos(p.x * freq - t * 0.64) * sin(p.y * (freq * 0.7) + t * 0.48);
    // Perpendicular swirl terms guarantee smooth looping eddies with zero tearing
    vec2 v = vec2(
      sin(p.y * freq * 1.15 + b * 2.1 + t * 0.6),
      cos(p.x * freq * 1.15 - a * 2.1 - t * 0.55)
    );
    return v;
  }

  // Iterative marbling flow map (Euler/RK2 integration over layered vortices)
  vec2 marblingWarp(vec2 uv, float chaos, float t, float amp) {
    vec2 q = uv;
    float drift = t * 0.32;
    // 6 crisp iterative curl-advection steps produce authentic folded oil/acrylic filaments
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float freq = 2.8 + fi * 1.15;
      float stepK = (0.042 - fi * 0.004) * chaos * amp;
      vec2 v1 = curlField(q, drift + fi * 1.7, freq);
      // Midpoint RK2 sample keeps folds smooth & organic instead of zigzagging
      vec2 v2 = curlField(q + v1 * stepK * 0.5, drift + fi * 1.7 + 0.1, freq);
      q += v2 * stepK;
    }
    // Add 2 sweeping localized whirlpool vortices mimicking swirling paint in water
    vec2 c1 = vec2(0.32 + sin(t * 0.4) * 0.08, 0.38 + cos(t * 0.35) * 0.08);
    vec2 c2 = vec2(0.68 + cos(t * 0.33) * 0.08, 0.62 + sin(t * 0.38) * 0.08);
    vec2 d1 = q - c1;
    vec2 d2 = q - c2;
    float r1 = length(d1);
    float r2 = length(d2);
    float ang1 = exp(-r1 * r1 * 6.5) * 2.4 * chaos * amp;
    float ang2 = -exp(-r2 * r2 * 6.5) * 2.2 * chaos * amp;
    float s1 = sin(ang1); float k1 = cos(ang1);
    float s2 = sin(ang2); float k2 = cos(ang2);
    q = c1 + mat2(k1, -s1, s1, k1) * d1;
    d2 = q - c2;
    q = c2 + mat2(k2, -s2, s2, k2) * d2;
    return q;
  }

  // Turkish Ebru paper marbling: periodic rake comb + cross-comb + spiral curl
  vec2 ebruWarp(vec2 uv, float chaos, float t, float amp) {
    vec2 q = uv;
    float k = chaos * amp;
    // Horizontal comb teeth
    float teethY = sin(q.y * 28.0 + t * 0.45) * 0.11 * k;
    q.x += teethY;
    // Vertical return comb
    float teethX = sin(q.x * 20.0 - t * 0.38) * 0.095 * k;
    q.y += teethX;
    // Secondary diagonal fine marbling waves
    float wave = sin((q.x + q.y) * 14.0 + t * 0.5) * 0.055 * k;
    q += vec2(wave, -wave);
    // Final gentle whirl
    vec2 d = q - 0.5;
    float r = length(d);
    float ang = exp(-r * r * 5.0) * 1.9 * k;
    float cs = cos(ang); float sn = sin(ang);
    q = 0.5 + mat2(cs, -sn, sn, cs) * d;
    return q;
  }

  vec2 sampleFramed(vec2 uv, out float mask) {
    vec2 centered = uv - vec2(0.5, 0.54);
    float maxFracW = 0.88;
    float maxFracH = 0.62;
    float drawW = maxFracW;
    float drawH = (drawW * uCanvasAspect) / max(0.2, uPhotoAspect);
    if (drawH > maxFracH) {
      drawH = maxFracH;
      drawW = (drawH * uPhotoAspect) / max(0.2, uCanvasAspect);
    }
    vec2 pUv = centered / vec2(drawW, drawH) + 0.5;
    vec2 edge = min(pUv, 1.0 - pUv);
    mask = smoothstep(0.0, 0.012, min(edge.x, edge.y));
    return pUv;
  }

  void main() {
    float insideRaw = 0.0;
    vec2 pUv = sampleFramed(vUv, insideRaw);

    // Smooth non-linear chaos decay: lively swirling first 60%, dramatic crisp convergence 60->100%!
    float easeInv = pow(clamp(1.0 - uReveal, 0.0, 1.0), 1.55);
    vec2 vel = texture2D(uVelocity, vUv).xy;

    // Slight gentle background canvas tint matching photo gallery tone
    vec3 bgCol = uBgStyle > 0.5 ? vec3(0.95, 0.93, 0.89) : vec3(0.035, 0.042, 0.062);

    // Subtle Pavel Navier-Stokes dye ribbon layer
    vec3 dye = texture2D(uDye, vUv).rgb;
    float spec = 0.0;
    float dyeDiff = 1.0;
    if (uShading > 0.5) {
      vec3 lc = texture2D(uDye, vUv - vec2(uDyeTexelSize.x, 0.0)).rgb;
      vec3 rc = texture2D(uDye, vUv + vec2(uDyeTexelSize.x, 0.0)).rgb;
      vec3 tc = texture2D(uDye, vUv + vec2(0.0, uDyeTexelSize.y)).rgb;
      vec3 bc = texture2D(uDye, vUv - vec2(0.0, uDyeTexelSize.y)).rgb;
      float dx = length(rc) - length(lc);
      float dy = length(tc) - length(bc);
      vec3 n = normalize(vec3(dx * 2.2, dy * 2.2, 0.035));
      dyeDiff = clamp(dot(n, normalize(vec3(0.35, 0.55, 0.9))), 0.68, 1.18);
      vec3 halfV = normalize(normalize(vec3(0.35, 0.55, 0.9)) + vec3(0.0, 0.0, 1.0));
      spec = pow(max(0.0, dot(n, halfV)), 26.0) * 0.42;
    }

    vec3 bloom = uBloomEnabled > 0.5 ? texture2D(uBloom, vUv).rgb * 0.32 : vec3(0.0);
    vec3 dyeClean = (dye * dyeDiff + bloom);
    // Gentle filmic shoulder prevents milky whiteout while keeping silk filaments vivid
    dyeClean = dyeClean / (vec3(1.0) + dyeClean * 0.55);

    vec3 outCol = bgCol;

    if (uMode < 0.5 || uMode > 1.5) {
      // Mode 0 (unswirl_photo) or Mode 2 (ebru_marble): THE PHOTO ITSELF IS THE LIQUID!
      // Compute displacement using mirror-wrapped UVs so zero black borders or seam tears appear!
      vec2 baseUv = clamp(pUv, 0.0, 1.0);
      vec2 warped = uMode > 1.5
        ? ebruWarp(baseUv, easeInv * 1.18, uTime, uSwirlAmp)
        : marblingWarp(baseUv, easeInv * 1.25, uTime, uSwirlAmp);

      // Blend tiny live Navier-Stokes velocity shear right into the photo marbling
      warped += vel * 0.00055 * easeInv * uSwirlAmp;
      vec2 mUv = mirrorUv(warped);

      // Chromatic dispersion along liquid shear creates glossy prismatic glass/oil sheen!
      vec2 disp = (warped - baseUv) * 0.025 * easeInv;
      vec3 photoCol;
      photoCol.r = texture2D(uPhoto, mirrorUv(warped + disp)).r;
      photoCol.g = texture2D(uPhoto, mUv).g;
      photoCol.b = texture2D(uPhoto, mirrorUv(warped - disp)).b;

      // Subtle glossy liquid surface relief computed from local warp gradient (looks like wet acrylic/resin!)
      float lumaVal = dot(photoCol, vec3(0.299, 0.587, 0.114));
      if (uShading > 0.5 && easeInv > 0.01) {
        vec2 wX = uMode > 1.5
          ? ebruWarp(baseUv + vec2(0.006, 0.0), easeInv * 1.18, uTime, uSwirlAmp)
          : marblingWarp(baseUv + vec2(0.006, 0.0), easeInv * 1.25, uTime, uSwirlAmp);
        vec2 wY = uMode > 1.5
          ? ebruWarp(baseUv + vec2(0.0, 0.006), easeInv * 1.18, uTime, uSwirlAmp)
          : marblingWarp(baseUv + vec2(0.0, 0.006), easeInv * 1.25, uTime, uSwirlAmp);
        float lX = dot(texture2D(uPhoto, mirrorUv(wX)).rgb, vec3(0.299, 0.587, 0.114));
        float lY = dot(texture2D(uPhoto, mirrorUv(wY)).rgb, vec3(0.299, 0.587, 0.114));
        vec3 nSurf = normalize(vec3((lX - lumaVal) * 5.2, (lY - lumaVal) * 5.2, 0.55));
        vec3 lightDir = normalize(vec3(0.45, 0.65, 0.9));
        float rim = clamp(dot(nSurf, lightDir), 0.78, 1.18);
        float glossy = pow(max(0.0, dot(nSurf, normalize(lightDir + vec3(0.0, 0.0, 1.0)))), 24.0) * 0.34 * easeInv;
        photoCol = photoCol * rim + vec3(glossy);
      }

      // Layer thin glistening Pavel dye streaks gently inside the card, settling cleanly to crisp photo
      float ribbonFade = uAccentRibbons * smoothstep(0.0, 0.25, easeInv);
      vec3 mixed = photoCol + dyeClean * ribbonFade * 0.34 + vec3(spec * ribbonFade * 0.75);

      // Keep outer margin completely clean (zero stray fog smears behind top/bottom text)
      outCol = mix(bgCol, mixed, insideRaw);

      // Thin crisp gallery border frame
      vec2 edgeD = min(pUv, 1.0 - pUv);
      float frameLine = smoothstep(0.005, 0.001, abs(min(edgeD.x, edgeD.y))) * step(-0.006, min(edgeD.x, edgeD.y));
      outCol = mix(outCol, uBgStyle > 0.5 ? vec3(0.22) : vec3(0.75, 0.85, 0.95), frameLine * 0.28);
    } else {
      // Mode 1 (ink_paint): Crisp thin photo-tinted liquid filaments sweeping cleanly INSIDE the frame
      vec3 softDye = dyeClean / (vec3(1.0) + dyeClean * 1.9);
      float dyeLum = max(softDye.r, max(softDye.g, softDye.b));
      vec2 warped = mirrorUv(pUv + vel * 0.0011 * easeInv * uSwirlAmp);
      vec3 photoSharp = texture2D(uPhoto, warped).rgb;

      // Soft organic paint mask driven strictly by live filaments + radial growth from subject
      float distC = length((pUv - 0.5) * 1.35);
      float trailMask = smoothstep(0.10, 0.44, dyeLum * 1.15 + uReveal * 1.28 - distC * 0.42);
      float solidLock = smoothstep(0.68, 0.99, uReveal);
      float revealAlpha = max(trailMask, solidLock);

      // Delicate tinted glow along the wet ink front (never blows out to white, vanishes cleanly at 100%)
      vec3 wetRim = (softDye * 0.58 + vec3(spec * 0.35)) * easeInv;
      vec3 inkSurf = uBgStyle > 0.5
        ? mix(bgCol, photoSharp, revealAlpha)
        : mix(bgCol + wetRim * 0.65, photoSharp + wetRim * 0.22, revealAlpha);
      outCol = mix(bgCol, inkSurf, insideRaw);

      // Subtle frame outline matching the other two fluid modes
      vec2 edgeD = min(pUv, 1.0 - pUv);
      float frameLine = smoothstep(0.005, 0.001, abs(min(edgeD.x, edgeD.y))) * step(-0.006, min(edgeD.x, edgeD.y));
      outCol = mix(outCol, uBgStyle > 0.5 ? vec3(0.22) : vec3(0.75, 0.85, 0.95), frameLine * 0.22);
    }

    gl_FragColor = vec4(clamp(outCol, 0.0, 1.0), 1.0);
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
  const BLOOM_LEVELS = 4;

  let renderer: THREE.WebGLRenderer | null = null;
  let quadScene: THREE.Scene | null = null;
  let quadCam: THREE.OrthographicCamera | null = null;
  let quadMesh: THREE.Mesh | null = null;

  let velFbo: ReturnType<typeof createDoubleFbo> | null = null;
  let dyeFbo: ReturnType<typeof createDoubleFbo> | null = null;
  let pressFbo: ReturnType<typeof createDoubleFbo> | null = null;
  let curlFbo: THREE.WebGLRenderTarget | null = null;
  let divFbo: THREE.WebGLRenderTarget | null = null;
  let bloomMips: THREE.WebGLRenderTarget[] = [];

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
  let dispMat: THREE.ShaderMaterial | null = null;

  let photoTex: THREE.CanvasTexture | null = null;
  let photoAspect = 1;
  let photoSampleData: Uint8ClampedArray | null = null;
  let photoSampleW = 64;
  let photoSampleH = 64;
  let simClock = 0;
  let lastRenderTime = -1;
  let lastSwooshBucket = -1;

  const samplePhotoColorAt = (u: number, v: number): [number, number, number] => {
    if (!photoSampleData) return [0.2, 0.78, 0.96];
    const x = Math.max(0, Math.min(photoSampleW - 1, Math.floor(u * photoSampleW)));
    // Canvas y=0 is top, WebGL v=0 is bottom
    const y = Math.max(0, Math.min(photoSampleH - 1, Math.floor((1 - v) * photoSampleH)));
    const o = (y * photoSampleW + x) * 4;
    const r = photoSampleData[o] / 255;
    const g = photoSampleData[o + 1] / 255;
    const b = photoSampleData[o + 2] / 255;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    // Slightly brighten dark tones so thin ink ribbons stay rich against obsidian canvas
    const boost = lum < 0.18 ? 1.55 : 1.15;
    return [
      Math.min(1, r * boost + 0.04),
      Math.min(1, g * boost + 0.04),
      Math.min(1, b * boost + 0.04),
    ];
  };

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

      bloomMips = [];
      let bw = 128;
      for (let i = 0; i < BLOOM_LEVELS; i++) {
        bloomMips.push(new THREE.WebGLRenderTarget(bw, bw, rtOpts));
        bw = Math.max(16, bw >> 1);
      }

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
        uRadius: { value: 0.0022 },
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
        uCurlStrength: { value: 38 },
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
        uDissipation: { value: 0.65 },
      });
      bloomPreMat = mk(BLOOM_PREFILTER_FRAG, {
        uTexture: { value: null },
        uCurve: { value: new THREE.Vector3(0.28, 0.8, 0.45) },
        uThreshold: { value: 0.68 },
      });
      bloomBlurMat = mk(BLOOM_BLUR_FRAG, {
        uTexture: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / 128, 1 / 128) },
      });
      dispMat = mk(DISPLAY_FRAG, {
        uDye: { value: null },
        uVelocity: { value: null },
        uPhoto: { value: null },
        uBloom: { value: null },
        uDyeTexelSize: { value: new THREE.Vector2(1 / DYE_RES, 1 / DYE_RES) },
        uMode: { value: 0 },
        uBgStyle: { value: 0 },
        uReveal: { value: 1 },
        uSwirlAmp: { value: 1 },
        uTime: { value: 0 },
        uShading: { value: 1 },
        uBloomEnabled: { value: 1 },
        uPhotoAspect: { value: 1 },
        uCanvasAspect: { value: 1 },
        uAccentRibbons: { value: 0.45 },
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
    splatMat.uniforms.uRadius.value = radius * 0.72; // razor-thin PavelDoGreat ribbons!
    splatMat.uniforms.uTarget.value = dyeFbo.read.texture;
    blit(splatMat, dyeFbo.write);
    dyeFbo.swap();
  };

  const clearFbos = () => {
    if (!renderer) return;
    renderer.setClearColor(0x000000, 1);
    const targets = [
      velFbo?.read, velFbo?.write, dyeFbo?.read, dyeFbo?.write,
      pressFbo?.read, pressFbo?.write, curlFbo, divFbo,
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

  const stepFluid = (
    dt: number,
    aspect: number,
    curlStrength: number,
    paletteMode: FluidPaletteMode,
    mode: FluidMode,
  ) => {
    if (!velFbo || !dyeFbo || !pressFbo || !curlFbo || !divFbo) return;
    if (!splatMat || !clearMat || !curlMat || !vortMat || !divMat || !pressMat || !gradMat || !advMat) return;

    simClock += dt;
    // 3 thin high-velocity Pavel jets tracing Lissajous paths & sampling real photo colors!
    const jetCount = mode === 'ink_paint' ? 4 : 3;
    const radius = mode === 'ink_paint' ? 0.0018 : 0.0017;
    const force = mode === 'ink_paint' ? 58 : 66;
    for (let j = 0; j < jetCount; j++) {
      const ph = simClock * (0.95 + j * 0.37) + j * 2.094;
      const px = 0.5 + Math.sin(ph * 1.3 + j) * 0.34;
      const py = 0.54 + Math.cos(ph * 1.7 + j * 0.5) * 0.25;
      const dx = Math.cos(ph * 1.3 + j) * 1.3 * force;
      const dy = -Math.sin(ph * 1.7 + j * 0.5) * 1.7 * force;
      const col = paletteMode === 'pavel_accent'
        ? hsvToRgb(((simClock * 0.2 + j * 0.33) % 1), 0.95, 1.0)
        : samplePhotoColorAt(px, py);
      const gain = mode === 'ink_paint' ? 0.22 : 0.26;
      splat(px, py, dx, dy, [col[0] * gain, col[1] * gain, col[2] * gain], radius, aspect);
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

    clearMat.uniforms.uTexture.value = pressFbo.read.texture;
    clearMat.uniforms.uValue.value = 0.8;
    blit(clearMat, pressFbo.write);
    pressFbo.swap();

    for (let i = 0; i < 16; i++) {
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
    advMat.uniforms.uTexelSize.value.set(1 / SIM_RES, 1 / SIM_RES);
    advMat.uniforms.uDt.value = dt;
    advMat.uniforms.uDissipation.value = 0.35;
    blit(advMat, velFbo.write);
    velFbo.swap();

    advMat.uniforms.uVelocity.value = velFbo.read.texture;
    advMat.uniforms.uSource.value = dyeFbo.read.texture;
    advMat.uniforms.uTexelSize.value.set(1 / DYE_RES, 1 / DYE_RES);
    advMat.uniforms.uDissipation.value = mode === 'ink_paint' ? 1.45 : 1.15;
    blit(advMat, dyeFbo.write);
    dyeFbo.swap();
  };

  const updateBloom = () => {
    if (!dyeFbo || !bloomPreMat || !bloomBlurMat || bloomMips.length === 0) return;
    const threshold = 0.68;
    const knee = threshold * 0.6;
    bloomPreMat.uniforms.uTexture.value = dyeFbo.read.texture;
    bloomPreMat.uniforms.uCurve.value.set(threshold - knee, knee * 2, 0.25 / Math.max(0.001, knee));
    bloomPreMat.uniforms.uThreshold.value = threshold;
    blit(bloomPreMat, bloomMips[0]);

    let last = bloomMips[0];
    for (let i = 1; i < bloomMips.length; i++) {
      bloomBlurMat.uniforms.uTexture.value = last.texture;
      bloomBlurMat.uniforms.uTexelSize.value.set(1 / last.width, 1 / last.height);
      blit(bloomBlurMat, bloomMips[i]);
      last = bloomMips[i];
    }
  };

  return {
    getBaseDurationSec: (params, holdSec) => Math.max(10, Math.min(34, Number(params.activeDuration ?? 19))) + holdSec,
    getSummaryMeta: (params) => {
      const m = (params.mode as FluidMode) || 'unswirl_photo';
      const label = m === 'ink_paint' ? 'Tinta viva' : m === 'ebru_marble' ? 'Mármol Ebru' : 'Licuado inverso';
      return `${label} · ${Math.round(Number(params.activeDuration ?? 19))}s`;
    },
    getPhaseLabel: (prog, isReveal) =>
      isReveal ? 'Condensado · 100%' : `Fluido vivo ${Math.round(prog * 100)}%`,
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

      const sc = document.createElement('canvas');
      sc.width = photoSampleW;
      sc.height = photoSampleH;
      const sCtx = sc.getContext('2d', { willReadFrequently: true });
      if (sCtx) {
        sCtx.drawImage(src, 0, 0, photoSampleW, photoSampleH);
        photoSampleData = sCtx.getImageData(0, 0, photoSampleW, photoSampleH).data;
      }

      clearFbos();
      const aspect = ctx.width / Math.max(1, ctx.height);
      const mode = (params.mode as FluidMode) || 'unswirl_photo';
      const paletteMode = (params.paletteMode as FluidPaletteMode) || 'photo_true';
      const curlVal = Number(params.vorticity ?? 38);
      for (let i = 0; i < 18; i++) stepFluid(0.02, aspect, curlVal, paletteMode, mode);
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
      const mode = (params.mode as FluidMode) || 'unswirl_photo';
      const modeNum = mode === 'ink_paint' ? 1 : mode === 'ebru_marble' ? 2 : 0;
      const paletteMode = (params.paletteMode as FluidPaletteMode) || 'photo_true';
      const bgStyleNum = paletteMode === 'obsidian_paper' ? 1 : 0;
      const curlVal = Number(params.vorticity ?? 38);
      const swirlAmp = Number(params.swirlStrength ?? 1.15);
      const shading = Boolean(params.shading ?? true);
      const bloom = Boolean(params.bloom ?? true);
      const accentRibbons = Number(params.accentRibbons ?? 0.35);

      const activeDur = Math.max(0.2, durationSec - holdSec);
      const rawP = isPreview ? 1 : Math.max(0, Math.min(1, timeSec / activeDur));

      // Smooth deterministic fluid ribbon state across scrubbing & video export
      if (isPreview) {
        stepFluid(0.016, aspect, curlVal, paletteMode, mode);
      } else if (lastRenderTime < 0 || Math.abs(timeSec - lastRenderTime) > 0.35) {
        clearFbos();
        const seedT = Math.max(0, Math.min(30, timeSec));
        simClock = seedT * 0.65;
        const warmSteps = mode === 'ink_paint' ? Math.min(34, 14 + Math.round(rawP * 20)) : 16;
        for (let i = 0; i < warmSteps; i++) stepFluid(0.022, aspect, curlVal, paletteMode, mode);
      } else {
        const dt = Math.max(0.012, Math.min(0.032, timeSec - lastRenderTime));
        stepFluid(dt, aspect, curlVal, paletteMode, mode);
      }
      lastRenderTime = timeSec;

      if (bloom) updateBloom();

      if (dispMat && dyeFbo && velFbo && bloomMips.length > 0) {
        dispMat.uniforms.uDye.value = dyeFbo.read.texture;
        dispMat.uniforms.uVelocity.value = velFbo.read.texture;
        dispMat.uniforms.uPhoto.value = photoTex;
        dispMat.uniforms.uBloom.value = bloomMips[Math.min(2, bloomMips.length - 1)].texture;
        dispMat.uniforms.uMode.value = modeNum;
        dispMat.uniforms.uBgStyle.value = bgStyleNum;
        dispMat.uniforms.uReveal.value = rawP;
        dispMat.uniforms.uSwirlAmp.value = swirlAmp;
        dispMat.uniforms.uTime.value = isPreview ? simClock : timeSec;
        dispMat.uniforms.uShading.value = shading ? 1 : 0;
        dispMat.uniforms.uBloomEnabled.value = bloom ? 1 : 0;
        dispMat.uniforms.uPhotoAspect.value = photoAspect;
        dispMat.uniforms.uCanvasAspect.value = aspect;
        dispMat.uniforms.uAccentRibbons.value = accentRibbons;
        blit(dispMat, null);
      }

      ctx.drawImage(renderer!.domElement, 0, 0, w, h);

      const isReveal = rawP >= 0.999;
      return {
        eyebrowText: `FLUIDO · ${Math.round(rawP * 100)}%`,
        headlineText: isReveal ? 'IMAGEN REVELADA' : mode === 'ebru_marble' ? 'DESENREDANDO MÁRMOL' : mode === 'ink_paint' ? 'PINTANDO EN TINTA' : 'CONDENSANDO LÍQUIDO',
        highlightHeadline: isReveal,
        milestonePop: isReveal ? Math.max(0, 1 - (timeSec - activeDur) * 2.8) : 0,
      };
    },
    onLiveAudioTick: ({ curTime, durationSec, holdSec, soundVol }) => {
      if (soundVol <= 1 || curTime >= durationSec - holdSec) return;
      const bucket = Math.floor(curTime * 3.5);
      if (bucket !== lastSwooshBucket) {
        lastSwooshBucket = bucket;
        playSoftClick({
          freq: 120 + ((bucket * 47) % 110),
          decaySec: 0.24,
          gain: (soundVol / 100) * 0.025,
          type: 'sine',
        });
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 261.63),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol }) =>
      renderOfflineImpulseTrack({
        durationSec,
        holdSec,
        soundVol,
        baseHz: 165,
        eventDensityPerSec: 3.5,
        wave: 'sine',
        chordBaseHz: 261.63,
      }),
    dispose: () => {
      velFbo?.dispose();
      dyeFbo?.dispose();
      pressFbo?.dispose();
      curlFbo?.dispose();
      divFbo?.dispose();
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
      photoSampleData = null;
    },
  };
}

export const FLUID_LAB: LabDefinition = {
  id: 'fluid',
  studyId: 'fluid',
  displayName: 'FluidReveal',
  shortName: 'FluidReveal',
  badge: 'Líquido & Ebru GPU',
  accent: '#06b6d4',
  emptyTitle: 'Espacio de trabajo FluidReveal',
  emptyDescription:
    'Tu propia fotografía convertida en líquido brillante y tinta sedosa: Licuado inverso (se desenreda desde remolinos nítidos), Mármol Ebru o Tinta viva (chorros Navier-Stokes finos estilo PavelDoGreat).',
  generateLabel: 'Simular líquido',
  compareRightTitle: 'FLUIDO FINAL',
  exportPrefix: 'fluidreveal',
  subjectNoun: 'simulación fluida',
  defaultTopText: '¿ADIVINAS\nLA IMAGEN?',
  defaultWatermark: '@fluidreveal.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#090b10',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: 'auto',
  defaultHoldSec: 3.5,
  defaultSoundVol: 65,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 720,
  rebuildKeys: [],
  defaultParams: {
    mode: 'unswirl_photo',
    paletteMode: 'photo_true',
    activeDuration: 19,
    swirlStrength: 1.15,
    vorticity: 38,
    accentRibbons: 0.32,
    shading: true,
    bloom: true,
  },
  controls: [
    {
      kind: 'select',
      key: 'mode',
      label: 'Técnica fluida',
      options: [
        { value: 'unswirl_photo', label: 'Licuado inverso (foto = líquido)' },
        { value: 'ebru_marble', label: 'Mármol Ebru (peine y remolino)' },
        { value: 'ink_paint', label: 'Tinta viva (chorros Pavel)' },
      ],
    },
    {
      kind: 'select',
      key: 'paletteMode',
      label: 'Estética / Fondo',
      options: [
        { value: 'photo_true', label: 'Oscuro + colores de la foto' },
        { value: 'pavel_accent', label: 'Oscuro + cintas HSV neón' },
        { value: 'obsidian_paper', label: 'Papel algodón (Ebru clásico)' },
      ],
    },
    {
      kind: 'slider',
      key: 'activeDuration',
      label: 'Duración animación',
      min: 10,
      max: 32,
      step: 1,
      unit: 's',
    },
    {
      kind: 'slider',
      key: 'swirlStrength',
      label: 'Intensidad de remolinos',
      min: 0.5,
      max: 2.0,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'vorticity',
      label: 'Vorticidad Navier-Stokes',
      min: 12,
      max: 60,
      step: 2,
    },
    {
      kind: 'slider',
      key: 'accentRibbons',
      label: 'Cintas de tinta extra',
      min: 0,
      max: 1,
      step: 0.05,
      format: (v) => `${Math.round(v * 100)}%`,
      visibleWhen: (p) => p.mode !== 'ink_paint',
    },
    {
      kind: 'toggle',
      key: 'shading',
      label: 'Relieve y brillo líquido 3D',
    },
    {
      kind: 'toggle',
      key: 'bloom',
      label: 'Bloom sutil',
    },
  ],
  createRenderer: createFluidRenderer,
};
