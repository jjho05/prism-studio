import { getLiveAudioContext, playRevealChord } from '../../shared/lab/audioUtils';
import { DITHER_METHOD_OPTIONS, type DitherMethod } from '../../shared/lab/dither';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';
import { buildAsciiHtmlDocument, buildAsciiPlainText, buildAsciiSvg } from './asciiExport';
import { ASCII_BUILT_IN_RECIPES, ASCII_CHARSET_PRESETS, ASCII_RETRO_PALETTES } from './asciiPresets';
import { ASCII_EFFECT_MAP, ASCII_EFFECT_OPTIONS, ASCII_EFFECTS } from './effectsCatalog';
import {
  AsciiEffectProcessor,
  type AsciiColorMode,
  type AsciiRenderParams,
  type AsciiRevealMode,
} from './effectsRenderer';

let thumbProc: AsciiEffectProcessor | null = null;
let thumbSourceRef: HTMLCanvasElement | null = null;
let thumbSourceKey = '';
let fallbackSampleCanvas: HTMLCanvasElement | null = null;
let activeRendererCount = 0;

function disposeAsciiThumbResources(): void {
  if (thumbProc) {
    thumbProc.dispose();
    thumbProc = null;
  }
  thumbSourceRef = null;
  thumbSourceKey = '';
  if (fallbackSampleCanvas) {
    fallbackSampleCanvas.width = 0;
    fallbackSampleCanvas.height = 0;
    fallbackSampleCanvas = null;
  }
}

function finiteOr(val: unknown, fallback: number, min: number, max: number): number {
  if (val === null || val === undefined || (typeof val === 'string' && val.trim() === '')) {
    return fallback;
  }
  const n = Number(val);
  const safe = Number.isFinite(n) ? n : fallback;
  return safe < min ? min : safe > max ? max : safe;
}

function getFallbackThumbSource(): HTMLCanvasElement {
  if (fallbackSampleCanvas) return fallbackSampleCanvas;
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 104;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 160, 104);
  g.addColorStop(0, '#0f172a');
  g.addColorStop(0.5, '#1d4ed8');
  g.addColorStop(1, '#f97316');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 160, 104);
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.arc(80, 44, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(80, 96, 46, 32, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(124, 24, 11, 0, Math.PI * 2);
  ctx.fill();
  fallbackSampleCanvas = c;
  return c;
}

function renderAsciiStyleThumb(opts: {
  effectId: string;
  sourceCanvas: HTMLCanvasElement | null;
  params: Record<string, unknown>;
  targetCanvas: HTMLCanvasElement;
}): void {
  if (!thumbProc) thumbProc = new AsciiEffectProcessor();
  const src = opts.sourceCanvas ?? getFallbackThumbSource();
  const sKey = `${src.width}x${src.height}`;
  const tp: AsciiRenderParams = {
    effect: opts.effectId,
    colorMode: ((opts.params.colorMode as AsciiColorMode) || 'matrix_green'),
    revealMode: 'rain_lock',
    cols: 34,
    strength: 1.05,
    contrast: 1.32,
    saturation: 1.2,
    brightness: 0.08,
    invert: false,
    ditherMethod: 'ordered',
    fxScanlines: 0,
    fxRgbSplit: 0,
    fxBloom: 0.08,
    fxGrain: 0,
    fxGlitch: 0,
    fxVignette: 0.2,
    fxCurvature: false,
    directFrame: true,
    charSet: 'auto',
    customChars: '',
    retroPalette: 'auto',
  };
  if (thumbSourceRef !== src || thumbSourceKey !== sKey) {
    thumbSourceRef = src;
    thumbSourceKey = sKey;
    thumbProc.loadSource(src, tp);
  }
  thumbProc.renderFrame({
    canvas: opts.targetCanvas,
    timeSec: 1,
    durationSec: 1,
    holdSec: 0,
    params: tp,
    isPreview: true,
  });
}

function readRenderParams(raw: Record<string, unknown>): AsciiRenderParams {
  return {
    effect: String(raw.effect || 'characters'),
    colorMode: (raw.colorMode as AsciiColorMode) || 'matrix_green',
    revealMode: (raw.revealMode as AsciiRevealMode) || 'rain_lock',
    cols: finiteOr(raw.cols, 84, 28, 132),
    strength: finiteOr(raw.strength, 1.0, 0.2, 1.6),
    contrast: finiteOr(raw.contrast, 1.24, 0.6, 2.0),
    saturation: finiteOr(raw.saturation, 1.15, 0.0, 2.0),
    brightness: finiteOr(raw.brightness, 0.0, -0.35, 0.35),
    invert: Boolean(raw.invert ?? false),
    ditherMethod: (raw.ditherMethod as DitherMethod) || 'error_diffusion',
    fxScanlines: finiteOr(raw.fxScanlines, 0.0, 0, 1),
    fxRgbSplit: finiteOr(raw.fxRgbSplit, 0, 0, 18),
    fxBloom: finiteOr(raw.fxBloom, 0.14, 0, 1),
    fxGrain: finiteOr(raw.fxGrain, 0, 0, 1),
    fxGlitch: finiteOr(raw.fxGlitch, 0, 0, 1),
    fxVignette: finiteOr(raw.fxVignette, 0.32, 0, 1),
    fxCurvature: Boolean(raw.fxCurvature ?? false),
    directFrame: String(raw.canvasMode || 'direct') !== 'reel',
    charSet: String(raw.charSet || 'auto'),
    customChars: String(raw.customChars || ''),
    retroPalette: String(raw.retroPalette || 'auto'),
  };
}

let cachedAsciiNoise: AudioBuffer | null = null;
let cachedAsciiNoiseSr = 0;

function getAsciiNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (cachedAsciiNoise && cachedAsciiNoiseSr === ctx.sampleRate && ctx instanceof AudioContext) {
    return cachedAsciiNoise;
  }
  const len = Math.floor(ctx.sampleRate * 0.14);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
  if (ctx instanceof AudioContext) {
    cachedAsciiNoise = buf;
    cachedAsciiNoiseSr = ctx.sampleRate;
  }
  return buf;
}

const PURE_WIPE_REVEALS = new Set<AsciiRevealMode>([
  'scanline',
  'sweep_bt',
  'sweep_lr',
  'sweep_rl',
  'radial_iris',
  'ripple_in',
]);

function isAsciiTickActive(revealMode: AsciiRevealMode, rawP: number): boolean {
  if (revealMode === 'shimmer') return false;
  if (PURE_WIPE_REVEALS.has(revealMode)) return rawP >= 0 && rawP < 0.96;
  return rawP >= 0 && rawP < 0.95;
}

/**
 * Soft bandpass-filtered teletype tick (replaces harsh unfiltered square wave).
 * Shared identically by live playback and offline MP4 audio rendering.
 */
function scheduleTeletypeTick(
  ctx: BaseAudioContext,
  noiseBuf: AudioBuffer,
  when: number,
  gain: number,
  pitchJitter: number,
): void {
  if (gain <= 0.0004) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1650 * pitchJitter, when);
  bp.Q.setValueAtTime(4.2, when);
  const nEnv = ctx.createGain();
  nEnv.gain.setValueAtTime(0.0001, when);
  nEnv.gain.linearRampToValueAtTime(gain * 0.92, when + 0.0012);
  nEnv.gain.exponentialRampToValueAtTime(0.0001, when + 0.011);
  src.connect(bp);
  bp.connect(nEnv);
  nEnv.connect(ctx.destination);
  src.onended = () => {
    try {
      src.disconnect();
      bp.disconnect();
      nEnv.disconnect();
    } catch {
      // ignore
    }
  };
  const off = Math.abs(Math.sin(pitchJitter * 79.3)) * Math.max(0.02, noiseBuf.duration - 0.02);
  src.start(when, off, 0.014);

  const osc = ctx.createOscillator();
  const oEnv = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(640 * pitchJitter, when);
  osc.frequency.exponentialRampToValueAtTime(340 * pitchJitter, when + 0.014);
  oEnv.gain.setValueAtTime(0.0001, when);
  oEnv.gain.linearRampToValueAtTime(gain * 0.34, when + 0.0015);
  oEnv.gain.exponentialRampToValueAtTime(0.0001, when + 0.016);
  osc.connect(oEnv);
  oEnv.connect(ctx.destination);
  osc.onended = () => {
    try {
      osc.disconnect();
      oEnv.disconnect();
    } catch {
      // ignore
    }
  };
  osc.start(when);
  osc.stop(when + 0.02);
}

async function renderOfflineAsciiAudio(opts: {
  durationSec: number;
  holdSec: number;
  soundVol: number;
  revealMode: AsciiRevealMode;
}): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const sr = 48000;
  const total = Math.max(1, opts.durationSec);
  const vol = Math.max(0, Math.min(1, opts.soundVol / 100));
  if (vol <= 0.005) return null;

  const ctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr);
  const noiseBuf = getAsciiNoiseBuffer(ctx);
  const activeDur = Math.max(0.5, total - Math.max(0.3, opts.holdSec));
  const gain = Math.min(0.048, vol * 0.038);

  let idx = 0;
  for (let t = 0.02; t < activeDur - 0.04; ) {
    const rawP = t / activeDur;
    if (isAsciiTickActive(opts.revealMode, rawP)) {
      const jit = 0.85 + (((idx * 31 + 3) % 17) / 17) * 0.32;
      scheduleTeletypeTick(ctx, noiseBuf, t, gain, jit);
    }
    t += (1 / 14) * (0.78 + (((idx * 19 + 5) % 11) / 11) * 0.44);
    idx++;
  }

  const chordStart = Math.max(0.1, activeDur);
  [523.25, 523.25 * 1.25, 523.25 * 1.5, 523.25 * 2].forEach((f, ci) => {
    const start = chordStart + ci * 0.055;
    if (start >= total - 0.1) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(vol * 0.045, start + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, Math.min(total, start + 0.85));
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(start);
    osc.stop(Math.min(total, start + 0.9));
  });

  return ctx.startRendering();
}

function createAsciiRenderer(): LabRendererHandle {
  const processor = new AsciiEffectProcessor();
  let hasSource = false;
  let tickIdx = 0;
  let nextTickTime = -1;
  let lastObservedAudioTime = -1;
  activeRendererCount++;

  return {
    getBaseDurationSec: (params, holdSec) => Math.max(8, Math.min(60, Number(params.activeDuration ?? 18))) + holdSec,
    getSummaryMeta: (params) => {
      const meta = ASCII_EFFECT_MAP.get(String(params.effect || 'characters'));
      const g = processor.getGridInfo();
      return meta && hasSource ? `${meta.categoryLabel} · ${g.cols}×${g.rows}` : `${ASCII_EFFECTS.length} efectos`;
    },
    getPhaseLabel: (prog, isReveal, params) => {
      const meta = ASCII_EFFECT_MAP.get(String(params.effect || 'characters'));
      const tag = meta ? meta.label.split(' (')[0] : 'ASCII';
      return isReveal ? `${tag} · 100%` : `Renderizando ${tag} ${Math.round(prog * 100)}%`;
    },
    prepare: (ctx, params) => {
      processor.loadSource(ctx.processed.preparedCanvas, readRenderParams(params));
      hasSource = true;
      tickIdx = 0;
      nextTickTime = -1;
      lastObservedAudioTime = -1;
    },
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, config, params, isPreview, compareMode }) => {
      if (!hasSource) {
        return { eyebrowText: 'MATRIX ASCII', headlineText: 'READY' };
      }
      const rp = readRenderParams(params);
      if (compareMode) rp.directFrame = false;
      if (config.sceneBgColor && config.sceneBgColor !== 'auto') {
        rp.bgOverrideHex = config.sceneBgColor;
      }
      const res = processor.renderFrame({ canvas, timeSec, durationSec, holdSec, params: rp, isPreview });
      const activeDur = Math.max(0.2, durationSec - holdSec);
      const meta = ASCII_EFFECT_MAP.get(rp.effect);
      const shortEffect = (meta?.label.split(' (')[0] ?? rp.effect).toUpperCase();
      return {
        eyebrowText: `${shortEffect} · ${res.lockedCount.toLocaleString('en-US')} / ${res.totalCells.toLocaleString('en-US')}`,
        headlineText: res.isReveal ? 'DECODED' : `${Math.round(res.progress * 100)}% DECODED`,
        highlightHeadline: res.isReveal,
        milestonePop: res.isReveal ? Math.max(0, 1 - (timeSec - activeDur) * 2.8) : 0,
      };
    },
    onLiveAudioTick: ({ prevTime, curTime, durationSec, holdSec, soundVol, params }) => {
      if (soundVol <= 1 || !hasSource) return;
      const activeDur = Math.max(0.2, durationSec - holdSec);
      if (curTime < prevTime || (lastObservedAudioTime >= 0 && curTime < lastObservedAudioTime - 0.05)) {
        tickIdx = 0;
        nextTickTime = -1;
      }
      lastObservedAudioTime = curTime;
      const revealMode = (params.revealMode as AsciiRevealMode) || 'rain_lock';
      const rawP = curTime / activeDur;
      if (!isAsciiTickActive(revealMode, rawP)) return;
      const ctx = getLiveAudioContext();
      if (!ctx) return;
      if (nextTickTime < 0 || curTime >= nextTickTime) {
        const noiseBuf = getAsciiNoiseBuffer(ctx);
        const jit = 0.85 + (((tickIdx * 31 + 3) % 17) / 17) * 0.32;
        scheduleTeletypeTick(ctx, noiseBuf, ctx.currentTime, Math.min(0.048, (soundVol / 100) * 0.038), jit);
        nextTickTime = curTime + (1 / 14) * (0.78 + (((tickIdx * 19 + 5) % 11) / 11) * 0.44);
        tickIdx++;
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 523.25),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol, params }) =>
      renderOfflineAsciiAudio({
        durationSec,
        holdSec,
        soundVol,
        revealMode: (params.revealMode as AsciiRevealMode) || 'rain_lock',
      }),
    shouldSuppressOverlay: (params) => String(params.canvasMode || 'direct') !== 'reel',
    getDirectAspect: (params) =>
      hasSource && String(params.canvasMode || 'direct') !== 'reel' ? processor.getSourceAspect() : null,
    exportExtra: (id, params, sceneBgColor, lang) => {
      if (!hasSource) return null;
      const rp = readRenderParams(params);
      if (sceneBgColor && sceneBgColor !== 'auto') {
        rp.bgOverrideHex = sceneBgColor;
      }
      const grid = processor.ensureExportGrid(rp);
      const base = {
        effect: rp.effect,
        charSet: rp.charSet || 'auto',
        customChars: rp.customChars || '',
        invert: rp.invert,
        bgOverrideHex: rp.bgOverrideHex,
      };
      if (id === 'txt') {
        return {
          filename: `matrixascii_${rp.effect}.txt`,
          content: buildAsciiPlainText(grid, base),
          mime: 'text/plain;charset=utf-8',
        };
      }
      if (id === 'html') {
        return {
          filename: `matrixascii_${rp.effect}.html`,
          content: buildAsciiHtmlDocument(grid, { ...base, colorMode: rp.colorMode, lang }),
          mime: 'text/html;charset=utf-8',
        };
      }
      if (id === 'svg') {
        return {
          filename: `matrixascii_${rp.effect}.svg`,
          content: buildAsciiSvg(grid, { ...base, colorMode: rp.colorMode }),
          mime: 'image/svg+xml;charset=utf-8',
        };
      }
      return null;
    },
    dispose: () => {
      hasSource = false;
      tickIdx = 0;
      nextTickTime = -1;
      lastObservedAudioTime = -1;
      processor.dispose();
      activeRendererCount = Math.max(0, activeRendererCount - 1);
      if (activeRendererCount === 0) {
        disposeAsciiThumbResources();
      }
    },
  };
}

export const ASCII_LAB: LabDefinition = {
  id: 'ascii',
  studyId: 'ascii',
  displayName: 'MatrixASCII',
  shortName: 'MatrixASCII',
  badge: `${ASCII_EFFECTS.length} Efectos`,
  accent: '#22c55e',
  emptyTitle: 'Espacio de trabajo MatrixASCII',
  emptyDescription:
    'Estudio completo inspirado en ASCII Magic con 105 efectos reales en 10 categorías: ASCII, Braille 2×4, LEGO, Voxel, Risograph, Warhol, Comic, Blueprint, Pixel Sort, Cristal acanalado, Voronoi y Post-FX CRT apilable.',
  generateLabel: 'Compilar efecto',
  compareRightTitle: 'ASCII OUTPUT',
  exportPrefix: 'matrixascii',
  subjectNoun: 'animación de efecto',
  defaultTopText: 'CAN YOU DECODE\nTHE IMAGE?',
  defaultWatermark: '@matrixascii.studio',
  defaultBgMode: 'keep',
  defaultBgFillColor: '#030a05',
  defaultFitMode: 'cover',
  defaultAspect: '9:16',
  defaultSlabAspect: 'auto',
  defaultHoldSec: 3.5,
  defaultSoundVol: 65,
  presets: SHARED_LAB_PRESETS,
  prepMaxSide: 520,
  rebuildKeys: ['cols'],
  defaultParams: {
    canvasMode: 'direct',
    effect: 'characters',
    charSet: 'auto',
    customChars: '',
    retroPalette: 'auto',
    colorMode: 'matrix_green',
    revealMode: 'rain_lock',
    cols: 84,
    activeDuration: 18,
    strength: 1.0,
    contrast: 1.24,
    saturation: 1.15,
    brightness: 0.0,
    ditherMethod: 'error_diffusion',
    fxScanlines: 0.0,
    fxRgbSplit: 0,
    fxBloom: 0.14,
    fxGrain: 0,
    fxGlitch: 0,
    fxVignette: 0.32,
    fxCurvature: false,
    invert: false,
  },
  controls: [
    {
      kind: 'select',
      key: 'canvasMode',
      label: 'Modo de lienzo',
      options: [
        { value: 'direct', label: 'Solo imagen (edición directa)' },
        { value: 'reel', label: 'Formato Reel (títulos y marca)' },
      ],
    },
    {
      kind: 'select',
      key: 'effect',
      label: `Efecto (${ASCII_EFFECTS.length} estilos)`,
      options: ASCII_EFFECT_OPTIONS,
    },
    {
      kind: 'select',
      key: 'ditherMethod',
      label: 'Algoritmo Dither (11 métodos)',
      options: DITHER_METHOD_OPTIONS,
      visibleWhen: (p) => p.effect === 'dither',
    },
    {
      kind: 'select',
      key: 'retroPalette',
      label: 'Paleta retro (15)',
      options: ASCII_RETRO_PALETTES.map((rp) => ({ value: rp.id, label: rp.label })),
      visibleWhen: (p) =>
        p.effect === 'dither' || p.effect === 'pixel_art' || p.effect === 'mosaic' || p.effect === 'led_matrix' || p.effect === 'hex_mosaic',
    },
    {
      kind: 'select',
      key: 'charSet',
      label: 'Juego de caracteres (17)',
      options: ASCII_CHARSET_PRESETS.map((c) => ({ value: c.id, label: c.label })),
      visibleWhen: (p) =>
        ['characters', 'ascii_studio', 'keycap_ascii', 'block', 'mixed', 'katakana', 'binary'].includes(String(p.effect)),
    },
    {
      kind: 'text',
      key: 'customChars',
      label: 'Caracteres propios',
      placeholder: 'Ej: .:-=+*#%@',
      visibleWhen: (p) =>
        ['characters', 'ascii_studio', 'keycap_ascii', 'block', 'mixed', 'katakana', 'binary'].includes(String(p.effect)),
    },
    {
      kind: 'select',
      key: 'colorMode',
      label: 'Paleta / Fósforo',
      options: [
        { value: 'matrix_green', label: 'Verde Matrix CRT' },
        { value: 'true_color', label: 'Color Original' },
        { value: 'amber_crt', label: 'Ámbar Terminal' },
        { value: 'cyber_cyan', label: 'Cian Eléctrico' },
        { value: 'synthwave', label: 'Synthwave (Magenta/Cian)' },
        { value: 'monochrome', label: 'Monocromo Galería' },
      ],
    },
    {
      kind: 'select',
      key: 'revealMode',
      label: 'Animación de revelado',
      options: [
        { value: 'rain_lock', label: 'Lluvia Matrix que fija' },
        { value: 'scanline', label: 'Cascada vertical (T → B)' },
        { value: 'sweep_bt', label: 'Ascenso vertical (B → T)' },
        { value: 'sweep_lr', label: 'Barrido horizontal (I → D)' },
        { value: 'sweep_rl', label: 'Barrido inverso (D → I)' },
        { value: 'pixel_wave', label: 'Ola diagonal (↘)' },
        { value: 'diag_tr', label: 'Diagonal inversa (↗)' },
        { value: 'decrypt', label: 'Desencriptado aleatorio' },
        { value: 'radial_iris', label: 'Iris radial (centro → bordes)' },
        { value: 'ripple_in', label: 'Onda entrante (bordes → centro)' },
        { value: 'spiral_lock', label: 'Espiral desde el centro' },
        { value: 'shimmer', label: 'Pulso / Shimmer continuo' },
      ],
    },
    {
      kind: 'slider',
      key: 'cols',
      label: 'Resolución / Celdas',
      min: 32,
      max: 128,
      step: 4,
    },
    {
      kind: 'slider',
      key: 'strength',
      label: 'Intensidad efecto',
      min: 0.3,
      max: 1.6,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'contrast',
      label: 'Contraste',
      min: 0.6,
      max: 2.0,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'saturation',
      label: 'Saturación',
      min: 0.0,
      max: 2.0,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      kind: 'slider',
      key: 'brightness',
      label: 'Brillo',
      min: -0.35,
      max: 0.35,
      step: 0.02,
      format: (v) => `${v >= 0 ? '+' : ''}${Math.round(v * 100)}%`,
    },
    {
      kind: 'slider',
      key: 'activeDuration',
      label: 'Duración animación',
      min: 8,
      max: 60,
      step: 1,
      unit: 's',
    },
    {
      kind: 'slider',
      key: 'fxScanlines',
      label: 'Post-FX: Scanlines',
      min: 0,
      max: 1,
      step: 0.05,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      kind: 'slider',
      key: 'fxRgbSplit',
      label: 'Post-FX: RGB Split',
      min: 0,
      max: 18,
      step: 1,
      unit: ' px',
    },
    {
      kind: 'slider',
      key: 'fxBloom',
      label: 'Post-FX: Bloom Glow',
      min: 0,
      max: 1,
      step: 0.05,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      kind: 'slider',
      key: 'fxGrain',
      label: 'Post-FX: Film Grain',
      min: 0,
      max: 1,
      step: 0.05,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      kind: 'slider',
      key: 'fxGlitch',
      label: 'Post-FX: Glitch Tear',
      min: 0,
      max: 1,
      step: 0.05,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      kind: 'slider',
      key: 'fxVignette',
      label: 'Post-FX: Viñeta',
      min: 0,
      max: 1,
      step: 0.05,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      kind: 'toggle',
      key: 'fxCurvature',
      label: 'Marco CRT curvo',
    },
    {
      kind: 'toggle',
      key: 'invert',
      label: 'Invertir luminancia',
    },
  ],
  recipes: ASCII_BUILT_IN_RECIPES,
  extraExports: [
    { id: 'txt', label: 'Texto', ext: '.txt' },
    { id: 'html', label: 'HTML', ext: '.html' },
    { id: 'svg', label: 'Vector SVG', ext: '.svg' },
  ],
  renderStyleThumb: renderAsciiStyleThumb,
  createRenderer: createAsciiRenderer,
};
