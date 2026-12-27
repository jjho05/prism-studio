import type {
  CustomBgSeed,
  PaintProgressSnapshot,
  PaintTimelinePlan,
  PreviewTool,
  StageTab,
  StudioConfig,
  StudioSnapshot,
  VideoFormat,
} from '../types/paint';
import {
  closeLiveAudio,
  getStrokeAudioMinIntervalSec,
  silenceLiveAudio,
  triggerLiveBrushSound,
  triggerLiveFinalChime,
  triggerLivePaletteDab,
  triggerLivePaletteMix,
  unlockLiveAudio,
} from './audioSynth';
import { cloneSourceToCanvas, unwrapClientImageUrl } from '../../../shared/dropHelper';
import type { ResolvedTheme } from '../../../shared/theme';
import { computeGifBox, exportAnimatedGifPipeline } from '../../../shared/gifEncoder';
import {
  getExportResolution,
  getStoredVideoQuality,
  triggerBlobDownload,
} from '../../../shared/videoExportCore';
import {
  buildAdaptedCanvasImage,
  computeAutoCenterTransform,
  detectBalancedBlockColor,
  trimTransparentOuterPadding,
  type ProcessedImageResult,
} from './imageProcessor';
import {
  buildPainterlyTimeline,
  IncrementalPaintRenderer,
  retimePainterlyTimeline,
} from './painterEngine';
import { BUILTIN_PRESETS } from './presets';
import { getPreviewBlockRect, renderOriginalOrPreviewFrame } from './previewRenderer2d';
import { compositePaintSceneWithOverlay, PaintStrokeScene3D } from './scene3d';
import { evaluatePaintTimelineAt } from './timelinePlanner';
import { exportPaintStrokeVideo } from './videoExport';

export class PaintStrokeStudioEngine {
  private config: StudioConfig;
  private rawSource: HTMLCanvasElement | HTMLImageElement | null = null;
  private activePresetId: string | null = null;
  private customBgSeeds: CustomBgSeed[] = [];
  private processed: ProcessedImageResult | null = null;
  private activeSourceCanvas: HTMLCanvasElement | null = null;
  private activeCanvasWorldW = 3.2;
  private activeCanvasWorldH = 3.2;
  private plan: PaintTimelinePlan | null = null;
  private paintRenderer: IncrementalPaintRenderer | null = null;
  private imageName = '';

  private processedVersion = 0;
  private previewPaintCache: { key: string; canvas: HTMLCanvasElement } | null = null;
  private previewFinalCanvas: HTMLCanvasElement | null = null;
  private previewPaintTimer: number | null = null;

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

  private scene3d: PaintStrokeScene3D | null = null;
  private displayCanvas: HTMLCanvasElement | null = null;

  private playing = false;
  private currentTime = 0;
  private lastRafMs = 0;
  private rafId: number | null = null;

  private lastStrokeSoundIndex = 0;
  private lastStrokeSoundMs = 0;
  private lastDipDabSoundId = 0;
  private lastDipMixSoundId = 0;
  private finalSoundPlayed = false;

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
  private progressListeners = new Set<(progress: PaintProgressSnapshot) => void>();

  constructor(initialConfig: StudioConfig) {
    this.config = { ...initialConfig };
  }

  private computeProcessed(): ProcessedImageResult {
    if (!this.rawSource) {
      throw new Error('No hay imagen cargada');
    }
    this.processedVersion++;
    return buildAdaptedCanvasImage({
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

  private retimePlanKeepRatio(): void {
    if (!this.plan) return;
    const prevTotal = this.plan.totalDurationSec;
    const ratio = prevTotal > 0 ? this.currentTime / prevTotal : 0;
    this.plan = retimePainterlyTimeline(
      this.plan,
      this.config.paintSpeed,
      this.config.stagePauseSec,
      this.config.revealHoldSec,
      this.config.targetDurationSec,
    );
    this.currentTime = ratio * this.plan.totalDurationSec;
    this.syncSoundTrackersToTime(this.currentTime);
  }


  public attachDisplayCanvas(canvas: HTMLCanvasElement): void {
    this.disposed = false;
    this.displayCanvas = canvas;
    if (!this.scene3d) {
      this.scene3d = new PaintStrokeScene3D(canvas.width, canvas.height);
    }
    this.scene3d.setOnContextRestored(() => {
      this.renderCurrentFrame();
    });
    window.addEventListener('pagehide', this.onPageHideBound);
    window.addEventListener('beforeunload', this.onPageHideBound);
    this.scene3d.setSize(canvas.width, canvas.height, this.config.aspect);
    if (this.activeSourceCanvas) {
      this.scene3d.setRevealPhotoSource(this.activeSourceCanvas, this.config.paintStyle);
    }
    if (this.plan?.paletteSwatches) {
      this.scene3d.setPaletteSwatches(this.plan.paletteSwatches);
    }
    this.renderCurrentFrame();
    this.startLoop();
  }

  public detachDisplayCanvas(): void {
    this.disposed = true;
    this.playing = false;
    if (this.previewPaintTimer !== null) {
      window.clearTimeout(this.previewPaintTimer);
      this.previewPaintTimer = null;
    }
    window.removeEventListener('pagehide', this.onPageHideBound);
    window.removeEventListener('beforeunload', this.onPageHideBound);
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.displayCanvas = null;
    if (this.scene3d) {
      this.scene3d.dispose();
      this.scene3d = null;
    }
  }

  public suspend(): void {
    this.clearNoticeTimer();
    this.abortExportRequested = true;
    this.loadSeq++;
    silenceLiveAudio();
    this.previewPaintCache = null;
    this.previewFinalCanvas = null;
    this.paintRenderer?.clearSnapshots();
    this.detachDisplayCanvas();
    closeLiveAudio();
    this.emit();
  }

  public setResolvedTheme(theme: ResolvedTheme): void {
    if (this.resolvedTheme === theme) return;
    this.resolvedTheme = theme;
    if (this.activeViewTab !== 'simulation') {
      this.renderCurrentFrame();
    }
    this.emit();
  }

  public exportCurrentImageCanvas(): { canvas: HTMLCanvasElement; name: string } | null {
    if (!this.rawSource) return null;
    return {
      canvas: cloneSourceToCanvas(this.rawSource),
      name: this.imageName || 'paintstroke-imagen.png',
    };
  }

  private clearPreviewTimer(): void {
    if (this.previewPaintTimer !== null) {
      window.clearTimeout(this.previewPaintTimer);
      this.previewPaintTimer = null;
    }
  }

  private noticeTimerId: number | null = null;

  private clearNoticeTimer(): void {
    if (this.noticeTimerId !== null) {
      window.clearTimeout(this.noticeTimerId);
      this.noticeTimerId = null;
    }
  }

  public reportNotice(msg: string, isError = false): void {
    this.clearNoticeTimer();
    this.urlFeedback = msg;
    this.urlFeedbackError = isError;
    if (msg && !isError && !msg.startsWith('Cargando')) {
      this.noticeTimerId = window.setTimeout(() => {
        this.noticeTimerId = null;
        if (this.urlFeedback === msg && !this.urlFeedbackError) {
          this.urlFeedback = '';
          this.emit();
        }
      }, 3600);
    }
    this.emit();
  }

  public clearSource(): void {
    if (this.exporting) return;
    this.clearNoticeTimer();
    this.clearPreviewTimer();
    this.loadSeq++;
    this.sourceSeq++;
    this.rawSource = null;
    this.activePresetId = null;
    this.processed = null;
    this.activeSourceCanvas = null;
    this.plan = null;
    this.paintRenderer = null;
    this.previewPaintCache = null;
    this.previewFinalCanvas = null;
    this.customBgSeeds = [];
    this.imageName = '';
    this.hasGenerated = false;
    this.hasExportedCurrent = false;
    this.needsRegenerate = false;
    this.compareOriginal = false;
    this.playing = false;
    this.currentTime = 0;
    this.lastStrokeSoundIndex = 0;
    this.lastDipDabSoundId = 0;
    this.lastDipMixSoundId = 0;
    this.finalSoundPlayed = false;
    silenceLiveAudio();
    this.activeViewTab = 'preview';
    this.urlFeedback = '';
    this.urlFeedbackError = false;
    this.scene3d?.clearSourceTextures();
    this.renderCurrentFrame();
    this.emit();
  }

  public importExternalCanvas(canvas: HTMLCanvasElement, name: string): void {
    if (this.exporting) return;
    this.clearPreviewTimer();
    this.loadSeq++;
    this.sourceSeq++;
    const copy = trimTransparentOuterPadding(cloneSourceToCanvas(canvas));
    this.rawSource = copy;
    this.activePresetId = null;
    this.imageName = name;
    this.customBgSeeds = [];
    this.activeSourceCanvas = null;
    this.plan = null;
    this.paintRenderer = null;
    this.previewPaintCache = null;
    this.scene3d?.clearSourceTextures();
    const balancedBg = detectBalancedBlockColor(copy);
    const nextTopText =
      this.config.topText === 'CAN YOU GUESS\nTHE ANIMAL?'
        ? 'CAN YOU GUESS\nTHE PAINTING?'
        : this.config.topText;
    this.config = {
      ...this.config,
      topText: nextTopText,
      slabAspect: 'auto',
      fitMode: 'contain',
      imagePaddingPct: 0,
      imageZoom: 1,
      imageOffsetX: 0,
      imageOffsetY: 0,
      bgFillColor: balancedBg,
    };
    this.processed = this.computeProcessed();
    this.hasGenerated = false;
    this.hasExportedCurrent = false;
    this.needsRegenerate = false;
    this.compareOriginal = false;
    this.playing = false;
    this.currentTime = 0;
    this.lastStrokeSoundIndex = 0;
    this.lastDipDabSoundId = 0;
    this.lastDipMixSoundId = 0;
    this.finalSoundPlayed = false;
    silenceLiveAudio();
    this.activeViewTab = 'preview';
    this.urlFeedback = '';
    this.urlFeedbackError = false;
    this.schedulePreviewPaint(true);
    this.renderCurrentFrame();
    this.emit();
  }

  public resizeDisplayCanvas(width: number, height: number): void {
    if (!this.displayCanvas || !this.scene3d) return;
    this.displayCanvas.width = width;
    this.displayCanvas.height = height;
    this.scene3d.setSize(width, height, this.config.aspect);
    this.renderCurrentFrame();
  }

  public getConfig(): StudioConfig {
    return { ...this.config };
  }

  private getPreviewPaintKey(): string {
    return `${this.processedVersion}|${this.config.paintStyle}|${this.config.detailLevel}|${this.config.paintOrder}`;
  }

  private schedulePreviewPaint(immediate = false): void {
    if (this.previewPaintTimer !== null) {
      window.clearTimeout(this.previewPaintTimer);
      this.previewPaintTimer = null;
    }
    if (this.activeViewTab !== 'preview' || this.disposed || !this.processed) return;
    const targetKey = this.getPreviewPaintKey();
    if (this.previewPaintCache?.key === targetKey) return;

    this.previewPaintTimer = window.setTimeout(() => {
      this.previewPaintTimer = null;
      if (this.disposed || this.activeViewTab !== 'preview' || !this.processed) return;
      const liveKey = this.getPreviewPaintKey();
      if (this.previewPaintCache?.key === liveKey) return;

      const src = this.processed.preparedCanvas;
      const previewPlan = buildPainterlyTimeline({
        sourceCanvas: src,
        paintStyle: this.config.paintStyle,
        paintOrder: this.config.paintOrder,
        detailLevel: this.config.detailLevel,
        paintSpeed: 1,
        stagePauseSec: 0,
      });
      const r = new IncrementalPaintRenderer(
        src.width,
        src.height,
        this.config.paintStyle,
        Boolean(previewPlan.isAchromatic),
      );
      const rendered = r.renderAtState(previewPlan.strokes, previewPlan.strokes.length, null, 0);
      const copy = document.createElement('canvas');
      copy.width = rendered.width;
      copy.height = rendered.height;
      const copyCtx = copy.getContext('2d');
      if (copyCtx) copyCtx.drawImage(rendered, 0, 0);
      r.clearSnapshots();
      this.previewPaintCache = { key: liveKey, canvas: copy };
      this.renderCurrentFrame();
    }, immediate ? 8 : 85);
  }

  public setViewTab(tab: StageTab): void {
    if (this.exporting || !this.rawSource) return;
    if (tab === 'simulation' && !this.hasGenerated) return;
    this.activeViewTab = tab;
    if (tab !== 'simulation') {
      this.compareOriginal = tab === 'preview' ? this.compareOriginal : false;
      if (this.playing) {
        this.playing = false;
        silenceLiveAudio();
      }
    }
    if (tab === 'preview') {
      this.schedulePreviewPaint(true);
    }
    this.renderCurrentFrame();
    this.emit();
  }

  public setPreviewTool(tool: PreviewTool): void {
    this.previewTool = tool;
    this.emit();
  }

  public toggleCompareOriginal(): void {
    if (this.exporting) return;
    this.compareOriginal = !this.compareOriginal;
    this.renderCurrentFrame();
    this.emit();
  }

  public updateConfig(patch: Partial<StudioConfig>): void {
    if (this.exporting) return;
    const prevSpeed = this.config.paintSpeed;
    const prevTargetDur = this.config.targetDurationSec;
    const prevDetail = this.config.detailLevel;
    const prevStyle = this.config.paintStyle;
    const prevOrder = this.config.paintOrder;
    const prevPause = this.config.stagePauseSec;
    const prevHold = this.config.revealHoldSec;
    const prevAspect = this.config.aspect;

    const imageSettingChanged =
      (patch.slabAspect !== undefined && patch.slabAspect !== this.config.slabAspect) ||
      (patch.bgMode !== undefined && patch.bgMode !== this.config.bgMode) ||
      (patch.bgTol !== undefined && patch.bgTol !== this.config.bgTol) ||
      (patch.blockBgStyle !== undefined && patch.blockBgStyle !== this.config.blockBgStyle) ||
      (patch.bgFillColor !== undefined && patch.bgFillColor !== this.config.bgFillColor) ||
      (patch.bgFillColor2 !== undefined && patch.bgFillColor2 !== this.config.bgFillColor2) ||
      (patch.fitMode !== undefined && patch.fitMode !== this.config.fitMode) ||
      (patch.imagePaddingPct !== undefined && patch.imagePaddingPct !== this.config.imagePaddingPct) ||
      (patch.imageZoom !== undefined && patch.imageZoom !== this.config.imageZoom) ||
      (patch.imageOffsetX !== undefined && patch.imageOffsetX !== this.config.imageOffsetX) ||
      (patch.imageOffsetY !== undefined && patch.imageOffsetY !== this.config.imageOffsetY);

    const styleOrDetailChanged =
      (patch.detailLevel !== undefined && patch.detailLevel !== prevDetail) ||
      (patch.paintStyle !== undefined && patch.paintStyle !== prevStyle) ||
      (patch.paintOrder !== undefined && patch.paintOrder !== prevOrder);
    const timingChanged =
      (patch.paintSpeed !== undefined && patch.paintSpeed !== prevSpeed) ||
      ('targetDurationSec' in patch && patch.targetDurationSec !== prevTargetDur) ||
      (patch.stagePauseSec !== undefined && patch.stagePauseSec !== prevPause) ||
      (patch.revealHoldSec !== undefined && patch.revealHoldSec !== prevHold);
    const outputChanged =
      imageSettingChanged ||
      styleOrDetailChanged ||
      timingChanged ||
      (patch.aspect !== undefined && patch.aspect !== prevAspect) ||
      (patch.environment !== undefined && patch.environment !== this.config.environment) ||
      (patch.sceneBgColor !== undefined && patch.sceneBgColor !== this.config.sceneBgColor) ||
      (patch.easelColor !== undefined && patch.easelColor !== this.config.easelColor) ||
      (patch.cameraZoom !== undefined && patch.cameraZoom !== this.config.cameraZoom) ||
      (patch.revealFinalPhoto !== undefined && patch.revealFinalPhoto !== this.config.revealFinalPhoto) ||
      (patch.topText !== undefined && patch.topText !== this.config.topText) ||
      (patch.showCounters !== undefined && patch.showCounters !== this.config.showCounters) ||
      (patch.watermark !== undefined && patch.watermark !== this.config.watermark);

    this.config = { ...this.config, ...patch };

    if (styleOrDetailChanged && this.hasGenerated) {
      this.needsRegenerate = true;
    }
    if (timingChanged) {
      this.retimePlanKeepRatio();
    }

    if (patch.soundEnabled === false) {
      silenceLiveAudio();
    }

    if (imageSettingChanged && this.rawSource) {
      this.processed = this.computeProcessed();
      if (this.hasGenerated) {
        this.needsRegenerate = true;
      }
    }

    if (outputChanged && this.hasGenerated) {
      this.hasExportedCurrent = false;
    }

    if (patch.aspect !== undefined && patch.aspect !== prevAspect && this.displayCanvas && this.scene3d) {
      const dims = getExportResolution(this.config.aspect);
      this.displayCanvas.width = dims.width;
      this.displayCanvas.height = dims.height;
      this.scene3d.setSize(dims.width, dims.height, this.config.aspect);
    }

    if (this.activeViewTab === 'preview') {
      if (imageSettingChanged || styleOrDetailChanged) {
        this.schedulePreviewPaint(styleOrDetailChanged);
      }
    }

    this.renderCurrentFrame();
    this.emit();
  }

  public autoCenterSubject(): void {
    if (!this.rawSource) return;
    const fitted = computeAutoCenterTransform({
      source: this.rawSource,
      bgMode: this.config.bgMode,
      bgTol: this.config.bgTol,
      customBgSeeds: this.customBgSeeds,
      slabAspect: this.config.slabAspect,
      fitMode: this.config.fitMode,
      paddingPct: this.config.imagePaddingPct,
    });
    this.updateConfig(fitted);
  }

  public autoPickBlockColor(): void {
    if (!this.rawSource) return;
    const balanced = detectBalancedBlockColor(this.rawSource);
    this.updateConfig({ bgFillColor: balanced });
  }

  public endImageOffsetDrag(): void {
    this.dragAccumX = 0;
    this.dragAccumY = 0;
  }

  public nudgeImageOffsetFromDrag(
    dxCss: number,
    dyCss: number,
    canvasCssW: number,
    canvasCssH: number,
  ): void {
    if (!this.processed || !this.displayCanvas || canvasCssW <= 0 || canvasCssH <= 0) return;
    const blockRect = getPreviewBlockRect(
      this.displayCanvas.width,
      this.displayCanvas.height,
      this.processed.width,
      this.processed.height,
    );
    const blockCssW = (blockRect.w / Math.max(1, this.displayCanvas.width)) * canvasCssW;
    const blockCssH = (blockRect.h / Math.max(1, this.displayCanvas.height)) * canvasCssH;
    if (blockCssW <= 0 || blockCssH <= 0) return;

    this.dragAccumX += (dxCss / blockCssW) * 100;
    this.dragAccumY += (dyCss / blockCssH) * 100;

    const stepX = Math.trunc(this.dragAccumX);
    const stepY = Math.trunc(this.dragAccumY);
    if (stepX === 0 && stepY === 0) return;

    this.dragAccumX -= stepX;
    this.dragAccumY -= stepY;

    const nextX = Math.max(-50, Math.min(50, this.config.imageOffsetX + stepX));
    const nextY = Math.max(-50, Math.min(50, this.config.imageOffsetY + stepY));
    if (nextX !== this.config.imageOffsetX || nextY !== this.config.imageOffsetY) {
      this.updateConfig({ imageOffsetX: nextX, imageOffsetY: nextY });
    }
  }

  public handlePreviewCanvasClick(clientX: number, clientY: number): void {
    if (this.exporting || !this.processed || this.activeViewTab !== 'preview' || this.previewTool !== 'eyedropper' || !this.displayCanvas) return;
    const rect = this.displayCanvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const cxNorm = (clientX - rect.left) / rect.width;
    const cyNorm = (clientY - rect.top) / rect.height;
    let nx: number;
    let ny: number;
    if (this.scene3d && !this.scene3d.isContextLost() && !this.compareOriginal) {
      const hit = this.scene3d.screenToCanvasUv(cxNorm, cyNorm);
      if (!hit) return;
      nx = hit.nx;
      ny = hit.ny;
    } else {
      const cx = cxNorm * this.displayCanvas.width;
      const cy = cyNorm * this.displayCanvas.height;
      const blockRect = getPreviewBlockRect(
        this.displayCanvas.width,
        this.displayCanvas.height,
        this.processed.width,
        this.processed.height,
      );
      nx = (cx - blockRect.x) / blockRect.w;
      ny = (cy - blockRect.y) / blockRect.h;
      if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return;
    }

    const sx = Math.max(0, Math.min(this.processed.width - 1, Math.floor(nx * this.processed.width)));
    const sy = Math.max(0, Math.min(this.processed.height - 1, Math.floor(ny * this.processed.height)));
    const origCtx = this.processed.originalCanvas.getContext('2d', { willReadFrequently: true });
    if (!origCtx) return;
    const px = origCtx.getImageData(sx, sy, 1, 1).data;
    if (px[3] < 60) return;

    this.customBgSeeds.push({ nx, ny, rgb: [px[0], px[1], px[2]] });
    this.processed = this.computeProcessed();
    this.previewPaintCache = null;
    if (this.hasGenerated) {
      this.needsRegenerate = true;
      this.hasExportedCurrent = false;
    }
    this.schedulePreviewPaint(true);
    this.renderCurrentFrame();
    this.emit();
  }

  public undoBgSeed(): void {
    if (this.exporting || this.customBgSeeds.length === 0) return;
    this.customBgSeeds.pop();
    this.processed = this.computeProcessed();
    this.previewPaintCache = null;
    if (this.hasGenerated) {
      this.needsRegenerate = true;
      this.hasExportedCurrent = false;
    }
    this.schedulePreviewPaint(true);
    this.renderCurrentFrame();
    this.emit();
  }

  public clearBgSeeds(): void {
    if (this.exporting || this.customBgSeeds.length === 0) return;
    this.customBgSeeds = [];
    this.processed = this.computeProcessed();
    this.previewPaintCache = null;
    if (this.hasGenerated) {
      this.needsRegenerate = true;
      this.hasExportedCurrent = false;
    }
    this.schedulePreviewPaint(true);
    this.renderCurrentFrame();
    this.emit();
  }

  public loadPreset(presetId: string): void {
    if (this.exporting) return;
    const preset = BUILTIN_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    this.clearPreviewTimer();
    this.loadSeq++;
    this.sourceSeq++;
    const rendered = preset.renderToCanvas();
    this.rawSource = rendered;
    this.activePresetId = preset.id;
    this.imageName = `${preset.label} (Preset)`;
    this.customBgSeeds = [];
    this.activeSourceCanvas = null;
    this.plan = null;
    this.paintRenderer = null;
    this.previewPaintCache = null;
    this.compareOriginal = false;
    this.hasExportedCurrent = false;
    this.urlFeedback = '';
    this.urlFeedbackError = false;
    this.scene3d?.clearSourceTextures();
    const balancedBg = detectBalancedBlockColor(rendered);
    this.config = {
      ...this.config,
      topText: preset.topText,
      slabAspect: 'auto',
      fitMode: 'contain',
      imagePaddingPct: 0,
      imageZoom: 1,
      imageOffsetX: 0,
      imageOffsetY: 0,
      bgFillColor: balancedBg,
    };
    this.processed = this.computeProcessed();
    this.generateSimulation();
  }

  public async loadImageFile(file: File): Promise<void> {
    if (this.exporting) return;
    const myLoad = ++this.loadSeq;
    this.urlFeedback = '';
    this.urlFeedbackError = false;
    const url = URL.createObjectURL(file);
    try {
      await this.loadImageElementFromSrc(url, file.name, false, myLoad);
    } catch (err) {
      if (myLoad !== this.loadSeq) return;
      this.reportNotice(err instanceof Error ? err.message : 'No se pudo cargar esa imagen.', true);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  public async loadImageUrl(url: string): Promise<void> {
    if (this.exporting) return;
    const clean = unwrapClientImageUrl(url.trim());
    if (!clean) {
      this.reportNotice('Pega un enlace de imagen válido antes de cargar.', true);
      return;
    }
    const myLoad = ++this.loadSeq;
    const isDataUrl = /^data:image\//i.test(clean);
    const label = isDataUrl ? 'imagen_arrastrada.png' : clean.split('/').pop()?.split('?')[0] || 'Imagen URL';
    try {
      this.reportNotice('Cargando imagen desde enlace…', false);
      await this.loadImageElementFromSrc(clean, label, !isDataUrl, myLoad);
    } catch {
      if (myLoad !== this.loadSeq) return;
      if (!isDataUrl && /^https?:\/\//i.test(clean)) {
        try {
          const resp = await fetch(clean, { mode: 'cors' });
          if (myLoad !== this.loadSeq || this.exporting) return;
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const blob = await resp.blob();
          if (myLoad !== this.loadSeq || this.exporting) return;
          const objUrl = URL.createObjectURL(blob);
          try {
            await this.loadImageElementFromSrc(objUrl, label, false, myLoad);
          } finally {
            URL.revokeObjectURL(objUrl);
          }
          return;
        } catch {
          if (myLoad !== this.loadSeq) return;
        }
      }
      const msg = 'No se pudo cargar la imagen desde esa URL (puede bloquear CORS; prueba copiar y pegar con Cmd/Ctrl+V).';
      this.reportNotice(msg, true);
    }
  }

  private async loadImageElementFromSrc(
    src: string,
    name: string,
    crossOrigin = false,
    expectedLoadSeq?: number,
  ): Promise<void> {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      if (crossOrigin) el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo cargar la imagen.'));
      el.src = src;
    });
    if ((expectedLoadSeq !== undefined && expectedLoadSeq !== this.loadSeq) || this.exporting) {
      return;
    }

    this.clearPreviewTimer();
    this.sourceSeq++;
    const cleaned = trimTransparentOuterPadding(img);
    this.rawSource = cleaned;
    this.activePresetId = null;
    this.imageName = name;
    this.customBgSeeds = [];
    this.activeSourceCanvas = null;
    this.plan = null;
    this.paintRenderer = null;
    this.previewPaintCache = null;
    this.scene3d?.clearSourceTextures();

    const balancedBg = detectBalancedBlockColor(cleaned);
    const nextTopText =
      this.config.topText === 'CAN YOU GUESS\nTHE ANIMAL?'
        ? 'CAN YOU GUESS\nTHE PAINTING?'
        : this.config.topText;
    this.config = {
      ...this.config,
      topText: nextTopText,
      slabAspect: 'auto',
      fitMode: 'contain',
      imagePaddingPct: 0,
      imageZoom: 1,
      imageOffsetX: 0,
      imageOffsetY: 0,
      bgFillColor: balancedBg,
    };
    this.processed = this.computeProcessed();
    this.hasGenerated = false;
    this.hasExportedCurrent = false;
    this.needsRegenerate = false;
    this.compareOriginal = false;
    this.playing = false;
    this.currentTime = 0;
    this.lastStrokeSoundIndex = 0;
    this.lastDipDabSoundId = 0;
    this.lastDipMixSoundId = 0;
    this.finalSoundPlayed = false;
    silenceLiveAudio();
    this.activeViewTab = 'preview';
    this.urlFeedback = '';
    this.urlFeedbackError = false;
    this.schedulePreviewPaint(true);
    this.renderCurrentFrame();
    this.emit();
  }

  public generateSimulation(): void {
    if (this.exporting || !this.processed) return;
    this.activeSourceCanvas = this.processed.preparedCanvas;
    this.activeCanvasWorldW = this.processed.canvasWorldW;
    this.activeCanvasWorldH = this.processed.canvasWorldH;

    this.plan = buildPainterlyTimeline({
      sourceCanvas: this.activeSourceCanvas,
      paintStyle: this.config.paintStyle,
      paintOrder: this.config.paintOrder,
      detailLevel: this.config.detailLevel,
      paintSpeed: this.config.paintSpeed,
      stagePauseSec: this.config.stagePauseSec,
      revealHoldSec: this.config.revealHoldSec,
      targetDurationSec: this.config.targetDurationSec,
    });
    if (!this.paintRenderer) {
      this.paintRenderer = new IncrementalPaintRenderer(
        this.activeSourceCanvas.width,
        this.activeSourceCanvas.height,
        this.config.paintStyle,
        Boolean(this.plan.isAchromatic),
      );
    } else {
      this.paintRenderer.reset(
        this.activeSourceCanvas.width,
        this.activeSourceCanvas.height,
        this.config.paintStyle,
        Boolean(this.plan.isAchromatic),
      );
    }
    if (this.scene3d) {
      this.scene3d.setRevealPhotoSource(this.activeSourceCanvas, this.config.paintStyle);
      this.scene3d.setPaletteSwatches(this.plan.paletteSwatches ?? []);
      this.scene3d.resetMixPuddle();
    }
    this.hasGenerated = true;
    this.hasExportedCurrent = false;
    this.needsRegenerate = false;
    this.compareOriginal = false;
    this.activeViewTab = 'simulation';
    this.restart();
  }

  public play(): void {
    if (this.exporting || !this.rawSource || !this.hasGenerated || !this.plan) return;
    unlockLiveAudio();
    if (this.activeViewTab !== 'simulation') {
      this.activeViewTab = 'simulation';
    }
    if (this.currentTime >= this.plan.totalDurationSec) {
      this.currentTime = 0;
      this.syncSoundTrackersToTime(0);
    }
    this.playing = true;
    this.lastRafMs = performance.now();
    this.renderCurrentFrame();
    this.emit();
  }

  public pause(): void {
    if (this.exporting) return;
    this.playing = false;
    silenceLiveAudio();
    this.emit();
  }

  public togglePlay(): void {
    if (this.exporting) return;
    if (this.playing) this.pause();
    else this.play();
  }

  public restart(): void {
    if (this.exporting || !this.rawSource || !this.hasGenerated || !this.plan) return;
    unlockLiveAudio();
    this.currentTime = 0;
    this.syncSoundTrackersToTime(0);
    this.playing = true;
    this.lastRafMs = performance.now();
    this.renderCurrentFrame();
    this.emit();
  }

  public finishRevealNow(): void {
    if (this.exporting) return;
    unlockLiveAudio();
    if (!this.hasGenerated || !this.plan || this.plan.strokes.length === 0) return;
    this.activeViewTab = 'simulation';
    const lastStroke = this.plan.strokes[this.plan.strokes.length - 1];
    const lastPause = this.plan.pauses[this.plan.pauses.length - 1];
    const revealStart = lastPause && lastPause.endTime > lastStroke.endTime ? lastPause.endTime : lastStroke.endTime;
    this.currentTime = revealStart + 0.05;
    this.playing = true;
    this.lastRafMs = performance.now();
    this.lastStrokeSoundIndex = lastStroke ? lastStroke.index : 0;
    this.finalSoundPlayed = false;
    if (this.config.soundEnabled) {
      this.finalSoundPlayed = true;
      triggerLiveFinalChime(this.config.soundVol);
    }
    this.renderCurrentFrame();
    this.emit();
  }

  public seek(timeSec: number): void {
    if (this.exporting || !this.rawSource || !this.hasGenerated || !this.plan) return;
    this.currentTime = Math.max(0, Math.min(this.plan.totalDurationSec, timeSec));
    this.syncSoundTrackersToTime(this.currentTime);
    this.renderCurrentFrame();
    this.emitProgress();
  }

  public toggleSound(): void {
    unlockLiveAudio();
    this.updateConfig({ soundEnabled: !this.config.soundEnabled });
  }

  public testFinalSound(): void {
    unlockLiveAudio();
    triggerLiveFinalChime(this.config.soundVol);
  }

  public toggleLoop(): void {
    this.updateConfig({ loopPlayback: !this.config.loopPlayback });
  }

  public exportPng(): boolean {
    if (this.exporting || !this.displayCanvas || !this.rawSource) {
      if (!this.rawSource) {
        this.reportNotice('Carga una imagen antes de exportar PNG.', true);
      }
      return false;
    }
    const prevTab = this.activeViewTab;
    const prevCompare = this.compareOriginal;
    if (this.hasGenerated && (prevTab !== 'simulation' || prevCompare)) {
      this.activeViewTab = 'simulation';
      this.compareOriginal = false;
    } else if (prevCompare) {
      this.compareOriginal = false;
    }
    if (this.activeViewTab === 'simulation' && this.scene3d?.isContextLost()) {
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
    this.renderCurrentFrame();
    const snapCanvas = document.createElement('canvas');
    snapCanvas.width = this.displayCanvas.width;
    snapCanvas.height = this.displayCanvas.height;
    const snapCtx = snapCanvas.getContext('2d');
    if (snapCtx) {
      snapCtx.drawImage(this.displayCanvas, 0, 0);
    }
    if (resized) {
      this.displayCanvas.width = prevW;
      this.displayCanvas.height = prevH;
      this.scene3d?.setSize(prevW, prevH, this.config.aspect);
    }
    const exportSourceSeq = this.sourceSeq;
    const fname = `paintstroke_${this.config.aspect.replace(':', 'x')}_${quality}.png`;
    (snapCtx ? snapCanvas : this.displayCanvas).toBlob((blob) => {
      if (this.disposed || this.sourceSeq !== exportSourceSeq) return;
      if (!blob) {
        this.reportNotice('No se pudo generar la imagen PNG.', true);
        return;
      }
      triggerBlobDownload(blob, fname);
      this.hasExportedCurrent = true;
      this.reportNotice('Imagen PNG guardada en Descargas.', false);
    }, 'image/png');
    if (resized || prevTab !== this.activeViewTab || prevCompare !== this.compareOriginal) {
      this.activeViewTab = prevTab;
      this.compareOriginal = prevCompare;
      this.renderCurrentFrame();
    }
    this.emit();
    return true;
  }

  private syncSoundTrackersToTime(t: number): void {
    if (!this.plan) {
      this.lastStrokeSoundIndex = 0;
      this.lastDipDabSoundId = 0;
      this.lastDipMixSoundId = 0;
      this.finalSoundPlayed = false;
      return;
    }
    const ev = evaluatePaintTimelineAt(
      this.plan,
      t,
      this.activeCanvasWorldW,
      this.activeCanvasWorldH,
      this.scene3d?.getPaletteAnchors(),
    );
    this.lastStrokeSoundIndex = ev.completedCount;
    let lastDab = 0;
    let lastMix = 0;
    for (const d of this.plan.dipEvents ?? []) {
      const span = Math.max(0.05, d.endTime - d.startTime);
      const dabAt = d.startTime + span * (d.mixInPuddle ? 0.34 : 0.30);
      if (t >= dabAt) lastDab = d.id;
      if (d.mixInPuddle && t >= d.startTime + span * 0.64) lastMix = d.id;
    }
    this.lastDipDabSoundId = lastDab;
    this.lastDipMixSoundId = lastMix;
    this.finalSoundPlayed = ev.phase === 'reveal';
    if (t <= 0.05) {
      this.scene3d?.resetMixPuddle();
    }
  }

  public startOrAbortVideoExport(format: VideoFormat): Promise<void> {
    if (this.exporting) {
      this.abortExportRequested = true;
      this.exportMessage = 'Cancelando exportación…';
      this.emit();
      return Promise.resolve();
    }
    return this.exportVideo(format);
  }

  public async startOrAbortGifExport(): Promise<void> {
    if (this.exporting) {
      this.abortExportRequested = true;
      this.exportMessage = 'Cancelando exportación…';
      this.emit();
      return;
    }
    await this.exportGif();
  }

  public async exportGif(): Promise<void> {
    if (this.exporting || !this.processed || !this.displayCanvas) return;
    this.clearPreviewTimer();
    if (!this.hasGenerated || this.needsRegenerate || !this.plan || !this.activeSourceCanvas) {
      this.activeSourceCanvas = this.processed.preparedCanvas;
      this.activeCanvasWorldW = this.processed.canvasWorldW;
      this.activeCanvasWorldH = this.processed.canvasWorldH;
      this.plan = buildPainterlyTimeline({
        sourceCanvas: this.activeSourceCanvas,
        paintStyle: this.config.paintStyle,
        paintOrder: this.config.paintOrder,
        detailLevel: this.config.detailLevel,
        paintSpeed: this.config.paintSpeed,
        stagePauseSec: this.config.stagePauseSec,
        revealHoldSec: this.config.revealHoldSec,
      });
      if (!this.paintRenderer) {
        this.paintRenderer = new IncrementalPaintRenderer(
          this.activeSourceCanvas.width,
          this.activeSourceCanvas.height,
          this.config.paintStyle,
          Boolean(this.plan.isAchromatic),
        );
      } else {
        this.paintRenderer.reset(
          this.activeSourceCanvas.width,
          this.activeSourceCanvas.height,
          this.config.paintStyle,
          Boolean(this.plan.isAchromatic),
        );
      }
      this.scene3d?.setRevealPhotoSource(this.activeSourceCanvas, this.config.paintStyle);
      this.currentTime = Math.min(this.currentTime, this.plan.totalDurationSec);
      this.hasGenerated = true;
      this.needsRegenerate = false;
      this.renderCurrentFrame();
    }
    if (!this.plan) return;
    if (!this.scene3d || this.scene3d.isContextLost()) {
      this.reportNotice('No se pudo exportar GIF porque el visor 3D perdió el contexto gráfico.', true);
      return;
    }

    const wasPlaying = this.playing;
    const prevTab = this.activeViewTab;
    const prevTime = this.currentTime;
    this.playing = false;
    silenceLiveAudio();
    this.exporting = true;
    this.abortExportRequested = false;
    this.exportProgress = 2;
    this.exportMessage = 'Preparando GIF…';
    this.activeViewTab = 'simulation';
    this.emit();

    try {
      const box = computeGifBox(this.displayCanvas.width, this.displayCanvas.height, 520);
      const off = document.createElement('canvas');
      off.width = box.width;
      off.height = box.height;
      if (!off.getContext('2d', { willReadFrequently: true })) throw new Error('Contexto 2D no disponible para GIF.');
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
      triggerBlobDownload(blob, `paintstroke_${box.width}x${box.height}.gif`);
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
      this.activeViewTab = prevTab;
      this.currentTime = prevTime;
      if (!this.disposed) this.playing = wasPlaying;
      this.lastRafMs = performance.now();
      this.renderCurrentFrame();
      this.emit();
    }
  }

  public async exportVideo(format: VideoFormat): Promise<void> {
    if (this.exporting || !this.processed) return;
    this.clearPreviewTimer();
    if (!this.hasGenerated || this.needsRegenerate || !this.plan || !this.activeSourceCanvas) {
      this.activeSourceCanvas = this.processed.preparedCanvas;
      this.activeCanvasWorldW = this.processed.canvasWorldW;
      this.activeCanvasWorldH = this.processed.canvasWorldH;
      this.plan = buildPainterlyTimeline({
        sourceCanvas: this.activeSourceCanvas,
        paintStyle: this.config.paintStyle,
        paintOrder: this.config.paintOrder,
        detailLevel: this.config.detailLevel,
        paintSpeed: this.config.paintSpeed,
        stagePauseSec: this.config.stagePauseSec,
        revealHoldSec: this.config.revealHoldSec,
        targetDurationSec: this.config.targetDurationSec,
      });
      if (!this.paintRenderer) {
        this.paintRenderer = new IncrementalPaintRenderer(
          this.activeSourceCanvas.width,
          this.activeSourceCanvas.height,
          this.config.paintStyle,
          Boolean(this.plan.isAchromatic),
        );
      } else {
        this.paintRenderer.reset(
          this.activeSourceCanvas.width,
          this.activeSourceCanvas.height,
          this.config.paintStyle,
          Boolean(this.plan.isAchromatic),
        );
      }
      this.scene3d?.setRevealPhotoSource(this.activeSourceCanvas, this.config.paintStyle);
      this.scene3d?.setPaletteSwatches(this.plan.paletteSwatches ?? []);
      this.currentTime = Math.min(this.currentTime, this.plan.totalDurationSec);
      this.hasGenerated = true;
      this.needsRegenerate = false;
      this.renderCurrentFrame();
    }
    if (!this.plan || !this.activeSourceCanvas) return;

    const wasPlaying = this.playing;
    this.playing = false;
    silenceLiveAudio();
    // Free live IncrementalPaintRenderer snapshot cache (~56 MB) while export renderer allocates its own
    this.paintRenderer?.clearSnapshots();
    this.exporting = true;
    this.abortExportRequested = false;
    this.exportProgress = 0;
    this.exportMessage = 'Iniciando exportación...';
    this.emit();

    try {
      const { blob, filename, actualFormat } = await exportPaintStrokeVideo({
        config: this.config,
        plan: this.plan,
        sourceCanvas: this.activeSourceCanvas,
        canvasWorldW: this.activeCanvasWorldW,
        canvasWorldH: this.activeCanvasWorldH,
        format,
        fps: 30,
        shouldAbort: () => this.abortExportRequested,
        onProgress: (pct, msg) => {
          this.exportProgress = pct;
          this.exportMessage = msg;
          this.emit();
        },
      });

      triggerBlobDownload(blob, filename);
      this.hasExportedCurrent = true;
      this.urlFeedback = `Video .${actualFormat.toUpperCase()} guardado en Descargas.`;
      this.urlFeedbackError = false;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Formato no soportado';
      if (msg.toLowerCase().includes('cancel')) {
        this.reportNotice('Exportación de video cancelada.', false);
      } else {
        this.reportNotice(`Error al exportar video: ${msg}`, true);
      }
    } finally {
      this.exporting = false;
      this.abortExportRequested = false;
      this.exportProgress = 0;
      this.exportMessage = '';
      if (!this.disposed) {
        this.playing = wasPlaying;
      }
      this.lastRafMs = performance.now();
      this.emit();
    }
  }

  public getSnapshot(): StudioSnapshot {
    const hasImg = Boolean(this.rawSource && this.processed);
    const hasTimeline = hasImg && this.hasGenerated && Boolean(this.plan);
    const safeTime = hasTimeline ? this.currentTime : 0;
    const ev =
      hasTimeline && this.plan
        ? evaluatePaintTimelineAt(this.plan, safeTime, this.activeCanvasWorldW, this.activeCanvasWorldH)
        : null;
    return {
      sourceSeq: this.sourceSeq,
      activePresetId: this.activePresetId,
      hasImage: hasImg,
      activeViewTab: this.activeViewTab,
      previewTool: this.previewTool,
      hasGenerated: this.hasGenerated,
      hasExportedCurrent: this.hasExportedCurrent,
      needsRegenerate: this.needsRegenerate,
      compareOriginal: this.compareOriginal,
      customBgSeedCount: this.customBgSeeds.length,
      sourceThumbUrl: this.processed?.thumbDataUrl ?? '',
      canvasWorldW: this.processed?.canvasWorldW ?? 3.2,
      canvasWorldH: this.processed?.canvasWorldH ?? 3.2,
      sourceAspectLabel: this.processed ? `${this.processed.sourceWidth}×${this.processed.sourceHeight}` : 'Sin imagen',
      playing: this.playing,
      currentTime: safeTime,
      duration: hasTimeline && this.plan ? this.plan.totalDurationSec : 0,
      currentStrokes: ev ? ev.completedCount + (ev.activeStroke ? 1 : 0) : 0,
      totalStrokes: hasTimeline && this.plan ? this.plan.strokes.length : 0,
      currentStageName: ev?.currentStageName ?? '',
      detailPct: ev?.detailPct ?? 0,
      phase: ev?.phase ?? 'intro',
      imageName: this.imageName,
      urlFeedback: this.urlFeedback,
      urlFeedbackError: this.urlFeedbackError,
      exporting: this.exporting,
      exportProgress: this.exportProgress,
      exportMessage: this.exportMessage,
    };
  }

  private buildProgressSnapshot(
    evOverride?: ReturnType<typeof evaluatePaintTimelineAt> | null,
  ): PaintProgressSnapshot {
    const hasTimeline = Boolean(this.rawSource && this.processed && this.hasGenerated && this.plan);
    const safeTime = hasTimeline ? this.currentTime : 0;
    const ev =
      evOverride !== undefined
        ? evOverride
        : hasTimeline && this.plan
          ? evaluatePaintTimelineAt(this.plan, safeTime, this.activeCanvasWorldW, this.activeCanvasWorldH)
          : null;
    return {
      currentTime: safeTime,
      duration: hasTimeline && this.plan ? this.plan.totalDurationSec : 0,
      currentStrokes: ev ? ev.completedCount + (ev.activeStroke ? 1 : 0) : 0,
      totalStrokes: hasTimeline && this.plan ? this.plan.strokes.length : 0,
      currentStageName: ev?.currentStageName ?? '',
      detailPct: ev?.detailPct ?? 0,
      phase: ev?.phase ?? 'intro',
    };
  }

  public subscribe(fn: (snap: StudioSnapshot) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public subscribeProgress(fn: (progress: PaintProgressSnapshot) => void): () => void {
    this.progressListeners.add(fn);
    fn(this.buildProgressSnapshot());
    return () => this.progressListeners.delete(fn);
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
    this.emitProgress();
  }

  private emitProgress(evOverride?: ReturnType<typeof evaluatePaintTimelineAt> | null): void {
    if (this.progressListeners.size === 0) return;
    const progress = this.buildProgressSnapshot(evOverride);
    this.progressListeners.forEach((fn) => fn(progress));
  }

  private startLoop(): void {
    if (this.rafId !== null) return;
    this.lastRafMs = performance.now();
    const tick = (now: number) => {
      if (this.disposed || !this.displayCanvas) {
        this.rafId = null;
        return;
      }
      const dt = Math.min(0.08, Math.max(0, (now - this.lastRafMs) / 1000));
      this.lastRafMs = now;

      if (this.playing && !this.exporting && this.activeViewTab === 'simulation' && this.hasGenerated && this.plan) {
        this.currentTime += dt;
        let ended = false;
        if (this.currentTime >= this.plan.totalDurationSec) {
          if (this.config.loopPlayback) {
            this.currentTime = 0;
            this.lastStrokeSoundIndex = 0;
            this.lastDipDabSoundId = 0;
            this.lastDipMixSoundId = 0;
            this.finalSoundPlayed = false;
            this.scene3d?.resetMixPuddle();
          } else {
            this.currentTime = this.plan.totalDurationSec;
            this.playing = false;
            ended = true;
          }
        }

        const ev = evaluatePaintTimelineAt(
          this.plan,
          this.currentTime,
          this.activeCanvasWorldW,
          this.activeCanvasWorldH,
          this.scene3d?.getPaletteAnchors(),
        );
        if (this.config.soundEnabled) {
          const minIntervalMs = getStrokeAudioMinIntervalSec(this.plan.totalDurationSec) * 1000;
          if (ev.activeStroke && ev.activeStroke.index > this.lastStrokeSoundIndex) {
            this.lastStrokeSoundIndex = ev.activeStroke.index;
            if (now - this.lastStrokeSoundMs >= minIntervalMs) {
              this.lastStrokeSoundMs = now;
              const s = ev.activeStroke;
              triggerLiveBrushSound(
                this.config.soundPreset,
                this.config.soundVol,
                s.index,
                s.endTime - s.startTime,
                {
                  widthNorm: s.widthNorm,
                  arcLenNorm: Math.hypot(s.cx - s.x0, s.cy - s.y0) + Math.hypot(s.x1 - s.cx, s.y1 - s.cy),
                  stageIndex: s.stageIndex,
                },
              );
            }
          }
          if (ev.activeDip) {
            const span = Math.max(0.05, ev.activeDip.endTime - ev.activeDip.startTime);
            if (ev.dipSubPhase === 'dab' && ev.activeDip.id > this.lastDipDabSoundId) {
              this.lastDipDabSoundId = ev.activeDip.id;
              triggerLivePaletteDab(this.config.soundVol, ev.activeDip.id, span * (ev.activeDip.mixInPuddle ? 0.16 : 0.24));
            } else if (ev.dipSubPhase === 'mix' && ev.activeDip.id > this.lastDipMixSoundId) {
              this.lastDipMixSoundId = ev.activeDip.id;
              triggerLivePaletteMix(this.config.soundVol, ev.activeDip.id, span * 0.18);
            }
          }
          if (ev.phase === 'reveal' && !this.finalSoundPlayed) {
            this.finalSoundPlayed = true;
            triggerLiveFinalChime(this.config.soundVol);
          }
        }

        this.renderCurrentFrame();
        if (ended) {
          this.emit();
        } else {
          this.emitProgress(ev);
        }
      }

      if (!this.disposed) {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private renderCurrentFrame(): void {
    if (this.disposed || !this.displayCanvas) return;
    if (this.displayCanvas.width <= 0 || this.displayCanvas.height <= 0) return;

    try {
      if (!this.rawSource || !this.processed) {
        const ctx = this.displayCanvas.getContext('2d');
        ctx?.clearRect(0, 0, this.displayCanvas.width, this.displayCanvas.height);
        return;
      }

      if (this.activeViewTab === 'original') {
        renderOriginalOrPreviewFrame({
          targetCanvas: this.displayCanvas,
          processed: this.processed,
          mode: 'original',
          compareSplit: false,
          config: this.config,
          resolvedTheme: this.resolvedTheme,
        });
        return;
      }

      if (this.activeViewTab === 'preview') {
        const previewKey = this.getPreviewPaintKey();
        const cachedCanvas =
          this.previewPaintCache?.key === previewKey ? this.previewPaintCache.canvas : null;
        if (!cachedCanvas && this.previewPaintTimer === null) {
          this.schedulePreviewPaint(true);
        }
        if (this.scene3d && !this.scene3d.isContextLost()) {
          const texCanvas = cachedCanvas || this.processed.preparedCanvas;
          this.scene3d.setRevealPhotoSource(this.processed.preparedCanvas, this.config.paintStyle);
          this.scene3d.renderFrame({
            config: this.config,
            paintCanvas: texCanvas,
            canvasWorldW: this.processed.canvasWorldW,
            canvasWorldH: this.processed.canvasWorldH,
            revealProgress: 1,
            phase: 'reveal',
            brushPose: { visible: false, touchingCanvas: false, x: 0, y: 0, z: 2, tiltX: 0, tiltZ: 0, spinY: 0, bristleColor: [245, 240, 232] },
            texRevision: this.processedVersion * 1000 + (cachedCanvas ? 1 : 0),
            disableEndGlide: true,
          });
          const webglCanvas = this.scene3d.getDomCanvas();
          if (webglCanvas.width > 0 && webglCanvas.height > 0) {
            const strokeCount = this.plan?.strokes.length || 0;
            const stageTxt = cachedCanvas ? 'OBRA TERMINADA' : 'CALCULANDO PINCELADAS…';
            const previewConfig =
              strokeCount > 0 ? this.config : { ...this.config, showCounters: false };
            if (this.compareOriginal) {
              if (!this.previewFinalCanvas) this.previewFinalCanvas = document.createElement('canvas');
              this.previewFinalCanvas.width = this.displayCanvas.width;
              this.previewFinalCanvas.height = this.displayCanvas.height;
              compositePaintSceneWithOverlay({
                targetCanvas: this.previewFinalCanvas,
                webglCanvas,
                config: previewConfig,
                currentStrokes: strokeCount,
                stageName: stageTxt,
                detailPct: 100,
                phase: 'reveal',
                revealProgress: 1,
                milestonePop: 0,
              });
              renderOriginalOrPreviewFrame({
                targetCanvas: this.displayCanvas,
                processed: this.processed,
                mode: 'preview',
                compareSplit: true,
                config: this.config,
                finalPaintedCanvas: cachedCanvas,
                final3dCanvas: this.previewFinalCanvas,
                isUpdatingPreview: !cachedCanvas,
                resolvedTheme: this.resolvedTheme,
              });
            } else {
              compositePaintSceneWithOverlay({
                targetCanvas: this.displayCanvas,
                webglCanvas,
                config: previewConfig,
                currentStrokes: strokeCount,
                stageName: stageTxt,
                detailPct: 100,
                phase: 'reveal',
                revealProgress: 1,
                milestonePop: 0,
              });
            }
            return;
          }
        }
        renderOriginalOrPreviewFrame({
          targetCanvas: this.displayCanvas,
          processed: this.processed,
          mode: 'preview',
          compareSplit: this.compareOriginal,
          config: this.config,
          finalPaintedCanvas: cachedCanvas,
          isUpdatingPreview: !cachedCanvas,
          resolvedTheme: this.resolvedTheme,
        });
        return;
      }

      if (!this.scene3d || this.scene3d.isContextLost() || !this.plan || !this.paintRenderer) return;
      const ev = evaluatePaintTimelineAt(
        this.plan,
        this.currentTime,
        this.activeCanvasWorldW,
        this.activeCanvasWorldH,
        this.scene3d.getPaletteAnchors(),
      );
      const paintCanvas = this.paintRenderer.renderAtState(
        this.plan.strokes,
        ev.completedCount,
        ev.activeStroke,
        ev.strokeDrawProgress,
      );
      const texRevision =
        this.sourceSeq * 10_000_000 +
        ev.completedCount * 100 +
        (ev.activeStroke ? Math.round(ev.strokeDrawProgress * 99) : 0);
      this.scene3d.renderFrame({
        config: this.config,
        paintCanvas,
        canvasWorldW: this.activeCanvasWorldW,
        canvasWorldH: this.activeCanvasWorldH,
        revealProgress: ev.revealProgress,
        phase: ev.phase,
        brushPose: ev.brushPose,
        texRevision,
        timeSec: this.currentTime,
        cameraBias: ev.cameraBias,
        paletteMix: ev.brushPose.paletteMix ?? null,
      });
      const webglCanvas = this.scene3d.getDomCanvas();
      if (webglCanvas.width <= 0 || webglCanvas.height <= 0) return;
      compositePaintSceneWithOverlay({
        targetCanvas: this.displayCanvas,
        webglCanvas,
        config: this.config,
        currentStrokes: ev.completedCount + (ev.activeStroke ? 1 : 0),
        stageName: ev.currentStageName,
        detailPct: ev.detailPct,
        phase: ev.phase,
        revealProgress: ev.revealProgress,
        milestonePop: ev.milestonePop,
      });
    } catch (err) {
      if (!this.disposed) console.warn('[paintstroke] renderFrame error:', err);
    }
  }

  private renderSimulationFrameTo(targetCanvas: HTMLCanvasElement, timeSec: number): void {
    if (!this.scene3d || this.scene3d.isContextLost() || !this.plan || !this.paintRenderer) {
      throw new Error('El visor 3D perdió el contexto gráfico.');
    }
    const ev = evaluatePaintTimelineAt(
      this.plan,
      timeSec,
      this.activeCanvasWorldW,
      this.activeCanvasWorldH,
      this.scene3d.getPaletteAnchors(),
    );
    const paintCanvas = this.paintRenderer.renderAtState(
      this.plan.strokes,
      ev.completedCount,
      ev.activeStroke,
      ev.strokeDrawProgress,
    );
    const texRevision =
      this.sourceSeq * 10_000_000 +
      ev.completedCount * 100 +
      (ev.activeStroke ? Math.round(ev.strokeDrawProgress * 99) : 0);
    this.scene3d.renderFrame({
      config: this.config,
      paintCanvas,
      canvasWorldW: this.activeCanvasWorldW,
      canvasWorldH: this.activeCanvasWorldH,
      revealProgress: ev.revealProgress,
      phase: ev.phase,
      brushPose: ev.brushPose,
      texRevision,
      timeSec,
      cameraBias: ev.cameraBias,
      paletteMix: ev.brushPose.paletteMix ?? null,
    });
    const webglCanvas = this.scene3d.getDomCanvas();
    if (webglCanvas.width <= 0 || webglCanvas.height <= 0) return;
    compositePaintSceneWithOverlay({
      targetCanvas,
      webglCanvas,
      config: this.config,
      currentStrokes: ev.completedCount + (ev.activeStroke ? 1 : 0),
      stageName: ev.currentStageName,
      detailPct: ev.detailPct,
      phase: ev.phase,
      revealProgress: ev.revealProgress,
      milestonePop: ev.milestonePop,
    });
  }
}
