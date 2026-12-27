export type CanvasAspect = '9:16' | '1:1' | '16:9';
export type SlabAspectMode = 'auto' | '1:1' | '3:4' | '4:5' | '4:3' | '16:9';
export type VideoFormat = 'mp4' | 'mov' | 'webm';
export type StageTab = 'original' | 'preview' | 'simulation';
export type BgMode = 'keep' | 'auto' | 'remove' | 'remove_holes';
export type ImageFitMode = 'contain' | 'cover' | 'stretch';
export type BlockBgStyle = 'solid' | 'gradient' | 'blur';
export type PreviewTool = 'eyedropper' | 'move';
export type PaintStyle = 'oil_impasto' | 'watercolor' | 'acrylic_bold' | 'charcoal_sketch';
export type PaintOrder = 'layers' | 'progressive' | 'sweep' | 'palette';
export type DetailLevel = 'fast' | 'medium' | 'high' | 'ultra';
export type SoundPreset = 'canvas_brush' | 'watercolor_soft' | 'impasto_palette' | 'charcoal_dry';
export type SceneEnvironment = 'art_studio' | 'warm_atelier' | 'clean_gallery' | 'dark_studio';
export type TimelinePhase = 'intro' | 'painting' | 'pause' | 'reveal';
export type DipSubPhase = 'lift' | 'to_dab' | 'dab' | 'to_puddle' | 'mix' | 'to_canvas';

export const MIN_PAINT_DURATION_SEC = 15;
export const MAX_PAINT_DURATION_SEC = 180;

export interface PaletteSwatch {
  id: number;
  rgb: [number, number, number];
  hex: string;
  weight: number; // 0..1 share of painting
}

export interface PaletteAnchorsLocal {
  dabs: Array<{ x: number; y: number; z: number }>;
  puddle: { x: number; y: number; z: number };
  normal: { x: number; y: number; z: number };
}

export interface BrushDipEvent {
  id: number;
  beforeStrokeIdx: number; // 0-based index into plan.strokes
  swatchIdx: number;
  fromRgb: [number, number, number];
  toRgb: [number, number, number];
  mixInPuddle: boolean;
  startTime: number;
  endTime: number;
  baseDur: number;
  fromNormX: number;
  fromNormY: number;
  toNormX: number;
  toNormY: number;
  hadPauseBefore: boolean;
}

export interface CustomBgSeed {
  nx: number;
  ny: number;
  rgb: [number, number, number];
}

export interface BrushStroke {
  index: number; // 1-based
  stageIndex: number; // 1..5
  stageName: string;
  isStageStart: boolean;
  isStageEnd: boolean;
  // Normalized canvas coordinates (0..1, Y=0 top, Y=1 bottom)
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  widthNorm: number;
  alpha: number;
  rgb: [number, number, number];
  colorHex: string;
  startTime: number;
  endTime: number;
  baseDur?: number;
  swatchIdx?: number;
}

export interface StagePauseWindow {
  stageIndex: number;
  stageName: string;
  startTime: number;
  endTime: number;
  strokesCompleted: number;
  detailPct: number;
  pauseMul?: number;
  isFinalPause?: boolean;
}

export interface PaintTimelinePlan {
  strokes: BrushStroke[];
  pauses: StagePauseWindow[];
  introHoldSec: number;
  finalHoldSec: number;
  totalDurationSec: number;
  isAchromatic?: boolean;
  paletteSwatches?: PaletteSwatch[];
  dipEvents?: BrushDipEvent[];
}

export interface PaletteMixState {
  fromRgb: [number, number, number];
  toRgb: [number, number, number];
  t: number;
  dabIdx: number;
  dipId: number;
}

export interface BrushPose3D {
  x: number;
  y: number;
  z: number;
  tiltX: number;
  tiltZ: number;
  spinY: number;
  bristleColor: [number, number, number];
  visible: boolean;
  touchingCanvas: boolean;
  bristleSplay?: number;
  isDipping?: boolean;
  paletteMix?: PaletteMixState | null;
}

export interface StudioConfig {
  topText: string;
  showCounters: boolean;
  watermark: string;
  aspect: CanvasAspect;
  slabAspect: SlabAspectMode;
  paintStyle: PaintStyle;
  paintOrder: PaintOrder;
  detailLevel: DetailLevel;
  environment: SceneEnvironment;
  sceneBgColor: string; // 'auto' or #hex
  easelColor: string;   // 'auto' or #hex
  cameraZoom: number;
  paintSpeed: number;
  targetDurationSec?: number; // undefined or 0 = Auto from paintSpeed; 15..180 = explicit cap/target
  stagePauseSec: number;
  revealHoldSec: number;
  revealFinalPhoto: boolean;
  soundEnabled: boolean;
  soundPreset: SoundPreset;
  soundVol: number;
  loopPlayback: boolean;
  // Image adaptation & background removal
  bgMode: BgMode;
  bgTol: number;
  blockBgStyle: BlockBgStyle;
  bgFillColor: string;
  bgFillColor2: string;
  fitMode: ImageFitMode;
  imagePaddingPct: number;
  imageZoom: number;
  imageOffsetX: number;
  imageOffsetY: number;
}

export interface StudioSnapshot {
  sourceSeq: number;
  activePresetId: string | null;
  hasImage: boolean;
  activeViewTab: StageTab;
  previewTool: PreviewTool;
  hasGenerated: boolean;
  hasExportedCurrent: boolean;
  needsRegenerate: boolean;
  compareOriginal: boolean;
  customBgSeedCount: number;
  sourceThumbUrl: string;
  canvasWorldW: number;
  canvasWorldH: number;
  sourceAspectLabel: string;
  playing: boolean;
  currentTime: number;
  duration: number;
  currentStrokes: number;
  totalStrokes: number;
  currentStageName: string;
  detailPct: number;
  phase: TimelinePhase;
  imageName: string;
  urlFeedback: string;
  urlFeedbackError: boolean;
  exporting: boolean;
  exportProgress: number;
  exportMessage: string;
}

export interface PaintProgressSnapshot {
  currentTime: number;
  duration: number;
  currentStrokes: number;
  totalStrokes: number;
  currentStageName: string;
  detailPct: number;
  phase: TimelinePhase;
}

export interface PresetItem {
  id: string;
  label: string;
  topText: string;
  renderToCanvas: () => HTMLCanvasElement;
}
