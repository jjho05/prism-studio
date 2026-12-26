import { playRevealChord, playSoftClick, renderOfflineImpulseTrack } from '../../shared/lab/audioUtils';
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

function createAsciiRenderer(): LabRendererHandle {
  const processor = new AsciiEffectProcessor();
  let hasSource = false;
  let lastTickBucket = -1;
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
      lastTickBucket = -1;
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
    onLiveAudioTick: ({ curTime, durationSec, holdSec, soundVol }) => {
      if (soundVol <= 1 || !hasSource) return;
      if (curTime >= durationSec - holdSec) return;
      const bucket = Math.floor(curTime * 18);
      if (bucket !== lastTickBucket) {
        lastTickBucket = bucket;
        playSoftClick({
          freq: 1180 + ((bucket * 211) % 740),
          decaySec: 0.022,
          gain: (soundVol / 100) * 0.024,
          type: 'square',
        });
      }
    },
    playRevealChime: (vol) => playRevealChord(vol, 523.25),
    renderOfflineAudio: ({ durationSec, holdSec, soundVol }) =>
      renderOfflineImpulseTrack({
        durationSec,
        holdSec,
        soundVol,
        baseHz: 1120,
        eventDensityPerSec: 18,
        wave: 'square',
        chordBaseHz: 523.25,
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
