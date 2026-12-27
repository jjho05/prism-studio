import { cloneSourceToCanvas, unwrapClientImageUrl } from '../../../shared/dropHelper';
import type { ResolvedTheme } from '../../../shared/theme';
import { computeGifBox, exportAnimatedGifPipeline } from '../../../shared/gifEncoder';
import {
  getExportResolution,
  getStoredVideoQuality,
  triggerBlobDownload,
} from '../../../shared/videoExportCore';
import type {
  CustomBgSeed,
  MuralProgressSnapshot,
  MuralTimelinePlan,
  PreviewTool,
  StageTab,
  StudioConfig,
  StudioSnapshot,
  VideoFormat,
} from '../types/mural';
import {
  closeLiveAudio,
  silenceLiveAudio,
  triggerLivePaintPulse,
  triggerLiveRevealSound,
  unlockLiveAudio,
  updateLiveWindBed,
} from './audioSynth';
import {
  buildAdaptedMuralImage,
  computeAutoCenterTransform,
  detectBalancedMuralColor,
  trimTransparentOuterPadding,
  type ProcessedImageResult,
} from './imageProcessor';
import { BUILTIN_PRESETS } from './presets';
import { getPreviewBlockRect, renderOriginalOrCompareFrame } from './previewRenderer2d';
import { compositeMuralSceneWithOverlay, MuralScene3D } from './scene3d';
import { buildMuralTimeline, evaluateMuralTimelineAt } from './timelinePlanner';
import { exportMuralVideo } from './videoExport';

export class MuralStudioEngine {
  private config: StudioConfig;
  private rawSource: HTMLCanvasElement | HTMLImageElement | null = null;
  private activePresetId: string | null = null;
  private customBgSeeds: CustomBgSeed[] = [];
  private processed: ProcessedImageResult | null = null;
  private plan: MuralTimelinePlan | null = null;
  private imageName = '';

  private activeViewTab: StageTab = 'preview';
  private previewTool: PreviewTool = 'eyedropper';
  private sourceSeq = 0;
  private loadSeq = 0;
  private hasGenerated = false;
  private hasExportedCurrent = false;
  private needsRegenerate = false;
  private compareOriginal = false;
  private urlFeedback = '';
  private urlFeedbackError = false;
  private noticeTimer = 0;

  private scene3d: MuralScene3D | null = null;
  private displayCanvas: HTMLCanvasElement | null = null;
  private previewFinalCanvas: HTMLCanvasElement | null = null;

  private playing = false;
  private currentTime = 0;
  private lastRafMs = 0;
  private rafId: number | null = null;
  private previewClockSec = 12.0;
  private lastPreviewRenderMs = 0;

  private lastPulseIdx = -1;
  private revealSoundPlayed = false;

  private exporting = false;
  private abortExportRequested = false;
  private exportProgress = 0;
  private exportMessage = '';
  private resolvedTheme: ResolvedTheme = 'dark';
  private dragAccumX = 0;
  private dragAccumY = 0;
  private disposed = false;

  private onPageHideBound = () => {
    this.playing = false;
    silenceLiveAudio();
  };

  private listeners = new Set<(snap: StudioSnapshot) => void>();
  private progressListeners = new Set<(progress: MuralProgressSnapshot) => void>();

  constructor(initialConfig: StudioConfig) {
    this.config = { ...initialConfig };
  }

  private computeProcessed(): ProcessedImageResult {
    if (!this.rawSource) throw new Error('No hay imagen cargada');
    return buildAdaptedMuralImage({
      source: this.rawSource,
      slabAspect: this.config.slabAspect,
      bgMode: this.config.bgMode,
      bgTol: this.config.bgTol,
      blockBgStyle: this.config.blockBgStyle,
      bgFillColor: this.config.bgFillColor,
      bgFillColor2: this.config.bgFillColor2,
      fitMode: this.config.fitMode,
      imagePaddingPct: this.config.imagePaddingPct,
      imageZoom: this.config.imageZoom,
      imageOffsetX: this.config.imageOffsetX,
      imageOffsetY: this.config.imageOffsetY,
      customBgSeeds: this.customBgSeeds,
    });
  }

  private ensureScene3d(): MuralScene3D | null {
    if (this.disposed) return null;
    if (!this.scene3d) {
      const w = this.displayCanvas?.width || 1080;
      const h = this.displayCanvas?.height || 1920;
      try {
        this.scene3d = new MuralScene3D(w, h, this.config.environment);
      } catch (err) {
        this.reportNotice(`No se pudo iniciar WebGL: ${(err as Error).message}`, true);
        return null;
      }
      this.scene3d.setOnContextRestored(() => {
        this.renderCurrentDisplay();
        this.emit();
      });
      this.scene3d.setSize(w, h, this.config.aspect);
      if (this.processed) {
        this.scene3d.setMuralSource(
          this.processed.alphaMaskCanvas,
          this.processed.muralWorldW,
          this.processed.muralWorldH,
        );
      }
    }
    return this.scene3d;
  }

  private computePhaseLabel(
    pose: ReturnType<typeof evaluateMuralTimelineAt> | null,
  ): string {
    return !this.hasGenerated || !pose
      ? 'Listo'
      : pose.phase === 'reveal'
        ? 'Mural completado'
        : pose.phase === 'paint'
          ? 'Pintando cerro'
          : 'Buscando ángulo';
  }

  private buildProgressSnapshot(): MuralProgressSnapshot {
    const pose = this.plan ? evaluateMuralTimelineAt(this.plan, this.currentTime) : null;
    return {
      currentTime: this.currentTime,
      duration: this.plan?.totalDurationSec || 0,
      alignPct: pose ? Math.round(pose.alignProgress * 100) : 0,
      paintPct: pose ? Math.round(pose.paintProgress * 100) : 0,
      phaseLabel: this.computePhaseLabel(pose),
      houseCount: this.scene3d?.getHouseCount() || (this.plan?.houseCount ?? 0),
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
    this.emitProgress();
  }

  private emitProgress(): void {
    if (this.progressListeners.size === 0) return;
    const progress = this.buildProgressSnapshot();
    this.progressListeners.forEach((fn) => fn(progress));
  }

  public subscribe(listener: (snap: StudioSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public subscribeProgress(listener: (progress: MuralProgressSnapshot) => void): () => void {
    this.progressListeners.add(listener);
    listener(this.buildProgressSnapshot());
    return () => {
      this.progressListeners.delete(listener);
    };
  }

  public getConfig(): StudioConfig {
    return { ...this.config };
  }

  public getSnapshot(): StudioSnapshot {
    const pose = this.plan ? evaluateMuralTimelineAt(this.plan, this.currentTime) : null;
    const phaseLabel = this.computePhaseLabel(pose);

    return {
      hasImage: Boolean(this.rawSource && this.processed),
      activePresetId: this.activePresetId,
      imageName: this.imageName,
      sourceThumbUrl: this.processed?.thumbDataUrl || '',
      sourceAspectLabel: this.processed
        ? `${this.processed.sourceWidth}×${this.processed.sourceHeight}`
        : '—',
      muralWorldW: this.processed?.muralWorldW || 0,
      muralWorldH: this.processed?.muralWorldH || 0,
      houseCount: this.scene3d?.getHouseCount() || (this.plan?.houseCount ?? 0),
      customBgSeedCount: this.customBgSeeds.length,
      activeViewTab: this.activeViewTab,
      previewTool: this.previewTool,
      sourceSeq: this.sourceSeq,
      hasGenerated: this.hasGenerated,
      hasExportedCurrent: this.hasExportedCurrent,
      needsRegenerate: this.needsRegenerate,
      compareOriginal: this.compareOriginal,
      playing: this.playing,
      currentTime: this.currentTime,
      duration: this.plan?.totalDurationSec || 0,
      alignPct: pose ? Math.round(pose.alignProgress * 100) : 0,
      paintPct: pose ? Math.round(pose.paintProgress * 100) : 0,
      phaseLabel,
      exporting: this.exporting,
      exportProgress: this.exportProgress,
      exportMessage: this.exportMessage,
      urlFeedback: this.urlFeedback,
      urlFeedbackError: this.urlFeedbackError,
    };
  }

  public setResolvedTheme(theme: ResolvedTheme): void {
    this.resolvedTheme = theme;
    this.renderCurrentDisplay();
  }

  private clearNoticeTimer(): void {
    if (this.noticeTimer) {
      window.clearTimeout(this.noticeTimer);
      this.noticeTimer = 0;
    }
  }

  public reportNotice(msg: string, isError = false): void {
    this.clearNoticeTimer();
    this.urlFeedback = msg;
    this.urlFeedbackError = isError;
    if (msg && !msg.startsWith('Cargando')) {
      const ttlMs = isError ? 5000 : 2800;
      this.noticeTimer = window.setTimeout(() => {
        this.noticeTimer = 0;
        if (this.urlFeedback === msg) {
          this.urlFeedback = '';
          this.urlFeedbackError = false;
          this.emit();
        }
      }, ttlMs);
    }
    this.emit();
  }

  public attachDisplayCanvas(canvas: HTMLCanvasElement): void {
    this.disposed = false;
    this.displayCanvas = canvas;
    window.addEventListener('pagehide', this.onPageHideBound);
    this.renderCurrentDisplay();
    this.startLoop();
  }

  public detachDisplayCanvas(): void {
    window.removeEventListener('pagehide', this.onPageHideBound);
    this.stopLoop();
    this.playing = false;
    silenceLiveAudio();
    this.displayCanvas = null;
  }

  public suspend(): void {
    this.disposed = true;
    this.clearNoticeTimer();
    this.previewFinalCanvas = null;
    this.abortExportRequested = true;
    this.loadSeq++;
    this.stopLoop();
    this.playing = false;
    silenceLiveAudio();
    if (this.scene3d) {
      this.scene3d.dispose();
      this.scene3d = null;
    }
    closeLiveAudio();
    this.emit();
  }

  public resizeDisplayCanvas(w: number, h: number): void {
    if (this.exporting) return;
    if (this.displayCanvas) {
      this.displayCanvas.width = w;
      this.displayCanvas.height = h;
    }
    this.scene3d?.setSize(w, h, this.config.aspect);
    this.renderCurrentDisplay();
  }

  public setViewTab(tab: StageTab): void {
    if (this.exporting || !this.rawSource) return;
    if (tab === 'simulation' && !this.hasGenerated) return;
    this.activeViewTab = tab;
    if (tab !== 'simulation') {
      this.playing = false;
      silenceLiveAudio();
    }
    this.renderCurrentDisplay();
    this.emit();
  }

  public setPreviewTool(tool: PreviewTool): void {
    this.previewTool = tool;
    this.emit();
  }

  public toggleCompareOriginal(): void {
    if (this.exporting) return;
    this.compareOriginal = !this.compareOriginal;
    this.renderCurrentDisplay();
    this.emit();
  }

  public exportCurrentImageCanvas(): { canvas: HTMLCanvasElement; name: string } | null {
    if (!this.rawSource) return null;
    return {
      canvas: cloneSourceToCanvas(this.rawSource),
      name: this.imageName || 'imagen_mural.png',
    };
  }

  private applyNewSource(source: HTMLCanvasElement | HTMLImageElement, name: string, presetId: string | null): void {
    const trimmed = trimTransparentOuterPadding(source);
    if (presetId === null && this.activePresetId !== null && this.config.coverageMode === 'full_hill') {
      this.config = { ...this.config, fitMode: 'cover' };
    }
    this.rawSource = trimmed;
    this.imageName = name;
    this.activePresetId = presetId;
    this.customBgSeeds = [];
    this.sourceSeq++;
    this.hasGenerated = false;
    this.hasExportedCurrent = false;
    this.needsRegenerate = false;
    this.playing = false;
    this.currentTime = 0;
    this.plan = null;
    this.activeViewTab = 'preview';
    this.compareOriginal = false;
    this.urlFeedback = '';
    this.urlFeedbackError = false;
    silenceLiveAudio();

    this.processed = this.computeProcessed();
    this.scene3d?.setMuralSource(
      this.processed.alphaMaskCanvas,
      this.processed.muralWorldW,
      this.processed.muralWorldH,
    );
    this.renderCurrentDisplay();
    this.emit();
  }

  public loadPreset(id: string): void {
    if (this.exporting) return;
    const preset = BUILTIN_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    this.loadSeq++;
    // Built-in presets are transparent cutouts, so keep full silhouette uncropped
    this.config = { ...this.config, fitMode: 'contain' };
    const canvas = preset.createCanvas();
    this.applyNewSource(canvas, `${preset.label}.png`, preset.id);
  }

  public importExternalCanvas(canvas: HTMLCanvasElement, name: string): void {
    if (this.exporting) return;
    this.loadSeq++;
    this.applyNewSource(cloneSourceToCanvas(canvas), name, null);
  }

  public async loadImageFile(file: File): Promise<void> {
    if (this.exporting) return;
    const seq = ++this.loadSeq;
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
        el.src = url;
      });
      if (seq !== this.loadSeq || this.exporting) return;
      this.applyNewSource(img, file.name, null);
    } catch (err) {
      if (seq !== this.loadSeq || this.exporting) return;
      this.reportNotice((err as Error).message || 'Error al cargar imagen.', true);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  public async loadImageUrl(rawUrl: string): Promise<void> {
    if (this.exporting) return;
    const clean = unwrapClientImageUrl(rawUrl.trim());
    if (!clean) {
      this.reportNotice('Ingresa un enlace de imagen válido.', true);
      return;
    }
    const seq = ++this.loadSeq;
    this.reportNotice('Cargando imagen desde enlace...', false);
    const tryLoad = (src: string, crossOrigin: boolean) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        if (crossOrigin) el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('No se pudo cargar la imagen desde ese enlace.'));
        el.src = src;
      });

    try {
      const isData = /^data:image\//i.test(clean);
      const img = await tryLoad(clean, !isData);
      if (seq !== this.loadSeq || this.exporting) return;
      const label = isData ? 'imagen_portapapeles.png' : clean.split('/').pop()?.split('?')[0] || 'imagen_url.png';
      this.applyNewSource(img, label, null);
    } catch {
      if (seq !== this.loadSeq || this.exporting) return;
      this.reportNotice('URL bloqueada por CORS o inválida; descarga la foto o pégala con Cmd/Ctrl+V.', true);
    }
  }

  public clearSource(): void {
    if (this.exporting) return;
    this.clearNoticeTimer();
    this.previewFinalCanvas = null;
    this.loadSeq++;
    this.sourceSeq++;
    this.rawSource = null;
    this.processed = null;
    this.plan = null;
    this.activePresetId = null;
    this.imageName = '';
    this.customBgSeeds = [];
    this.hasGenerated = false;
    this.hasExportedCurrent = false;
    this.needsRegenerate = false;
    this.playing = false;
    this.currentTime = 0;
    this.activeViewTab = 'preview';
    this.compareOriginal = false;
    this.urlFeedback = '';
    this.urlFeedbackError = false;
    this.scene3d?.clearMuralSource();
    silenceLiveAudio();
    this.renderCurrentDisplay();
    this.emit();
  }

  public updateConfig(patch: Partial<StudioConfig>): void {
    if (this.exporting) return;
    const prev = this.config;
    this.config = { ...this.config, ...patch };
    if (this.hasGenerated) {
      this.hasExportedCurrent = false;
    }

    const imageKeys: Array<keyof StudioConfig> = [
      'slabAspect',
      'bgMode',
      'bgTol',
      'blockBgStyle',
      'bgFillColor',
      'bgFillColor2',
      'fitMode',
      'imagePaddingPct',
      'imageZoom',
      'imageOffsetX',
      'imageOffsetY',
    ];
    const imageChanged = imageKeys.some((k) => patch[k] !== undefined && patch[k] !== prev[k]);

    const timelineChanged =
      (patch.muralMode !== undefined && patch.muralMode !== prev.muralMode) ||
      (patch.orbitSide !== undefined && patch.orbitSide !== prev.orbitSide) ||
      (patch.animSpeed !== undefined && patch.animSpeed !== prev.animSpeed) ||
      (patch.revealHoldSec !== undefined && patch.revealHoldSec !== prev.revealHoldSec);

    if (patch.aspect !== undefined && patch.aspect !== prev.aspect && this.displayCanvas) {
      const dims =
        patch.aspect === '9:16'
          ? { w: 1080, h: 1920 }
          : patch.aspect === '1:1'
            ? { w: 1080, h: 1080 }
            : { w: 1920, h: 1080 };
      this.displayCanvas.width = dims.w;
      this.displayCanvas.height = dims.h;
      this.scene3d?.setSize(dims.w, dims.h, patch.aspect);
    }

    if (imageChanged && this.rawSource) {
      this.processed = this.computeProcessed();
      this.scene3d?.setMuralSource(
        this.processed.alphaMaskCanvas,
        this.processed.muralWorldW,
        this.processed.muralWorldH,
      );
      if (this.hasGenerated) this.needsRegenerate = true;
    }

    if (patch.houseDensity !== undefined && patch.houseDensity !== prev.houseDensity && this.hasGenerated) {
      this.needsRegenerate = true;
    }

    if (timelineChanged && this.plan) {
      const ratio = this.plan.totalDurationSec > 0 ? this.currentTime / this.plan.totalDurationSec : 0;
      const hc = this.scene3d?.getHouseCount() || this.plan.houseCount;
      this.plan = buildMuralTimeline(this.config, hc);
      this.currentTime = Math.max(0, Math.min(this.plan.totalDurationSec, ratio * this.plan.totalDurationSec));
      this.lastPulseIdx = -1;
      this.revealSoundPlayed = false;
    }

    if (patch.soundEnabled === false) {
      silenceLiveAudio();
    }

    this.renderCurrentDisplay();
    this.emit();
  }

  public autoCenterSubject(): void {
    if (!this.rawSource) return;
    const tr = computeAutoCenterTransform({
      source: this.rawSource,
      bgMode: this.config.bgMode,
      bgTol: this.config.bgTol,
      customBgSeeds: this.customBgSeeds,
      slabAspect: this.config.slabAspect,
      fitMode: this.config.fitMode,
      paddingPct: this.config.imagePaddingPct,
    });
    this.updateConfig({
      imageZoom: tr.imageZoom,
      imageOffsetX: tr.imageOffsetX,
      imageOffsetY: tr.imageOffsetY,
    });
  }

  public autoPickHaloColor(): void {
    if (!this.rawSource) return;
    const col = detectBalancedMuralColor(this.rawSource);
    this.updateConfig({ haloEnabled: true, haloColor: col });
  }

  public handlePreviewCanvasClick(clientX: number, clientY: number): void {
    if (this.exporting || !this.displayCanvas || !this.processed || this.activeViewTab !== 'preview') return;
    if (this.previewTool !== 'eyedropper' || this.compareOriginal) return;

    const rect = this.displayCanvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const cxNorm = (clientX - rect.left) / rect.width;
    const cyNorm = (clientY - rect.top) / rect.height;

    const sc = this.ensureScene3d();
    const uv = sc ? sc.screenToMuralUv(cxNorm, cyNorm) : null;
    if (!uv) return;

    const oCtx = this.processed.originalCanvas.getContext('2d', { willReadFrequently: true });
    if (!oCtx) return;
    const px = Math.max(0, Math.min(this.processed.width - 1, Math.floor(uv.u * this.processed.width)));
    const py = Math.max(0, Math.min(this.processed.height - 1, Math.floor(uv.v * this.processed.height)));
    const d = oCtx.getImageData(px, py, 1, 1).data;
    if (d[3] < 40) return;

    this.customBgSeeds.push({ nx: uv.u, ny: uv.v, rgb: [d[0], d[1], d[2]] });
    this.processed = this.computeProcessed();
    this.scene3d?.setMuralSource(
      this.processed.alphaMaskCanvas,
      this.processed.muralWorldW,
      this.processed.muralWorldH,
    );
    if (this.hasGenerated) {
      this.needsRegenerate = true;
      this.hasExportedCurrent = false;
    }
    this.renderCurrentDisplay();
    this.emit();
  }

  public undoBgSeed(): void {
    if (this.exporting || this.customBgSeeds.length === 0 || !this.rawSource) return;
    this.customBgSeeds.pop();
    this.processed = this.computeProcessed();
    this.scene3d?.setMuralSource(
      this.processed.alphaMaskCanvas,
      this.processed.muralWorldW,
      this.processed.muralWorldH,
    );
    if (this.hasGenerated) {
      this.needsRegenerate = true;
      this.hasExportedCurrent = false;
    }
    this.renderCurrentDisplay();
    this.emit();
  }

  public clearBgSeeds(): void {
    if (this.exporting || this.customBgSeeds.length === 0 || !this.rawSource) return;
    this.customBgSeeds = [];
    this.processed = this.computeProcessed();
    this.scene3d?.setMuralSource(
      this.processed.alphaMaskCanvas,
      this.processed.muralWorldW,
      this.processed.muralWorldH,
    );
    if (this.hasGenerated) {
      this.needsRegenerate = true;
      this.hasExportedCurrent = false;
    }
    this.renderCurrentDisplay();
    this.emit();
  }

  public nudgeImageOffsetFromDrag(dx: number, dy: number, rectW: number, rectH: number): void {
    if (this.exporting || !this.processed || !this.displayCanvas) return;
    const pr = getPreviewBlockRect(
      this.displayCanvas.width,
      this.displayCanvas.height,
      this.processed.width,
      this.processed.height,
    );
    const scaleX = this.displayCanvas.width / Math.max(1, rectW);
    const scaleY = this.displayCanvas.height / Math.max(1, rectH);
    this.dragAccumX += (dx * scaleX * 100) / Math.max(1, pr.w);
    this.dragAccumY += (dy * scaleY * 100) / Math.max(1, pr.h);
    const nx = Math.max(-50, Math.min(50, Math.round(this.config.imageOffsetX + this.dragAccumX)));
    const ny = Math.max(-50, Math.min(50, Math.round(this.config.imageOffsetY + this.dragAccumY)));
    if (nx !== this.config.imageOffsetX || ny !== this.config.imageOffsetY) {
      this.dragAccumX -= nx - this.config.imageOffsetX;
      this.dragAccumY -= ny - this.config.imageOffsetY;
      this.updateConfig({ imageOffsetX: nx, imageOffsetY: ny });
    }
  }

  public endImageOffsetDrag(): void {
    this.dragAccumX = 0;
    this.dragAccumY = 0;
  }

  public generateSimulation(): void {
    if (!this.processed || this.exporting) return;
    unlockLiveAudio();
    const sc = this.ensureScene3d();
    if (!sc) return;

    sc.setMuralSource(
      this.processed.alphaMaskCanvas,
      this.processed.muralWorldW,
      this.processed.muralWorldH,
    );
    this.plan = buildMuralTimeline(this.config, sc.getHouseCount());
    this.hasGenerated = true;
    this.hasExportedCurrent = false;
    this.needsRegenerate = false;
    this.activeViewTab = 'simulation';
    this.currentTime = 0;
    this.lastPulseIdx = -1;
    this.revealSoundPlayed = false;
    this.playing = true;
    this.lastRafMs = performance.now();
    this.renderCurrentDisplay();
    this.emit();
  }

  public togglePlay(): void {
    if (!this.hasGenerated || !this.plan || this.exporting) return;
    unlockLiveAudio();
    if (!this.playing && this.currentTime >= this.plan.totalDurationSec - 0.04) {
      this.currentTime = 0;
      this.lastPulseIdx = -1;
      this.revealSoundPlayed = false;
    }
    this.playing = !this.playing;
    if (!this.playing) silenceLiveAudio();
    this.lastRafMs = performance.now();
    this.emit();
  }

  public restart(): void {
    if (!this.hasGenerated || !this.plan || this.exporting) return;
    unlockLiveAudio();
    this.activeViewTab = 'simulation';
    this.currentTime = 0;
    this.lastPulseIdx = -1;
    this.revealSoundPlayed = false;
    this.playing = true;
    this.lastRafMs = performance.now();
    this.renderCurrentDisplay();
    this.emit();
  }

  public finishRevealNow(): void {
    if (!this.hasGenerated || !this.plan || this.exporting) return;
    this.activeViewTab = 'simulation';
    this.playing = false;
    this.currentTime = this.plan.totalDurationSec;
    this.revealSoundPlayed = true;
    silenceLiveAudio();
    this.renderCurrentDisplay();
    this.emit();
  }

  public seek(tSec: number): void {
    if (!this.plan || this.exporting) return;
    this.currentTime = Math.max(0, Math.min(this.plan.totalDurationSec, tSec));
    const idx = this.plan.paintPulseTimes.findIndex((p) => p > this.currentTime);
    this.lastPulseIdx = idx < 0 ? this.plan.paintPulseTimes.length - 1 : idx - 1;
    this.revealSoundPlayed = this.currentTime >= this.plan.holdStartSec;
    if (!this.playing) silenceLiveAudio();
    this.renderCurrentDisplay();
    this.emitProgress();
  }

  public toggleLoop(): void {
    this.updateConfig({ loopPlayback: !this.config.loopPlayback });
  }

  public toggleSound(): void {
    this.updateConfig({ soundEnabled: !this.config.soundEnabled });
  }

  public testFinalSound(): void {
    unlockLiveAudio();
    triggerLiveRevealSound(this.config.soundVol);
  }

  public exportPng(): boolean {
    if (this.exporting || !this.displayCanvas || !this.processed) {
      if (!this.processed) {
        this.reportNotice('Carga una imagen antes de exportar PNG.', true);
      }
      return false;
    }
    const prevTab = this.activeViewTab;
    const prevCompare = this.compareOriginal;
    if (this.hasGenerated && (prevTab !== 'simulation' || prevCompare)) {
      this.activeViewTab = 'simulation';
      this.compareOriginal = false;
    } else if (prevTab === 'original' || prevCompare) {
      this.activeViewTab = 'preview';
      this.compareOriginal = false;
    }
    if (this.scene3d?.isContextLost?.()) {
      this.activeViewTab = prevTab;
      this.compareOriginal = prevCompare;
      this.reportNotice('No se pudo exportar PNG porque el visor 3D perdió el contexto gráfico.', true);
      return false;
    }
    const prevW = this.displayCanvas.width;
    const prevH = this.displayCanvas.height;
    const quality = getStoredVideoQuality();
    const res = getExportResolution(this.config.aspect, quality);
    const resized = prevW !== res.width || prevH !== res.height;
    if (resized) {
      this.displayCanvas.width = res.width;
      this.displayCanvas.height = res.height;
      this.scene3d?.setSize(res.width, res.height, this.config.aspect);
    }
    this.renderCurrentDisplay();
    const snapCanvas = document.createElement('canvas');
    snapCanvas.width = this.displayCanvas.width;
    snapCanvas.height = this.displayCanvas.height;
    const snapCtx = snapCanvas.getContext('2d');
    if (!snapCtx) {
      if (resized) {
        this.displayCanvas.width = prevW;
        this.displayCanvas.height = prevH;
        this.scene3d?.setSize(prevW, prevH, this.config.aspect);
      }
      this.activeViewTab = prevTab;
      this.compareOriginal = prevCompare;
      this.renderCurrentDisplay();
      this.reportNotice('No se pudo generar la imagen PNG.', true);
      return false;
    }
    snapCtx.drawImage(this.displayCanvas, 0, 0);
    if (resized) {
      this.displayCanvas.width = prevW;
      this.displayCanvas.height = prevH;
      this.scene3d?.setSize(prevW, prevH, this.config.aspect);
    }
    if (resized || prevTab !== this.activeViewTab || prevCompare !== this.compareOriginal) {
      this.activeViewTab = prevTab;
      this.compareOriginal = prevCompare;
      this.renderCurrentDisplay();
    }
    const exportSourceSeq = this.sourceSeq;
    const fname = `macromural_${this.config.aspect.replace(':', 'x')}_${quality}.png`;
    snapCanvas.toBlob((blob) => {
      if (this.disposed || this.sourceSeq !== exportSourceSeq) return;
      if (!blob) {
        this.reportNotice('No se pudo generar la imagen PNG.', true);
        return;
      }
      triggerBlobDownload(blob, fname);
      this.hasExportedCurrent = true;
      this.reportNotice('Imagen PNG guardada en Descargas.', false);
    }, 'image/png');
    return true;
  }

  public async exportVideo(format: VideoFormat): Promise<void> {
    if (!this.processed || this.exporting) return;
    if (!this.hasGenerated || this.needsRegenerate || !this.plan) {
      this.generateSimulation();
    }
    if (!this.plan || !this.processed) return;

    const wasPlaying = this.playing;
    this.playing = false;
    silenceLiveAudio();
    this.exporting = true;
    this.abortExportRequested = false;
    this.exportProgress = 1;
    const q = getStoredVideoQuality();
    this.exportMessage = `Preparando exportación ${q.toUpperCase()}...`;
    this.emit();

    try {
      const res = await exportMuralVideo({
        config: this.config,
        plan: this.plan,
        alphaMaskCanvas: this.processed.alphaMaskCanvas,
        muralWorldW: this.processed.muralWorldW,
        muralWorldH: this.processed.muralWorldH,
        format,
        fps: 30,
        shouldAbort: () => this.abortExportRequested,
        onProgress: (pct, msg) => {
          this.exportProgress = pct;
          this.exportMessage = msg;
          this.emit();
        },
      });
      triggerBlobDownload(res.blob, res.filename);
      this.hasExportedCurrent = true;
      this.reportNotice(`Video ${res.actualFormat.toUpperCase()} listo.`, false);
    } catch (err) {
      const msg = (err as Error).message || 'Error al exportar video.';
      if (!msg.toLowerCase().includes('cancelad')) {
        this.reportNotice(msg, true);
      }
    } finally {
      this.exporting = false;
      this.abortExportRequested = false;
      this.exportProgress = 0;
      this.exportMessage = '';
      if (!this.disposed) this.playing = wasPlaying;
      this.lastRafMs = performance.now();
      this.renderCurrentDisplay();
      this.emit();
    }
  }

  public async startOrAbortVideoExport(format: VideoFormat): Promise<void> {
    if (this.exporting) {
      this.abortExportRequested = true;
      this.exportMessage = 'Cancelando exportación...';
      this.emit();
      return;
    }
    await this.exportVideo(format);
  }

  public async startOrAbortGifExport(): Promise<void> {
    if (this.exporting) {
      this.abortExportRequested = true;
      this.exportMessage = 'Cancelando exportación...';
      this.emit();
      return;
    }
    await this.exportGif();
  }

  public async exportGif(): Promise<void> {
    if (this.exporting || !this.processed || !this.displayCanvas) return;
    if (!this.hasGenerated || this.needsRegenerate || !this.plan) {
      const sc = this.ensureScene3d();
      if (!sc) return;
      sc.setMuralSource(
        this.processed.alphaMaskCanvas,
        this.processed.muralWorldW,
        this.processed.muralWorldH,
      );
      this.plan = buildMuralTimeline(this.config, sc.getHouseCount());
      this.hasGenerated = true;
      this.needsRegenerate = false;
    }

    const sc = this.ensureScene3d();
    if (!sc || sc.isContextLost()) {
      this.reportNotice('No se pudo exportar GIF porque el visor 3D perdió el contexto gráfico.', true);
      return;
    }

    const wasPlaying = this.playing;
    this.playing = false;
    silenceLiveAudio();
    this.exporting = true;
    this.abortExportRequested = false;
    this.exportProgress = 2;
    this.exportMessage = 'Preparando GIF…';
    this.emit();

    try {
      const box = computeGifBox(this.displayCanvas.width, this.displayCanvas.height, 520);
      const off = document.createElement('canvas');
      off.width = box.width;
      off.height = box.height;
      const offCtx = off.getContext('2d', { willReadFrequently: true });
      if (!offCtx) throw new Error('Contexto 2D no disponible para GIF.');
      const dur = Math.max(0.8, this.plan.totalDurationSec);
      const gifDurationSec = Math.min(4.8, Math.max(2.6, dur * 0.35));
      const totalFrames = 40;
      const blob = await exportAnimatedGifPipeline({
        width: box.width,
        height: box.height,
        totalFrames,
        durationSec: gifDurationSec,
        canvas: off,
        renderFrame: (idx) => {
          if (!this.scene3d || this.scene3d.isContextLost()) {
            throw new Error('El visor 3D perdió el contexto gráfico durante la exportación GIF.');
          }
          const p = totalFrames <= 1 ? 1 : idx / (totalFrames - 1);
          this.renderSimulationFrameTo(off, p * dur);
        },
        shouldAbort: () => this.abortExportRequested,
        onProgress: (pct, msg) => {
          this.exportProgress = pct;
          this.exportMessage = msg;
          this.emit();
        },
      });
      triggerBlobDownload(blob, `macromural_${box.width}x${box.height}.gif`);
      this.hasExportedCurrent = true;
      this.reportNotice(`GIF animado exportado (${(blob.size / 1024).toFixed(0)} kB).`, false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error exportando GIF.';
      this.reportNotice(msg, msg !== 'Exportación cancelada.');
    } finally {
      this.exporting = false;
      this.abortExportRequested = false;
      this.exportProgress = 0;
      this.exportMessage = '';
      if (!this.disposed) this.playing = wasPlaying;
      this.lastRafMs = performance.now();
      this.renderCurrentDisplay();
      this.emit();
    }
  }

  private renderSimulationFrameTo(targetCanvas: HTMLCanvasElement, timeSec: number): void {
    if (!this.scene3d || this.scene3d.isContextLost() || !this.plan || !this.processed) {
      throw new Error('El visor 3D perdió el contexto gráfico.');
    }
    const pose = evaluateMuralTimelineAt(this.plan, timeSec);
    this.scene3d.renderFrame({
      config: this.config,
      pose,
      muralWorldW: this.processed.muralWorldW,
      muralWorldH: this.processed.muralWorldH,
    });
    compositeMuralSceneWithOverlay({
      targetCanvas,
      webglCanvas: this.scene3d.getDomCanvas(),
      config: this.config,
      pose,
      houseCount: this.scene3d.getHouseCount(),
    });
  }

  private renderCurrentDisplay(): void {
    const canvas = this.displayCanvas;
    if (!canvas) return;
    if (!this.processed) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = this.resolvedTheme === 'light' ? '#eef2f7' : '#0f1016';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      return;
    }

    if (this.activeViewTab === 'original') {
      renderOriginalOrCompareFrame({
        targetCanvas: canvas,
        processed: this.processed,
        mode: 'original',
        houseCount: this.scene3d?.getHouseCount() || 0,
        config: this.config,
        resolvedTheme: this.resolvedTheme,
      });
      return;
    }

    // Both 'preview' and 'simulation' render the REAL 3D MacroMural hillside scene!
    const sc = this.ensureScene3d();
    if (!sc) return;

    if (this.activeViewTab === 'preview') {
      const previewPose = {
        alignProgress: 1,
        paintProgress: 1,
        holdDrift: 0,
        timeSec: this.previewClockSec,
        phase: 'reveal' as const,
        headlinePct: 100,
        milestonePop: 0,
        yawOffsetRad: 0,
        pitchOffsetRad: 0,
        distScale: 1,
      };
      sc.renderFrame({
        config: this.config,
        pose: previewPose,
        muralWorldW: this.processed.muralWorldW,
        muralWorldH: this.processed.muralWorldH,
      });
      if (this.compareOriginal) {
        if (!this.previewFinalCanvas) {
          this.previewFinalCanvas = document.createElement('canvas');
        }
        this.previewFinalCanvas.width = canvas.width;
        this.previewFinalCanvas.height = canvas.height;
        compositeMuralSceneWithOverlay({
          targetCanvas: this.previewFinalCanvas,
          webglCanvas: sc.getDomCanvas(),
          config: this.config,
          pose: previewPose,
          houseCount: sc.getHouseCount(),
        });
        renderOriginalOrCompareFrame({
          targetCanvas: canvas,
          processed: this.processed,
          mode: 'compare',
          final3dCanvas: this.previewFinalCanvas,
          houseCount: sc.getHouseCount(),
          config: this.config,
          resolvedTheme: this.resolvedTheme,
        });
      } else {
        compositeMuralSceneWithOverlay({
          targetCanvas: canvas,
          webglCanvas: sc.getDomCanvas(),
          config: this.config,
          pose: previewPose,
          houseCount: sc.getHouseCount(),
        });
      }
      return;
    }

    if (!this.plan) return;
    const pose = evaluateMuralTimelineAt(this.plan, this.currentTime);
    sc.renderFrame({
      config: this.config,
      pose,
      muralWorldW: this.processed.muralWorldW,
      muralWorldH: this.processed.muralWorldH,
    });
    compositeMuralSceneWithOverlay({
      targetCanvas: canvas,
      webglCanvas: sc.getDomCanvas(),
      config: this.config,
      pose,
      houseCount: sc.getHouseCount(),
    });
  }

  private tick = (nowMs: number): void => {
    this.rafId = requestAnimationFrame(this.tick);
    if (this.exporting) {
      this.lastRafMs = nowMs;
      return;
    }

    const dt = Math.min(0.08, Math.max(0, (nowMs - this.lastRafMs) / 1000));
    this.lastRafMs = nowMs;

    // Gently animate clouds & sky atmosphere on Preview tab (capped ~25fps when visible)
    if (this.activeViewTab === 'preview' && this.processed && !this.disposed) {
      if (typeof document === 'undefined' || !document.hidden) {
        this.previewClockSec += dt;
        if (nowMs - this.lastPreviewRenderMs >= 40) {
          this.lastPreviewRenderMs = nowMs;
          this.renderCurrentDisplay();
        }
      }
      return;
    }

    if (!this.playing || !this.plan || this.activeViewTab !== 'simulation') {
      return;
    }

    this.currentTime += dt;

    // Continuous filtered pink-noise wind bed + soft roller/spray wisps during paint wave
    if (this.config.soundEnabled && this.config.soundVol > 0) {
      const isOrbitOnly = this.plan.mode === 'orbit';
      const activeEnd = Math.max(0.1, this.plan.holdStartSec);
      const inWave = this.currentTime <= activeEnd;
      const waveAct = inWave
        ? Math.sin((this.currentTime / activeEnd) * Math.PI)
        : Math.max(
            0.12,
            0.35 *
              (1 -
                (this.currentTime - activeEnd) /
                  Math.max(0.2, this.plan.totalDurationSec - activeEnd)),
          );
      updateLiveWindBed(this.config.soundPreset, this.config.soundVol, waveAct, isOrbitOnly);

      if (!isOrbitOnly) {
        const pulses = this.plan.paintPulseTimes;
        while (
          this.lastPulseIdx + 1 < pulses.length &&
          pulses[this.lastPulseIdx + 1] <= this.currentTime
        ) {
          this.lastPulseIdx++;
          triggerLivePaintPulse(
            this.config.soundPreset,
            this.config.soundVol,
            this.lastPulseIdx,
            pulses.length,
          );
        }
      }
      if (!this.revealSoundPlayed && this.currentTime >= this.plan.holdStartSec) {
        this.revealSoundPlayed = true;
        triggerLiveRevealSound(this.config.soundVol);
      }
    }

    let ended = false;
    if (this.currentTime >= this.plan.totalDurationSec) {
      if (this.config.loopPlayback) {
        this.currentTime = 0;
        this.lastPulseIdx = -1;
        this.revealSoundPlayed = false;
      } else {
        this.currentTime = this.plan.totalDurationSec;
        this.playing = false;
        ended = true;
      }
    }

    this.renderCurrentDisplay();
    if (ended) {
      this.emit();
    } else {
      this.emitProgress();
    }
  };

  private startLoop(): void {
    if (this.rafId !== null) return;
    this.lastRafMs = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
