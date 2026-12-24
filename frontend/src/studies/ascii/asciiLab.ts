import { playRevealChord, playSoftClick, renderOfflineImpulseTrack } from '../../shared/lab/audioUtils';
import { DITHER_METHOD_OPTIONS, type DitherMethod } from '../../shared/lab/dither';
import { SHARED_LAB_PRESETS } from '../../shared/lab/sharedPresets';
import type { LabDefinition, LabRendererHandle } from '../../shared/lab/types';
import { ASCII_EFFECT_MAP, ASCII_EFFECT_OPTIONS, ASCII_EFFECTS } from './effectsCatalog';
import {
  AsciiEffectProcessor,
  type AsciiColorMode,
  type AsciiRenderParams,
  type AsciiRevealMode,
} from './effectsRenderer';

function readRenderParams(raw: Record<string, unknown>): AsciiRenderParams {
  return {
    effect: String(raw.effect || 'characters'),
    colorMode: (raw.colorMode as AsciiColorMode) || 'matrix_green',
    revealMode: (raw.revealMode as AsciiRevealMode) || 'rain_lock',
    cols: Number(raw.cols ?? 84),
    strength: Number(raw.strength ?? 1.0),
    contrast: Number(raw.contrast ?? 1.24),
    saturation: Number(raw.saturation ?? 1.15),
    brightness: Number(raw.brightness ?? 0.0),
    invert: Boolean(raw.invert ?? false),
    ditherMethod: (raw.ditherMethod as DitherMethod) || 'error_diffusion',
    fxScanlines: Number(raw.fxScanlines ?? 0.0),
    fxRgbSplit: Number(raw.fxRgbSplit ?? 0),
    fxBloom: Number(raw.fxBloom ?? 0.14),
    fxGrain: Number(raw.fxGrain ?? 0),
    fxGlitch: Number(raw.fxGlitch ?? 0),
    fxVignette: Number(raw.fxVignette ?? 0.32),
    fxCurvature: Boolean(raw.fxCurvature ?? false),
    directFrame: String(raw.canvasMode || 'direct') !== 'reel',
  };
}

function createAsciiRenderer(): LabRendererHandle {
  const processor = new AsciiEffectProcessor();
  let hasSource = false;
  let lastTickBucket = -1;

  return {
    getBaseDurationSec: (_params, holdSec) => 17.6 + holdSec,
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
    renderFrame: ({ canvas, timeSec, durationSec, holdSec, params, isPreview }) => {
      if (!hasSource) {
        return { eyebrowText: 'MATRIX ASCII', headlineText: 'LISTO' };
      }
      const rp = readRenderParams(params);
      const res = processor.renderFrame({ canvas, timeSec, durationSec, holdSec, params: rp, isPreview });
      const activeDur = Math.max(0.2, durationSec - holdSec);
      const meta = ASCII_EFFECT_MAP.get(rp.effect);
      const shortEffect = (meta?.label.split(' (')[0] ?? rp.effect).toUpperCase();
      return {
        eyebrowText: `${shortEffect} · ${res.lockedCount.toLocaleString('en-US')} / ${res.totalCells.toLocaleString('en-US')}`,
        headlineText: res.isReveal ? 'IMAGEN COMPILADA' : `${Math.round(res.progress * 100)}% DECODIFICADO`,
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
    dispose: () => {
      hasSource = false;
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
  compareRightTitle: 'SALIDA ASCII',
  exportPrefix: 'matrixascii',
  subjectNoun: 'animación de efecto',
  defaultTopText: '¿DECODIFICAS\nLA IMAGEN?',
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
    colorMode: 'matrix_green',
    revealMode: 'rain_lock',
    cols: 84,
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
      label: 'Algoritmo Dither',
      options: DITHER_METHOD_OPTIONS,
      visibleWhen: (p) => p.effect === 'dither',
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
  createRenderer: createAsciiRenderer,
};
