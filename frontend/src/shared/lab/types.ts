import type {
  SharedBgMode,
  SharedBlockBgStyle,
  SharedCustomBgSeed,
  SharedImageFitMode,
  SharedProcessedImageResult,
  SharedSlabAspectMode,
} from '../imageFraming';
import type { ResolvedTheme } from '../theme';
import type { SharedCanvasAspect, SharedVideoFormat } from '../videoExportCore';

export type LabStageTab = 'original' | 'preview' | 'simulation';
export type LabPreviewTool = 'eyedropper' | 'move';

export interface LabBaseConfig {
  topText: string;
  showCounters: boolean;
  watermark: string;
  aspect: SharedCanvasAspect;
  slabAspect: SharedSlabAspectMode;
  animSpeed: number;
  revealHoldSec: number;
  soundEnabled: boolean;
  soundVol: number;
  loopPlayback: boolean;
  bgMode: SharedBgMode;
  bgTol: number;
  blockBgStyle: SharedBlockBgStyle;
  bgFillColor: string;
  bgFillColor2: string;
  fitMode: SharedImageFitMode;
  imagePaddingPct: number;
  imageZoom: number;
  imageOffsetX: number;
  imageOffsetY: number;
  sceneBgColor: string;
  overlayTextColor: string;
  overlayStrokeColor: string;
  overlayAccentColor: string;
}

export interface LabControlOption {
  value: string;
  label: string;
  group?: string;
}

export type LabControlDef =
  | {
      kind: 'select';
      key: string;
      label: string;
      options: ReadonlyArray<LabControlOption>;
      visibleWhen?: (params: Record<string, unknown>) => boolean;
    }
  | {
      kind: 'slider';
      key: string;
      label: string;
      min: number;
      max: number;
      step: number;
      unit?: string;
      format?: (v: number) => string;
      visibleWhen?: (params: Record<string, unknown>) => boolean;
    }
  | {
      kind: 'toggle';
      key: string;
      label: string;
      visibleWhen?: (params: Record<string, unknown>) => boolean;
    }
  | {
      kind: 'color';
      key: string;
      label: string;
      visibleWhen?: (params: Record<string, unknown>) => boolean;
    }
  | {
      kind: 'text';
      key: string;
      label: string;
      placeholder?: string;
      visibleWhen?: (params: Record<string, unknown>) => boolean;
    };

export interface LabOverlayMeta {
  eyebrowText: string;
  headlineText: string;
  highlightHeadline?: boolean;
  milestonePop?: number;
}

export interface LabPreparedContext {
  processed: SharedProcessedImageResult;
  aspect: SharedCanvasAspect;
  width: number;
  height: number;
  customBgSeeds: SharedCustomBgSeed[];
}

export interface LabRendererHandle {
  /** Total unscaled duration in seconds (before dividing by config.animSpeed) */
  getBaseDurationSec: (params: Record<string, unknown>, holdSec: number) => number;
  /** Optional quick summary displayed under active file name */
  getSummaryMeta: (params: Record<string, unknown>) => string;
  /** Human-readable telemetry label displayed in top stage bar */
  getPhaseLabel: (progress: number, isReveal: boolean, params: Record<string, unknown>) => string;
  /** Build / solve internal data structures (called on Generate or preview refresh) */
  prepare: (ctx: LabPreparedContext, params: Record<string, unknown>) => Promise<void> | void;
  /** Render the exact frame at timeSec onto targetCanvas (with full resolution) */
  renderFrame: (opts: {
    canvas: HTMLCanvasElement;
    timeSec: number;
    durationSec: number;
    holdSec: number;
    config: LabBaseConfig;
    params: Record<string, unknown>;
    isPreview: boolean;
    resolvedTheme: ResolvedTheme;
  }) => LabOverlayMeta;
  /** Optional live audio tick fired during real-time playback */
  onLiveAudioTick?: (opts: {
    prevTime: number;
    curTime: number;
    durationSec: number;
    holdSec: number;
    soundVol: number;
    params: Record<string, unknown>;
  }) => void;
  /** Optional final reveal chime */
  playRevealChime?: (soundVol: number, params: Record<string, unknown>) => void;
  /** Optional offline AudioBuffer render for MP4/MOV/WebM audio track */
  renderOfflineAudio?: (opts: {
    durationSec: number;
    holdSec: number;
    soundVol: number;
    params: Record<string, unknown>;
  }) => Promise<AudioBuffer | null>;
  /** Optional: hide reel headers/counters/watermark (e.g. MatrixASCII direct image edit mode) */
  shouldSuppressOverlay?: (params: Record<string, unknown>) => boolean;
  /** Optional: return natural image aspect ratio when editing directly edge-to-edge */
  getDirectAspect?: (params: Record<string, unknown>) => number | null;
  /** Optional: extra code/text exports (e.g. TXT, HTML, SVG in MatrixASCII) */
  exportExtra?: (
    id: string,
    params: Record<string, unknown>,
  ) => { filename: string; content: string; mime: string } | null;
  /** Dispose WebGL / GPU resources on suspend or unmount */
  dispose: () => void;
}

export interface LabPresetItem {
  id: string;
  label: string;
  buildCanvas: () => HTMLCanvasElement;
}

export interface LabDefinition {
  id: string;
  studyId:
    | 'stringart'
    | 'dicemosaic'
    | 'rubikmosaic'
    | 'dominomosaic'
    | 'ascii'
    | 'fluid'
    | 'pencilsketch';
  displayName: string;
  shortName: string;
  badge: string;
  accent: string;
  emptyTitle: string;
  emptyDescription: string;
  generateLabel: string;
  compareRightTitle: string;
  exportPrefix: string;
  subjectNoun: string;
  defaultTopText: string;
  defaultWatermark: string;
  defaultBgMode: SharedBgMode;
  defaultBgFillColor: string;
  defaultFitMode: SharedImageFitMode;
  defaultAspect: SharedCanvasAspect;
  defaultSlabAspect: SharedSlabAspectMode;
  defaultHoldSec: number;
  defaultSoundVol: number;
  controls: ReadonlyArray<LabControlDef>;
  defaultParams: Record<string, unknown>;
  presets: ReadonlyArray<LabPresetItem>;
  /** True if moving/adjusting camera zoom applies */
  supportsCameraZoom?: boolean;
  cameraZoomMin?: number;
  cameraZoomMax?: number;
  /** Keys whose changes force a solver re-prepare before updating preview/simulation */
  rebuildKeys: ReadonlyArray<string>;
  /** Keys whose changes can re-render preview instantaneously without solver re-run */
  previewInstantKeys?: ReadonlyArray<string>;
  /** Processing resolution for buildAdaptedSurfaceImage */
  prepMaxSide?: number;
  /** Optional curated multi-param recipes displayed in the gallery Recetas tab */
  recipes?: ReadonlyArray<{
    id: string;
    name: string;
    subtitle: string;
    accent: string;
    params: Record<string, unknown>;
  }>;
  /** Optional extra export buttons shown under the Export tab (TXT / HTML / SVG) */
  extraExports?: ReadonlyArray<{ id: string; label: string; ext: string }>;
  /** Optional live miniature preview renderer for searchable style gallery tiles */
  renderStyleThumb?: (opts: {
    effectId: string;
    sourceCanvas: HTMLCanvasElement | null;
    params: Record<string, unknown>;
    targetCanvas: HTMLCanvasElement;
  }) => void;
  /** Optional factory */
  createRenderer: () => LabRendererHandle;
}

export interface LabSnapshot {
  hasImage: boolean;
  hasGenerated: boolean;
  hasExportedCurrent: boolean;
  needsRegenerate: boolean;
  isPreparing: boolean;
  imageName: string;
  imageDims: string;
  summaryMeta: string;
  sourceThumbUrl: string;
  activePresetId: string;
  activeViewTab: LabStageTab;
  compareOriginal: boolean;
  previewTool: LabPreviewTool;
  customBgSeedCount: number;
  playing: boolean;
  currentTime: number;
  duration: number;
  phaseLabel: string;
  exporting: boolean;
  exportProgress: number;
  exportMessage: string;
  urlFeedback: string;
  urlFeedbackError: boolean;
  sourceSeq: number;
  directAspect: number | null;
}

export type LabVideoFormatAlias = SharedVideoFormat;
