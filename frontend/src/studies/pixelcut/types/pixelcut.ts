export type CanvasAspect = '9:16' | '1:1' | '16:9';
export type SlabAspectMode = 'auto' | '1:1' | '3:4' | '4:5' | '4:3' | '16:9';
export type VideoFormat = 'mp4' | 'mov' | 'webm';
export type StageTab = 'original' | 'preview' | 'simulation';
export type BgMode = 'keep' | 'auto' | 'remove' | 'remove_holes';
export type ImageFitMode = 'contain' | 'cover' | 'stretch';
export type BlockBgStyle = 'solid' | 'gradient' | 'blur';
export type PreviewTool = 'eyedropper' | 'move';
export type SoundPreset = 'soap_crisp' | 'clay_soft' | 'wood_chop' | 'crystal_asmr';
export type BlockMaterial = 'clay_matte' | 'soap_glossy' | 'marble_stone' | 'cake_velvet';
export type SceneEnvironment = 'garden_table' | 'studio_clean' | 'wood_studio' | 'dark_marble' | 'pastel_minimal';
export type TimelinePhase = 'intro' | 'slicing' | 'pause' | 'reveal';

export interface CustomBgSeed {
  nx: number;
  ny: number;
  rgb: [number, number, number];
}

export interface KnifePose {
  x: number;
  y: number;
  z: number;
  rotY: number;
  rotZ: number;
  visible: boolean;
}

export interface CutEvent {
  cutNumber: number; // 1-based cut count
  roundIndex: number;
  isRoundStart: boolean;
  isRoundEnd: boolean;
  axis: 'x' | 'z';   // 'x' = vertical cut (splits columns), 'z' = horizontal cut (splits rows)
  lineNorm: number;  // 0..1 exact position where the blade cuts
  xEdgesBefore: number[];
  zEdgesBefore: number[];
  xEdgesAfter: number[];
  zEdgesAfter: number[];
  cols: number;
  rows: number;
  totalPixels: number;
  startTime: number; // seconds
  endTime: number;   // seconds
}

export interface PauseWindow {
  startTime: number;
  endTime: number;
  cutsCount: number;
  cols: number;
  rows: number;
  totalPixels: number;
  xEdges: number[];
  zEdges: number[];
  isDoublingMilestone: boolean;
}

export interface TimelinePlan {
  cuts: CutEvent[];
  pauses: PauseWindow[];
  initialCols: number;
  initialRows: number;
  finalCols: number;
  finalRows: number;
  introHoldSec: number;
  revealHoldSec: number;
  totalDurationSec: number;
}

export interface StudioConfig {
  topText: string;
  showCounters: boolean;
  watermark: string;
  aspect: CanvasAspect;
  slabAspect: SlabAspectMode;
  material: BlockMaterial;
  environment: SceneEnvironment;
  sceneBgColor: string; // 'auto' or #hex
  tableColor: string;   // 'auto' or #hex
  showGardenProps: boolean;
  cameraZoom: number;
  cutSpeed: number;
  roundPauseSec: number;
  revealHoldSec: number;
  maxPixelsTarget: number; // 64..16384
  revealFinalPhoto: boolean;
  soundEnabled: boolean;
  soundPreset: SoundPreset;
  soundVol: number;
  loopPlayback: boolean;
  // Image adaptation & background removal (Fourier Studio style)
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
  slabWidth: number;
  slabDepth: number;
  sourceAspectLabel: string;
  playing: boolean;
  currentTime: number;
  duration: number;
  currentCuts: number;
  totalCuts: number;
  currentPixels: number;
  currentCols: number;
  currentRows: number;
  phase: TimelinePhase;
  imageName: string;
  urlFeedback: string;
  urlFeedbackError: boolean;
  exporting: boolean;
  exportProgress: number;
  exportMessage: string;
}

export interface PixelCutProgressSnapshot {
  currentTime: number;
  duration: number;
  currentCuts: number;
  totalCuts: number;
  currentPixels: number;
  currentCols: number;
  currentRows: number;
  phase: TimelinePhase;
}

export interface PresetItem {
  id: string;
  label: string;
  topText: string;
  renderToCanvas: () => HTMLCanvasElement;
}
