import { getLiveAudioContext } from '../../shared/lab/audioUtils';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';

type GlassStyle = 'stained_glass' | 'crystal_shards' | 'roman_stone' | 'neon_cells';

const MAX_SEEDS = 2048;
const INITIAL_SEEDS = 24;
const JFA_MAX_SIDE = 640;
const JFA_MIN_SIDE = 160;
const ANALYSIS_MAX_SIDE = 320;
const FULLSCREEN_TRI = new Float32Array([-1, -1, 3, -1, -1, 3]);

const GLASS_STYLE_INDEX: Record<GlassStyle, number> = {
  stained_glass: 0,
  crystal_shards: 1,
  roman_stone: 2,
  neon_cells: 3,
};

const VALID_SEED_COUNTS = new Set([256, 512, 1024, 1600, 2048]);

const SEED_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aSeedUv;
out vec2 vSeedUv;
void main() {
  vec2 clamped = clamp(aSeedUv, 0.0005, 0.9995);
  vSeedUv = clamped;
  gl_Position = vec4(clamped * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
}
`;

const SEED_FRAG = `#version 300 es
precision highp float;
precision highp int;
in vec2 vSeedUv;
out vec4 fragColor;

vec2 encode16(float v) {
  float n = floor(clamp(v, 0.0, 1.0) * 65534.0 + 0.5) + 1.0;
  float hi = floor(n / 256.0);
  float lo = n - hi * 256.0;
  return vec2(hi, lo) / 255.0;
}

void main() {
  fragColor = vec4(encode16(vSeedUv.x), encode16(vSeedUv.y));
}
`;

const FULLSCREEN_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const JFA_FRAG = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D uJfa;
uniform ivec2 uSize;
uniform int uStep;
uniform float uMetricAspect;

out vec4 fragColor;

bool isValidSeed(vec4 t) {
  return (t.r + t.g + t.b + t.a) > 0.0005;
}

float decode16(vec2 hl) {
  float hi = floor(hl.x * 255.0 + 0.5);
  float lo = floor(hl.y * 255.0 + 0.5);
  return (hi * 256.0 + lo - 1.0) / 65534.0;
}

vec2 decodeUv(vec4 t) {
  return vec2(decode16(t.rg), decode16(t.ba));
}

void main() {
  ivec2 coord = ivec2(gl_FragCoord.xy);
  vec2 pUv = (vec2(coord) + 0.5) / vec2(uSize);
  vec2 aspectVec = vec2(uMetricAspect, 1.0);

  vec4 bestRaw = vec4(0.0);
  float bestDistSq = 1e9;

  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      ivec2 nc = coord + ivec2(dx, dy) * uStep;
      if (nc.x < 0 || nc.y < 0 || nc.x >= uSize.x || nc.y >= uSize.y) {
        continue;
      }
      vec4 cand = texelFetch(uJfa, nc, 0);
      if (!isValidSeed(cand)) {
        continue;
      }
      vec2 sUv = decodeUv(cand);
      vec2 diff = (sUv - pUv) * aspectVec;
      float d2 = dot(diff, diff);
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestRaw = cand;
      }
    }
  }

  fragColor = bestRaw;
}
`;

const DISPLAY_FRAG = `#version 300 es
precision highp float;
precision highp int;

in vec2 vUv;

uniform sampler2D uJfa;
uniform sampler2D uPhoto;
uniform ivec2 uJfaSize;
uniform vec2 uImgPixelSize;
uniform float uPhotoAspect;
uniform float uCanvasAspect;
uniform int uFitMode; // 0 = contain, 1 = cover, 2 = stretch
uniform int uStyle;   // 0 = stained_glass, 1 = crystal_shards, 2 = roman_stone, 3 = neon_cells
uniform float uBorderWidth;
uniform float uGlassRelief;
uniform float uBacklight;
uniform float uPxScale;
uniform float uProgress;
uniform float uTime;
uniform float uPhotoReveal;
uniform vec3 uBgColor;

out vec4 fragColor;

bool isValidSeed(vec4 t) {
  return (t.r + t.g + t.b + t.a) > 0.0005;
}

float decode16(vec2 hl) {
  float hi = floor(hl.x * 255.0 + 0.5);
  float lo = floor(hl.y * 255.0 + 0.5);
  return (hi * 256.0 + lo - 1.0) / 65534.0;
}

vec2 decodeUv(vec4 t) {
  return vec2(decode16(t.rg), decode16(t.ba));
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    sum += amp * valueNoise(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    amp *= 0.5;
  }
  return sum;
}

vec3 adjustSat(vec3 c, float sat, float gain) {
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 res = mix(vec3(lum), c, sat) * gain;
  return clamp(res, 0.0, 1.0);
}

vec2 containUv(vec2 uv) {
  vec2 p = uv - 0.5;
  if (uCanvasAspect > uPhotoAspect) {
    p.x *= uCanvasAspect / max(0.01, uPhotoAspect);
  } else {
    p.y *= uPhotoAspect / max(0.01, uCanvasAspect);
  }
  return p + 0.5;
}

vec2 coverUv(vec2 uv) {
  vec2 p = uv - 0.5;
  if (uCanvasAspect > uPhotoAspect) {
    p.y *= uPhotoAspect / max(0.01, uCanvasAspect);
  } else {
    p.x *= uCanvasAspect / max(0.01, uCanvasAspect);
  }
  return clamp(p + 0.5, 0.0, 1.0);
}

vec3 computeAmbientBackdrop(vec2 uv, vec2 imgUv, float aspectGap) {
  vec3 base = uBgColor;
  vec2 clampedImg = clamp(imgUv, 0.0, 1.0);
  vec2 outDelta = (imgUv - clampedImg) * uImgPixelSize;
  float distPx = length(outDelta);
  float glowFalloff = exp(-distPx / max(24.0, 110.0 * uPxScale));
  vec3 edgeCol = texture(uPhoto, clampedImg).rgb;

  if (uStyle == 0) {
    vec2 radial = uv - vec2(0.5, 0.44);
    float sun = exp(-dot(radial, radial) * 2.8) * uBacklight;
    vec3 halo = mix(vec3(0.95, 0.72, 0.40), edgeCol * 1.15, 0.55);
    base += halo * (glowFalloff * 0.22 * uBacklight + sun * 0.11);
  } else if (uStyle == 1) {
    vec3 ice = mix(vec3(0.55, 0.78, 1.0), edgeCol, 0.45);
    base += ice * glowFalloff * 0.18 * uBacklight;
  } else if (uStyle == 2) {
    float grain = (hash12(uv * vec2(420.0, 720.0)) - 0.5) * 0.025;
    vec3 stoneTint = mix(base, vec3(0.18, 0.16, 0.13), 0.16);
    base = stoneTint + vec3(grain) + edgeCol * glowFalloff * 0.08 * uBacklight;
  } else {
    vec3 neon = adjustSat(edgeCol, 1.65, 1.25);
    base += neon * glowFalloff * 0.30 * uBacklight;
  }

  // Slight soft darkening toward far corners only when framing a distinct letterbox window
  if (aspectGap > 0.015) {
    vec2 vc = uv - 0.5;
    base *= clamp(1.0 - dot(vc, vc) * 0.34, 0.72, 1.0);
  }
  return clamp(base, 0.0, 1.0);
}

void main() {
  vec2 imgUv = (uFitMode == 0)
    ? containUv(vUv)
    : (uFitMode == 1 ? coverUv(vUv) : vUv);

  float aspectGap = abs(uCanvasAspect - uPhotoAspect) / max(0.01, max(uCanvasAspect, uPhotoAspect));
  bool isContainFramed = (uFitMode == 0 && aspectGap > 0.015);

  vec3 photoDirect = texture(uPhoto, clamp(imgUv, 0.0, 1.0)).rgb;

  // Outside the image rect in contain mode: seamless backlit backdrop with zero hard dark seam
  if (isContainFramed && (imgUv.x < -0.002 || imgUv.x > 1.002 || imgUv.y < -0.002 || imgUv.y > 1.002)) {
    vec3 bg = computeAmbientBackdrop(vUv, imgUv, aspectGap);
    fragColor = vec4(bg, 1.0);
    return;
  }

  vec2 clampedUv = clamp(imgUv, 0.0, 1.0);
  vec2 pPx = clampedUv * uImgPixelSize;
  ivec2 baseC = clamp(ivec2(floor(clampedUv * vec2(uJfaSize))), ivec2(0), uJfaSize - 1);

  // Pass 1: exact nearest seed in full output pixel space across radius-2 JFA diamond
  vec2 s1 = clampedUv;
  bool found = false;
  float bestD1Sq = 1e18;

  for (int dy = -2; dy <= 2; dy++) {
    for (int dx = -2; dx <= 2; dx++) {
      if (dx * dx + dy * dy > 4) continue;
      ivec2 nc = baseC + ivec2(dx, dy);
      if (nc.x < 0 || nc.y < 0 || nc.x >= uJfaSize.x || nc.y >= uJfaSize.y) continue;
      vec4 raw = texelFetch(uJfa, nc, 0);
      if (!isValidSeed(raw)) continue;
      vec2 cand = decodeUv(raw);
      vec2 diff = cand * uImgPixelSize - pPx;
      float d2 = dot(diff, diff);
      if (d2 < bestD1Sq) {
        bestD1Sq = d2;
        s1 = cand;
        found = true;
      }
    }
  }

  if (!found) {
    fragColor = vec4(mix(uBgColor, photoDirect, uPhotoReveal), 1.0);
    return;
  }

  vec2 s1Px = s1 * uImgPixelSize;
  float distToSeed = sqrt(bestD1Sq);

  // Pass 2: exact Voronoi bisector distance & smooth weighted edge normal over radius-2 neighborhood
  float minEdgeDist = 1e6;
  float minNeighborGap = 1e6;
  vec2 normalSum = vec2(0.0);
  float normalWeightSum = 0.0;
  vec2 s2 = s1;
  float s2Edge = 1e6;

  float halfBorderBase = max(0.35, uBorderWidth * uPxScale);
  float normSharp = 1.0 / max(1.8, 3.8 * uPxScale);

  for (int dy = -2; dy <= 2; dy++) {
    for (int dx = -2; dx <= 2; dx++) {
      if (dx * dx + dy * dy > 4) continue;
      ivec2 nc = baseC + ivec2(dx, dy);
      if (nc.x < 0 || nc.y < 0 || nc.x >= uJfaSize.x || nc.y >= uJfaSize.y) continue;
      vec4 raw = texelFetch(uJfa, nc, 0);
      if (!isValidSeed(raw)) continue;
      vec2 cand = decodeUv(raw);
      vec2 candPx = cand * uImgPixelSize;
      vec2 sep = candPx - s1Px;
      float sepLenSq = dot(sep, sep);
      if (sepLenSq < 0.04) continue;

      float sepLen = sqrt(sepLenSq);
      vec2 dir = sep / sepLen;
      vec2 mid = 0.5 * (s1Px + candPx);
      float dEdge = dot(mid - pPx, dir);

      float w = exp(-max(0.0, dEdge) * normSharp);
      normalSum += dir * w;
      normalWeightSum += w;

      if (dEdge < minEdgeDist) {
        minEdgeDist = dEdge;
        minNeighborGap = sepLen;
      }
      if (dEdge < s2Edge) {
        s2Edge = dEdge;
        s2 = cand;
      }
    }
  }

  vec2 edgeNormal = (normalWeightSum > 1e-4)
    ? normalize(normalSum / normalWeightSum)
    : vec2(0.0, 1.0);

  // Adaptive border clamp keeps dense eye/iris cells gleaming instead of filling with solid lead
  float localHalfBorder = min(halfBorderBase, max(0.30 * uPxScale, minNeighborGap * 0.30));
  float aa = max(0.55, 0.72 * uPxScale);

  // Subtle framed lead rim along outer window perimeter in contain mode
  float outerEdgeDist = 1e6;
  if (isContainFramed) {
    float dxL = clampedUv.x * uImgPixelSize.x;
    float dxR = (1.0 - clampedUv.x) * uImgPixelSize.x;
    float dyB = clampedUv.y * uImgPixelSize.y;
    float dyT = (1.0 - clampedUv.y) * uImgPixelSize.y;
    outerEdgeDist = min(min(dxL, dxR), min(dyB, dyT));
  }

  // Smooth per-cell variation anchored continuously to seed UV (zero strobing while shards glide)
  vec2 cellRnd = vec2(
    valueNoise(s1 * 46.0 + vec2(3.7, 9.1)),
    valueNoise(s1 * 53.0 + vec2(19.3, 5.4))
  );
  float cellAng = cellRnd.x * 6.2831853;
  float cs = cos(cellAng);
  float sn = sin(cellAng);
  vec2 localPos = (pPx - s1Px) / max(18.0, 64.0 * uPxScale);
  vec2 cellSpace = mat2(cs, -sn, sn, cs) * localPos + cellRnd * 13.7;

  // Flat authentic cell color + neighbor color for neon seam bleed
  vec3 cellColor = texture(uPhoto, clamp(s1, 0.0, 1.0)).rgb;
  vec3 n2Color = texture(uPhoto, clamp(s2, 0.0, 1.0)).rgb;

  // Hammered / antique glass ripple normal inside each cell
  float rEps = 0.09;
  float nC = fbm(cellSpace * 2.25);
  float nX = fbm((cellSpace + vec2(rEps, 0.0)) * 2.25);
  float nY = fbm((cellSpace + vec2(0.0, rEps)) * 2.25);
  vec2 rippleGrad = vec2(nX - nC, nY - nC) / rEps;

  // Sloped 3D bevel near Voronoi borders catching specular highlights
  float bevelW = max(3.5, (5.5 + uGlassRelief * 11.5) * uPxScale);
  float bevelProfile = 1.0 - smoothstep(localHalfBorder, localHalfBorder + bevelW, minEdgeDist);
  float bevelSlope = bevelProfile * (1.0 - smoothstep(0.0, localHalfBorder, localHalfBorder - minEdgeDist));
  float interiorMask = smoothstep(localHalfBorder - aa, localHalfBorder + aa, minEdgeDist);

  // Subtle living shimmer sweep across the glass during playback & hold
  float shimmerWave = sin(uTime * 0.65 + vUv.x * 2.2 - vUv.y * 1.4);
  vec3 lightDir = normalize(vec3(-0.36 + shimmerWave * 0.14, 0.56, 0.78));
  vec3 rimLight = normalize(vec3(0.45, -0.35, 0.82));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 halfVec = normalize(lightDir + viewDir);
  vec3 halfRim = normalize(rimLight + viewDir);

  vec3 cellFinal = cellColor;

  if (uStyle == 0) {
    // ── Stained Glass (Cathedral backlit antique glass + dark lead cames) ──
    vec2 distUv = clampedUv + rippleGrad * 0.0085 * uGlassRelief * (1.0 - 0.35 * uProgress);
    vec3 localPhoto = texture(uPhoto, clamp(distUv, 0.0, 1.0)).rgb;

    // Cohesive cut-glass pane color; stays mysterious early, gains antique micro-detail as cells lock in
    float localBlend = 0.08 + 0.26 * smoothstep(0.38, 1.0, uProgress);
    vec3 pane = mix(cellColor, localPhoto, localBlend);
    pane = adjustSat(pane, 1.24, 1.02 + (cellRnd.y - 0.5) * 0.14);

    // Antique glass ripples + edge thickness pooling near lead seams
    float glassDepth = 0.78 + 0.22 * smoothstep(0.0, 26.0 * uPxScale, minEdgeDist);
    float seedCore = exp(-distToSeed * distToSeed / max(120.0, (140.0 * uPxScale) * (140.0 * uPxScale)));
    pane *= glassDepth * (0.94 + 0.10 * nC + 0.06 * seedCore);

    // Warm cathedral sunlight radiating from behind translucent glass
    vec2 sunPos = vec2(0.50 + sin(uTime * 0.22) * 0.08, 0.58);
    vec2 sd = (clampedUv - sunPos) * vec2(uPhotoAspect, 1.0);
    float sunGlow = exp(-dot(sd, sd) * 1.45);
    float transmittance = pow(clamp(dot(pane, vec3(0.30, 0.59, 0.11)) + 0.22, 0.0, 1.2), 0.75);
    pane += pane * vec3(1.12, 0.94, 0.72) * sunGlow * transmittance * 0.62 * uBacklight;
    pane += vec3(0.16, 0.12, 0.07) * sunGlow * transmittance * 0.28 * uBacklight;

    // Glass surface normal = hammered ripple + sloped bevel lip + mild per-pane tilt
    vec2 tilt = (cellRnd - 0.5) * 0.22 * uGlassRelief;
    vec3 normal = normalize(vec3(
      rippleGrad * (0.42 * uGlassRelief) + tilt - edgeNormal * bevelSlope * (0.85 * uGlassRelief),
      1.0
    ));
    float spec = pow(max(dot(normal, halfVec), 0.0), 42.0) * (0.28 + 0.22 * uGlassRelief);
    float bevelGlint = pow(max(dot(normal, halfRim), 0.0), 24.0) * bevelSlope * 0.18 * uGlassRelief;
    pane += vec3(1.0, 0.96, 0.88) * (spec + bevelGlint);

    // Matte dark lead cames with cool pewter grazing highlight
    float leadCenter = 1.0 - smoothstep(0.0, max(0.7, localHalfBorder * 0.72), minEdgeDist);
    vec3 leadCol = mix(vec3(0.042, 0.046, 0.056), vec3(0.14, 0.15, 0.18), leadCenter * (0.45 + 0.35 * uGlassRelief));
    float leadRimSheen = smoothstep(localHalfBorder * 0.45, localHalfBorder, minEdgeDist) * (1.0 - interiorMask);
    leadCol += vec3(0.22, 0.24, 0.28) * leadRimSheen * 0.35 * max(0.25, uGlassRelief);

    cellFinal = mix(leadCol, pane, interiorMask);

    if (isContainFramed) {
      float frameMask = smoothstep(halfBorderBase * 1.1 - aa, halfBorderBase * 1.1 + aa, outerEdgeDist);
      cellFinal = mix(vec3(0.035, 0.038, 0.046), cellFinal, frameMask);
    }
  } else if (uStyle == 1) {
    // ── Crystal Shards (Icy faceted gemstones + chromatic dispersion + silver bevels) ──
    vec2 facetTilt = (cellRnd - 0.5) * 0.88 * max(0.15, uGlassRelief);
    vec2 dispVec = (facetTilt * 0.011 + rippleGrad * 0.0028) * uGlassRelief;
    vec3 dispPhoto;
    dispPhoto.r = texture(uPhoto, clamp(clampedUv + dispVec, 0.0, 1.0)).r;
    dispPhoto.g = texture(uPhoto, clampedUv).g;
    dispPhoto.b = texture(uPhoto, clamp(clampedUv - dispVec, 0.0, 1.0)).b;

    vec3 gem = mix(cellColor, dispPhoto, 0.08 + 0.24 * smoothstep(0.38, 1.0, uProgress));
    gem = adjustSat(gem, 1.08, 1.05);
    gem = mix(gem, gem * vec3(0.86, 0.97, 1.14) + vec3(0.04, 0.08, 0.13), 0.24);

    // Internal diagonal crystal plane cleavage shading
    float planeGrad = dot(normalize(clampedUv - s1 + 1e-4), vec2(cs, sn));
    gem *= 0.86 + 0.18 * (0.5 + 0.5 * planeGrad) + 0.10 * cellRnd.y;

    vec3 normal = normalize(vec3(
      facetTilt * 0.65 + rippleGrad * (0.14 * uGlassRelief) - edgeNormal * bevelSlope * (1.25 * uGlassRelief),
      1.0
    ));
    float diff = clamp(dot(normal, lightDir) * 0.45 + 0.65, 0.55, 1.25);
    float spec1 = pow(max(dot(normal, halfVec), 0.0), 58.0) * (0.48 + 0.42 * uGlassRelief);
    float spec2 = pow(max(dot(normal, halfRim), 0.0), 26.0) * (0.18 + 0.28 * uGlassRelief);
    float fresnel = pow(1.0 - max(normal.z, 0.0), 2.4) * bevelProfile * 0.35;

    // Cool icy studio backlight
    vec2 sd = (clampedUv - vec2(0.5, 0.55)) * vec2(uPhotoAspect, 1.0);
    float iceGlow = exp(-dot(sd, sd) * 1.65) * uBacklight;
    gem = gem * diff + vec3(0.76, 0.90, 1.0) * (iceGlow * 0.20 + fresnel)
        + vec3(0.96, 0.98, 1.0) * spec1 + vec3(0.58, 0.82, 1.0) * spec2;

    // Crisp silver bevel seams
    float ridge = exp(-minEdgeDist * minEdgeDist / max(0.8, localHalfBorder * localHalfBorder * 0.8));
    vec3 silverSeam = mix(vec3(0.52, 0.60, 0.72), vec3(0.92, 0.96, 1.0), ridge * (0.65 + 0.35 * uGlassRelief));
    cellFinal = mix(silverSeam, gem, interiorMask);

    if (isContainFramed) {
      float frameMask = smoothstep(halfBorderBase * 1.05 - aa, halfBorderBase * 1.05 + aa, outerEdgeDist);
      cellFinal = mix(vec3(0.68, 0.76, 0.86), cellFinal, frameMask);
    }
  } else if (uStyle == 2) {
    // ── Roman Stone (Marble/travertine tesserae + warm off-white lime grout) ──
    float vein = fbm(cellSpace * vec2(1.4, 3.8));
    float veinLine = smoothstep(0.42, 0.62, abs(sin((cellSpace.x * 2.1 + vein * 4.2) * 3.14159)));
    float pit = valueNoise(cellSpace * 9.5);
    vec3 localPhoto = texture(uPhoto, clampedUv).rgb;

    // Mineral-toned tessera color (earthy authentic pigment)
    vec3 stone = mix(cellColor, localPhoto, 0.05 + 0.14 * smoothstep(0.45, 1.0, uProgress));
    stone = adjustSat(stone, 0.88, 0.96 + (cellRnd.y - 0.5) * 0.14);
    stone = mix(stone * 0.90, stone * 1.07 + vec3(0.03, 0.025, 0.015), veinLine * 0.45);
    stone *= 0.92 + 0.14 * pit;

    // Chiseled matte normal with subtle overhead museum illumination
    vec3 normal = normalize(vec3(
      rippleGrad * (0.28 * uGlassRelief) - edgeNormal * bevelSlope * (0.72 * uGlassRelief) + (cellRnd - 0.5) * 0.18 * uGlassRelief,
      1.0
    ));
    float diff = clamp(dot(normal, lightDir) * 0.34 + 0.78, 0.62, 1.15);
    float warmFill = (0.72 + 0.42 * uBacklight);
    float stoneSpec = pow(max(dot(normal, halfVec), 0.0), 14.0) * 0.08 * uGlassRelief;
    // Contact AO right next to the mortar channel
    float contactAo = 0.82 + 0.18 * smoothstep(localHalfBorder, localHalfBorder + 6.5 * uPxScale, minEdgeDist);
    stone = stone * diff * warmFill * contactAo + vec3(1.0, 0.95, 0.86) * stoneSpec;

    // Warm sandy lime grout mortar
    float groutGrain = valueNoise(pPx * 0.38);
    vec3 grout = mix(vec3(0.80, 0.76, 0.68), vec3(0.91, 0.88, 0.81), groutGrain) * (0.76 + 0.24 * clamp(uBacklight, 0.0, 1.2));
    cellFinal = mix(grout, stone, interiorMask);

    if (isContainFramed) {
      float frameMask = smoothstep(halfBorderBase * 1.2 - aa, halfBorderBase * 1.2 + aa, outerEdgeDist);
      cellFinal = mix(grout * 0.86, cellFinal, frameMask);
    }
  } else {
    // ── Neon Cells (Deep smoked glass + glowing colored Voronoi borders) ──
    vec3 localPhoto = texture(uPhoto, clampedUv).rgb;
    vec3 vibrant1 = adjustSat(cellColor, 1.65, 1.18);
    vec3 vibrant2 = adjustSat(n2Color, 1.65, 1.18);
    vec3 edgeHue = mix(vibrant1, vibrant2, 0.5);
    float hueLum = max(edgeHue.r, max(edgeHue.g, edgeHue.b));
    edgeHue = mix(edgeHue, vec3(0.55, 0.36, 1.0), smoothstep(0.18, 0.02, hueLum) * 0.6);
    edgeHue = clamp(edgeHue * 1.28, 0.08, 1.0);

    // Deep smoked interior retaining a ghost of the subject hue
    vec3 smoked = mix(
      vec3(0.018, 0.022, 0.036),
      adjustSat(mix(cellColor, localPhoto, 0.06 + 0.26 * smoothstep(0.40, 1.0, uProgress)), 1.30, 1.0),
      0.34 + 0.22 * uBacklight
    );
    smoked *= 0.86 + 0.16 * nC;

    vec3 normal = normalize(vec3(
      rippleGrad * (0.28 * uGlassRelief) - edgeNormal * bevelSlope * (0.65 * uGlassRelief),
      1.0
    ));
    float glassSpec = pow(max(dot(normal, halfVec), 0.0), 54.0) * (0.20 + 0.22 * uGlassRelief);
    smoked += vec3(0.75, 0.85, 1.0) * glassSpec;

    // Electric filament core + exponential neon glow spilling across smoked panes
    float coreW = max(0.75, localHalfBorder * 0.78);
    float core = 1.0 - smoothstep(coreW * 0.35, coreW * 1.35, minEdgeDist);
    float innerHaloW = max(2.2, (3.2 + uBacklight * 5.2) * uPxScale);
    float wideHaloW = max(5.0, (7.0 + uBacklight * 13.0) * uPxScale);
    float pulse = 0.92 + 0.08 * sin(uTime * 1.8 + cellRnd.x * 6.28);
    float innerGlow = exp(-max(0.0, minEdgeDist - coreW * 0.5) / innerHaloW) * (0.55 + 0.55 * uBacklight);
    float wideGlow = exp(-max(0.0, minEdgeDist) / wideHaloW) * (0.16 + 0.28 * uBacklight);

    vec3 coreWhite = mix(edgeHue, vec3(1.0), 0.55);
    cellFinal = smoked + edgeHue * (innerGlow + wideGlow) * pulse + coreWhite * core * (0.95 + 0.42 * uBacklight);

    if (isContainFramed) {
      float outerCore = exp(-outerEdgeDist / max(2.5, 4.5 * uPxScale)) * (0.55 + 0.45 * uBacklight);
      cellFinal += mix(vec3(0.54, 0.36, 0.96), edgeHue, 0.5) * outerCore * 0.65;
    }
  }

  // Soft edge feather against sceneBgColor when framed (zero harsh dark seam)
  if (isContainFramed) {
    vec2 edgeDistUv = min(imgUv, 1.0 - imgUv);
    float fitMask = smoothstep(-0.002, 0.004, min(edgeDistUv.x, edgeDistUv.y));
    vec3 bg = computeAmbientBackdrop(vUv, imgUv, aspectGap);
    cellFinal = mix(bg, cellFinal, fitMask);
  }

  // Optional final optical dissolve into HD source photograph
  if (uPhotoReveal > 0.001) {
    vec3 finalPhoto = photoDirect;
    if (isContainFramed) {
      vec2 edgeDistUv = min(imgUv, 1.0 - imgUv);
      float fitMask = smoothstep(-0.002, 0.004, min(edgeDistUv.x, edgeDistUv.y));
      vec3 bg = computeAmbientBackdrop(vUv, imgUv, aspectGap);
      finalPhoto = mix(bg, finalPhoto, fitMask);
    }
    float flash = sin(uPhotoReveal * 3.14159265) * 0.09;
    cellFinal = mix(cellFinal, finalPhoto, uPhotoReveal) + vec3(flash);
  }

  // Subtle ambient vignette in full-bleed modes
  if (!isContainFramed) {
    vec2 vc = vUv - 0.5;
    float vig = 1.0 - dot(vc, vc) * (uStyle == 2 ? 0.14 : 0.22);
    cellFinal *= clamp(vig, 0.78, 1.0);
  }

  fragColor = vec4(clamp(cellFinal, 0.0, 1.0), 1.0);
}
`;

interface SeedPlan {
  targetX: Float32Array;
  targetY: Float32Array;
  startX: Float32Array;
  startY: Float32Array;
  parentIdx: Int32Array;
  nudgeX: Float32Array;
  nudgeY: Float32Array;
  orbitAmp: Float32Array;
  orbitPhase: Float32Array;
  orbitSpeed: Float32Array;
  seedCountBuilt: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const inv = 1 - c;
  return 1 - inv * inv * inv;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function parseHexColorRgb01(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
  if (!hex || hex === 'auto') return fallback;
  const h = hex.trim();
  if (/^#[0-9a-f]{6}$/i.test(h)) {
    const s = h.slice(1);
    return [
      parseInt(s.slice(0, 2), 16) / 255,
      parseInt(s.slice(2, 4), 16) / 255,
      parseInt(s.slice(4, 6), 16) / 255,
    ];
  }
  if (/^#[0-9a-f]{3}$/i.test(h)) {
    const s = h.slice(1);
    return [
      parseInt(s[0] + s[0], 16) / 255,
      parseInt(s[1] + s[1], 16) / 255,
      parseInt(s[2] + s[2], 16) / 255,
    ];
  }
  return fallback;
}

function sanitizeSeedCount(raw: unknown): number {
  const n = Math.round(Number(raw ?? 1024));
  if (VALID_SEED_COUNTS.has(n)) return n;
  let best = 1024;
  let bestDiff = Infinity;
  for (const v of VALID_SEED_COUNTS) {
    const d = Math.abs(v - n);
    if (d < bestDiff) {
      bestDiff = d;
      best = v;
    }
  }
  return best;
}

function computeJfaSize(photoAspect: number): { w: number; h: number } {
  if (photoAspect >= 1) {
    return {
      w: JFA_MAX_SIDE,
      h: Math.max(JFA_MIN_SIDE, Math.round(JFA_MAX_SIDE / photoAspect)),
    };
  }
  return {
    w: Math.max(JFA_MIN_SIDE, Math.round(JFA_MAX_SIDE * photoAspect)),
    h: JFA_MAX_SIDE,
  };
}

/**
 * Deterministic Sobel edge-weighted Poisson-like Voronoi seed planner.
 * Produces coarse-to-fine ordered seeds so early panes cover the canvas
 * and later seeds split straight out of their nearest parent along contours.
 */
function buildWeightedSeedPlan(
  sourceCanvas: HTMLCanvasElement,
  fgMask: Uint8Array | null,
  maskW: number,
  maskH: number,
): SeedPlan {
  const srcW = Math.max(1, sourceCanvas.width);
  const srcH = Math.max(1, sourceCanvas.height);
  const aspect = srcW / srcH;

  let aw = ANALYSIS_MAX_SIDE;
  let ah = ANALYSIS_MAX_SIDE;
  if (aspect >= 1) {
    ah = Math.max(48, Math.round(ANALYSIS_MAX_SIDE / aspect));
  } else {
    aw = Math.max(48, Math.round(ANALYSIS_MAX_SIDE * aspect));
  }

  const probe = document.createElement('canvas');
  probe.width = aw;
  probe.height = ah;
  const pCtx = probe.getContext('2d', { willReadFrequently: true });
  const totalPx = aw * ah;
  const lum = new Float32Array(totalPx);
  const weights = new Float32Array(totalPx);

  if (pCtx) {
    pCtx.drawImage(sourceCanvas, 0, 0, aw, ah);
    const data = pCtx.getImageData(0, 0, aw, ah).data;
    for (let i = 0; i < totalPx; i++) {
      const o = i * 4;
      lum[i] = (0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]) / 255;
    }
  }
  probe.width = 0;
  probe.height = 0;

  let maxGrad = 0.001;
  const grad = new Float32Array(totalPx);
  for (let y = 1; y < ah - 1; y++) {
    for (let x = 1; x < aw - 1; x++) {
      const idx = y * aw + x;
      const gx =
        -lum[idx - aw - 1] + lum[idx - aw + 1]
        - 2 * lum[idx - 1] + 2 * lum[idx + 1]
        - lum[idx + aw - 1] + lum[idx + aw + 1];
      const gy =
        -lum[idx - aw - 1] - 2 * lum[idx - aw] - lum[idx - aw + 1]
        + lum[idx + aw - 1] + 2 * lum[idx + aw] + lum[idx + aw + 1];
      const g = Math.hypot(gx, gy);
      grad[idx] = g;
      if (g > maxGrad) maxGrad = g;
    }
  }

  // Smooth PDF with mild foreground bias and non-zero floor for sweeping sky panes
  const cdf = new Float64Array(totalPx);
  let sumW = 0;
  const hasFg = Boolean(fgMask && fgMask.length === maskW * maskH);
  for (let y = 0; y < ah; y++) {
    const my = Math.min(maskH - 1, Math.floor((y / ah) * maskH));
    for (let x = 0; x < aw; x++) {
      const idx = y * aw + x;
      const normG = grad[idx] / maxGrad;
      let w = 0.09 + Math.pow(Math.min(1, normG * 1.45), 1.32) * 1.85;
      if (hasFg && fgMask) {
        const mx = Math.min(maskW - 1, Math.floor((x / aw) * maskW));
        if (fgMask[my * maskW + mx]) {
          w *= 1.32;
        }
      }
      // Subtle center framing preference
      const dx = (x + 0.5) / aw - 0.5;
      const dy = (y + 0.5) / ah - 0.5;
      w *= 0.88 + 0.24 * Math.exp(-(dx * dx + dy * dy) * 2.5);
      weights[idx] = w;
      sumW += w;
      cdf[idx] = sumW;
    }
  }

  const rng = mulberry32(0x564f524f); // deterministic 'VORO'
  const sampleWeighted = (): [number, number, number] => {
    const target = rng() * sumW;
    let lo = 0;
    let hi = totalPx - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (cdf[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    const y = (lo / aw) | 0;
    const x = lo - y * aw;
    const u = Math.max(0.004, Math.min(0.996, (x + rng()) / aw));
    // Canvas row y=0 is top; WebGL UNPACK_FLIP_Y_WEBGL=true puts v=1 at top
    const v = Math.max(0.004, Math.min(0.996, 1 - (y + rng()) / ah));
    return [u, v, weights[lo]];
  };

  // Spatial acceleration grid for fast best-candidate blue-noise spacing
  const gridW = 64;
  const gridH = 64;
  const cellHeads = new Int32Array(gridW * gridH);
  cellHeads.fill(-1);
  const nextInCell = new Int32Array(MAX_SEEDS);
  nextInCell.fill(-1);

  const targetX = new Float32Array(MAX_SEEDS);
  const targetY = new Float32Array(MAX_SEEDS);
  const startX = new Float32Array(MAX_SEEDS);
  const startY = new Float32Array(MAX_SEEDS);
  const parentIdx = new Int32Array(MAX_SEEDS);
  const nudgeX = new Float32Array(MAX_SEEDS);
  const nudgeY = new Float32Array(MAX_SEEDS);
  const orbitAmp = new Float32Array(MAX_SEEDS);
  const orbitPhase = new Float32Array(MAX_SEEDS);
  const orbitSpeed = new Float32Array(MAX_SEEDS);

  const insertGrid = (idx: number, u: number, v: number) => {
    const gx = Math.max(0, Math.min(gridW - 1, Math.floor(u * gridW)));
    const gy = Math.max(0, Math.min(gridH - 1, Math.floor(v * gridH)));
    const bucket = gy * gridW + gx;
    nextInCell[idx] = cellHeads[bucket];
    cellHeads[bucket] = idx;
  };

  const findNearest = (u: number, v: number, accepted: number): { idx: number; distSq: number } => {
    if (accepted === 0) return { idx: -1, distSq: 1 };
    const gx = Math.max(0, Math.min(gridW - 1, Math.floor(u * gridW)));
    const gy = Math.max(0, Math.min(gridH - 1, Math.floor(v * gridH)));
    let bestIdx = -1;
    let bestD2 = Infinity;
    const maxR = accepted < 64 ? 64 : accepted < 512 ? 12 : 6;
    const maxSearchR = Math.min(maxR, Math.max(gridW, gridH));

    for (let r = 0; r <= maxSearchR; r++) {
      const y0 = Math.max(0, gy - r);
      const y1 = Math.min(gridH - 1, gy + r);
      const x0 = Math.max(0, gx - r);
      const x1 = Math.min(gridW - 1, gx + r);
      for (let cy = y0; cy <= y1; cy++) {
        const isEdgeY = cy === y0 || cy === y1;
        for (let cx = x0; cx <= x1; cx++) {
          if (r > 0 && !isEdgeY && cx !== x0 && cx !== x1) continue;
          let cur = cellHeads[cy * gridW + cx];
          while (cur !== -1) {
            const dx = (targetX[cur] - u) * aspect;
            const dy = targetY[cur] - v;
            const d2 = dx * dx + dy * dy;
            if (d2 < bestD2) {
              bestD2 = d2;
              bestIdx = cur;
            }
            cur = nextInCell[cur];
          }
        }
      }
      if (bestIdx !== -1 && r >= 2) {
        const ringMinX = ((r - 1) / gridW) * aspect;
        const ringMinY = (r - 1) / gridH;
        const minPossible = Math.min(ringMinX, ringMinY);
        if (bestD2 <= minPossible * minPossible) break;
      }
    }

    if (bestIdx === -1) {
      for (let j = 0; j < accepted; j++) {
        const dx = (targetX[j] - u) * aspect;
        const dy = targetY[j] - v;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = j;
        }
      }
    }

    return { idx: bestIdx, distSq: bestD2 };
  };

  for (let i = 0; i < MAX_SEEDS; i++) {
    const candidates = i < INITIAL_SEEDS ? 10 : i < 256 ? 6 : i < 1024 ? 4 : 3;
    let bestU = 0.5;
    let bestV = 0.5;
    let bestScore = -1;
    let bestParent = 0;

    for (let k = 0; k < candidates; k++) {
      let u: number;
      let v: number;
      let wt: number;
      if (i < INITIAL_SEEDS) {
        // Initial cathedral panes cover the full frame evenly with gentle jitter
        const cols = 4;
        const rows = 6;
        const c = i % cols;
        const r = Math.floor(i / cols);
        if (k === 0) {
          u = Math.max(0.05, Math.min(0.95, (c + 0.18 + rng() * 0.64) / cols));
          v = Math.max(0.05, Math.min(0.95, (r + 0.18 + rng() * 0.64) / rows));
          wt = 1;
        } else {
          [u, v, wt] = sampleWeighted();
        }
      } else {
        [u, v, wt] = sampleWeighted();
      }

      const nearest = findNearest(u, v, i);
      const score = i === 0
        ? wt
        : nearest.distSq * (i < INITIAL_SEEDS ? 1.0 : 0.45 + 0.55 * Math.sqrt(Math.max(0.05, wt)));
      if (score > bestScore) {
        bestScore = score;
        bestU = u;
        bestV = v;
        bestParent = nearest.idx >= 0 ? nearest.idx : 0;
      }
    }

    targetX[i] = bestU;
    targetY[i] = bestV;
    parentIdx[i] = i < INITIAL_SEEDS ? -1 : bestParent;
    insertGrid(i, bestU, bestV);

    // Deterministic swirling initial positions for base panes
    const ang = rng() * Math.PI * 2;
    const rad = 0.14 + rng() * 0.34;
    startX[i] = Math.max(0.03, Math.min(0.97, 0.5 + Math.cos(ang) * rad));
    startY[i] = Math.max(0.03, Math.min(0.97, 0.5 + Math.sin(ang) * rad));

    // Direction vector pointing away from parent for clean mitosis cleavage
    if (i >= INITIAL_SEEDS) {
      const dx = bestU - targetX[bestParent];
      const dy = bestV - targetY[bestParent];
      const len = Math.max(1e-5, Math.hypot(dx, dy));
      nudgeX[i] = (dx / len) * 0.0014;
      nudgeY[i] = (dy / len) * 0.0014;
    } else {
      nudgeX[i] = Math.cos(ang) * 0.001;
      nudgeY[i] = Math.sin(ang) * 0.001;
    }

    orbitAmp[i] = i < INITIAL_SEEDS ? 0.055 + rng() * 0.095 : 0.008 + rng() * 0.022;
    orbitPhase[i] = rng() * Math.PI * 2;
    orbitSpeed[i] = (rng() < 0.5 ? -1 : 1) * (1.2 + rng() * 2.1);
  }

  return {
    targetX,
    targetY,
    startX,
    startY,
    parentIdx,
    nudgeX,
    nudgeY,
    orbitAmp,
    orbitPhase,
    orbitSpeed,
    seedCountBuilt: MAX_SEEDS,
  };
}

/**
 * Pure closed-form scrub-safe seed choreography.
 * Returns the exact number of active seeds and populates `outBuf` (2 floats per seed).
 */
function evaluateSeedsAt(
  plan: SeedPlan,
  seedCount: number,
  progress: number,
  timeSec: number,
  outBuf: Float32Array,
): number {
  const clampedCount = Math.max(INITIAL_SEEDS, Math.min(plan.seedCountBuilt, seedCount));
  const p = Math.max(0, Math.min(1, progress));

  // Initial swirling panes ease smoothly into target slots between 0 -> 0.64
  const baseMove = easeOutCubic(Math.min(1, p / 0.64));
  const baseSwirlDecay = (1 - smoothstep(0.18, 0.86, p));
  const splitSpan = clampedCount - INITIAL_SEEDS;

  let active = INITIAL_SEEDS;
  for (let i = 0; i < INITIAL_SEEDS; i++) {
    const theta = plan.orbitPhase[i] + timeSec * 0.82 * (i % 2 === 0 ? 1 : -1) + (1 - baseMove) * 1.9;
    const sw = plan.orbitAmp[i] * baseSwirlDecay;
    const ux = plan.startX[i] + (plan.targetX[i] - plan.startX[i]) * baseMove + Math.cos(theta) * sw;
    const uy = plan.startY[i] + (plan.targetY[i] - plan.startY[i]) * baseMove + Math.sin(theta) * sw;
    outBuf[i * 2] = Math.max(0.001, Math.min(0.999, ux));
    outBuf[i * 2 + 1] = Math.max(0.001, Math.min(0.999, uy));
  }

  // Remaining seeds progressively cleave from their already-active parent (zero popping!)
  for (let i = INITIAL_SEEDS; i < clampedCount; i++) {
    const frac = (i - INITIAL_SEEDS) / Math.max(1, splitSpan);
    // Ease-in-out birth schedule: gentle start, rich mid-section mitosis, crisp settle before 92%
    const birthT = 0.04 + Math.pow(frac, 0.72) * 0.72;
    if (p < birthT) break;

    const travelDur = 0.14 + (1 - frac) * 0.09;
    const u = Math.min(1, (p - birthT) / travelDur);
    const e = easeOutCubic(u);

    const pIdx = plan.parentIdx[i];
    const parentX = outBuf[pIdx * 2];
    const parentY = outBuf[pIdx * 2 + 1];

    const swirlEnv = Math.sin(u * Math.PI) * (1 - smoothstep(0.60, 0.96, p));
    const swAng = plan.orbitPhase[i] + p * plan.orbitSpeed[i] * 6.0;
    const sw = plan.orbitAmp[i] * swirlEnv;

    const nx = plan.nudgeX[i] * (1 - e);
    const ny = plan.nudgeY[i] * (1 - e);
    const x = parentX + nx + (plan.targetX[i] - (parentX + nx)) * e + Math.cos(swAng) * sw;
    const y = parentY + ny + (plan.targetY[i] - (parentY + ny)) * e + Math.sin(swAng) * sw;

    outBuf[active * 2] = Math.max(0.001, Math.min(0.999, x));
    outBuf[active * 2 + 1] = Math.max(0.001, Math.min(0.999, y));
    active++;
  }

  return active;
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) ?? 'unknown shader error';
    console.warn('[VoronoiGlass] Shader compile failed:', info);
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function linkProgram(gl: WebGL2RenderingContext, vertSrc: string, fragSrc: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog) ?? 'unknown link error';
    console.warn('[VoronoiGlass] Program link failed:', info);
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function createRgba8Target(
  gl: WebGL2RenderingContext,
  w: number,
  h: number,
): { fbo: WebGLFramebuffer; tex: WebGLTexture } | null {
  const tex = gl.createTexture();
  const fbo = gl.createFramebuffer();
  if (!tex || !fbo) {
    if (tex) gl.deleteTexture(tex);
    if (fbo) gl.deleteFramebuffer(fbo);
    return null;
  }
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);

  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(tex);
    return null;
  }
  return { fbo, tex };
}

// ── Crystalline Glass ASMR Web Audio (Live & Offline 48 kHz) ──

const CRYSTAL_SCALE_HZ = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98];

function scheduleGlassChime(
  ctx: BaseAudioContext,
  when: number,
  freqHz: number,
  gain: number,
  durSec: number,
  disconnectOnEnd: boolean,
): void {
  if (gain <= 0.0002 || durSec <= 0.04) return;
  const fundamental = ctx.createOscillator();
  const overtone = ctx.createOscillator();
  const overGain = ctx.createGain();
  const env = ctx.createGain();

  fundamental.type = 'sine';
  fundamental.frequency.setValueAtTime(freqHz, when);

  // Delicate inharmonic glass partial (subtle crystalline shimmer)
  overtone.type = 'sine';
  overtone.frequency.setValueAtTime(freqHz * 2.756, when);
  overGain.gain.setValueAtTime(0.22, when);
  overGain.gain.exponentialRampToValueAtTime(0.01, when + durSec * 0.45);

  env.gain.setValueAtTime(0.0001, when);
  env.gain.linearRampToValueAtTime(gain, when + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, when + durSec);

  fundamental.connect(env);
  overtone.connect(overGain);
  overGain.connect(env);
  env.connect(ctx.destination);

  if (disconnectOnEnd) {
    fundamental.onended = () => {
      try {
        fundamental.disconnect();
        overtone.disconnect();
        overGain.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };
  }

  fundamental.start(when);
  overtone.start(when);
  fundamental.stop(when + durSec + 0.03);
  overtone.stop(when + durSec + 0.03);
}

function scheduleCrystalRevealChord(
  ctx: BaseAudioContext,
  when: number,
  vol: number,
  maxEnd: number,
  disconnectOnEnd: boolean,
): void {
  const notes = [293.66, 369.99, 440.0, 587.33, 739.99];
  notes.forEach((f, idx) => {
    const start = when + idx * 0.068;
    if (start >= maxEnd - 0.08) return;
    const dur = Math.min(1.45, Math.max(0.25, maxEnd - start));
    scheduleGlassChime(ctx, start, f, vol * 0.044, dur, disconnectOnEnd);
  });
}

function getChimeCadence(progress: number, stepIdx: number): { gapSec: number; freqHz: number; gainScale: number; durSec: number } {
  // Subtle acceleration during mid mitosis, calming as shards settle into place
  const midBell = Math.sin(Math.max(0, Math.min(1, progress)) * Math.PI);
  const gapSec = Math.max(0.11, 0.34 - midBell * 0.21) * (0.85 + ((stepIdx * 13) % 7) * 0.045);
  const noteIdx = (stepIdx * 3 + Math.floor(progress * 5)) % CRYSTAL_SCALE_HZ.length;
  const octaveShift = progress > 0.72 && stepIdx % 4 === 0 ? 0.5 : 1.0;
  const freqHz = CRYSTAL_SCALE_HZ[noteIdx] * octaveShift;
  const gainScale = 0.65 + 0.35 * midBell;
  const durSec = 0.26 + (1 - midBell) * 0.34;
  return { gapSec, freqHz, gainScale, durSec };
}

async function renderOfflineVoronoiAudio(opts: {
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
  const activeDur = Math.max(0.4, total - Math.max(0.3, opts.holdSec));

  let t = 0.05;
  let stepIdx = 0;
  while (t < activeDur - 0.14) {
    const prog = Math.max(0, Math.min(1, t / activeDur));
    const { gapSec, freqHz, gainScale, durSec } = getChimeCadence(prog, stepIdx);
    const dur = Math.min(durSec, Math.max(0.08, total - t));
    scheduleGlassChime(ctx, t, freqHz, Math.min(0.052, vol * 0.036 * gainScale), dur, false);
    t += gapSec;
    stepIdx++;
  }

  scheduleCrystalRevealChord(ctx, Math.max(0.1, activeDur), vol, total, false);
  return ctx.startRendering();
}

interface GlState {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  seedProg: WebGLProgram;
  jfaProg: WebGLProgram;
  displayProg: WebGLProgram;
  seedVao: WebGLVertexArrayObject;
  seedVbo: WebGLBuffer;
  quadVao: WebGLVertexArrayObject;
  quadVbo: WebGLBuffer;
  photoTex: WebGLTexture | null;
  jfaA: { fbo: WebGLFramebuffer; tex: WebGLTexture } | null;
  jfaB: { fbo: WebGLFramebuffer; tex: WebGLTexture } | null;
  jfaW: number;
  jfaH: number;
  contextLost: boolean;
  onLost: (e: Event) => void;
  jfaLoc: {
    uJfa: WebGLUniformLocation | null;
    uSize: WebGLUniformLocation | null;
    uStep: WebGLUniformLocation | null;
    uMetricAspect: WebGLUniformLocation | null;
  };
  dispLoc: {
    uJfa: WebGLUniformLocation | null;
    uPhoto: WebGLUniformLocation | null;
    uJfaSize: WebGLUniformLocation | null;
    uImgPixelSize: WebGLUniformLocation | null;
    uPhotoAspect: WebGLUniformLocation | null;
    uCanvasAspect: WebGLUniformLocation | null;
    uFitMode: WebGLUniformLocation | null;
    uStyle: WebGLUniformLocation | null;
    uBorderWidth: WebGLUniformLocation | null;
    uGlassRelief: WebGLUniformLocation | null;
    uBacklight: WebGLUniformLocation | null;
    uPxScale: WebGLUniformLocation | null;
    uProgress: WebGLUniformLocation | null;
    uTime: WebGLUniformLocation | null;
    uPhotoReveal: WebGLUniformLocation | null;
    uBgColor: WebGLUniformLocation | null;
  };
}

function createVoronoiGlassRenderer(): LabRendererHandle {
  let glState: GlState | null = null;
  let webglFailed = false;

  let sourceCanvas: HTMLCanvasElement | null = null;
  let photoAspect = 1;
  let seedPlan: SeedPlan | null = null;
  const seedScratch = new Float32Array(MAX_SEEDS * 2);

  // Canvas2D fallback cache (used only if WebGL2 fails or loses context)
  let fallbackSampleCanvas: HTMLCanvasElement | null = null;
  let fallbackSampleData: Uint8ClampedArray | null = null;
  let fallbackW = 0;
  let fallbackH = 0;
  let fallbackDrawCanvas: HTMLCanvasElement | null = null;

  // Live audio cursor state
  let nextChimeTime = -1;
  let chimeStepIdx = 0;
  let lastObservedAudioTime = -1;

  const disposeGl = () => {
    if (!glState) return;
    const s = glState;
    s.canvas.removeEventListener('webglcontextlost', s.onLost);
    if (!s.contextLost) {
      const { gl } = s;
      if (s.jfaA) {
        gl.deleteFramebuffer(s.jfaA.fbo);
        gl.deleteTexture(s.jfaA.tex);
      }
      if (s.jfaB) {
        gl.deleteFramebuffer(s.jfaB.fbo);
        gl.deleteTexture(s.jfaB.tex);
      }
      if (s.photoTex) gl.deleteTexture(s.photoTex);
      gl.deleteBuffer(s.seedVbo);
      gl.deleteBuffer(s.quadVbo);
      gl.deleteVertexArray(s.seedVao);
      gl.deleteVertexArray(s.quadVao);
      gl.deleteProgram(s.seedProg);
      gl.deleteProgram(s.jfaProg);
      gl.deleteProgram(s.displayProg);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    s.canvas.width = 0;
    s.canvas.height = 0;
    glState = null;
  };

  const ensureGl = (): GlState | null => {
    if (webglFailed) return null;
    if (glState && !glState.contextLost) return glState;
    if (glState?.contextLost) disposeGl();

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      webglFailed = true;
      canvas.width = 0;
      canvas.height = 0;
      return null;
    }

    const seedProg = linkProgram(gl, SEED_VERT, SEED_FRAG);
    const jfaProg = linkProgram(gl, FULLSCREEN_VERT, JFA_FRAG);
    const displayProg = linkProgram(gl, FULLSCREEN_VERT, DISPLAY_FRAG);
    const seedVao = gl.createVertexArray();
    const seedVbo = gl.createBuffer();
    const quadVao = gl.createVertexArray();
    const quadVbo = gl.createBuffer();

    if (!seedProg || !jfaProg || !displayProg || !seedVao || !seedVbo || !quadVao || !quadVbo) {
      if (seedProg) gl.deleteProgram(seedProg);
      if (jfaProg) gl.deleteProgram(jfaProg);
      if (displayProg) gl.deleteProgram(displayProg);
      if (seedVao) gl.deleteVertexArray(seedVao);
      if (seedVbo) gl.deleteBuffer(seedVbo);
      if (quadVao) gl.deleteVertexArray(quadVao);
      if (quadVbo) gl.deleteBuffer(quadVbo);
      webglFailed = true;
      canvas.width = 0;
      canvas.height = 0;
      return null;
    }

    gl.bindVertexArray(seedVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, seedVbo);
    gl.bufferData(gl.ARRAY_BUFFER, seedScratch.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    gl.bindVertexArray(quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, FULLSCREEN_TRI, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    const state: GlState = {
      canvas,
      gl,
      seedProg,
      jfaProg,
      displayProg,
      seedVao,
      seedVbo,
      quadVao,
      quadVbo,
      photoTex: null,
      jfaA: null,
      jfaB: null,
      jfaW: 0,
      jfaH: 0,
      contextLost: false,
      onLost: (e: Event) => {
        e.preventDefault();
        state.contextLost = true;
      },
      jfaLoc: {
        uJfa: gl.getUniformLocation(jfaProg, 'uJfa'),
        uSize: gl.getUniformLocation(jfaProg, 'uSize'),
        uStep: gl.getUniformLocation(jfaProg, 'uStep'),
        uMetricAspect: gl.getUniformLocation(jfaProg, 'uMetricAspect'),
      },
      dispLoc: {
        uJfa: gl.getUniformLocation(displayProg, 'uJfa'),
        uPhoto: gl.getUniformLocation(displayProg, 'uPhoto'),
        uJfaSize: gl.getUniformLocation(displayProg, 'uJfaSize'),
        uImgPixelSize: gl.getUniformLocation(displayProg, 'uImgPixelSize'),
        uPhotoAspect: gl.getUniformLocation(displayProg, 'uPhotoAspect'),
        uCanvasAspect: gl.getUniformLocation(displayProg, 'uCanvasAspect'),
        uFitMode: gl.getUniformLocation(displayProg, 'uFitMode'),
        uStyle: gl.getUniformLocation(displayProg, 'uStyle'),
        uBorderWidth: gl.getUniformLocation(displayProg, 'uBorderWidth'),
        uGlassRelief: gl.getUniformLocation(displayProg, 'uGlassRelief'),
        uBacklight: gl.getUniformLocation(displayProg, 'uBacklight'),
        uPxScale: gl.getUniformLocation(displayProg, 'uPxScale'),
        uProgress: gl.getUniformLocation(displayProg, 'uProgress'),
        uTime: gl.getUniformLocation(displayProg, 'uTime'),
        uPhotoReveal: gl.getUniformLocation(displayProg, 'uPhotoReveal'),
        uBgColor: gl.getUniformLocation(displayProg, 'uBgColor'),
      },
    };
    canvas.addEventListener('webglcontextlost', state.onLost);
    glState = state;
    return state;
  };

  const ensureJfaTargets = (s: GlState, aspect: number): boolean => {
    const { w, h } = computeJfaSize(aspect);
    if (s.jfaA && s.jfaB && s.jfaW === w && s.jfaH === h) return true;
    const { gl } = s;
    if (s.jfaA) {
      gl.deleteFramebuffer(s.jfaA.fbo);
      gl.deleteTexture(s.jfaA.tex);
      s.jfaA = null;
    }
    if (s.jfaB) {
      gl.deleteFramebuffer(s.jfaB.fbo);
      gl.deleteTexture(s.jfaB.tex);
      s.jfaB = null;
    }
    const a = createRgba8Target(gl, w, h);
    const b = createRgba8Target(gl, w, h);
    if (!a || !b) {
      if (a) {
        gl.deleteFramebuffer(a.fbo);
        gl.deleteTexture(a.tex);
      }
      if (b) {
        gl.deleteFramebuffer(b.fbo);
        gl.deleteTexture(b.tex);
      }
      webglFailed = true;
      disposeGl();
      return false;
    }
    s.jfaA = a;
    s.jfaB = b;
    s.jfaW = w;
    s.jfaH = h;
    return true;
  };

  const uploadPhotoTexture = (s: GlState, src: HTMLCanvasElement) => {
    const { gl } = s;
    if (s.photoTex) gl.deleteTexture(s.photoTex);
    const tex = gl.createTexture();
    if (!tex) {
      s.photoTex = null;
      return;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.bindTexture(gl.TEXTURE_2D, null);
    s.photoTex = tex;
  };

  const prepareFallbackBuffer = (src: HTMLCanvasElement) => {
    const maxS = 144;
    const asp = src.width / Math.max(1, src.height);
    fallbackW = asp >= 1 ? maxS : Math.max(48, Math.round(maxS * asp));
    fallbackH = asp >= 1 ? Math.max(48, Math.round(maxS / asp)) : maxS;
    if (!fallbackSampleCanvas) fallbackSampleCanvas = document.createElement('canvas');
    fallbackSampleCanvas.width = fallbackW;
    fallbackSampleCanvas.height = fallbackH;
    const ctx = fallbackSampleCanvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(src, 0, 0, fallbackW, fallbackH);
      fallbackSampleData = ctx.getImageData(0, 0, fallbackW, fallbackH).data;
    }
  };

  const renderCanvas2dFallback = (
    targetCtx: CanvasRenderingContext2D,
    w: number,
    h: number,
    activeCount: number,
    glassStyle: GlassStyle,
    bgHex: string,
    fitMode: string,
    photoReveal: number,
  ) => {
    targetCtx.fillStyle = bgHex;
    targetCtx.fillRect(0, 0, w, h);
    if (!fallbackSampleData || !sourceCanvas || fallbackW <= 0 || fallbackH <= 0) {
      targetCtx.fillStyle = 'rgba(255,255,255,0.75)';
      targetCtx.font = `600 ${Math.max(14, Math.round(Math.min(w, h) * 0.032))}px system-ui, sans-serif`;
      targetCtx.textAlign = 'center';
      targetCtx.textBaseline = 'middle';
      targetCtx.fillText('WebGL2 unavailable', w * 0.5, h * 0.5);
      return;
    }

    const subset = Math.min(96, activeCount);
    if (!fallbackDrawCanvas) fallbackDrawCanvas = document.createElement('canvas');
    fallbackDrawCanvas.width = fallbackW;
    fallbackDrawCanvas.height = fallbackH;
    const dCtx = fallbackDrawCanvas.getContext('2d');
    if (!dCtx) return;

    const img = dCtx.createImageData(fallbackW, fallbackH);
    const out = img.data;
    const ids = new Int16Array(fallbackW * fallbackH);
    const borderCol: [number, number, number] =
      glassStyle === 'roman_stone'
        ? [226, 218, 200]
        : glassStyle === 'crystal_shards'
          ? [216, 230, 245]
          : glassStyle === 'neon_cells'
            ? [168, 120, 255]
            : [16, 18, 24];

    for (let y = 0; y < fallbackH; y++) {
      const py = 1 - (y + 0.5) / fallbackH;
      for (let x = 0; x < fallbackW; x++) {
        const px = (x + 0.5) / fallbackW;
        let best = 0;
        let bestD2 = 1e9;
        for (let i = 0; i < subset; i++) {
          const dx = (seedScratch[i * 2] - px) * photoAspect;
          const dy = seedScratch[i * 2 + 1] - py;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD2) {
            bestD2 = d2;
            best = i;
          }
        }
        ids[y * fallbackW + x] = best;
      }
    }

    for (let y = 0; y < fallbackH; y++) {
      for (let x = 0; x < fallbackW; x++) {
        const idx = y * fallbackW + x;
        const id = ids[idx];
        const isEdge =
          (x > 0 && ids[idx - 1] !== id) ||
          (y > 0 && ids[idx - fallbackW] !== id);
        const o = idx * 4;
        if (isEdge) {
          out[o] = borderCol[0];
          out[o + 1] = borderCol[1];
          out[o + 2] = borderCol[2];
        } else {
          const sx = Math.max(0, Math.min(fallbackW - 1, Math.floor(seedScratch[id * 2] * fallbackW)));
          const sy = Math.max(0, Math.min(fallbackH - 1, Math.floor((1 - seedScratch[id * 2 + 1]) * fallbackH)));
          const so = (sy * fallbackW + sx) * 4;
          const dim = glassStyle === 'neon_cells' ? 0.35 : 1.0;
          out[o] = Math.round(fallbackSampleData[so] * dim);
          out[o + 1] = Math.round(fallbackSampleData[so + 1] * dim);
          out[o + 2] = Math.round(fallbackSampleData[so + 2] * dim);
        }
        out[o + 3] = 255;
      }
    }
    dCtx.putImageData(img, 0, 0);

    let dx = 0;
    let dy = 0;
    let dw = w;
    let dh = h;
    if (fitMode === 'contain') {
      const s = Math.min(w / photoAspect, h);
      dw = s * photoAspect;
      dh = s;
      dx = (w - dw) * 0.5;
      dy = (h - dh) * 0.5;
    } else if (fitMode === 'cover') {
      const s = Math.max(w / photoAspect, h);
      dw = s * photoAspect;
      dh = s;
      dx = (w - dw) * 0.5;
      dy = (h - dh) * 0.5;
    }
    targetCtx.imageSmoothingEnabled = true;
    targetCtx.drawImage(fallbackDrawCanvas, dx, dy, dw, dh);
    if (photoReveal > 0.01) {
      targetCtx.save();
      targetCtx.globalAlpha = Math.max(0, Math.min(1, photoReveal));
      targetCtx.drawImage(sourceCanvas, dx, dy, dw, dh);
      targetCtx.restore();
    }
  };

  return {
    getBaseDurationSec: (params, holdSec) =>
      Math.max(10, Math.min(60, Number(params.activeDuration ?? 22))) + holdSec,

    getSummaryMeta: (params) => {
      const style = (params.glassStyle as GlassStyle) || 'stained_glass';
      const label =
        style === 'crystal_shards'
          ? 'Cristal facetado'
          : style === 'roman_stone'
            ? 'Mosaico romano'
            : style === 'neon_cells'
              ? 'Celdas neón'
              : 'Vitral catedral';
      const seeds = sanitizeSeedCount(params.seedCount);
      return `${label} · ${seeds.toLocaleString('es-MX')} celdas`;
    },

    getPhaseLabel: (prog, isReveal, params) => {
      const seeds = sanitizeSeedCount(params.seedCount);
      const activeEst = Math.min(
        seeds,
        Math.round(INITIAL_SEEDS + Math.pow(Math.max(0, Math.min(1, (prog - 0.04) / 0.72)), 1 / 0.72) * (seeds - INITIAL_SEEDS)),
      );
      if (isReveal) return `Vitral completo · ${seeds.toLocaleString('es-MX')}`;
      if (prog < 0.16) return `Fundiendo cristal · ${activeEst}`;
      if (prog < 0.78) return `Dividiendo celdas · ${activeEst}/${seeds}`;
      return `Pulido final · ${Math.round(prog * 100)}%`;
    },

    prepare: (ctx, _params) => {
      sourceCanvas = ctx.processed.preparedCanvas;
      photoAspect = sourceCanvas.width / Math.max(1, sourceCanvas.height);
      seedPlan = buildWeightedSeedPlan(
        sourceCanvas,
        ctx.processed.fgMask,
        ctx.processed.width,
        ctx.processed.height,
      );
      prepareFallbackBuffer(sourceCanvas);

      const s = ensureGl();
      if (s) {
        uploadPhotoTexture(s, sourceCanvas);
        ensureJfaTargets(s, photoAspect);
      }

      nextChimeTime = -1;
      chimeStepIdx = 0;
      lastObservedAudioTime = -1;
    },

    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, params, isPreview }) => {
      const outCtx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      if (!outCtx || !sourceCanvas || !seedPlan) {
        return { eyebrowText: 'VORONOIGLASS', headlineText: 'READY' };
      }

      const glassStyle = (params.glassStyle as GlassStyle) || 'stained_glass';
      const styleIdx = GLASS_STYLE_INDEX[glassStyle] ?? 0;
      const seedCount = sanitizeSeedCount(params.seedCount);
      const borderWidth = Math.max(0.5, Math.min(4.0, Number(params.borderWidth ?? 1.6)));
      const glassRelief = Math.max(0.0, Math.min(1.5, Number(params.glassRelief ?? 0.85)));
      const backlight = Math.max(0.0, Math.min(1.5, Number(params.backlight ?? 0.75)));
      const revealFinalPhoto = Boolean(params.revealFinalPhoto ?? false);

      const activeDur = Math.max(0.2, durationSec - holdSec);
      const rawP = isPreview ? 1.0 : Math.max(0, Math.min(1, timeSec / activeDur));
      const photoReveal = !isPreview && revealFinalPhoto ? smoothstep(0.86, 1.0, rawP) : 0;

      const activeSeeds = evaluateSeedsAt(seedPlan, seedCount, rawP, isPreview ? 1.4 : timeSec, seedScratch);

      const bgHex =
        config.sceneBgColor && config.sceneBgColor !== 'auto'
          ? config.sceneBgColor
          : '#0b0c12';
      const bgRgb = parseHexColorRgb01(bgHex, [11 / 255, 12 / 255, 18 / 255]);
      const fitModeIdx = config.fitMode === 'cover' ? 1 : config.fitMode === 'stretch' ? 2 : 0;
      const canvasAspect = w / Math.max(1, h);

      let imgW = w;
      let imgH = h;
      if (fitModeIdx === 0) {
        if (canvasAspect > photoAspect) {
          imgH = h;
          imgW = h * photoAspect;
        } else {
          imgW = w;
          imgH = w / photoAspect;
        }
      } else if (fitModeIdx === 1) {
        if (canvasAspect > photoAspect) {
          imgW = w;
          imgH = w / photoAspect;
        } else {
          imgH = h;
          imgW = h * photoAspect;
        }
      }

      const s = ensureGl();
      if (s && s.photoTex && ensureJfaTargets(s, photoAspect) && s.jfaA && s.jfaB) {
        const { gl } = s;
        if (s.canvas.width !== w || s.canvas.height !== h) {
          s.canvas.width = w;
          s.canvas.height = h;
        }

        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.SCISSOR_TEST);
        gl.disable(gl.CULL_FACE);

        // Ensure no FBO feedback binding remains on TEXTURE0 before splatting into jfaA
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, null);

        // 1. Seed splat pass into jfaA (packed 16-bit RG/BA inside RGBA8)
        gl.bindFramebuffer(gl.FRAMEBUFFER, s.jfaA.fbo);
        gl.viewport(0, 0, s.jfaW, s.jfaH);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.useProgram(s.seedProg);
        gl.bindVertexArray(s.seedVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, s.seedVbo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, seedScratch.subarray(0, activeSeeds * 2));
        gl.drawArrays(gl.POINTS, 0, activeSeeds);

        // 2. Jump Flood Algorithm ping-pong passes + 1 extra refinement pass (JFA+1)
        gl.useProgram(s.jfaProg);
        gl.bindVertexArray(s.quadVao);
        gl.uniform2i(s.jfaLoc.uSize, s.jfaW, s.jfaH);
        gl.uniform1f(s.jfaLoc.uMetricAspect, fitModeIdx === 2 ? canvasAspect : photoAspect);
        gl.uniform1i(s.jfaLoc.uJfa, 0);

        let readTarget = s.jfaA;
        let writeTarget = s.jfaB;
        const maxDim = Math.max(s.jfaW, s.jfaH);
        let step = 1;
        while (step * 2 < maxDim) step *= 2;

        const runPass = (curStep: number) => {
          gl.bindFramebuffer(gl.FRAMEBUFFER, writeTarget.fbo);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, readTarget.tex);
          gl.uniform1i(s.jfaLoc.uStep, curStep);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          const tmp = readTarget;
          readTarget = writeTarget;
          writeTarget = tmp;
        };

        while (step >= 1) {
          runPass(step);
          step = step >> 1;
        }
        // Extra step=1 refinement pass (JFA+1) eliminates virtually all residual Voronoi error
        runPass(1);

        // 3. Full-resolution analytical Voronoi bisector + glass material display pass
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, w, h);
        gl.useProgram(s.displayProg);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, readTarget.tex);
        gl.uniform1i(s.dispLoc.uJfa, 0);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, s.photoTex);
        gl.uniform1i(s.dispLoc.uPhoto, 1);

        const pxScale = Math.max(0.45, Math.min(w, h) / 1080);
        gl.uniform2i(s.dispLoc.uJfaSize, s.jfaW, s.jfaH);
        gl.uniform2f(s.dispLoc.uImgPixelSize, imgW, imgH);
        gl.uniform1f(s.dispLoc.uPhotoAspect, photoAspect);
        gl.uniform1f(s.dispLoc.uCanvasAspect, canvasAspect);
        gl.uniform1i(s.dispLoc.uFitMode, fitModeIdx);
        gl.uniform1i(s.dispLoc.uStyle, styleIdx);
        gl.uniform1f(s.dispLoc.uBorderWidth, borderWidth);
        gl.uniform1f(s.dispLoc.uGlassRelief, glassRelief);
        gl.uniform1f(s.dispLoc.uBacklight, backlight);
        gl.uniform1f(s.dispLoc.uPxScale, pxScale);
        gl.uniform1f(s.dispLoc.uProgress, rawP);
        gl.uniform1f(s.dispLoc.uTime, isPreview ? 1.4 : timeSec);
        gl.uniform1f(s.dispLoc.uPhotoReveal, photoReveal);
        gl.uniform3f(s.dispLoc.uBgColor, bgRgb[0], bgRgb[1], bgRgb[2]);

        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindVertexArray(null);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, null);

        outCtx.imageSmoothingEnabled = true;
        outCtx.imageSmoothingQuality = 'high';
        outCtx.drawImage(s.canvas, 0, 0, w, h);
      } else {
        renderCanvas2dFallback(outCtx, w, h, activeSeeds, glassStyle, bgHex, config.fitMode, photoReveal);
      }

      const isReveal = rawP >= 0.999;
      return {
        eyebrowText: `VORONOI · ${activeSeeds} CELLS`,
        headlineText: isReveal
          ? revealFinalPhoto
            ? 'PHOTO REVEALED'
            : 'STAINED GLASS COMPLETE'
          : rawP < 0.22
            ? 'MOLTEN SHARDS'
            : 'SPLITTING GLASS',
        highlightHeadline: isReveal,
        milestonePop: isReveal ? Math.max(0, 1 - (timeSec - activeDur) * 2.8) : 0,
      };
    },

    onLiveAudioTick: ({ prevTime, curTime, durationSec, holdSec, soundVol }) => {
      if (soundVol <= 1) return;
      const activeDur = Math.max(0.2, durationSec - holdSec);
      if (curTime < prevTime || (lastObservedAudioTime >= 0 && curTime < lastObservedAudioTime - 0.05)) {
        nextChimeTime = -1;
        chimeStepIdx = 0;
      }
      lastObservedAudioTime = curTime;
      if (curTime >= activeDur - 0.14) return;

      const ctx = getLiveAudioContext();
      if (!ctx) return;

      if (nextChimeTime < 0 || curTime >= nextChimeTime) {
        const prog = Math.max(0, Math.min(1, curTime / activeDur));
        const { gapSec, freqHz, gainScale, durSec } = getChimeCadence(prog, chimeStepIdx);
        const vol = Math.max(0, Math.min(1, soundVol / 100));
        scheduleGlassChime(ctx, ctx.currentTime, freqHz, Math.min(0.052, vol * 0.036 * gainScale), durSec, true);
        nextChimeTime = curTime + gapSec;
        chimeStepIdx++;
      }
    },

    playRevealChime: (soundVol) => {
      const ctx = getLiveAudioContext();
      if (!ctx) return;
      const vol = Math.max(0, Math.min(1, soundVol / 100));
      if (vol <= 0.005) return;
      scheduleCrystalRevealChord(ctx, ctx.currentTime, vol, ctx.currentTime + 1.8, true);
    },

    renderOfflineAudio: ({ durationSec, holdSec, soundVol }) =>
      renderOfflineVoronoiAudio({ durationSec, holdSec, soundVol }),

    dispose: () => {
      disposeGl();
      if (fallbackSampleCanvas) {
        fallbackSampleCanvas.width = 0;
        fallbackSampleCanvas.height = 0;
        fallbackSampleCanvas = null;
      }
      if (fallbackDrawCanvas) {
        fallbackDrawCanvas.width = 0;
        fallbackDrawCanvas.height = 0;
        fallbackDrawCanvas = null;
      }
      fallbackSampleData = null;
      sourceCanvas = null;
      seedPlan = null;
      webglFailed = false;
      nextChimeTime = -1;
      chimeStepIdx = 0;
      lastObservedAudioTime = -1;
    },
  };
}

export const VORONOI_GLASS_LAB: LabDefinition = {
  id: 'voronoiglass',
  // Pending 'voronoiglass' addition to LabDefinition['studyId'] union in shared/lab/types.ts
  studyId: 'voronoiglass',
  displayName: 'VoronoiGlass',
  shortName: 'Voronoi',
  badge: 'Vitral Voronoi GPU',
  accent: '#8b5cf6',
  emptyTitle: 'Espacio de trabajo VoronoiGlass',
  emptyDescription:
    'Vitral Voronoi acelerado por GPU con Jump Flood Algorithm (JFA): empieza con grandes paneles orbitando y se divide por contornos en hasta 2,048 piezas de vidrio retroiluminado.',
  generateLabel: 'Generar vitral',
  compareRightTitle: 'FINAL VORONOI',
  exportPrefix: 'voronoiglass',
  subjectNoun: 'vitral Voronoi',
  defaultTopText: 'CAN YOU GUESS\nTHE STAINED GLASS?',
  defaultWatermark: '@voronoiglass.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#0b0c12',
  defaultFitMode: 'contain',
  defaultAspect: '9:16',
  defaultSlabAspect: 'auto',
  defaultHoldSec: 3.8,
  defaultSoundVol: 68,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 1280,
  rebuildKeys: [],
  defaultParams: {
    glassStyle: 'stained_glass',
    seedCount: '1024',
    borderWidth: 1.6,
    glassRelief: 0.85,
    backlight: 0.75,
    activeDuration: 22,
    revealFinalPhoto: false,
  },
  controls: [
    {
      kind: 'select',
      key: 'glassStyle',
      label: 'Acabado de vidrio',
      options: [
        { value: 'stained_glass', label: 'Vitral catedral (plomo oscuro)' },
        { value: 'crystal_shards', label: 'Cristal facetado (borde plata)' },
        { value: 'roman_stone', label: 'Mosaico romano (mármol / junta)' },
        { value: 'neon_cells', label: 'Celdas neón (vidrio ahumado)' },
      ],
    },
    {
      kind: 'select',
      key: 'seedCount',
      label: 'Número de celdas Voronoi',
      options: [
        { value: '256', label: '256 (paneles grandes)' },
        { value: '512', label: '512 (vitral clásico)' },
        { value: '1024', label: '1,024 (equilibrado · ideal)' },
        { value: '1600', label: '1,600 (alta precisión)' },
        { value: '2048', label: '2,048 (detalle catedral)' },
      ],
    },
    {
      kind: 'slider',
      key: 'borderWidth',
      label: 'Grosor de plomo / borde',
      min: 0.5,
      max: 4.0,
      step: 0.1,
      unit: 'px',
    },
    {
      kind: 'slider',
      key: 'glassRelief',
      label: 'Relieve y bisel 3D',
      min: 0.0,
      max: 1.5,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'backlight',
      label: 'Contraluz / brillo',
      min: 0.0,
      max: 1.5,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'activeDuration',
      label: 'Duración animación',
      min: 10,
      max: 60,
      step: 1,
      unit: 's',
    },
    {
      kind: 'toggle',
      key: 'revealFinalPhoto',
      label: 'Revelar foto HD al final',
    },
  ],
  createRenderer: createVoronoiGlassRenderer,
};
