export type CanvasAspect = '9:16' | '1:1' | '16:9';
export type SlabAspectMode = 'auto' | '1:1' | '3:4' | '4:5' | '4:3' | '16:9';
export type VideoFormat = 'mp4' | 'mov' | 'webm';
export type BgMode = 'auto' | 'keep' | 'remove' | 'remove_holes';
export type ImageFitMode = 'contain' | 'cover' | 'stretch';
export type BlockBgStyle = 'solid' | 'gradient' | 'blur';
export type StageTab = 'original' | 'preview' | 'simulation';
export type PreviewTool = 'eyedropper' | 'move';

export type MuralMode = 'orbit' | 'paint' | 'combo';
export type MuralCoverageMode = 'full_hill' | 'hero_center';
export type MuralEnvironment = 'cdmx_hill' | 'golden_sunset' | 'night_city' | 'coastal_hill';
export type HouseDensity = 'medium' | 'dense' | 'ultra';
export type SoundPreset = 'roller_soft' | 'spray_mist' | 'aerial_wind';

export interface CustomBgSeed {
  nx: number;
  ny: number;
  rgb: [number, number, number];
}

export interface StudioConfig {
  topText: string;
  showCounters: boolean;
  watermark: string;
  aspect: CanvasAspect;
  slabAspect: SlabAspectMode;
  muralMode: MuralMode;
  coverageMode: MuralCoverageMode;
  environment: MuralEnvironment;
  houseDensity: HouseDensity;
  /** Size multiplier of the projected mural across the hillside (0.6..1.35). */
  muralScale: number;
  /** How strongly concrete texture, parapet shadows & dark windows punch through paint (0..1). */
  facadeRealism: number;
  /** Organic house-by-house stepped feather around rectangular mural borders (0 = hard rect, 1 = soft dissolve). */
  edgeFeather: number;
  /** Paint an accent backing zone across surrounding houses (like Ecatepec/Simi blue zone). */
  haloEnabled: boolean;
  haloColor: string;
  /** Orbit start side: left (-1) or right (+1). */
  orbitSide: 'left' | 'right';
  cameraZoom: number;
  animSpeed: number;
  revealHoldSec: number;
  soundEnabled: boolean;
  soundPreset: SoundPreset;
  soundVol: number;
  loopPlayback: boolean;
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
  sceneBgColor: string;
  overlayTextColor: string;
  overlayStrokeColor: string;
  overlayAccentColor: string;
}

export interface MuralTimelinePlan {
  mode: MuralMode;
  orbitSide: 'left' | 'right';
  paintStartSec: number;
  paintEndSec: number;
  orbitStartSec: number;
  orbitEndSec: number;
  holdStartSec: number;
  totalDurationSec: number;
  houseCount: number;
  /** Normalized paint-wave event times (for audio triggers). */
  paintPulseTimes: number[];
}

export interface MuralCameraPose {
  /** Normalized orbital alignment toward the exact sweet spot (0 = oblique barrio view, 1 = dead-on mural). */
  alignProgress: number;
  /** Normalized paint progression across houses (0 = unpainted colonia, 1 = full mural). */
  paintProgress: number;
  /** Subtle extra zoom-in drift during hold phase (0..1). */
  holdDrift: number;
  /** Continuous elapsed time in seconds (drives gentle cloud drift & living sky). */
  timeSec: number;
  /** Active phase label for telemetry & overlay. */
  phase: 'orbit' | 'paint' | 'reveal';
  /** Current percentage shown in counter (0..100). */
  headlinePct: number;
  /** Subtle scale pop right as the mural locks in. */
  milestonePop: number;
  /** Oblique orbit azimuth offset in radians (0 at sweet spot). */
  yawOffsetRad: number;
  /** Oblique elevation offset in radians (0 at sweet spot). */
  pitchOffsetRad: number;
  /** Distance multiplier relative to sweet-spot radius (1 at sweet spot). */
  distScale: number;
}

export interface StudioSnapshot {
  hasImage: boolean;
  activePresetId: string | null;
  imageName: string;
  sourceThumbUrl: string;
  sourceAspectLabel: string;
  muralWorldW: number;
  muralWorldH: number;
  houseCount: number;
  customBgSeedCount: number;
  activeViewTab: StageTab;
  previewTool: PreviewTool;
  sourceSeq: number;
  hasGenerated: boolean;
  hasExportedCurrent: boolean;
  needsRegenerate: boolean;
  compareOriginal: boolean;
  playing: boolean;
  currentTime: number;
  duration: number;
  alignPct: number;
  paintPct: number;
  phaseLabel: string;
  exporting: boolean;
  exportProgress: number;
  exportMessage: string;
  urlFeedback: string;
  urlFeedbackError: boolean;
}

export interface MuralProgressSnapshot {
  currentTime: number;
  duration: number;
  alignPct: number;
  paintPct: number;
  phaseLabel: string;
  houseCount: number;
}

export interface PresetItem {
  id: string;
  label: string;
  createCanvas: () => HTMLCanvasElement;
}
