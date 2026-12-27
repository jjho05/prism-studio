import type { ResolvedTheme } from '../../../shared/theme';
import { computeGifBox, exportAnimatedGifPipeline } from '../../../shared/gifEncoder';
import {
  getExportResolution,
  getStoredVideoQuality,
  triggerBlobDownload,
} from '../../../shared/videoExportCore';
import type {
  CompiledFormulaModel,
  EngineWorkMode,
  SoundFuncConfig,
  SoundFuncProgressSnapshot,
  SoundFuncSnapshot,
  SoundScore,
  SourceKind,
  StageTab,
  VideoFormat,
} from '../types/soundfunc';
import { analyzeAudioBufferToScore } from './audioAnalyzer';
import {
  compileFreeFormulaModel,
  compileSoundScore,
  scoreToEditableFormulaText,
} from './formulaCompiler';
import { parseMidiBufferToScore } from './midiParser';
import { FORMULA_PRESETS, generateRandomMathFormula, SOUNDFUNC_PRESETS } from './presets';
import { renderSoundFuncFrame } from './renderer2d';
import {
  closeSoundFuncLiveAudio,
  LiveScoreAudioController,
  renderSoundFuncAudioOffline,
  synthesizeFreeFormulaAudioBuffer,
  unlockSoundFuncLiveAudio,
} from './synthEngine';
import { exportSoundFuncVideo } from './videoExport';
import { encodeAudioBufferToWavBlob } from './wavEncoder';

export const SOUNDFUNC_INITIAL_CONFIG: SoundFuncConfig = {
  topTitle: 'math functions you can hear',
  showBpm: true,
  showFormulas: true,
  showWatermark: true,
  watermark: '@soundfunc.studio',
  aspect: '9:16',
  graphTheme: 'paper',
  canvasBgColor: 'auto',
  textColor: 'auto',
  accentColor: 'auto',
  cameraMode: 'overview',
  cameraZoom: 1.0,
  synthTimbre: 'dreamy',
  audioMixMode: 'synth',
  drumMode: 'off',
  soundEnabled: true,
  soundVol: 82,
  originalVol: 75,
  loopPlayback: true,
  playbackSpeed: 1.0,
  bpmOverride: 0,
  stepsPerBeat: 2,
  sensitivity: 58,
  scaleSnap: true,
  clipStartSec: 0,
  clipDurationSec: 16,
  ytUrl: '',
  freeFormulaCode: FORMULA_PRESETS[0]?.code || 'y = tan(x^3/20)',
  freeFormulaDurationSec: FORMULA_PRESETS[0]?.durationSec || 7.5,
};

type Listener = (snap: SoundFuncSnapshot) => void;

export class SoundFuncStudioEngine {
  private config: SoundFuncConfig;
  private resolvedTheme: ResolvedTheme = 'dark';
  private score: SoundScore | null = null;
  private model: CompiledFormulaModel | null = null;
  private mode: EngineWorkMode = 'score';

  private rawAudioBuffer: AudioBuffer | null = null;
  private rawMidiBuffer: ArrayBuffer | null = null;
  private formulaAudioBuffer: AudioBuffer | null = null;
  private sourceKind: SourceKind = 'preset';
  private trackName = '';
  private audioDurationTotalSec = 0;

  private activeViewTab: StageTab = 'simulation';
  private playing = false;
  private currentTime = 0;
  private exporting = false;
  private exportProgress = 0;
  private exportMessage = '';
  private exportAborted = false;
  private hasExportedCurrent = false;
  private needsReanalyze = false;
  private formulaError: string | null = null;

  private youtubeApiAvailable: boolean | null = null;
  private ytInfoAvailable: boolean | null = null;
  private ytLoading = false;
  private analyzing = false;
  private ytVideoTitle = '';
  private ytVideoDurationSec = 0;
  private ytLastInfoUrl = '';
  private loadSeq = 0;
  private analyzedClipStartSec = 0;

  private isTabCapturing = false;
  private tabCaptureSec = 0;
  private tabCaptureSeq = 0;
  private tabRecorder: MediaRecorder | null = null;
  private tabStream: MediaStream | null = null;
  private tabTimerId: number | null = null;

  private feedback = '';
  private feedbackError = false;
  private feedbackTimerId: number | null = null;
  private formulaRebuildTimerId: number | null = null;
  private reanalyzeTimerId: number | null = null;
  private disposed = false;

  private displayCanvas: HTMLCanvasElement | null = null;
  private displayW = 1080;
  private displayH = 1920;

  private rafId: number | null = null;
  private lastTickMs = 0;
  private readonly audioCtrl = new LiveScoreAudioController();
  private readonly listeners = new Set<Listener>();
  private readonly progressListeners = new Set<(progress: SoundFuncProgressSnapshot) => void>();

  constructor(initialConfig: SoundFuncConfig) {
    this.config = { ...initialConfig };
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  subscribeProgress(fn: (progress: SoundFuncProgressSnapshot) => void): () => void {
    this.progressListeners.add(fn);
    fn(this.buildProgressSnapshot());
    return () => {
      this.progressListeners.delete(fn);
    };
  }

  private buildProgressSnapshot(): SoundFuncProgressSnapshot {
    const dur = this.model ? this.model.getDurationSec() : 0;
    const curX = this.model ? this.model.timeToX(this.currentTime) : 0;
    const ev = this.model ? this.model.evalStateAt(curX) : null;
    const activeBassMidi =
      ev && ev.bassSpanIndex >= 0 && this.score
        ? (this.score.bassSpans[ev.bassSpanIndex]?.midi ?? null)
        : null;
    const activeMelodyMidi =
      ev && this.score && this.mode === 'score'
        ? (this.score.melodyMidi[ev.stepIndex] ?? null)
        : null;
    return {
      currentTime: this.currentTime,
      duration: dur,
      currentStep: ev?.stepIndex ?? 0,
      activeMelodyMidi,
      activeBassMidi,
      bpm: this.score?.bpm ?? 0,
      totalSteps: this.score?.totalSteps ?? 0,
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) fn(snap);
    this.emitProgress();
  }

  private emitProgress(): void {
    if (this.progressListeners.size === 0) return;
    const progress = this.buildProgressSnapshot();
    for (const fn of this.progressListeners) fn(progress);
  }

  getConfig(): SoundFuncConfig {
    return { ...this.config };
  }

  getSnapshot(): SoundFuncSnapshot {
    const progress = this.buildProgressSnapshot();

    return {
      hasTrack: Boolean(this.score && this.model),
      hasAudioBuffer: Boolean(this.rawAudioBuffer),
      mode: this.mode,
      sourceKind: this.sourceKind,
      trackName: this.trackName,
      bpm: progress.bpm,
      halfSpanX: this.model?.halfSpanX ?? 8,
      totalSteps: progress.totalSteps,
      stepsPerBeat: this.score?.stepsPerBeat ?? this.config.stepsPerBeat,
      currentStep: progress.currentStep,
      activeMelodyMidi: progress.activeMelodyMidi,
      activeBassMidi: progress.activeBassMidi,
      scaleLabel: this.score?.scaleLabel ?? '',
      audioDurationTotalSec: this.audioDurationTotalSec,
      activeViewTab: this.activeViewTab,
      playing: this.playing,
      currentTime: progress.currentTime,
      duration: progress.duration,
      exporting: this.exporting,
      exportProgress: this.exportProgress,
      exportMessage: this.exportMessage,
      hasExportedCurrent: this.hasExportedCurrent,
      needsReanalyze: this.needsReanalyze,
      formulaError: this.formulaError,
      youtubeApiAvailable: this.youtubeApiAvailable,
      ytLoading: this.ytLoading,
      analyzing: this.analyzing,
      isTabCapturing: this.isTabCapturing,
      tabCaptureSec: this.tabCaptureSec,
      ytVideoTitle: this.ytVideoTitle,
      ytVideoDurationSec: this.ytVideoDurationSec,
      feedback: this.feedback,
      feedbackError: this.feedbackError,
      score: this.score,
    };
  }

  reportNotice(msg: string, isError: boolean): void {
    this.feedback = msg;
    this.feedbackError = isError;
    if (this.feedbackTimerId !== null) window.clearTimeout(this.feedbackTimerId);
    if (msg && !isError) {
      this.feedbackTimerId = window.setTimeout(() => {
        this.feedbackTimerId = null;
        if (this.feedback === msg && !this.feedbackError) {
          this.feedback = '';
          this.emit();
        }
      }, 4200);
    }
    this.emit();
  }

  setResolvedTheme(theme: ResolvedTheme): void {
    if (this.resolvedTheme === theme) return;
    this.resolvedTheme = theme;
    this.renderNow();
  }

  attachDisplayCanvas(canvas: HTMLCanvasElement): void {
    this.disposed = false;
    this.displayCanvas = canvas;
    this.displayCanvas.width = this.displayW;
    this.displayCanvas.height = this.displayH;
    this.renderNow();
  }

  detachDisplayCanvas(): void {
    this.displayCanvas = null;
  }

  resizeDisplayCanvas(w: number, h: number): void {
    this.displayW = w;
    this.displayH = h;
    if (this.displayCanvas) {
      this.displayCanvas.width = w;
      this.displayCanvas.height = h;
    }
    this.renderNow();
  }

  setViewTab(tab: StageTab): void {
    if (this.mode === 'formula' && tab === 'editor') return;
    this.activeViewTab = tab;
    this.emit();
    this.renderNow();
  }

  private rebuildFormulaAudioBuffer(): void {
    if (this.formulaRebuildTimerId !== null) {
      window.clearTimeout(this.formulaRebuildTimerId);
      this.formulaRebuildTimerId = null;
    }
    if (!this.model || this.model.kind !== 'formula') {
      this.formulaAudioBuffer = null;
      return;
    }
    try {
      const speed = Math.max(0.25, this.config.playbackSpeed);
      this.formulaAudioBuffer = synthesizeFreeFormulaAudioBuffer({
        model: this.model,
        timbre: this.config.synthTimbre,
        volumePct: this.config.soundVol,
        durationSec: this.model.getDurationSec() / speed,
        sampleRate: 48000,
      });
    } catch {
      this.formulaAudioBuffer = null;
    }
  }

  private scheduleFormulaAudioRebuild(stopActiveStream = false): void {
    this.formulaAudioBuffer = null;
    if (stopActiveStream && this.playing) {
      this.audioCtrl.stopAll();
    }
    if (this.formulaRebuildTimerId !== null) window.clearTimeout(this.formulaRebuildTimerId);
    this.formulaRebuildTimerId = window.setTimeout(() => {
      this.formulaRebuildTimerId = null;
      this.rebuildFormulaAudioBuffer();
      if (this.playing) this.syncStreamAudioAtCurrentTime();
    }, 120);
  }

  updateConfig(patch: Partial<SoundFuncConfig>): void {
    if (this.exporting) return;
    const prev = this.config;
    this.config = { ...this.config, ...patch };

    const extractionChanged =
      (patch.bpmOverride !== undefined && patch.bpmOverride !== prev.bpmOverride) ||
      (patch.stepsPerBeat !== undefined && patch.stepsPerBeat !== prev.stepsPerBeat) ||
      (patch.sensitivity !== undefined && patch.sensitivity !== prev.sensitivity) ||
      (patch.scaleSnap !== undefined && patch.scaleSnap !== prev.scaleSnap) ||
      (patch.clipStartSec !== undefined && patch.clipStartSec !== prev.clipStartSec) ||
      (patch.clipDurationSec !== undefined && patch.clipDurationSec !== prev.clipDurationSec);

    if (extractionChanged && (this.rawAudioBuffer || this.rawMidiBuffer)) {
      this.needsReanalyze = true;
    }

    const outputAffectingKeys: Array<keyof SoundFuncConfig> = [
      'topTitle',
      'showBpm',
      'showFormulas',
      'showWatermark',
      'watermark',
      'aspect',
      'graphTheme',
      'canvasBgColor',
      'textColor',
      'accentColor',
      'cameraMode',
      'cameraZoom',
      'synthTimbre',
      'audioMixMode',
      'drumMode',
      'soundEnabled',
      'soundVol',
      'originalVol',
      'playbackSpeed',
      'freeFormulaCode',
      'freeFormulaDurationSec',
    ];
    if (
      this.score &&
      this.model &&
      outputAffectingKeys.some((k) => patch[k] !== undefined && patch[k] !== prev[k])
    ) {
      this.hasExportedCurrent = false;
    }

    if (patch.drumMode !== undefined && patch.drumMode !== prev.drumMode && this.mode === 'score' && this.score) {
      this.model = compileSoundScore(this.score, this.config.drumMode);
      this.hasExportedCurrent = false;
    }

    if (
      this.mode === 'formula' &&
      patch.freeFormulaDurationSec !== undefined &&
      patch.freeFormulaDurationSec !== prev.freeFormulaDurationSec
    ) {
      const compiled = compileFreeFormulaModel({
        code: this.config.freeFormulaCode,
        title: this.config.topTitle || 'math functions you can hear',
        durationSec: this.config.freeFormulaDurationSec,
        subtitle: this.trackName || 'Fórmula Libre',
        scoreId: this.score?.id,
      });
      if (compiled.model) {
        this.model = compiled.model;
        this.score = compiled.model.score;
        this.currentTime = Math.min(this.currentTime, this.model.getDurationSec());
        this.scheduleFormulaAudioRebuild();
      }
    }

    const formulaTimbreOrSpeedChanged =
      (patch.synthTimbre !== undefined && patch.synthTimbre !== prev.synthTimbre) ||
      (patch.playbackSpeed !== undefined && patch.playbackSpeed !== prev.playbackSpeed);
    const formulaVolChanged = patch.soundVol !== undefined && patch.soundVol !== prev.soundVol;

    if (this.mode === 'formula' && (formulaTimbreOrSpeedChanged || formulaVolChanged)) {
      this.scheduleFormulaAudioRebuild(formulaTimbreOrSpeedChanged);
    } else if (patch.playbackSpeed !== undefined && this.playing) {
      this.syncStreamAudioAtCurrentTime();
    }

    if (
      this.mode === 'score' &&
      (patch.audioMixMode !== undefined ||
        patch.originalVol !== undefined ||
        patch.soundEnabled !== undefined)
    ) {
      const gain =
        !this.config.soundEnabled || this.config.audioMixMode === 'synth'
          ? 0
          : (this.config.originalVol / 100) * (this.config.audioMixMode === 'blend' ? 0.52 : 0.92);
      this.audioCtrl.updateStreamGain(gain);
      if (this.playing && patch.audioMixMode !== undefined && patch.audioMixMode !== prev.audioMixMode) {
        this.syncStreamAudioAtCurrentTime();
      }
    }

    this.emit();
    this.renderNow();
  }

  async checkYoutubeApi(force = false): Promise<void> {
    if (!force && this.youtubeApiAvailable === true) return;
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    const isLocalHost =
      host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
    const hasMetaFlag =
      typeof document !== 'undefined' &&
      Boolean(document.querySelector('meta[name="prism-yt-api"][content="1"]'));
    if (!isLocalHost || (!force && !hasMetaFlag)) {
      this.youtubeApiAvailable = false;
      this.ytInfoAvailable = false;
      this.emit();
      return;
    }
    const ctrl = new AbortController();
    const tid = window.setTimeout(() => ctrl.abort(), 1400);
    try {
      const resp = await fetch('/api/yt-status', { signal: ctrl.signal, cache: 'no-store' });
      const ct = resp.headers.get('content-type') || '';
      if (!resp.ok || !ct.includes('application/json')) {
        this.youtubeApiAvailable = false;
        this.ytInfoAvailable = false;
      } else {
        const data = (await resp.json()) as { ok?: boolean; ytDlp?: boolean };
        this.youtubeApiAvailable = Boolean(data.ok);
        this.ytInfoAvailable = Boolean(data.ytDlp ?? data.ok);
      }
    } catch {
      this.youtubeApiAvailable = false;
      this.ytInfoAvailable = false;
    } finally {
      window.clearTimeout(tid);
      this.emit();
    }
  }

  private applyCompiledScore(score: SoundScore, autoPlay = true): void {
    this.stopPlaybackLoop();
    this.audioCtrl.stopAll();
    this.mode = 'score';
    this.formulaAudioBuffer = null;
    this.formulaError = null;
    this.score = score;
    this.model = compileSoundScore(score, this.config.drumMode);
    this.currentTime = 0;
    this.hasExportedCurrent = false;
    this.needsReanalyze = false;
    this.activeViewTab = 'simulation';
    this.emit();
    this.renderNow();
    if (autoPlay) {
      this.startPlayback();
    }
  }

  loadPreset(id: string): void {
    if (this.exporting) return;
    this.loadSeq++;
    const meta = SOUNDFUNC_PRESETS.find((p) => p.id === id) || SOUNDFUNC_PRESETS[0];
    this.rawAudioBuffer = null;
    this.rawMidiBuffer = null;
    this.sourceKind = 'preset';
    this.trackName = meta.label;
    this.audioDurationTotalSec = 0;
    this.ytVideoTitle = '';
    this.ytVideoDurationSec = 0;
    this.ytLastInfoUrl = '';
    this.config = {
      ...this.config,
      bpmOverride: 0,
      audioMixMode: 'synth',
      topTitle: meta.buildScore().title,
    };
    this.feedback = '';
    this.feedbackError = false;
    this.applyCompiledScore(meta.buildScore(), true);
  }

  loadFormulaPreset(id: string): void {
    if (this.exporting) return;
    const preset = FORMULA_PRESETS.find((p) => p.id === id) || FORMULA_PRESETS[0];
    if (!preset) return;
    this.loadSeq++;
    unlockSoundFuncLiveAudio();
    this.config = {
      ...this.config,
      freeFormulaCode: preset.code,
      freeFormulaDurationSec: preset.durationSec,
      topTitle: preset.title,
    };
    this.applyFreeFormula(preset.code, preset.label);
  }

  randomizeFormula(): void {
    if (this.exporting) return;
    unlockSoundFuncLiveAudio();
    const code = generateRandomMathFormula();
    this.config = {
      ...this.config,
      freeFormulaCode: code,
      topTitle: 'math functions you can hear',
    };
    this.applyFreeFormula(code, 'Fórmula Aleatoria');
  }

  openScoreInFormulaEditor(): void {
    if (this.exporting) return;
    if (!this.score) return;
    unlockSoundFuncLiveAudio();
    const code = scoreToEditableFormulaText(this.score);
    const dur = Number(Math.max(4, Math.min(24, this.model?.getDurationSec() || 10)).toFixed(1));
    this.config = {
      ...this.config,
      freeFormulaCode: code,
      freeFormulaDurationSec: dur,
    };
    this.applyFreeFormula(code, `${this.trackName || 'Secuencia'} (Fórmula)`);
  }

  applyFreeFormula(rawCode: string, customLabel = 'Fórmula Libre'): void {
    if (this.exporting) return;
    unlockSoundFuncLiveAudio();
    this.config = { ...this.config, freeFormulaCode: rawCode };

    const compiled = compileFreeFormulaModel({
      code: rawCode,
      title: this.config.topTitle || 'math functions you can hear',
      durationSec: this.config.freeFormulaDurationSec,
      subtitle: customLabel,
    });

    if (compiled.error || !compiled.model) {
      this.formulaError = compiled.error || 'Error de sintaxis en la ecuación.';
      this.feedback = this.formulaError;
      this.feedbackError = true;
      this.emit();
      return;
    }

    this.stopPlaybackLoop();
    this.audioCtrl.stopAll();
    this.loadSeq++;
    this.rawAudioBuffer = null;
    this.rawMidiBuffer = null;
    this.mode = 'formula';
    this.sourceKind = 'formula';
    this.trackName = customLabel;
    this.audioDurationTotalSec = 0;
    this.formulaError = null;
    this.model = compiled.model;
    this.score = compiled.model.score;
    this.currentTime = 0;
    this.hasExportedCurrent = false;
    this.needsReanalyze = false;
    this.activeViewTab = 'simulation';
    this.feedback = '';
    this.feedbackError = false;
    this.rebuildFormulaAudioBuffer();
    this.emit();
    this.renderNow();
    this.startPlayback();
  }

  async loadFile(file: File): Promise<void> {
    if (this.exporting) return;
    unlockSoundFuncLiveAudio();
    const name = file.name || 'archivo';
    if (/\.(mid|midi)$/i.test(name)) {
      await this.loadMidiFile(file);
      return;
    }
    await this.loadAudioOrVideoFile(file);
  }

  private async loadMidiFile(file: File): Promise<void> {
    const seq = ++this.loadSeq;
    this.analyzing = true;
    this.feedback = 'Procesando archivo MIDI...';
    this.feedbackError = false;
    this.emit();

    try {
      const buf = await file.arrayBuffer();
      if (seq !== this.loadSeq || this.exporting) return;
      const { score, totalAudioSec } = parseMidiBufferToScore({
        buffer: buf,
        fileName: file.name,
        stepsPerBeat: this.config.stepsPerBeat,
        bpmOverride: this.config.bpmOverride,
        startSec: this.config.clipStartSec,
        durationSec: this.config.clipDurationSec,
      });
      this.rawAudioBuffer = null;
      this.rawMidiBuffer = buf;
      this.sourceKind = 'midi';
      this.trackName = file.name;
      this.audioDurationTotalSec = totalAudioSec;
      this.config = { ...this.config, audioMixMode: 'synth' };
      this.feedback = `MIDI compilado: ${score.totalSteps} pasos a ${score.bpm} BPM`;
      this.feedbackError = false;
      this.applyCompiledScore(score, true);
    } catch (err) {
      if (seq !== this.loadSeq) return;
      this.feedback = err instanceof Error ? err.message : 'No se pudo leer el archivo MIDI.';
      this.feedbackError = true;
    } finally {
      if (seq === this.loadSeq) {
        this.analyzing = false;
        this.emit();
      }
    }
  }

  private async decodeArrayBuffer(buffer: ArrayBuffer): Promise<AudioBuffer> {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) throw new Error('Web Audio API no disponible en este navegador.');
    const ctx = new Ctor();
    try {
      return await ctx.decodeAudioData(buffer.slice(0));
    } finally {
      await ctx.close().catch(() => {});
    }
  }

  private async loadAudioOrVideoFile(file: File): Promise<void> {
    const seq = ++this.loadSeq;
    this.analyzing = true;
    this.feedback = `Decodificando y analizando "${file.name}"...`;
    this.feedbackError = false;
    this.emit();

    try {
      const arrBuf = await file.arrayBuffer();
      if (seq !== this.loadSeq || this.exporting) return;
      const audioBuf = await this.decodeArrayBuffer(arrBuf);
      if (seq !== this.loadSeq || this.exporting) return;
      this.ingestDecodedAudioBuffer(audioBuf, 'audio', file.name);
    } catch (err) {
      if (seq !== this.loadSeq) return;
      this.feedback =
        err instanceof Error
          ? `No se pudo decodificar el audio (${err.message}). Usa MP3, WAV, M4A, MP4 o MIDI.`
          : 'Error decodificando el archivo de audio.';
      this.feedbackError = true;
      this.analyzing = false;
      this.emit();
    }
  }

  private ingestDecodedAudioBuffer(
    audioBuf: AudioBuffer,
    kind: SourceKind,
    name: string,
    alreadySliced = false,
  ): void {
    this.rawAudioBuffer = audioBuf;
    this.rawMidiBuffer = null;
    this.sourceKind = kind;
    this.trackName = name;
    this.audioDurationTotalSec = audioBuf.duration;

    const clipStart = alreadySliced ? 0 : Math.min(Math.max(0, this.config.clipStartSec), Math.max(0, audioBuf.duration - 2));
    const clipDur = Math.min(this.config.clipDurationSec, Math.max(4, audioBuf.duration - clipStart));
    this.analyzedClipStartSec = clipStart;

    if (alreadySliced) {
      this.config = { ...this.config, clipDurationSec: Math.round(clipDur * 10) / 10 };
    }

    const { score, detectedBpm } = analyzeAudioBufferToScore({
      audioBuffer: audioBuf,
      sourceKind: kind,
      sourceName: name,
      startSec: clipStart,
      durationSec: clipDur,
      stepsPerBeat: this.config.stepsPerBeat,
      bpmOverride: this.config.bpmOverride,
      sensitivity: this.config.sensitivity,
      scaleSnap: this.config.scaleSnap,
    });

    this.analyzing = false;
    this.feedback = `Extraído (${detectedBpm} BPM · ${score.scaleLabel}). Puedes afinar notas en Piano Roll o probar Mezcla.`;
    this.feedbackError = false;
    this.applyCompiledScore(score, true);
  }

  reanalyzeSource(): void {
    if (this.exporting || this.analyzing) return;
    if (this.rawMidiBuffer) {
      this.analyzing = true;
      this.emit();
      try {
        const { score } = parseMidiBufferToScore({
          buffer: this.rawMidiBuffer,
          fileName: this.trackName || 'track.mid',
          stepsPerBeat: this.config.stepsPerBeat,
          bpmOverride: this.config.bpmOverride,
          startSec: this.config.clipStartSec,
          durationSec: this.config.clipDurationSec,
        });
        this.feedback = `MIDI actualizado (${score.totalSteps} pasos · ${score.bpm} BPM).`;
        this.feedbackError = false;
        this.applyCompiledScore(score, true);
      } catch (err) {
        this.feedback = err instanceof Error ? err.message : 'Error recalculando MIDI.';
        this.feedbackError = true;
      } finally {
        this.analyzing = false;
        this.emit();
      }
      return;
    }
    if (!this.rawAudioBuffer) return;

    const seq = ++this.loadSeq;
    const bufRef = this.rawAudioBuffer;
    if (this.reanalyzeTimerId !== null) {
      window.clearTimeout(this.reanalyzeTimerId);
      this.reanalyzeTimerId = null;
    }
    this.analyzing = true;
    this.emit();
    this.reanalyzeTimerId = window.setTimeout(() => {
      this.reanalyzeTimerId = null;
      if (seq !== this.loadSeq || this.rawAudioBuffer !== bufRef || this.exporting) return;
      try {
        if (!this.rawAudioBuffer) return;
        const start =
          this.sourceKind === 'youtube' || this.sourceKind === 'tab_capture'
            ? 0
            : Math.min(this.config.clipStartSec, Math.max(0, this.rawAudioBuffer.duration - 2));
        const dur = Math.min(this.config.clipDurationSec, Math.max(4, this.rawAudioBuffer.duration - start));
        this.analyzedClipStartSec = start;
        const { score, detectedBpm } = analyzeAudioBufferToScore({
          audioBuffer: this.rawAudioBuffer,
          sourceKind: this.sourceKind,
          sourceName: this.trackName,
          startSec: start,
          durationSec: dur,
          stepsPerBeat: this.config.stepsPerBeat,
          bpmOverride: this.config.bpmOverride,
          sensitivity: this.config.sensitivity,
          scaleSnap: this.config.scaleSnap,
        });
        this.feedback = `Análisis actualizado (${this.config.bpmOverride > 0 ? this.config.bpmOverride : detectedBpm} BPM · ${score.scaleLabel}).`;
        this.feedbackError = false;
        this.applyCompiledScore(score, true);
      } catch (err) {
        if (seq !== this.loadSeq) return;
        this.feedback = err instanceof Error ? err.message : 'Error reanalizando audio.';
        this.feedbackError = true;
      } finally {
        if (seq === this.loadSeq) {
          this.analyzing = false;
          this.emit();
        }
      }
    }, 16);
  }

  async fetchYoutubeInfo(url: string): Promise<void> {
    if (this.exporting) return;
    const trimmed = url.trim();
    if (!trimmed) {
      this.reportNotice('Pega un enlace válido de YouTube.', true);
      return;
    }
    const seq = ++this.loadSeq;
    await this.checkYoutubeApi(true);
    if (seq !== this.loadSeq || this.exporting) return;
    if (!this.ytInfoAvailable) {
      this.reportNotice(
        'Para consultar links de YouTube directo abre Prism Studio en local con python3 iniciar.py. En navegador puro usa "Capturar pestaña" o arrastra MP3/MP4.',
        true,
      );
      return;
    }

    this.ytLoading = true;
    this.feedback = 'Consultando metadatos de YouTube...';
    this.feedbackError = false;
    this.emit();

    try {
      const resp = await fetch('/api/yt-info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      if (seq !== this.loadSeq) return;
      const data = (await resp.json()) as {
        ok?: boolean;
        title?: string;
        duration?: number;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'No se pudo consultar el video.');
      }
      if (seq !== this.loadSeq) return;
      this.ytVideoTitle = data.title || 'YouTube Audio';
      this.ytVideoDurationSec = Number(data.duration || 0);
      this.ytLastInfoUrl = trimmed;
      this.config = { ...this.config, ytUrl: trimmed };
      this.feedback = `Listo: "${this.ytVideoTitle}" (${Math.round(this.ytVideoDurationSec)}s). Ajusta inicio/duración y extrae.`;
      this.feedbackError = false;
    } catch (err) {
      if (seq !== this.loadSeq) return;
      this.feedback = err instanceof Error ? err.message : 'Error consultando YouTube.';
      this.feedbackError = true;
    } finally {
      if (seq === this.loadSeq) {
        this.ytLoading = false;
        this.emit();
      }
    }
  }

  async loadYoutubeAudio(url: string): Promise<void> {
    if (this.exporting) return;
    const trimmed = url.trim();
    if (!trimmed) {
      this.reportNotice('Pega un enlace de YouTube antes de extraer.', true);
      return;
    }
    const seq = ++this.loadSeq;
    unlockSoundFuncLiveAudio();
    await this.checkYoutubeApi(true);
    if (seq !== this.loadSeq || this.exporting) return;
    if (!this.youtubeApiAvailable) {
      this.reportNotice(
        'Extractor YouTube no disponible en este servidor estático. Ábrelo localmente con iniciar.py o usa Capturar pestaña.',
        true,
      );
      return;
    }

    if (trimmed !== this.ytLastInfoUrl) {
      this.ytVideoTitle = '';
      this.ytVideoDurationSec = 0;
      this.ytLastInfoUrl = '';
    }
    this.ytLoading = true;
    this.analyzing = true;
    this.config = { ...this.config, ytUrl: trimmed };
    this.feedback = `Extrayendo tramo de YouTube (${this.config.clipStartSec}s · ${this.config.clipDurationSec}s)...`;
    this.feedbackError = false;
    this.emit();

    try {
      const resp = await fetch('/api/yt-audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: trimmed,
          startSec: this.config.clipStartSec,
          durationSec: this.config.clipDurationSec,
        }),
      });
      if (seq !== this.loadSeq) return;
      if (!resp.ok) {
        let errMsg = 'Error descargando audio de YouTube.';
        try {
          const errData = (await resp.json()) as { error?: string };
          if (errData.error) errMsg = errData.error;
        } catch {
          // ignore
        }
        throw new Error(errMsg);
      }

      const wavBuf = await resp.arrayBuffer();
      const audioBuf = await this.decodeArrayBuffer(wavBuf);
      if (seq !== this.loadSeq || this.exporting) return;
      const label = this.ytVideoTitle || 'Clip de YouTube';
      this.ytLoading = false;
      this.ingestDecodedAudioBuffer(audioBuf, 'youtube', label, true);
    } catch (err) {
      if (seq !== this.loadSeq) return;
      this.ytLoading = false;
      this.analyzing = false;
      this.feedback = err instanceof Error ? err.message : 'Error extrayendo audio de YouTube.';
      this.feedbackError = true;
      this.emit();
    }
  }

  async startTabCapture(): Promise<void> {
    if (this.exporting || this.ytLoading) return;
    if (this.isTabCapturing) {
      this.stopTabCapture();
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      this.reportNotice('Tu navegador no soporta captura de audio de pestaña.', true);
      return;
    }
    unlockSoundFuncLiveAudio();

    const startSeq = ++this.tabCaptureSeq;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { width: 160, height: 90, frameRate: 5 },
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      if (startSeq !== this.tabCaptureSeq || this.disposed) {
        stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // ignore
          }
        });
        return;
      }
      this.tabStream = stream;

      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        this.cleanupTabStream();
        this.reportNotice(
          'No se compartió audio. Al elegir la pestaña de YouTube activa la casilla "Compartir audio de la pestaña".',
          true,
        );
        return;
      }

      const captureToken = startSeq;
      const audioOnlyStream = new MediaStream(audioTracks);
      const recorder = new MediaRecorder(audioOnlyStream);
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onerror = () => {
        this.cleanupTabStream();
        if (captureToken === this.tabCaptureSeq) {
          this.reportNotice('Error capturando el audio de la pestaña.', true);
        }
      };

      recorder.onstop = async () => {
        this.cleanupTabStream();
        if (captureToken !== this.tabCaptureSeq) return;
        if (chunks.length === 0) {
          this.reportNotice('No se grabó audio suficiente de la pestaña.', true);
          return;
        }
        this.analyzing = true;
        this.feedback = 'Analizando captura de pestaña...';
        this.feedbackError = false;
        this.emit();
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          const ab = await blob.arrayBuffer();
          if (captureToken !== this.tabCaptureSeq) return;
          const decoded = await this.decodeArrayBuffer(ab);
          if (captureToken !== this.tabCaptureSeq) return;
          this.ingestDecodedAudioBuffer(decoded, 'tab_capture', 'Captura de pestaña (YouTube)', true);
        } catch (err) {
          if (captureToken !== this.tabCaptureSeq) return;
          this.analyzing = false;
          this.feedback = err instanceof Error ? err.message : 'Error decodificando captura.';
          this.feedbackError = true;
          this.emit();
        }
      };

      audioTracks[0].onended = () => {
        if (this.isTabCapturing) this.stopTabCapture();
      };

      this.tabRecorder = recorder;
      this.isTabCapturing = true;
      this.tabCaptureSec = 0;
      this.feedback = 'Grabando audio de pestaña… pulsa "Detener captura" al terminar (máx 24s).';
      this.feedbackError = false;
      recorder.start(250);

      this.tabTimerId = window.setInterval(() => {
        this.tabCaptureSec += 1;
        this.emit();
        if (this.tabCaptureSec >= 24) {
          this.stopTabCapture();
        }
      }, 1000);
      this.emit();
    } catch (err) {
      this.cleanupTabStream();
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        this.reportNotice('Captura de pestaña cancelada.', false);
      } else {
        this.reportNotice(err instanceof Error ? err.message : 'Error iniciando captura.', true);
      }
    }
  }

  stopTabCapture(): void {
    try {
      if (this.tabRecorder && this.tabRecorder.state !== 'inactive') {
        this.tabRecorder.stop();
        return;
      }
    } catch {
      // ignore
    }
    this.cleanupTabStream();
  }

  private cleanupTabStream(): void {
    if (this.tabTimerId !== null) {
      window.clearInterval(this.tabTimerId);
      this.tabTimerId = null;
    }
    if (this.tabStream) {
      this.tabStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      this.tabStream = null;
    }
    this.tabRecorder = null;
    this.isTabCapturing = false;
    this.tabCaptureSec = 0;
    this.emit();
  }

  private clearTimers(): void {
    if (this.feedbackTimerId !== null) {
      window.clearTimeout(this.feedbackTimerId);
      this.feedbackTimerId = null;
    }
    if (this.formulaRebuildTimerId !== null) {
      window.clearTimeout(this.formulaRebuildTimerId);
      this.formulaRebuildTimerId = null;
    }
    if (this.reanalyzeTimerId !== null) {
      window.clearTimeout(this.reanalyzeTimerId);
      this.reanalyzeTimerId = null;
    }
  }

  clearSource(): void {
    this.loadSeq++;
    this.tabCaptureSeq++;
    this.clearTimers();
    this.stopPlaybackLoop();
    this.stopTabCapture();
    this.audioCtrl.stopAll();
    this.score = null;
    this.model = null;
    this.rawAudioBuffer = null;
    this.rawMidiBuffer = null;
    this.formulaAudioBuffer = null;
    this.mode = 'score';
    this.trackName = '';
    this.audioDurationTotalSec = 0;
    this.ytVideoTitle = '';
    this.ytVideoDurationSec = 0;
    this.currentTime = 0;
    this.hasExportedCurrent = false;
    this.needsReanalyze = false;
    this.formulaError = null;
    this.feedback = '';
    this.feedbackError = false;
    this.activeViewTab = 'simulation';
    this.emit();
    this.renderNow();
  }

  setMelodyStep(stepIndex: number, midi: number | null): void {
    if (
      this.exporting ||
      this.analyzing ||
      this.ytLoading ||
      this.mode !== 'score' ||
      !this.score ||
      stepIndex < 0 ||
      stepIndex >= this.score.totalSteps
    ) {
      return;
    }
    const nextMelody = [...this.score.melodyMidi];
    nextMelody[stepIndex] = midi;
    const valid = nextMelody.filter((n): n is number => n !== null);
    const baseMidiRef = valid.length > 0 ? Math.max(0, Math.min(...valid) - 6) : this.score.baseMidiRef;

    this.score = {
      ...this.score,
      melodyMidi: nextMelody,
      baseMidiRef,
    };
    this.model = compileSoundScore(this.score, this.config.drumMode);
    this.hasExportedCurrent = false;
    if (midi !== null) {
      this.audioCtrl.previewSingleNote(midi, false, this.config.synthTimbre, this.config.soundVol);
    }
    this.emit();
    this.renderNow();
  }

  shiftBassSpanMidi(spanIdx: number, deltaSemitones: number): void {
    if (
      this.exporting ||
      this.analyzing ||
      this.ytLoading ||
      this.mode !== 'score' ||
      !this.score ||
      spanIdx < 0 ||
      spanIdx >= this.score.bassSpans.length
    ) {
      return;
    }
    const nextSpans = this.score.bassSpans.map((sp, i) =>
      i === spanIdx
        ? { ...sp, midi: Math.max(28, Math.min(58, sp.midi + deltaSemitones)) }
        : { ...sp },
    );
    const maxB = Math.max(...nextSpans.map((s) => s.midi));
    nextSpans.forEach((s) => {
      s.code = Math.max(4, Math.min(30, 10 + (maxB - s.midi)));
    });
    this.score = { ...this.score, bassSpans: nextSpans };
    this.model = compileSoundScore(this.score, this.config.drumMode);
    this.hasExportedCurrent = false;
    this.audioCtrl.previewSingleNote(
      nextSpans[spanIdx].midi,
      true,
      this.config.synthTimbre,
      this.config.soundVol,
    );
    this.emit();
    this.renderNow();
  }

  togglePlay(): void {
    if (!this.model || this.exporting || this.analyzing || this.ytLoading) return;
    unlockSoundFuncLiveAudio();
    if (this.playing) {
      this.stopPlaybackLoop();
      this.audioCtrl.stopAll();
      this.emit();
    } else {
      const dur = this.model.getDurationSec();
      if (this.currentTime >= dur - 0.03) {
        this.currentTime = 0;
      }
      this.startPlayback();
    }
  }

  restart(): void {
    if (!this.model || this.exporting || this.analyzing || this.ytLoading) return;
    unlockSoundFuncLiveAudio();
    this.currentTime = 0;
    this.audioCtrl.resetCursor();
    this.startPlayback();
  }

  finishRevealNow(): void {
    if (!this.model || this.exporting || this.analyzing || this.ytLoading) return;
    this.stopPlaybackLoop();
    this.audioCtrl.stopAll();
    this.currentTime = this.model.getDurationSec();
    this.emit();
    this.renderNow();
  }

  seek(t: number): void {
    if (!this.model || this.exporting || this.analyzing || this.ytLoading) return;
    const dur = this.model.getDurationSec();
    this.currentTime = Math.max(0, Math.min(dur, t));
    this.audioCtrl.stopAll();
    if (this.playing) {
      this.lastTickMs = performance.now();
      this.syncStreamAudioAtCurrentTime();
    }
    this.renderNow();
    this.emitProgress();
  }

  toggleLoop(): void {
    this.config = { ...this.config, loopPlayback: !this.config.loopPlayback };
    this.emit();
  }

  toggleSound(): void {
    const next = !this.config.soundEnabled;
    this.config = { ...this.config, soundEnabled: next };
    if (!next) {
      this.audioCtrl.stopAll();
    } else if (this.playing) {
      this.syncStreamAudioAtCurrentTime();
    }
    this.emit();
  }

  private syncStreamAudioAtCurrentTime(): void {
    if (!this.config.soundEnabled) {
      this.audioCtrl.stopAll();
      return;
    }

    if (this.mode === 'formula') {
      if (!this.formulaAudioBuffer) this.rebuildFormulaAudioBuffer();
      const speed = Math.max(0.25, this.config.playbackSpeed);
      this.audioCtrl.startPreRenderedStream({
        buffer: this.formulaAudioBuffer,
        offsetSec: this.currentTime / speed,
        playbackRate: 1.0,
        gainNorm: 1.0,
      });
      return;
    }

    if (!this.rawAudioBuffer || this.config.audioMixMode === 'synth') {
      this.audioCtrl.startPreRenderedStream({
        buffer: null,
        offsetSec: 0,
        playbackRate: 1,
        gainNorm: 0,
      });
      return;
    }

    const clipStart =
      this.sourceKind === 'youtube' || this.sourceKind === 'tab_capture' ? 0 : this.analyzedClipStartSec;
    const gain = (this.config.originalVol / 100) * (this.config.audioMixMode === 'blend' ? 0.52 : 0.92);
    this.audioCtrl.startPreRenderedStream({
      buffer: this.rawAudioBuffer,
      offsetSec: clipStart + this.currentTime,
      playbackRate: this.config.playbackSpeed,
      gainNorm: gain,
    });
  }

  testTimbre(): void {
    unlockSoundFuncLiveAudio();
    this.audioCtrl.previewTimbreDemo(this.config.synthTimbre, this.config.soundVol);
  }

  private startPlayback(): void {
    if (!this.model) return;
    this.playing = true;
    this.lastTickMs = performance.now();
    this.audioCtrl.resetCursor();
    this.syncStreamAudioAtCurrentTime();
    this.emit();

    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    const loop = (now: number) => {
      if (!this.playing || !this.model || !this.score) return;
      const dtSec = Math.min(0.1, Math.max(0, (now - this.lastTickMs) / 1000));
      this.lastTickMs = now;

      const dur = this.model.getDurationSec();
      const clockTime =
        this.mode === 'score' && this.config.soundEnabled && this.config.audioMixMode !== 'original'
          ? this.audioCtrl.getClockScoreTime()
          : null;
      if (clockTime !== null) {
        this.currentTime = clockTime;
      } else {
        this.currentTime += dtSec * Math.max(0.25, this.config.playbackSpeed);
      }

      if (this.currentTime >= dur) {
        if (this.config.loopPlayback) {
          this.currentTime = clockTime !== null ? this.currentTime % Math.max(0.05, dur) : 0;
          if (clockTime === null) this.audioCtrl.resetCursor();
          this.syncStreamAudioAtCurrentTime();
        } else {
          this.currentTime = dur;
          this.playing = false;
          this.audioCtrl.stopAll();
          this.renderNow();
          this.emit();
          return;
        }
      }

      if (this.mode === 'score') {
        this.audioCtrl.tickPlayback({
          score: this.score,
          currentTimeSec: this.currentTime,
          playbackSpeed: this.config.playbackSpeed,
          timbre: this.config.synthTimbre,
          mixMode: this.config.audioMixMode,
          drumMode: this.config.drumMode,
          soundEnabled: this.config.soundEnabled,
          soundVol: this.config.soundVol,
          loopPlayback: this.config.loopPlayback,
          durationSec: dur,
        });
      }

      this.renderNow();
      this.emitProgress();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private stopPlaybackLoop(): void {
    this.playing = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  renderNow(): void {
    const canvas = this.displayCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!this.model) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    renderSoundFuncFrame({
      ctx,
      width: canvas.width,
      height: canvas.height,
      model: this.model,
      config: this.config,
      currentTimeSec: this.currentTime,
      resolvedAppTheme: this.resolvedTheme,
    });
  }

  async exportPng(): Promise<boolean> {
    if (!this.model || this.exporting) return false;
    const out = document.createElement('canvas');
    const quality = getStoredVideoQuality();
    const res = getExportResolution(this.config.aspect, quality);
    out.width = res.width;
    out.height = res.height;
    const ctx = out.getContext('2d');
    if (!ctx) return false;

    const modelAtStart = this.model;
    const scoreAtStart = this.score;
    const snapTimeSec = this.currentTime;
    renderSoundFuncFrame({
      ctx,
      width: out.width,
      height: out.height,
      model: modelAtStart,
      config: this.config,
      currentTimeSec: snapTimeSec,
      resolvedAppTheme: this.resolvedTheme,
    });

    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
    if (this.disposed || this.model !== modelAtStart || this.score !== scoreAtStart) {
      return false;
    }
    if (!blob) {
      this.reportNotice('No se pudo generar la imagen PNG.', true);
      return false;
    }
    triggerBlobDownload(blob, `soundfunc_${this.config.aspect.replace(':', 'x')}_${quality}.png`);
    this.hasExportedCurrent = true;
    this.feedback = 'Imagen PNG guardada en Descargas.';
    this.feedbackError = false;
    this.emit();
    return true;
  }

  async exportWav(): Promise<void> {
    if (!this.model || this.exporting || this.analyzing) return;
    const wasPlaying = this.playing;
    this.stopPlaybackLoop();
    this.audioCtrl.stopAll();
    this.exporting = true;
    this.exportAborted = false;
    this.exportProgress = 45;
    this.exportMessage = 'Renderizando loop de audio WAV (48 kHz)...';
    this.feedback = '';
    this.feedbackError = false;
    this.emit();

    try {
      const clipStart =
        this.sourceKind === 'youtube' || this.sourceKind === 'tab_capture' ? 0 : this.analyzedClipStartSec;
      const playDuration = Math.max(
        0.5,
        this.model.getDurationSec() / Math.max(0.25, this.config.playbackSpeed),
      );
      const audioBuf = await renderSoundFuncAudioOffline({
        model: this.model,
        playbackSpeed: this.config.playbackSpeed,
        timbre: this.config.synthTimbre,
        mixMode: this.config.audioMixMode,
        soundVol: this.config.soundVol,
        originalVol: this.config.originalVol,
        originalBuffer: this.rawAudioBuffer,
        clipStartSec: clipStart,
        durationSec: playDuration,
        totalAudioSec: playDuration,
        sampleRate: 48000,
      });
      if (this.exportAborted) throw new Error('Exportación WAV cancelada.');
      const wavBlob = encodeAudioBufferToWavBlob(audioBuf);
      if (this.exportAborted) throw new Error('Exportación WAV cancelada.');
      const effBpm = Math.round((this.score?.bpm || 120) * Math.max(0.25, this.config.playbackSpeed));
      triggerBlobDownload(wavBlob, `soundfunc_loop_${effBpm}bpm.wav`);
      this.hasExportedCurrent = true;
      this.feedback = 'Audio WAV (48 kHz) descargado sin silencio en extremos.';
      this.feedbackError = false;
    } catch (err) {
      this.feedback = err instanceof Error ? err.message : 'Error generando archivo WAV.';
      this.feedbackError = true;
    } finally {
      this.exporting = false;
      this.exportAborted = false;
      this.exportProgress = 0;
      this.exportMessage = '';
      if (wasPlaying && !this.disposed && this.model) {
        this.startPlayback();
      } else {
        this.emit();
      }
    }
  }

  async startOrAbortVideoExport(format: VideoFormat): Promise<void> {
    if (this.exporting) {
      this.exportAborted = true;
      this.exportMessage = 'Cancelando exportación...';
      this.emit();
      return;
    }
    await this.exportVideo(format);
  }

  async startOrAbortGifExport(): Promise<void> {
    if (this.exporting) {
      this.exportAborted = true;
      this.exportMessage = 'Cancelando exportación...';
      this.emit();
      return;
    }
    await this.exportGif();
  }

  async exportGif(): Promise<void> {
    if (!this.model || this.exporting) return;
    this.stopPlaybackLoop();
    this.audioCtrl.stopAll();
    this.exporting = true;
    this.exportAborted = false;
    this.exportProgress = 2;
    this.exportMessage = 'Preparando GIF…';
    this.emit();

    try {
      const isWide = this.config.aspect === '16:9';
      const isSquare = this.config.aspect === '1:1';
      const srcW = isWide ? 1920 : 1080;
      const srcH = isWide || isSquare ? 1080 : 1920;
      const box = computeGifBox(srcW, srcH, 520);
      const off = document.createElement('canvas');
      off.width = box.width;
      off.height = box.height;
      const offCtx = off.getContext('2d', { willReadFrequently: true });
      if (!offCtx) throw new Error('Contexto 2D no disponible para GIF.');
      const dur = Math.max(0.8, this.model.getDurationSec());
      const gifDurationSec = Math.min(4.8, Math.max(2.6, dur * 0.45));
      const totalFrames = 42;
      const blob = await exportAnimatedGifPipeline({
        width: box.width,
        height: box.height,
        totalFrames,
        durationSec: gifDurationSec,
        canvas: off,
        renderFrame: (idx) => {
          const p = totalFrames <= 1 ? 1 : idx / (totalFrames - 1);
          renderSoundFuncFrame({
            ctx: offCtx,
            width: box.width,
            height: box.height,
            model: this.model!,
            config: this.config,
            currentTimeSec: p * dur,
            resolvedAppTheme: this.resolvedTheme,
          });
        },
        shouldAbort: () => this.exportAborted,
        onProgress: (pct, msg) => {
          this.exportProgress = pct;
          this.exportMessage = msg;
          this.emit();
        },
      });
      triggerBlobDownload(blob, `soundfunc_${box.width}x${box.height}.gif`);
      this.hasExportedCurrent = true;
      this.feedback = `GIF animado exportado (${(blob.size / 1024).toFixed(0)} kB).`;
      this.feedbackError = false;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error exportando GIF.';
      this.feedback = msg;
      this.feedbackError = msg !== 'Exportación cancelada.';
    } finally {
      this.exporting = false;
      this.exportAborted = false;
      this.exportProgress = 0;
      this.exportMessage = '';
      this.emit();
      this.renderNow();
    }
  }

  async exportVideo(format: VideoFormat): Promise<void> {
    if (!this.model || this.exporting) return;
    this.stopPlaybackLoop();
    this.audioCtrl.stopAll();
    this.exporting = true;
    this.exportAborted = false;
    this.exportProgress = 0;
    this.exportMessage = 'Iniciando exportación...';
    this.emit();

    try {
      const clipAdjustedConfig: SoundFuncConfig = {
        ...this.config,
        clipStartSec:
          this.sourceKind === 'youtube' || this.sourceKind === 'tab_capture' ? 0 : this.analyzedClipStartSec,
      };
      const result = await exportSoundFuncVideo({
        model: this.model,
        config: clipAdjustedConfig,
        originalBuffer: this.rawAudioBuffer,
        resolvedAppTheme: this.resolvedTheme,
        format,
        fps: 30,
        shouldAbort: () => this.exportAborted,
        onProgress: (pct, msg) => {
          this.exportProgress = pct;
          this.exportMessage = msg;
          this.emit();
        },
      });
      triggerBlobDownload(result.blob, result.filename);
      this.hasExportedCurrent = true;
      this.feedback = `Video ${result.actualFormat.toUpperCase()} descargado correctamente.`;
      this.feedbackError = false;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error exportando video.';
      if (msg.toLowerCase().includes('cancel')) {
        this.feedback = 'Exportación de video cancelada.';
        this.feedbackError = false;
      } else {
        this.feedback = msg;
        this.feedbackError = true;
      }
    } finally {
      this.exporting = false;
      this.exportAborted = false;
      this.exportProgress = 0;
      this.exportMessage = '';
      this.emit();
      this.renderNow();
    }
  }

  suspend(): void {
    this.disposed = true;
    this.exportAborted = true;
    this.loadSeq++;
    this.tabCaptureSeq++;
    this.clearTimers();
    this.stopPlaybackLoop();
    this.cleanupTabStream();
    this.displayCanvas = null;
    this.audioCtrl.stopAll();
    closeSoundFuncLiveAudio();
    this.emit();
  }
}
