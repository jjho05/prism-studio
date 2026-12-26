export type CanvasAspect = '9:16' | '1:1' | '16:9';
export type VideoFormat = 'mp4' | 'mov' | 'webm';
export type StageTab = 'simulation' | 'editor';
export type SoundFuncTheme = 'auto' | 'paper' | 'dark' | 'slate' | 'cream';
export type CameraMode = 'scroll' | 'overview';
export type SynthTimbre = 'dreamy' | 'epiano' | 'celesta' | 'chiptune' | 'desmos';
export type AudioMixMode = 'synth' | 'blend' | 'original';
export type SourceKind = 'preset' | 'midi' | 'audio' | 'tab_capture' | 'youtube' | 'formula';
export type DrumMode = 'off' | 'groove' | 'drop';
export type EngineWorkMode = 'score' | 'formula';

export interface BassSpan {
  startStep: number;
  endStep: number;
  midi: number;
  /** Compact positive integer depth B displayed in piecewise equations */
  code: number;
}

export interface SoundScore {
  id: string;
  title: string;
  subtitle: string;
  sourceKind: SourceKind;
  sourceName: string;
  bpm: number;
  stepsPerBeat: 2 | 4;
  totalSteps: number;
  /** Melody MIDI note per quantized step; null denotes a rest (0/0 gap). */
  melodyMidi: Array<number | null>;
  bassSpans: BassSpan[];
  /** Base MIDI subtracted so encoded M(i) values stay 2-digit positive integers. */
  baseMidiRef: number;
  scaleLabel: string;
}

export interface SoundFuncConfig {
  topTitle: string;
  showBpm: boolean;
  showFormulas: boolean;
  showWatermark: boolean;
  watermark: string;
  aspect: CanvasAspect;
  graphTheme: SoundFuncTheme;
  canvasBgColor: string;
  textColor: string;
  accentColor: string;
  cameraMode: CameraMode;
  cameraZoom: number;
  synthTimbre: SynthTimbre;
  audioMixMode: AudioMixMode;
  drumMode: DrumMode;
  soundEnabled: boolean;
  soundVol: number;
  originalVol: number;
  loopPlayback: boolean;
  playbackSpeed: number;
  // Extraction & quantization controls
  bpmOverride: number; // 0 = auto detect
  stepsPerBeat: 2 | 4;
  sensitivity: number; // 20..90 noise gate %
  scaleSnap: boolean;
  clipStartSec: number;
  clipDurationSec: number;
  ytUrl: string;
  // Free Formula (Sound Factory mode)
  freeFormulaCode: string;
  freeFormulaDurationSec: number;
}

export interface SoundFuncPresetMeta {
  id: string;
  label: string;
  bpm: number;
  buildScore: () => SoundScore;
}

export interface FormulaPresetMeta {
  id: string;
  label: string;
  title: string;
  durationSec: number;
  code: string;
}

export interface FormulaToken {
  text: string;
  isActive: (evalState: FormulaEvalState) => boolean;
}

export interface FormulaLine {
  id: string;
  tokens: FormulaToken[];
}

export interface FormulaEvalState {
  stepPos: number;
  stepIndex: number;
  v: number;
  melodyActive: boolean;
  melodyCode: number;
  chunkIndex: number;
  bassSpanIndex: number;
  bassActive: boolean;
  bassCode: number;
  activeSpanIds?: Set<number>;
}

export interface CompiledFormulaModel {
  kind: EngineWorkMode;
  score: SoundScore;
  totalBeats: number;
  halfSpanX: number;
  scaleY: number;
  drumMode: DrumMode;
  chunks: Array<{
    startStep: number;
    endStep: number;
    digitsLiteral: string;
    codes: number[];
  }>;
  melodyBaseShift: number;
  evalY: (x: number) => number | null;
  evalY2: (x: number) => number | null;
  evalDrumY?: (x: number) => number | null;
  evalRawY?: (x: number) => number | null;
  evalRawY2?: (x: number) => number | null;
  evalStateAt: (x: number) => FormulaEvalState;
  getFormulaLinesAt: (state: FormulaEvalState) => FormulaLine[];
  getStepRangeX: (stepIndex: number) => { xStart: number; xEnd: number };
  timeToX: (timeSec: number) => number;
  getDurationSec: () => number;
}

export interface SoundFuncProgressSnapshot {
  currentTime: number;
  duration: number;
  currentStep: number;
  activeMelodyMidi: number | null;
  activeBassMidi: number | null;
  bpm: number;
  totalSteps: number;
}

export interface SoundFuncSnapshot {
  hasTrack: boolean;
  hasAudioBuffer: boolean;
  mode: EngineWorkMode;
  sourceKind: SourceKind;
  trackName: string;
  bpm: number;
  halfSpanX: number;
  totalSteps: number;
  stepsPerBeat: 2 | 4;
  currentStep: number;
  activeMelodyMidi: number | null;
  activeBassMidi: number | null;
  scaleLabel: string;
  audioDurationTotalSec: number;
  activeViewTab: StageTab;
  playing: boolean;
  currentTime: number;
  duration: number;
  exporting: boolean;
  exportProgress: number;
  exportMessage: string;
  hasExportedCurrent: boolean;
  needsReanalyze: boolean;
  formulaError: string | null;
  youtubeApiAvailable: boolean | null;
  ytLoading: boolean;
  analyzing: boolean;
  isTabCapturing: boolean;
  tabCaptureSec: number;
  ytVideoTitle: string;
  ytVideoDurationSec: number;
  feedback: string;
  feedbackError: boolean;
  score: SoundScore | null;
}
