import * as THREE from 'three';
import { getLiveAudioContext, playRevealChord } from '../../shared/lab/audioUtils';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';

type FluidMode = 'pavel_chaos' | 'unswirl_full' | 'ebru_full';
type FluidColorTheme = 'pavel_hsv' | 'photo_vivid' | 'neon_cyber';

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
    vec3 splat = exp(-dot(p, p) / max(0.000015, uRadius)) * uColor;
    vec3 base = texture2D(uTarget, vUv).xyz;
    gl_FragColor = vec4(base + splat, 1.0);
  }
`;

const CLEAR_FRAG = `
  precision highp float;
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

const SUNRAYS_MASK_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uTexture;
  void main() {
    vec4 c = texture2D(uTexture, vUv);
    float br = max(c.r, max(c.g, c.b));
    c.a = 1.0 - min(max(br * 18.0, 0.0), 0.82);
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
    float Exposure = 0.72;
    vec2 coord = vUv;
    vec2 dir = (vUv - 0.5) * (1.0 / float(ITERATIONS) * Density);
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

/**
 * Full-bleed PavelDoGreat fluid + seamless photo emergence shader:
 * - Zero boxy frame borders — fills 100% of the video canvas (9:16, 1:1, or 16:9)!
 * - 0% -> ~28%: Pure unrecognizable Pavel Navier-Stokes chaos (vivid silky filaments, SHADING, BLOOM, SUNRAYS)
 *   + deeply folded multi-scale curl-advected photo turbulence.
 * - ~28% -> ~80%: Swirling fluid currents unwind and condense the full-bleed photo organically out of the dark void.
 * - ~80% -> 100%: Crisp mirror-sharp full-bleed photograph with gentle final water ripple & vanishing glow!
 */
const DISPLAY_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uDye;
  uniform sampler2D uVelocity;
  uniform sampler2D uPhoto;
  uniform sampler2D uBloom;
  uniform sampler2D uSunrays;
  uniform vec2 uDyeTexelSize;
  uniform float uMode; // 0 = pavel_chaos, 1 = unswirl_full, 2 = ebru_full
  uniform float uReveal; // 0..1 linear progress
  uniform float uSwirlAmp; // 0.5..2.0
  uniform float uTime;
  uniform float uShading;
  uniform float uBloomEnabled;
  uniform float uSunraysEnabled;
  uniform float uPhotoAspect;
  uniform float uCanvasAspect;
  uniform float uFitContain;
  uniform vec3 uBgColor;
  uniform float uHasCustomBg;

  vec2 mirrorUv(vec2 uv) {
    vec2 m = mod(uv, 2.0);
    return vec2(m.x > 1.0 ? 2.0 - m.x : m.x, m.y > 1.0 ? 2.0 - m.y : m.y);
  }

  vec3 linearToGamma(vec3 color) {
    color = max(color, vec3(0.0));
    return max(1.055 * pow(color, vec3(0.416666667)) - 0.055, vec3(0.0));
  }

  // Full-bleed cover UV matching the video canvas aspect with zero borders or margins!
  vec2 coverUv(vec2 uv) {
    vec2 p = uv - 0.5;
    if (uCanvasAspect > uPhotoAspect) {
      p.y *= uPhotoAspect / max(0.1, uCanvasAspect);
    } else {
      p.x *= uCanvasAspect / max(0.1, uPhotoAspect);
    }
    return clamp(p + 0.5, 0.0, 1.0);
  }

  // Uncropped contain UV so the complete subject survives 9:16, 1:1, and 16:9 aspect switches
  vec2 containUv(vec2 uv) {
    vec2 p = uv - 0.5;
    if (uCanvasAspect > uPhotoAspect) {
      p.x *= uCanvasAspect / max(0.1, uPhotoAspect);
    } else {
      p.y *= uPhotoAspect / max(0.1, uCanvasAspect);
    }
    return p + 0.5;
  }

  vec2 turbCurl(vec2 p, float t, float freq) {
    float a = sin(p.y * freq + t * 0.78) * cos(p.x * (freq * 0.72) - t * 0.55);
    float b = cos(p.x * freq - t * 0.69) * sin(p.y * (freq * 0.76) + t * 0.52);
    return vec2(
      sin(p.y * freq * 1.25 + b * 2.4 + t * 0.65),
      cos(p.x * freq * 1.25 - a * 2.4 - t * 0.58)
    );
  }

  // Deep 9-pass chaotic curl scramble + 5 counter-rotating eddies — stays wildly unrecognizable past 60%!
  vec2 chaosWarp(vec2 uv, float chaos, float t, float amp) {
    vec2 q = uv;
    float drift = t * 0.44;
    for (int i = 0; i < 9; i++) {
      float fi = float(i);
      float freq = 2.8 + fi * 1.48;
      float stepK = (0.112 - fi * 0.0072) * chaos * amp;
      vec2 v1 = turbCurl(q, drift + fi * 1.9, freq);
      vec2 v2 = turbCurl(q + v1 * stepK * 0.55, drift + fi * 1.9 + 0.16, freq);
      q += v2 * stepK;
    }
    // 5 vigorous swirling vortex centers shattering silhouette continuity cleanly until late reveal
    vec2 c1 = vec2(0.26 + sin(t * 0.52) * 0.15, 0.30 + cos(t * 0.44) * 0.15);
    vec2 c2 = vec2(0.74 + cos(t * 0.42) * 0.15, 0.68 + sin(t * 0.48) * 0.15);
    vec2 c3 = vec2(0.50 + sin(t * 0.35 + 1.5) * 0.18, 0.48 + cos(t * 0.39) * 0.18);
    vec2 c4 = vec2(0.24 + cos(t * 0.58 + 2.4) * 0.13, 0.72 + sin(t * 0.51 + 1.1) * 0.13);
    vec2 c5 = vec2(0.76 + sin(t * 0.49 + 0.8) * 0.13, 0.28 + cos(t * 0.55 + 2.0) * 0.13);
    vec2 d1 = q - c1; float a1 = exp(-dot(d1, d1) * 4.2) * 5.2 * chaos * amp;
    q = c1 + mat2(cos(a1), -sin(a1), sin(a1), cos(a1)) * d1;
    vec2 d2 = q - c2; float a2 = -exp(-dot(d2, d2) * 4.2) * 4.9 * chaos * amp;
    q = c2 + mat2(cos(a2), -sin(a2), sin(a2), cos(a2)) * d2;
    vec2 d3 = q - c3; float a3 = exp(-dot(d3, d3) * 3.6) * 4.2 * chaos * amp;
    q = c3 + mat2(cos(a3), -sin(a3), sin(a3), cos(a3)) * d3;
    vec2 d4 = q - c4; float a4 = -exp(-dot(d4, d4) * 5.0) * 3.8 * chaos * amp;
    q = c4 + mat2(cos(a4), -sin(a4), sin(a4), cos(a4)) * d4;
    vec2 d5 = q - c5; float a5 = exp(-dot(d5, d5) * 5.0) * 3.6 * chaos * amp;
    q = c5 + mat2(cos(a5), -sin(a5), sin(a5), cos(a5)) * d5;
    return q;
  }

  vec2 ebruFullWarp(vec2 uv, float chaos, float t, float amp) {
    vec2 q = uv;
    float k = chaos * amp * 2.05;
    q.x += sin(q.y * 28.0 + t * 0.58) * 0.21 * k;
    q.y += sin(q.x * 22.0 - t * 0.49) * 0.19 * k;
    q.x += sin((q.y * 1.4 - q.x) * 38.0 + t * 0.72) * 0.105 * k;
    vec2 d = q - 0.5;
    float a = exp(-dot(d, d) * 3.0) * 4.8 * k;
    return 0.5 + mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
  }

  void main() {
    // Smooth emergence starting at 0.42 so pavel_chaos hints organically at the photo before resolving to 99%!
    float chaos = pow(clamp(1.0 - smoothstep(0.42, 0.99, uReveal), 0.0, 1.0), 0.78);
    vec2 vel = texture2D(uVelocity, vUv).xy;

    // Authentic PavelDoGreat dye pass (SHADING + subtle BLOOM + optional SUNRAYS)
    vec3 dye = texture2D(uDye, vUv).rgb;
    float spec = 0.0;
    if (uShading > 0.5) {
      vec3 lc = texture2D(uDye, vUv - vec2(uDyeTexelSize.x, 0.0)).rgb;
      vec3 rc = texture2D(uDye, vUv + vec2(uDyeTexelSize.x, 0.0)).rgb;
      vec3 tc = texture2D(uDye, vUv + vec2(0.0, uDyeTexelSize.y)).rgb;
      vec3 bc = texture2D(uDye, vUv - vec2(0.0, uDyeTexelSize.y)).rgb;
      float dx = length(rc) - length(lc);
      float dy = length(tc) - length(bc);
      vec3 n = normalize(vec3(dx, dy, length(uDyeTexelSize) * 1.8));
      vec3 l = vec3(0.0, 0.0, 1.0);
      float diffuse = clamp(dot(n, l) + 0.7, 0.7, 1.0);
      dye *= diffuse;
      spec = pow(max(0.0, dot(n, normalize(vec3(0.3, 0.4, 1.0)))), 22.0) * 0.25;
    }

    vec3 bloom = uBloomEnabled > 0.5 ? texture2D(uBloom, vUv).rgb * 0.52 : vec3(0.0);
    if (uSunraysEnabled > 0.5) {
      float rays = clamp(texture2D(uSunrays, vUv).r, 0.42, 1.15);
      dye *= rays;
      bloom *= rays;
    }
    if (uBloomEnabled > 0.5) {
      dye += linearToGamma(bloom) * 0.45;
    }
    // Filmic shoulder preserves electric saturation instead of clipping overlapping plumes to white!
    vec3 pavelDye = dye / (vec3(1.0) + dye * 0.58);
    float dyeEnergy = max(pavelDye.r, max(pavelDye.g, pavelDye.b));

    // Photo coordinates honor fitMode: uncropped contain (default) or full-bleed cover
    vec2 baseUv = uFitContain > 0.5 ? containUv(vUv) : coverUv(vUv);
    vec2 edgeDist = min(baseUv, 1.0 - baseUv);
    float aspectGap = abs(uCanvasAspect - uPhotoAspect) / max(0.01, max(uCanvasAspect, uPhotoAspect));
    float fitMask = (uFitContain > 0.5 && aspectGap > 0.015)
      ? smoothstep(-0.008, 0.018, min(edgeDist.x, edgeDist.y))
      : 1.0;
    vec2 warped = uMode > 1.5
      ? ebruFullWarp(baseUv, chaos, uTime, uSwirlAmp)
      : chaosWarp(baseUv, chaos, uTime, uSwirlAmp);
    // Couple live Pavel Navier-Stokes velocity right into the photo warp
    warped += vel * 0.0018 * chaos * uSwirlAmp;

    // Chromatic glass dispersion during strong flow
    vec2 disp = (warped - baseUv) * 0.018 * chaos;
    vec3 centerPhoto = texture2D(uPhoto, mirrorUv(warped)).rgb;
    vec3 photoFluid;
    photoFluid.r = texture2D(uPhoto, mirrorUv(warped + disp)).r;
    photoFluid.g = centerPhoto.g;
    photoFluid.b = texture2D(uPhoto, mirrorUv(warped - disp)).b;

    // Sample undispersed luminance gradients outside conditional flow for safe derivatives
    float lC = dot(centerPhoto, vec3(0.299, 0.587, 0.114));
    #if __VERSION__ >= 300 || defined(GL_OES_standard_derivatives)
      float dLx = dFdx(lC);
      float dLy = dFdy(lC);
    #endif

    if (uShading > 0.5) {
      float shadeMix = smoothstep(0.02, 0.14, chaos);
      #if __VERSION__ >= 300 || defined(GL_OES_standard_derivatives)
        vec3 nS = normalize(vec3(dLx * 14.0, dLy * 14.0, 0.55));
      #else
        // Screen-independent micro-relief fallback without re-evaluating chaosWarp 3x
        vec2 gradDir = warped - baseUv;
        vec3 nS = normalize(vec3(gradDir.x * 2.2, gradDir.y * 2.2, 0.55));
      #endif
      float rimRaw = clamp(dot(nS, normalize(vec3(0.4, 0.6, 0.9))), 0.78, 1.18);
      float rim = mix(1.0, rimRaw, shadeMix);
      float gloss = pow(max(0.0, dot(nS, normalize(vec3(0.3, 0.5, 1.0)))), 22.0) * 0.28 * chaos * shadeMix;
      photoFluid = photoFluid * rim + vec3(gloss);
    }

    vec3 outCol;
    if (uMode < 0.5) {
      // Mode 0 (pavel_chaos): TRUE PavelDoGreat dark full-screen fluid tank!
      // 0% -> 42%: swirling smoke/ink ribbons; 42% -> 98%: smooth continuous photo emergence (no blinking pops!).
      float revealBase = smoothstep(0.42, 0.98, uReveal);
      float dyeRevealBoost = smoothstep(0.18, 0.75, dyeEnergy)
        * smoothstep(0.42, 0.85, uReveal)
        * (1.0 - smoothstep(0.85, 0.98, uReveal))
        * 0.22;
      float photoMask = clamp(revealBase + dyeRevealBoost, 0.0, 1.0) * fitMask;
      float dyeFade = smoothstep(0.62, 0.98, uReveal);
      vec3 dyeGlow = pavelDye * (1.28 * (1.0 - dyeFade)) + vec3(spec * (1.0 - revealBase));
      vec3 baseDark = uBgColor;
      outCol = mix(baseDark + dyeGlow, photoFluid + dyeGlow * 0.46, photoMask);
    } else {
      // Mode 1 (unswirl_full) & Mode 2 (ebru_full): full-bleed swirling liquid settling cleanly to fitMode
      float ribbonFade = smoothstep(0.0, 0.30, chaos);
      outCol = photoFluid + (pavelDye * 0.52 + vec3(spec * 0.55)) * ribbonFade;
      if (uFitContain > 0.5) {
        float outerMask = (1.0 - fitMask) * smoothstep(0.45, 0.02, chaos);
        outCol = mix(outCol, uBgColor, outerMask);
      }
      if (uHasCustomBg > 0.5) {
        vec2 vcBg = vUv - 0.5;
        float bgBlend = clamp(dot(vcBg, vcBg) * (0.95 * chaos + 0.16), 0.0, 0.45);
        outCol = mix(outCol, uBgColor, bgBlend);
      }
    }

    // Gentle vignette only during active chaos to frame top/bottom titles naturally (zero hard box!)
    vec2 vc = vUv - 0.5;
    float vig = 1.0 - dot(vc, vc) * (0.45 * chaos + 0.14);
    outCol *= clamp(vig, 0.62, 1.0);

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

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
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

interface StrokeState {
  px: number;
  py: number;
  vx: number;
  vy: number;
  hue: number;
  life: number;
  age: number;
}

let cachedPinkNoise: AudioBuffer | null = null;
let cachedPinkNoiseSr = 0;

/**
 * Paul Kellet pink-noise generator for soft, organic liquid wash audio (live & offline).
 */
function getFluidPinkNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (cachedPinkNoise && cachedPinkNoiseSr === ctx.sampleRate && ctx instanceof AudioContext) {
    return cachedPinkNoise;
  }
  const len = Math.floor(ctx.sampleRate * 4.0);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  let maxAbs = 0.001;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const sample = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;
    ch[i] = sample;
    const a = Math.abs(sample);
    if (a > maxAbs) maxAbs = a;
  }
  const norm = 0.85 / maxAbs;
  for (let i = 0; i < len; i++) ch[i] *= norm;
  if (ctx instanceof AudioContext) {
    cachedPinkNoise = buf;
    cachedPinkNoiseSr = ctx.sampleRate;
  }
  return buf;
}

function getLiquidWashParams(timeSec: number, activeDur: number): { centerHz: number; envScale: number } {
  const p = Math.max(0, Math.min(1, timeSec / Math.max(0.2, activeDur)));
  const s = Math.max(0, Math.min(1, (p - 0.42) / 0.57));
  const chaos = 1 - s * s * (3 - 2 * s);
  const centerHz = 230 + (0.5 + 0.5 * Math.sin(timeSec * 0.72 + Math.sin(timeSec * 0.29) * 1.1)) * (210 + chaos * 170);
  const envScale = 0.35 + chaos * 0.65;
  return { centerHz, envScale };
}

function scheduleLiquidSwell(
  ctx: BaseAudioContext,
  pinkBuf: AudioBuffer,
  when: number,
  durSec: number,
  centerHz: number,
  gain: number,
): void {
  if (gain <= 0.0004 || durSec <= 0.08) return;
  const src = ctx.createBufferSource();
  src.buffer = pinkBuf;
  src.loop = true;

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(centerHz * 0.88, when);
  bp.frequency.linearRampToValueAtTime(centerHz * 1.12, when + durSec * 0.5);
  bp.frequency.linearRampToValueAtTime(centerHz * 0.92, when + durSec);
  bp.Q.setValueAtTime(1.05, when);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(980, when);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, when);
  env.gain.linearRampToValueAtTime(gain, when + durSec * 0.42);
  env.gain.linearRampToValueAtTime(0.0001, when + durSec);

  src.connect(bp);
  bp.connect(lp);
  lp.connect(env);
  env.connect(ctx.destination);
  src.onended = () => {
    try {
      src.disconnect();
      bp.disconnect();
      lp.disconnect();
      env.disconnect();
    } catch {
      // ignore
    }
  };
  const off = Math.abs(Math.sin(when * 3.17 + centerHz * 0.013)) * Math.max(0.2, pinkBuf.duration - 0.5);
  src.start(when, off, durSec + 0.02);
}

async function renderOfflineFluidAudio(opts: {
  durationSec: number;
  holdSec: number;
  soundVol: number;
}): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const sr = 48000;
  const total = Math.max(1, opts.durationSec);
  const vol = Math.max(0, Math.min(1, opts.soundVol / 100));
  if (vol <= 0.005) return null;

  const ctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr);
  const pinkBuf = getFluidPinkNoiseBuffer(ctx);
  const activeDur = Math.max(0.5, total - Math.max(0.3, opts.holdSec));

  const swellStep = 0.48;
  const swellDur = 0.98;
  for (let t = 0.0; t < activeDur - 0.1; t += swellStep) {
    const { centerHz, envScale } = getLiquidWashParams(t, activeDur);
    const dur = Math.min(swellDur, Math.max(0.18, activeDur - t));
    scheduleLiquidSwell(ctx, pinkBuf, t, dur, centerHz, Math.min(0.068, vol * 0.056 * envScale));
  }

  const chordStart = Math.max(0.1, activeDur);
  [246.94, 246.94 * 1.25, 246.94 * 1.5, 246.94 * 2].forEach((f, ci) => {
    const start = chordStart + ci * 0.055;
    if (start >= total - 0.1) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(vol * 0.048, start + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, Math.min(total, start + 0.85));
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(start);
    osc.stop(Math.min(total, start + 0.9));
  });

  return ctx.startRendering();
}

interface FluidSnapshot {
  valid: boolean;
  stepIdx: number;
  simClock: number;
  strokeSeed: number;
  strokes: StrokeState[];
  vel: THREE.WebGLRenderTarget;
  dye: THREE.WebGLRenderTarget;
  press: THREE.WebGLRenderTarget;
}

function createFluidRenderer(): LabRendererHandle {
  const SIM_RES = 128;
  const DYE_RES = 512;
  const BLOOM_LEVELS = 3;
  const FIXED_DT = 1 / 30;
  const MAX_SNAPSHOTS = 8;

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
  let sunMaskFbo: THREE.WebGLRenderTarget | null = null;
  let sunFbo: THREE.WebGLRenderTarget | null = null;
  let dummyTex: THREE.DataTexture | null = null;
  let fboType: THREE.TextureDataType = THREE.HalfFloatType;
  let snapshots: FluidSnapshot[] = [];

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
  let sunMaskMat: THREE.ShaderMaterial | null = null;
  let sunMat: THREE.ShaderMaterial | null = null;
  let dispMat: THREE.ShaderMaterial | null = null;

  let photoTex: THREE.CanvasTexture | null = null;
  let photoAspect = 1;
  let photoSampleData: Uint8ClampedArray | null = null;
  let photoSampleW = 64;
  let photoSampleH = 64;
  let simClock = 0;
  let simStepsDone = 0;
  let cachedWarmupKey = '';
  let cachedSimKey = '';
  let nextSwellTime = -1;
  let lastObservedAudioTime = -1;
  let strokeSeed = 1;
  let hasFloatFbo = true;
  let strokes: StrokeState[] = [];
  const bgColorScratch = new THREE.Color(0.008, 0.01, 0.018);

  const parseBgHexSrgb = (hex: string | undefined, out: THREE.Color): boolean => {
    if (!hex || hex === 'auto') return false;
    const h = hex.trim();
    if (/^#[0-9a-f]{6}$/i.test(h)) {
      const s = h.slice(1);
      out.setRGB(
        parseInt(s.slice(0, 2), 16) / 255,
        parseInt(s.slice(2, 4), 16) / 255,
        parseInt(s.slice(4, 6), 16) / 255,
      );
      return true;
    }
    if (/^#[0-9a-f]{3}$/i.test(h)) {
      const s = h.slice(1);
      out.setRGB(
        parseInt(s[0] + s[0], 16) / 255,
        parseInt(s[1] + s[1], 16) / 255,
        parseInt(s[2] + s[2], 16) / 255,
      );
      return true;
    }
    return false;
  };

  const samplePhotoColorAt = (u: number, v: number): [number, number, number] => {
    if (!photoSampleData) return [0.1, 0.85, 0.98];
    const x = Math.max(0, Math.min(photoSampleW - 1, Math.floor(u * photoSampleW)));
    const y = Math.max(0, Math.min(photoSampleH - 1, Math.floor((1 - v) * photoSampleH)));
    const o = (y * photoSampleW + x) * 4;
    const r = photoSampleData[o] / 255;
    const g = photoSampleData[o + 1] / 255;
    const b = photoSampleData[o + 2] / 255;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    // Boost chroma so photo-tinted Pavel plumes glow jewel-rich instead of muddy gray
    const sr = Math.max(0.05, Math.min(1, lum + (r - lum) * 2.4 + 0.06));
    const sg = Math.max(0.05, Math.min(1, lum + (g - lum) * 2.4 + 0.06));
    const sb = Math.max(0.08, Math.min(1, lum + (b - lum) * 2.4 + 0.08));
    return [sr, sg, sb];
  };

  const resetStrokes = (seedBase: number) => {
    strokeSeed = seedBase;
    strokes = [];
    for (let i = 0; i < 4; i++) {
      const s = seedBase + i * 17.3;
      const ang = hash1(s + 2) * Math.PI * 2;
      const spd = 0.38 + hash1(s + 3) * 0.42;
      strokes.push({
        px: 0.15 + hash1(s) * 0.7,
        py: 0.15 + hash1(s + 1) * 0.7,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        hue: hash1(s + 4),
        life: 0.5 + hash1(s + 5) * 1.4,
        age: 0.25,
      });
    }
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
    if (renderer.domElement.width !== w || renderer.domElement.height !== h) {
      renderer.setSize(w, h, false);
    }
    renderer.setPixelRatio(1);

    if (!quadScene) {
      const gl = renderer.getContext();
      const canHalfFloat =
        renderer.capabilities.isWebGL2 &&
        Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
      // On GPUs lacking float/half-float FBOs, skip broken clamped Navier-Stokes feedback
      // (preserve deterministic procedural warp modes without collapsing velocity/pressure to [0,1]).
      hasFloatFbo = canHalfFloat;
      fboType = canHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
      const rtOpts: THREE.RenderTargetOptions = {
        type: fboType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false,
      };

      if (hasFloatFbo) {
        velFbo = createDoubleFbo(SIM_RES, SIM_RES, fboType);
        pressFbo = createDoubleFbo(SIM_RES, SIM_RES, fboType);
        dyeFbo = createDoubleFbo(DYE_RES, DYE_RES, fboType);
        curlFbo = new THREE.WebGLRenderTarget(SIM_RES, SIM_RES, rtOpts);
        divFbo = new THREE.WebGLRenderTarget(SIM_RES, SIM_RES, rtOpts);
        sunMaskFbo = new THREE.WebGLRenderTarget(192, 192, rtOpts);
        sunFbo = new THREE.WebGLRenderTarget(192, 192, rtOpts);

        bloomMips = [];
        let bw = 128;
        for (let i = 0; i < BLOOM_LEVELS; i++) {
          bloomMips.push(new THREE.WebGLRenderTarget(bw, bw, rtOpts));
          bw = Math.max(8, bw >> 1);
        }
      } else {
        // Avoid allocating full-res NS/bloom/sunrays FBOs on GPUs lacking float/half-float FBOs
        dummyTex = new THREE.DataTexture(
          new Uint8Array([0, 0, 0, 255]),
          1,
          1,
          THREE.RGBAFormat,
          THREE.UnsignedByteType,
        );
        dummyTex.minFilter = THREE.NearestFilter;
        dummyTex.magFilter = THREE.NearestFilter;
        dummyTex.needsUpdate = true;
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
        uDissipation: { value: 0.9 },
      });
      bloomPreMat = mk(BLOOM_PREFILTER_FRAG, {
        uTexture: { value: null },
        uCurve: { value: new THREE.Vector3(0.24, 0.72, 0.5) },
        uThreshold: { value: 0.6 },
      });
      bloomBlurMat = mk(BLOOM_BLUR_FRAG, {
        uTexture: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / 128, 1 / 128) },
      });
      sunMaskMat = mk(SUNRAYS_MASK_FRAG, {
        uTexture: { value: null },
      });
      sunMat = mk(SUNRAYS_FRAG, {
        uTexture: { value: null },
        uWeight: { value: 0.85 },
      });
      dispMat = mk(DISPLAY_FRAG, {
        uDye: { value: null },
        uVelocity: { value: null },
        uPhoto: { value: null },
        uBloom: { value: null },
        uSunrays: { value: null },
        uDyeTexelSize: { value: new THREE.Vector2(1 / DYE_RES, 1 / DYE_RES) },
        uMode: { value: 0 },
        uReveal: { value: 1 },
        uSwirlAmp: { value: 1.2 },
        uTime: { value: 0 },
        uShading: { value: 1 },
        uBloomEnabled: { value: 1 },
        uSunraysEnabled: { value: 1 },
        uPhotoAspect: { value: 1 },
        uCanvasAspect: { value: 1 },
        uFitContain: { value: 1 },
        uBgColor: { value: bgColorScratch },
        uHasCustomBg: { value: 0 },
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
    splatMat.uniforms.uRadius.value = radius * 0.78;
    splatMat.uniforms.uTarget.value = dyeFbo.read.texture;
    blit(splatMat, dyeFbo.write);
    dyeFbo.swap();
  };

  const multipleSplats = (count: number, aspect: number, colorTheme: FluidColorTheme, seed: number) => {
    for (let i = 0; i < count; i++) {
      const s = seed + i * 11.7;
      const px = 0.08 + hash1(s) * 0.84;
      const py = 0.08 + hash1(s + 1.3) * 0.84;
      const ang = hash1(s + 2.7) * Math.PI * 2;
      const spd = 75 + hash1(s + 4.1) * 55;
      const col = colorTheme === 'pavel_hsv'
        ? hsvToRgb(hash1(s + 5.3), 1.0, 1.0)
        : colorTheme === 'neon_cyber'
          ? (i % 3 === 0 ? [0.06, 0.92, 1.0] : i % 3 === 1 ? [1.0, 0.14, 0.65] : [0.48, 0.25, 1.0]) as [number, number, number]
          : samplePhotoColorAt(px, py);
      splat(px, py, Math.cos(ang) * spd, Math.sin(ang) * spd, [col[0] * 0.42, col[1] * 0.42, col[2] * 0.42], 0.0024, aspect);
    }
  };

  const clearFbos = () => {
    if (!renderer || !hasFloatFbo) {
      simClock = 0;
      simStepsDone = 0;
      return;
    }
    renderer.setClearColor(0x000000, 1);
    const targets = [
      velFbo?.read, velFbo?.write, dyeFbo?.read, dyeFbo?.write,
      pressFbo?.read, pressFbo?.write, curlFbo, divFbo, sunMaskFbo, sunFbo,
      ...bloomMips,
    ];
    for (const t of targets) {
      if (!t) continue;
      renderer.setRenderTarget(t);
      renderer.clear();
    }
    renderer.setRenderTarget(null);
    simClock = 0;
    simStepsDone = 0;
  };

  const copyFbo = (srcTex: THREE.Texture, dst: THREE.WebGLRenderTarget) => {
    if (!clearMat) return;
    clearMat.uniforms.uTexture.value = srcTex;
    clearMat.uniforms.uValue.value = 1.0;
    blit(clearMat, dst);
  };

  const disposeSnapshots = () => {
    for (const s of snapshots) {
      s.vel.dispose();
      s.dye.dispose();
      s.press.dispose();
    }
    snapshots = [];
  };

  const invalidateSnapshots = (keepSlot0 = false) => {
    for (let i = keepSlot0 ? 1 : 0; i < snapshots.length; i++) {
      if (snapshots[i]) snapshots[i].valid = false;
    }
  };

  const saveSnapshot = (slotIdx: number, stepIdx: number) => {
    if (!hasFloatFbo || !velFbo || !dyeFbo || !pressFbo || !clearMat) return;
    if (slotIdx < 0 || slotIdx >= MAX_SNAPSHOTS) return;
    let slot = snapshots[slotIdx];
    if (!slot) {
      const rtOpts: THREE.RenderTargetOptions = {
        type: fboType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false,
      };
      slot = {
        valid: false,
        stepIdx: 0,
        simClock: 0,
        strokeSeed: 1,
        strokes: [],
        vel: new THREE.WebGLRenderTarget(SIM_RES, SIM_RES, rtOpts),
        dye: new THREE.WebGLRenderTarget(DYE_RES, DYE_RES, rtOpts),
        press: new THREE.WebGLRenderTarget(SIM_RES, SIM_RES, rtOpts),
      };
      snapshots[slotIdx] = slot;
    }
    copyFbo(velFbo.read.texture, slot.vel);
    copyFbo(dyeFbo.read.texture, slot.dye);
    copyFbo(pressFbo.read.texture, slot.press);
    slot.valid = true;
    slot.stepIdx = stepIdx;
    slot.simClock = simClock;
    slot.strokeSeed = strokeSeed;
    slot.strokes = strokes.map((st) => ({ ...st }));
  };

  const restoreSnapshot = (slot: FluidSnapshot) => {
    if (!hasFloatFbo || !velFbo || !dyeFbo || !pressFbo || !clearMat) return;
    copyFbo(slot.vel.texture, velFbo.read);
    copyFbo(slot.dye.texture, dyeFbo.read);
    copyFbo(slot.press.texture, pressFbo.read);
    simStepsDone = slot.stepIdx;
    simClock = slot.simClock;
    strokeSeed = slot.strokeSeed;
    strokes = slot.strokes.map((st) => ({ ...st }));
  };

  const resetToWarmup = (aspect: number, colorTheme: FluidColorTheme, curlVal: number) => {
    clearFbos();
    resetStrokes(3.14);
    if (hasFloatFbo) {
      multipleSplats(10, aspect, colorTheme, 1.7);
      for (let i = 0; i < 20; i++) stepFluid(0.02, aspect, curlVal, colorTheme, 1.0);
    }
    simStepsDone = 0;
    cachedWarmupKey = `${aspect.toFixed(4)}|${colorTheme}|${curlVal.toFixed(3)}`;
    cachedSimKey = '';
    invalidateSnapshots(false);
    if (hasFloatFbo) saveSnapshot(0, 0);
  };

  const computeEnergy = (stepIdx: number, activeDur: number): number => {
    const tStep = (stepIdx + 1) * FIXED_DT;
    const pStep = Math.min(1, tStep / activeDur);
    const eStep = Math.max(0, Math.min(1, (pStep - 0.44) / 0.54));
    return 1.0 - eStep * eStep * (3 - 2 * eStep) * 0.88;
  };

  const stepFluid = (
    dt: number,
    aspect: number,
    curlStrength: number,
    colorTheme: FluidColorTheme,
    energyScale: number,
  ) => {
    if (!velFbo || !dyeFbo || !pressFbo || !curlFbo || !divFbo) return;
    if (!splatMat || !clearMat || !curlMat || !vortMat || !divMat || !pressMat || !gradMat || !advMat) return;

    simClock += dt;
    // Fast random curved swipes across the full screen mimicking PavelDoGreat live interaction!
    if (energyScale > 0.04) {
      for (let i = 0; i < strokes.length; i++) {
        const st = strokes[i];
        st.life -= dt;
        st.age += dt;
        const turn = (Math.sin(simClock * (1.8 + i * 0.5) + i * 2.1) * 3.8);
        const cs = Math.cos(turn * dt);
        const sn = Math.sin(turn * dt);
        const nvx = st.vx * cs - st.vy * sn;
        const nvy = st.vx * sn + st.vy * cs;
        st.vx = nvx;
        st.vy = nvy;
        st.px += st.vx * dt;
        st.py += st.vy * dt;

        // Smooth curl steering away from edges instead of harsh velocity bounce
        const margin = 0.14;
        let steerX = 0;
        let steerY = 0;
        if (st.px < margin) steerX += (margin - st.px) / margin;
        if (st.px > 1 - margin) steerX -= (st.px - (1 - margin)) / margin;
        if (st.py < margin) steerY += (margin - st.py) / margin;
        if (st.py > 1 - margin) steerY -= (st.py - (1 - margin)) / margin;
        if (steerX !== 0 || steerY !== 0) {
          const curSpd = Math.max(0.25, Math.hypot(st.vx, st.vy));
          const sxv = st.vx + steerX * 2.8 * dt;
          const syv = st.vy + steerY * 2.8 * dt;
          const sLen = Math.max(1e-4, Math.hypot(sxv, syv));
          st.vx = (sxv / sLen) * curSpd;
          st.vy = (syv / sLen) * curSpd;
        }
        st.px = Math.max(0.03, Math.min(0.97, st.px));
        st.py = Math.max(0.03, Math.min(0.97, st.py));

        if (st.life <= 0) {
          strokeSeed += 7.13;
          const ang = hash1(strokeSeed + 2) * Math.PI * 2;
          const spd = 0.45 + hash1(strokeSeed + 3) * 0.48;
          st.px = 0.1 + hash1(strokeSeed) * 0.8;
          st.py = 0.1 + hash1(strokeSeed + 1) * 0.8;
          st.vx = Math.cos(ang) * spd;
          st.vy = Math.sin(ang) * spd;
          st.hue = hash1(strokeSeed + 4);
          st.life = 0.55 + hash1(strokeSeed + 5) * 1.1;
          st.age = 0;
        }

        const col = colorTheme === 'pavel_hsv'
          ? hsvToRgb((st.hue + simClock * 0.08) % 1, 1.0, 1.0)
          : colorTheme === 'neon_cyber'
            ? (i % 3 === 0 ? [0.04, 0.92, 1.0] : i % 3 === 1 ? [1.0, 0.12, 0.62] : [0.5, 0.22, 1.0]) as [number, number, number]
            : samplePhotoColorAt(st.px, st.py);

        // Smooth fade-in over first 0.25s (and soft tail fade) prevents popping ink blobs
        const fadeInT = Math.min(1, st.age / 0.25);
        const fadeIn = fadeInT * fadeInT * (3 - 2 * fadeInT);
        const fadeOut = Math.min(1, Math.max(0, st.life / 0.20));
        const gain = 0.24 * energyScale * fadeIn * fadeOut;
        const force = 128 * energyScale * (0.35 + 0.65 * fadeIn);
        splat(
          st.px,
          st.py,
          st.vx * force,
          st.vy * force,
          [col[0] * gain, col[1] * gain, col[2] * gain],
          0.0021,
          aspect,
        );
      }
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
    advMat.uniforms.uDissipation.value = 1.1;
    blit(advMat, dyeFbo.write);
    dyeFbo.swap();
  };

  const updatePost = (bloom: boolean, sunrays: boolean) => {
    if (!dyeFbo) return;
    if (bloom && bloomPreMat && bloomBlurMat && bloomMips.length > 0) {
      const threshold = 0.56;
      const knee = threshold * 0.65;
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
    }
    if (sunrays && sunMaskFbo && sunFbo && sunMaskMat && sunMat) {
      sunMaskMat.uniforms.uTexture.value = dyeFbo.read.texture;
      blit(sunMaskMat, sunMaskFbo);
      sunMat.uniforms.uTexture.value = sunMaskFbo.texture;
      sunMat.uniforms.uWeight.value = 0.85;
      blit(sunMat, sunFbo);
    }
  };

  return {
    getBaseDurationSec: (params, holdSec) => Math.max(12, Math.min(60, Number(params.activeDuration ?? 28))) + holdSec,
    getSummaryMeta: (params) => {
      const m = (params.mode as FluidMode) || 'pavel_chaos';
      const label = m === 'ebru_full' ? 'Ebru full' : m === 'unswirl_full' ? 'Licuado caótico' : 'Caos Pavel';
      return `${label} · ${Math.round(Number(params.activeDuration ?? 28))}s`;
    },
    getPhaseLabel: (prog, isReveal) =>
      isReveal ? 'Condensado · 100%' : prog < 0.42 ? `Turbulencia ${Math.round(prog * 100)}%` : `Revelando ${Math.round(prog * 100)}%`,
    prepare: (ctx, params) => {
      ensureGl(ctx.width, ctx.height);
      const src = ctx.processed.preparedCanvas;
      const nextPhotoTex = new THREE.CanvasTexture(src);
      nextPhotoTex.colorSpace = THREE.NoColorSpace;
      const isPow2 =
        (src.width & (src.width - 1)) === 0 && (src.height & (src.height - 1)) === 0;
      const canMipmap = Boolean(renderer?.capabilities.isWebGL2) || isPow2;
      nextPhotoTex.generateMipmaps = canMipmap;
      nextPhotoTex.minFilter = canMipmap ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
      nextPhotoTex.magFilter = THREE.LinearFilter;
      nextPhotoTex.needsUpdate = true;
      photoTex?.dispose();
      photoTex = nextPhotoTex;
      photoAspect = src.width / Math.max(1, src.height);

      const sc = document.createElement('canvas');
      sc.width = photoSampleW;
      sc.height = photoSampleH;
      const sCtx = sc.getContext('2d', { willReadFrequently: true });
      if (sCtx) {
        sCtx.drawImage(src, 0, 0, photoSampleW, photoSampleH);
        photoSampleData = sCtx.getImageData(0, 0, photoSampleW, photoSampleH).data;
      }
      sc.width = 0;
      sc.height = 0;

      const aspect = ctx.width / Math.max(1, ctx.height);
      const colorTheme = (params.colorTheme as FluidColorTheme) || 'pavel_hsv';
      const curlVal = Number(params.vorticity ?? 40);
      // Warm up with Pavel-style random splat bursts and snapshot step 0 deterministically
      resetToWarmup(aspect, colorTheme, curlVal);
      nextSwellTime = -1;
      lastObservedAudioTime = -1;
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, params, isPreview }) => {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      if (!ctx || !photoTex) {
        return { eyebrowText: 'FLUIDREVEAL', headlineText: 'READY' };
      }

      ensureGl(w, h);
      const aspect = w / Math.max(1, h);
      const mode = (params.mode as FluidMode) || 'pavel_chaos';
      const modeNum = mode === 'ebru_full' ? 2 : mode === 'unswirl_full' ? 1 : 0;
      const colorTheme = (params.colorTheme as FluidColorTheme) || 'pavel_hsv';
      const curlVal = Number(params.vorticity ?? 40);
      const swirlAmp = Number(params.swirlStrength ?? 1.3);
      const shading = Boolean(params.shading ?? true);
      const bloom = Boolean(params.bloom ?? true);
      const sunrays = Boolean(params.sunrays ?? true);

      const activeDur = Math.max(0.2, durationSec - holdSec);
      const rawP = isPreview ? 1.0 : Math.max(0, Math.min(1, timeSec / activeDur));
      // Keep Navier-Stokes jets roaring actively through ~70% before settling cleanly

      if (!isPreview && hasFloatFbo) {
        const warmupKey = `${aspect.toFixed(4)}|${colorTheme}|${curlVal.toFixed(3)}`;
        const simKey = `${warmupKey}|${activeDur.toFixed(3)}`;
        if (warmupKey !== cachedWarmupKey) {
          resetToWarmup(aspect, colorTheme, curlVal);
          cachedSimKey = simKey;
        } else if (simKey !== cachedSimKey) {
          invalidateSnapshots(true);
          if (snapshots[0]?.valid && simStepsDone > 0) {
            restoreSnapshot(snapshots[0]);
          } else if (simStepsDone > 0) {
            resetToWarmup(aspect, colorTheme, curlVal);
          }
          cachedSimKey = simKey;
        }

        const targetSteps = Math.max(0, Math.round(Math.min(timeSec, durationSec) / FIXED_DT));
        const snapIntervalSteps = Math.max(
          120,
          Math.ceil((Math.max(activeDur, 1) / FIXED_DT) / (MAX_SNAPSHOTS - 1)),
        );

        if (targetSteps < simStepsDone) {
          let best: FluidSnapshot | null = null;
          for (const s of snapshots) {
            if (s?.valid && s.stepIdx <= targetSteps && (!best || s.stepIdx > best.stepIdx)) {
              best = s;
            }
          }
          if (best) restoreSnapshot(best);
          else resetToWarmup(aspect, colorTheme, curlVal);
        } else if (targetSteps > simStepsDone) {
          let bestAhead: FluidSnapshot | null = null;
          for (const s of snapshots) {
            if (
              s?.valid &&
              s.stepIdx > simStepsDone &&
              s.stepIdx <= targetSteps &&
              (!bestAhead || s.stepIdx > bestAhead.stepIdx)
            ) {
              bestAhead = s;
            }
          }
          if (bestAhead) restoreSnapshot(bestAhead);
        }

        while (simStepsDone < targetSteps) {
          stepFluid(FIXED_DT, aspect, curlVal, colorTheme, computeEnergy(simStepsDone, activeDur));
          simStepsDone++;
          if (simStepsDone % snapIntervalSteps === 0) {
            const slotIdx = Math.floor(simStepsDone / snapIntervalSteps);
            if (slotIdx > 0 && slotIdx < MAX_SNAPSHOTS) {
              saveSnapshot(slotIdx, simStepsDone);
            }
          }
        }
      }

      if (hasFloatFbo) updatePost(bloom, sunrays);

      if (dispMat) {
        const fallbackTex = dummyTex ?? photoTex;
        dispMat.uniforms.uDye.value = hasFloatFbo && dyeFbo ? dyeFbo.read.texture : fallbackTex;
        dispMat.uniforms.uVelocity.value = hasFloatFbo && velFbo ? velFbo.read.texture : fallbackTex;
        dispMat.uniforms.uPhoto.value = photoTex;
        dispMat.uniforms.uBloom.value =
          hasFloatFbo && bloomMips.length > 0
            ? bloomMips[Math.min(2, bloomMips.length - 1)].texture
            : fallbackTex;
        dispMat.uniforms.uSunrays.value = hasFloatFbo && sunFbo ? sunFbo.texture : fallbackTex;
        dispMat.uniforms.uMode.value = hasFloatFbo ? modeNum : Math.max(1, modeNum);
        dispMat.uniforms.uReveal.value = rawP;
        dispMat.uniforms.uSwirlAmp.value = swirlAmp;
        dispMat.uniforms.uTime.value = isPreview ? simClock : timeSec;
        dispMat.uniforms.uShading.value = shading ? 1 : 0;
        dispMat.uniforms.uBloomEnabled.value = hasFloatFbo && bloom ? 1 : 0;
        dispMat.uniforms.uSunraysEnabled.value = hasFloatFbo && sunrays ? 1 : 0;
        dispMat.uniforms.uPhotoAspect.value = photoAspect;
        dispMat.uniforms.uCanvasAspect.value = aspect;
        dispMat.uniforms.uFitContain.value = config.fitMode === 'contain' ? 1 : 0;
        // Pass raw sRGB values directly (DISPLAY_FRAG writes directly to sRGB canvas without linear->gamma)
        const hasCustomBg = parseBgHexSrgb(config.sceneBgColor, bgColorScratch);
        if (!hasCustomBg) {
          bgColorScratch.setRGB(0.008, 0.01, 0.018);
        }
        dispMat.uniforms.uHasCustomBg.value = hasCustomBg ? 1 : 0;
        blit(dispMat, null);
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(renderer!.domElement, 0, 0, w, h);

      const isReveal = rawP >= 0.999;
      return {
        eyebrowText: `FLUID · ${Math.round(rawP * 100)}%`,
        headlineText: isReveal ? 'IMAGE REVEALED' : rawP < 0.42 ? 'SWIRLING CHAOS' : 'CONDENSING IMAGE',
        highlightHeadline: isReveal,
        milestonePop: isReveal ? Math.max(0, 1 - (timeSec - activeDur) * 2.8) : 0,
      };
    },
    onLiveAudioTick: ({ prevTime, curTime, durationSec, holdSec, soundVol }) => {
      if (soundVol <= 1) return;
      const activeDur = Math.max(0.2, durationSec - holdSec);
      if (curTime < prevTime || (lastObservedAudioTime >= 0 && curTime < lastObservedAudioTime - 0.05)) {
        nextSwellTime = -1;
      }
      lastObservedAudioTime = curTime;
      if (curTime >= activeDur - 0.1) return;
      const ctx = getLiveAudioContext();
      if (!ctx) return;
      if (nextSwellTime < 0 || curTime >= nextSwellTime) {
        const pinkBuf = getFluidPinkNoiseBuffer(ctx);
        const { centerHz, envScale } = getLiquidWashParams(curTime, activeDur);
        const dur = Math.min(0.98, Math.max(0.18, activeDur - curTime));
        scheduleLiquidSwell(ctx, pinkBuf, ctx.currentTime, dur, centerHz, Math.min(0.068, (soundVol / 100) * 0.056 * envScale));
        nextSwellTime = curTime + 0.48;
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 246.94),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol }) =>
      renderOfflineFluidAudio({ durationSec, holdSec, soundVol }),
    dispose: () => {
      disposeSnapshots();
      velFbo?.dispose();
      dyeFbo?.dispose();
      pressFbo?.dispose();
      curlFbo?.dispose();
      divFbo?.dispose();
      sunMaskFbo?.dispose();
      sunFbo?.dispose();
      for (const m of bloomMips) m.dispose();
      bloomMips = [];
      dummyTex?.dispose();
      dummyTex = null;
      photoTex?.dispose();
      splatMat?.dispose(); splatMat = null;
      clearMat?.dispose(); clearMat = null;
      curlMat?.dispose(); curlMat = null;
      vortMat?.dispose(); vortMat = null;
      divMat?.dispose(); divMat = null;
      pressMat?.dispose(); pressMat = null;
      gradMat?.dispose(); gradMat = null;
      advMat?.dispose(); advMat = null;
      bloomPreMat?.dispose(); bloomPreMat = null;
      bloomBlurMat?.dispose(); bloomBlurMat = null;
      sunMaskMat?.dispose(); sunMaskMat = null;
      sunMat?.dispose(); sunMat = null;
      dispMat?.dispose(); dispMat = null;
      quadMesh?.geometry.dispose();
      renderer?.renderLists?.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
      renderer = null;
      quadScene = null;
      quadCam = null;
      quadMesh = null;
      velFbo = null;
      dyeFbo = null;
      pressFbo = null;
      curlFbo = null;
      divFbo = null;
      sunMaskFbo = null;
      sunFbo = null;
      photoTex = null;
      photoSampleData = null;
      simClock = 0;
      simStepsDone = 0;
      cachedWarmupKey = '';
      cachedSimKey = '';
      nextSwellTime = -1;
      lastObservedAudioTime = -1;
      strokeSeed = 1;
      strokes = [];
    },
  };
}

export const FLUID_LAB: LabDefinition = {
  id: 'fluid',
  studyId: 'fluid',
  displayName: 'FluidReveal',
  shortName: 'FluidReveal',
  badge: 'Pavel N-S',
  accent: '#06b6d4',
  emptyTitle: 'Espacio de trabajo FluidReveal',
  emptyDescription:
    'Fluido Navier-Stokes a pantalla completa adaptado al formato del video (sin recuadro cerrado): arranca en puro caos turbulento estilo PavelDoGreat y condensa tu foto hasta el 100%.',
  generateLabel: 'Simular fluido',
  compareRightTitle: 'FINAL FLUID',
  exportPrefix: 'fluidreveal',
  subjectNoun: 'simulación fluida',
  defaultTopText: 'CAN YOU GUESS\nTHE IMAGE?',
  defaultWatermark: '@fluidreveal.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#020308',
  defaultFitMode: 'contain',
  defaultAspect: '9:16',
  defaultSlabAspect: 'auto',
  defaultHoldSec: 4.0,
  defaultSoundVol: 65,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 1280,
  rebuildKeys: ['colorTheme'],
  defaultParams: {
    mode: 'pavel_chaos',
    colorTheme: 'pavel_hsv',
    activeDuration: 28,
    swirlStrength: 1.3,
    vorticity: 40,
    shading: true,
    bloom: true,
    sunrays: true,
  },
  controls: [
    {
      kind: 'select',
      key: 'mode',
      label: 'Estilo de simulación',
      options: [
        { value: 'pavel_chaos', label: 'Caos Pavel → Foto (pantalla completa)' },
        { value: 'unswirl_full', label: 'Licuado caótico (foto = líquido)' },
        { value: 'ebru_full', label: 'Mármol Ebru (pantalla completa)' },
      ],
    },
    {
      kind: 'select',
      key: 'colorTheme',
      label: 'Paleta de tinta',
      options: [
        { value: 'pavel_hsv', label: 'Espectro HSV (estilo Pavel)' },
        { value: 'photo_vivid', label: 'Colores vibrantes de tu foto' },
        { value: 'neon_cyber', label: 'Neón Cian / Magenta / Violeta' },
      ],
    },
    {
      kind: 'slider',
      key: 'activeDuration',
      label: 'Duración animación',
      min: 12,
      max: 60,
      step: 1,
      unit: 's',
    },
    {
      kind: 'slider',
      key: 'swirlStrength',
      label: 'Caos / Turbulencia',
      min: 0.6,
      max: 2.0,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'vorticity',
      label: 'Vorticidad Navier-Stokes',
      min: 14,
      max: 60,
      step: 2,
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
