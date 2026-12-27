import type { SharedSourcePayload } from '../../config/brand';
import { cloneSourceToCanvas, unwrapClientImageUrl } from '../dropHelper';
import {
  buildAdaptedSurfaceImage,
  getPreviewRectInCanvas,
  trimTransparentOuterPadding,
  type SharedCustomBgSeed,
  type SharedProcessedImageResult,
} from '../imageFraming';
import { exportAnimatedGifPipeline } from '../gifEncoder';
import { getLiveAudioContext } from './audioUtils';
import { drawScene3dTextOverlay } from '../overlay3d';
import { renderSideBySideCompare } from '../previewCompare';
import type { ResolvedTheme } from '../theme';
import {
  exportEncodedVideoPipeline,
  getExportResolution,
  getQualityLongSide,
  getStoredVideoQuality,
  triggerBlobDownload,
  type SharedVideoFormat,
} from '../videoExportCore';
import type {
  LabBaseConfig,
  LabDefinition,
  LabPreviewTool,
  LabRendererHandle,
  LabSnapshot,
  LabStageTab,
} from './types';

function loadImageElement(src: string, crossOrigin = false): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = 'anonymous';
    img.onload = () => {
      if ((img.naturalWidth || img.width) > 0 && (img.naturalHeight || img.height) > 0) {
        resolve(img);
      } else {
        reject(new Error('Imagen inválida.'));
      }
    };
    img.onerror = () => reject(new Error('No se pudo cargar la imagen.'));
    img.src = src;
  });
}

export class GenerativeLabEngine {
  public readonly def: LabDefinition;
  private config: LabBaseConfig;
  private params: Record<string, unknown>;
  private resolvedTheme: ResolvedTheme = 'dark';
  private renderer: LabRendererHandle;

  private listeners = new Set<(snap: LabSnapshot) => void>();
  private progressListeners = new Set<
    (p: { currentTime: number; duration: number; phaseLabel: string }) => void
  >();
  private displayCanvas: HTMLCanvasElement | null = null;
  private offscreenPreview: HTMLCanvasElement;
  private offscreenRender: HTMLCanvasElement;
  private compareSourcePreview: HTMLCanvasElement | null = null;

  private sourceCanvas: HTMLCanvasElement | null = null;
  private processed: SharedProcessedImageResult | null = null;
  private customBgSeeds: SharedCustomBgSeed[] = [];
  private imageName = '';
  private activePresetId = '';
  private sourceSeq = 0;
  private loadSeq = 0;

  private activeViewTab: LabStageTab = 'preview';
  private compareOriginal = false;
  private previewTool: LabPreviewTool = 'move';
  private hasGenerated = false;
  private hasExportedCurrent = false;
  private needsRegenerate = false;
  private isPreparing = false;
  private prepareSeq = 0;
  private prepareTimer = 0;
  private pendingRebuildProcessed = false;

  private playing = false;
  private currentTime = 0;
  private duration = 0;
  private revealChimePlayed = false;
  private rafId = 0;
  private lastRafMs = 0;

  private exporting = false;
  private abortExport = false;
  private exportProgress = 0;
  private exportMessage = '';
  private urlFeedback = '';
  private urlFeedbackError = false;
  private noticeTimer = 0;
  private dragBaseX = 0;
  private dragBaseY = 0;
  private dragAccumX = 0;
  private dragAccumY = 0;
  private dragActive = false;
  private dragMoved = false;

  constructor(def: LabDefinition) {
    this.def = def;
    this.config = {
      topText: def.defaultTopText,
      showCounters: true,
      watermark: def.defaultWatermark,
      aspect: def.defaultAspect,
      slabAspect: def.defaultSlabAspect,
      animSpeed: 1.0,
      revealHoldSec: def.defaultHoldSec,
      soundEnabled: true,
      soundVol: def.defaultSoundVol,
      loopPlayback: true,
      bgMode: def.defaultBgMode,
      bgTol: 34,
      blockBgStyle: 'solid',
      bgFillColor: def.defaultBgFillColor,
      bgFillColor2: '#1e293b',
      fitMode: def.defaultFitMode,
      imagePaddingPct: 0,
      imageZoom: 1.0,
      imageOffsetX: 0,
      imageOffsetY: 0,
      sceneBgColor: 'auto',
      overlayTextColor: 'auto',
      overlayStrokeColor: 'auto',
      overlayAccentColor: 'auto',
    };
    this.params = { ...def.defaultParams };
    this.renderer = def.createRenderer();
    this.offscreenPreview = document.createElement('canvas');
    this.offscreenPreview.width = 720;
    this.offscreenPreview.height = 1280;
    this.offscreenRender = document.createElement('canvas');
    this.offscreenRender.width = 1080;
    this.offscreenRender.height = 1920;
  }

  public getConfig(): LabBaseConfig {
    return { ...this.config };
  }

  public getParams(): Record<string, unknown> {
    return { ...this.params };
  }

  public setResolvedTheme(theme: ResolvedTheme): void {
    if (this.resolvedTheme === theme) return;
    this.resolvedTheme = theme;
    this.renderCurrentDisplay();
  }

  public subscribe(fn: (snap: LabSnapshot) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public subscribeProgress(
    fn: (p: { currentTime: number; duration: number; phaseLabel: string }) => void,
  ): () => void {
    this.progressListeners.add(fn);
    fn({
      currentTime: this.currentTime,
      duration: this.duration,
      phaseLabel: this.computePhaseLabel(),
    });
    return () => this.progressListeners.delete(fn);
  }

  private computePhaseLabel(): string {
    if (!this.processed) return 'Sin imagen';
    if (this.isPreparing) return 'Procesando…';
    if (this.activeViewTab === 'original') return 'Imagen original';
    if (this.activeViewTab === 'preview') {
      return this.renderer.getPhaseLabel(1, true, this.params);
    }
    const total = this.duration;
    const holdScaled = this.config.revealHoldSec / Math.max(0.25, this.config.animSpeed);
    const activeTotal = Math.max(0.01, total - holdScaled);
    const prog = total > 0 ? Math.max(0, Math.min(1, this.currentTime / activeTotal)) : 0;
    const isReveal = total > 0 && this.currentTime >= activeTotal;
    return this.renderer.getPhaseLabel(prog, isReveal, this.params);
  }

  private emitProgress(): void {
    if (this.progressListeners.size === 0) return;
    const payload = {
      currentTime: this.currentTime,
      duration: this.duration,
      phaseLabel: this.computePhaseLabel(),
    };
    this.progressListeners.forEach((fn) => fn(payload));
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
    this.emitProgress();
  }

  public getSnapshot(): LabSnapshot {
    const hasImage = Boolean(this.processed);
    return {
      hasImage,
      hasGenerated: this.hasGenerated,
      hasExportedCurrent: this.hasExportedCurrent,
      needsRegenerate: this.needsRegenerate,
      isPreparing: this.isPreparing,
      imageName: this.imageName,
      imageDims: this.processed ? `${this.processed.sourceWidth}×${this.processed.sourceHeight}` : '',
      summaryMeta: hasImage ? this.renderer.getSummaryMeta(this.params) : '',
      sourceThumbUrl: this.processed?.thumbDataUrl || '',
      activePresetId: this.activePresetId,
      activeViewTab: this.activeViewTab,
      compareOriginal: this.compareOriginal,
      previewTool: this.previewTool,
      customBgSeedCount: this.customBgSeeds.length,
      playing: this.playing,
      currentTime: this.currentTime,
      duration: this.duration,
      phaseLabel: this.computePhaseLabel(),
      exporting: this.exporting,
      exportProgress: this.exportProgress,
      exportMessage: this.exportMessage,
      urlFeedback: this.urlFeedback,
      urlFeedbackError: this.urlFeedbackError,
      sourceSeq: this.sourceSeq,
      directAspect: hasImage ? (this.renderer.getDirectAspect?.(this.params) ?? null) : null,
    };
  }

  private clearNoticeTimer(): void {
    if (this.noticeTimer) {
      window.clearTimeout(this.noticeTimer);
      this.noticeTimer = 0;
    }
  }

  private clearPendingPrepare(): void {
    if (this.prepareTimer) {
      window.clearTimeout(this.prepareTimer);
      this.prepareTimer = 0;
    }
  }

  private schedulePreviewPrepare(rebuildProcessed: boolean): void {
    if (rebuildProcessed) {
      this.pendingRebuildProcessed = true;
    }
    this.clearPendingPrepare();
    this.prepareTimer = window.setTimeout(() => {
      this.prepareTimer = 0;
      if (!this.sourceCanvas || this.exporting) return;
      if (this.pendingRebuildProcessed) {
        this.pendingRebuildProcessed = false;
        this.rebuildProcessedImage();
      }
      if (this.activeViewTab === 'preview') {
        void this.prepareRendererForCurrentState(false);
      } else {
        this.needsRegenerate = true;
        this.emit();
      }
    }, 60);
  }

  public reportNotice(msg: string, isError: boolean): void {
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
    this.displayCanvas = canvas;
    this.syncDisplayCanvasSize();
    this.renderCurrentDisplay();
  }

  private syncDisplayCanvasSize(): void {
    const canvas = this.displayCanvas;
    if (!canvas) return;
    const directAspect =
      this.processed && !this.compareOriginal && this.activeViewTab !== 'original'
        ? (this.renderer.getDirectAspect?.(this.params) ?? null)
        : null;
    const res =
      directAspect && directAspect > 0
        ? this.computeScaledBox(directAspect, 1280)
        : getExportResolution(this.config.aspect);
    if (canvas.width !== res.width || canvas.height !== res.height) {
      canvas.width = res.width;
      canvas.height = res.height;
    }
  }

  public detachDisplayCanvas(): void {
    this.displayCanvas = null;
  }

  public resizeDisplayCanvas(w: number, h: number): void {
    const needOff = this.offscreenRender.width !== w || this.offscreenRender.height !== h;
    if (needOff) {
      this.offscreenRender.width = w;
      this.offscreenRender.height = h;
    }
    const needDisp = Boolean(
      this.displayCanvas && (this.displayCanvas.width !== w || this.displayCanvas.height !== h),
    );
    if (needDisp && this.displayCanvas) {
      this.displayCanvas.width = w;
      this.displayCanvas.height = h;
    }
    if (needOff || needDisp) {
      this.renderCurrentDisplay();
    }
  }

  private computeScaledDuration(): number {
    const base = this.renderer.getBaseDurationSec(this.params, this.config.revealHoldSec);
    return Math.max(2.0, base / Math.max(0.25, this.config.animSpeed));
  }

  private rebuildProcessedImage(): void {
    if (!this.sourceCanvas) {
      this.processed = null;
      this.compareSourcePreview = null;
      return;
    }
    const maxSide = this.def.prepMaxSide ?? 560;
    this.processed = buildAdaptedSurfaceImage({
      source: this.sourceCanvas,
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
      maxSide,
      targetArea: 16,
      maxWorldDim: 5.5,
    });
    this.compareSourcePreview = this.processed.originalCanvas;
  }

  private async prepareRendererForCurrentState(autoPlayAfter = false): Promise<boolean> {
    this.clearPendingPrepare();
    if (this.pendingRebuildProcessed && this.sourceCanvas) {
      this.pendingRebuildProcessed = false;
      this.rebuildProcessedImage();
    }
    if (!this.processed) return false;
    const seq = ++this.prepareSeq;
    this.isPreparing = true;
    this.emit();
    try {
      const res = getExportResolution(this.config.aspect);
      await this.renderer.prepare(
        {
          processed: this.processed,
          aspect: this.config.aspect,
          width: res.width,
          height: res.height,
          customBgSeeds: this.customBgSeeds,
        },
        this.params,
      );
      if (seq !== this.prepareSeq) return false;
      this.duration = this.computeScaledDuration();
      this.needsRegenerate = false;
      this.isPreparing = false;
      if (autoPlayAfter) {
        this.hasGenerated = true;
        this.hasExportedCurrent = false;
        this.activeViewTab = 'simulation';
        this.compareOriginal = false;
        this.currentTime = 0;
        this.revealChimePlayed = false;
        this.startLoop();
      } else {
        this.renderCurrentDisplay();
      }
      this.emit();
      return true;
    } catch (err) {
      if (seq !== this.prepareSeq) return false;
      this.isPreparing = false;
      this.reportNotice(err instanceof Error ? err.message : 'Error procesando la imagen.', true);
      return false;
    }
  }

  private applyNewSourceCanvas(canvas: HTMLCanvasElement, name: string, presetId: string): void {
    this.clearPendingPrepare();
    this.pendingRebuildProcessed = false;
    this.loadSeq++;
    this.stopLoop();
    const trimmed = trimTransparentOuterPadding(canvas);
    this.sourceCanvas = trimmed instanceof HTMLCanvasElement ? trimmed : cloneSourceToCanvas(trimmed);
    this.imageName = name;
    this.activePresetId = presetId;
    this.customBgSeeds = [];
    this.sourceSeq++;
    this.hasGenerated = false;
    this.hasExportedCurrent = false;
    this.needsRegenerate = false;
    this.currentTime = 0;
    this.duration = 0;
    this.activeViewTab = 'preview';
    this.compareOriginal = false;
    this.config.imageZoom = 1;
    this.config.imageOffsetX = 0;
    this.config.imageOffsetY = 0;
    this.config.imagePaddingPct = 0;
    this.urlFeedback = '';
    this.urlFeedbackError = false;
    this.rebuildProcessedImage();
    void this.prepareRendererForCurrentState(false);
  }

  public async loadImageFile(file: File): Promise<void> {
    if (this.exporting) return;
    const seq = ++this.loadSeq;
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImageElement(url, false);
      if (seq !== this.loadSeq || this.exporting) return;
      this.applyNewSourceCanvas(cloneSourceToCanvas(img), file.name, '');
    } catch (err) {
      if (seq !== this.loadSeq) return;
      this.reportNotice(err instanceof Error ? err.message : 'No se pudo leer el archivo.', true);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  public async loadImageUrl(raw: string): Promise<void> {
    if (this.exporting) return;
    const clean = unwrapClientImageUrl(raw.trim());
    if (!clean) {
      this.reportNotice('Ingresa una URL de imagen válida.', true);
      return;
    }
    const seq = ++this.loadSeq;
    const isData = /^data:image\//i.test(clean);
    const label = isData
      ? 'imagen_portapapeles.png'
      : clean.split('/').pop()?.split('?')[0] || 'imagen_url.png';
    this.reportNotice('Cargando enlace…', false);
    try {
      const img = await loadImageElement(clean, !isData);
      if (seq !== this.loadSeq || this.exporting) return;
      this.applyNewSourceCanvas(cloneSourceToCanvas(img), label, '');
    } catch {
      if (seq !== this.loadSeq) return;
      if (!isData && /^https?:\/\//i.test(clean)) {
        try {
          const resp = await fetch(clean, { mode: 'cors' });
          if (seq !== this.loadSeq || this.exporting) return;
          if (!resp.ok) throw new Error('Error de red');
          const blob = await resp.blob();
          if (seq !== this.loadSeq || this.exporting) return;
          const f = new File([blob], label, { type: blob.type || 'image/png' });
          await this.loadImageFile(f);
          return;
        } catch {
          // fall through
        }
      }
      if (seq !== this.loadSeq) return;
      this.reportNotice('URL bloqueada por CORS o inválida; descarga la foto o pégala con Cmd/Ctrl+V.', true);
    }
  }

  public importExternalCanvas(canvas: HTMLCanvasElement, name: string): void {
    if (this.exporting) return;
    this.applyNewSourceCanvas(cloneSourceToCanvas(canvas), name, '');
  }

  public exportCurrentImageCanvas(): SharedSourcePayload | null {
    if (!this.sourceCanvas) return null;
    return {
      canvas: cloneSourceToCanvas(this.sourceCanvas),
      name: this.imageName || 'imagen.png',
    };
  }

  public loadPreset(id: string): void {
    if (this.exporting) return;
    const preset = this.def.presets.find((p) => p.id === id);
    if (!preset) return;
    this.applyNewSourceCanvas(preset.buildCanvas(), preset.label, preset.id);
  }

  public clearSource(): void {
    if (this.exporting) return;
    this.clearPendingPrepare();
    this.pendingRebuildProcessed = false;
    this.loadSeq++;
    this.stopLoop();
    this.prepareSeq++;
    this.sourceCanvas = null;
    this.processed = null;
    this.compareSourcePreview = null;
    this.customBgSeeds = [];
    this.imageName = '';
    this.activePresetId = '';
    this.hasGenerated = false;
    this.hasExportedCurrent = false;
    this.needsRegenerate = false;
    this.isPreparing = false;
    this.currentTime = 0;
    this.duration = 0;
    this.activeViewTab = 'preview';
    this.compareOriginal = false;
    this.sourceSeq++;
    this.renderCurrentDisplay();
    this.emit();
  }

  public updateConfig(patch: Partial<LabBaseConfig>): void {
    if (this.exporting) return;
    const prevAspect = this.config.aspect;
    const prevSpeed = this.config.animSpeed;
    const prevHold = this.config.revealHoldSec;
    const prevFraming = [
      this.config.slabAspect,
      this.config.bgMode,
      this.config.bgTol,
      this.config.blockBgStyle,
      this.config.bgFillColor,
      this.config.bgFillColor2,
      this.config.fitMode,
      this.config.imagePaddingPct,
      this.config.imageZoom,
      this.config.imageOffsetX,
      this.config.imageOffsetY,
    ].join('|');

    this.config = { ...this.config, ...patch };

    if (this.config.aspect !== prevAspect) {
      const res = getExportResolution(this.config.aspect);
      this.offscreenRender.width = res.width;
      this.offscreenRender.height = res.height;
      this.syncDisplayCanvasSize();
    }

    const nextFraming = [
      this.config.slabAspect,
      this.config.bgMode,
      this.config.bgTol,
      this.config.blockBgStyle,
      this.config.bgFillColor,
      this.config.bgFillColor2,
      this.config.fitMode,
      this.config.imagePaddingPct,
      this.config.imageZoom,
      this.config.imageOffsetX,
      this.config.imageOffsetY,
    ].join('|');

    if (this.hasGenerated && (this.config.animSpeed !== prevSpeed || this.config.revealHoldSec !== prevHold)) {
      const oldDur = Math.max(0.01, this.duration);
      const ratio = this.currentTime / oldDur;
      this.duration = this.computeScaledDuration();
      this.currentTime = ratio * this.duration;
      const holdScaled = this.config.revealHoldSec / Math.max(0.25, this.config.animSpeed);
      const revealStart = Math.max(0.01, this.duration - holdScaled);
      if (this.currentTime < revealStart) this.revealChimePlayed = false;
    }

    if (this.sourceCanvas && nextFraming !== prevFraming) {
      if (this.activeViewTab === 'preview') {
        this.schedulePreviewPrepare(true);
      } else {
        this.rebuildProcessedImage();
        this.needsRegenerate = true;
      }
    } else {
      this.renderCurrentDisplay();
    }
    this.emit();
  }

  public updateParam(key: string, value: unknown): void {
    this.updateParams({ [key]: value });
  }

  public updateParams(patch: Record<string, unknown>): void {
    if (this.exporting) return;
    const keys = Object.keys(patch);
    if (keys.length === 0) return;
    this.params = { ...this.params, ...patch };
    const affectsDuration = keys.includes('activeDuration');
    if (affectsDuration && this.sourceCanvas) {
      this.duration = this.computeScaledDuration();
      this.currentTime = Math.min(this.currentTime, this.duration);
      const holdScaled = this.config.revealHoldSec / Math.max(0.25, this.config.animSpeed);
      const revealStart = Math.max(0.01, this.duration - holdScaled);
      if (this.currentTime < revealStart) this.revealChimePlayed = false;
    }
    const needsRebuild =
      this.sourceCanvas && keys.some((k) => this.def.rebuildKeys.includes(k));
    if (needsRebuild) {
      if (this.activeViewTab === 'preview') {
        this.schedulePreviewPrepare(false);
        this.emit();
      } else {
        this.needsRegenerate = true;
        this.emit();
      }
      return;
    }
    this.renderCurrentDisplay();
    this.emit();
  }

  public generateSimulation(): void {
    if (this.exporting || !this.processed) return;
    if (this.config.soundEnabled) getLiveAudioContext();
    void this.prepareRendererForCurrentState(true);
  }

  public setViewTab(tab: LabStageTab): void {
    if (this.exporting || !this.processed) return;
    if (tab === 'simulation' && !this.hasGenerated) return;
    this.activeViewTab = tab;
    if (tab !== 'preview') this.compareOriginal = false;
    if (tab !== 'simulation') this.pause();
    this.renderCurrentDisplay();
    if (tab === 'simulation') this.emit();
  }

  public toggleCompareOriginal(): void {
    if (this.exporting || !this.processed) return;
    this.compareOriginal = !this.compareOriginal;
    this.renderCurrentDisplay();
    this.emit();
  }

  public setPreviewTool(tool: LabPreviewTool): void {
    this.previewTool = tool;
    this.emit();
  }

  public handlePreviewCanvasClick(clientX: number, clientY: number): void {
    if (!this.displayCanvas || !this.processed || this.activeViewTab !== 'preview') return;
    if (this.previewTool !== 'eyedropper') return;
    const rect = this.displayCanvas.getBoundingClientRect();
    const rx = (clientX - rect.left) / Math.max(1, rect.width);
    const ry = (clientY - rect.top) / Math.max(1, rect.height);
    const box = getPreviewRectInCanvas(
      this.displayCanvas.width,
      this.displayCanvas.height,
      this.processed.width,
      this.processed.height,
      0.86,
      0.78,
    );
    const px = rx * this.displayCanvas.width;
    const py = ry * this.displayCanvas.height;
    const nx = Math.max(0, Math.min(1, (px - box.x) / Math.max(1, box.w)));
    const ny = Math.max(0, Math.min(1, (py - box.y) / Math.max(1, box.h)));
    const ctx = this.processed.originalCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const sx = Math.min(this.processed.width - 1, Math.floor(nx * this.processed.width));
    const sy = Math.min(this.processed.height - 1, Math.floor(ny * this.processed.height));
    const d = ctx.getImageData(sx, sy, 1, 1).data;
    this.customBgSeeds.push({ nx, ny, rgb: [d[0], d[1], d[2]] });
    this.rebuildProcessedImage();
    void this.prepareRendererForCurrentState(false);
  }

  public undoBgSeed(): void {
    if (this.customBgSeeds.length === 0) return;
    this.customBgSeeds.pop();
    this.rebuildProcessedImage();
    void this.prepareRendererForCurrentState(false);
  }

  public clearBgSeeds(): void {
    if (this.customBgSeeds.length === 0) return;
    this.customBgSeeds = [];
    this.rebuildProcessedImage();
    void this.prepareRendererForCurrentState(false);
  }

  public nudgeImageOffsetFromDrag(dx: number, dy: number, rectW: number, rectH: number): void {
    if (!this.dragActive) {
      this.dragActive = true;
      this.dragMoved = false;
      this.dragBaseX = this.config.imageOffsetX;
      this.dragBaseY = this.config.imageOffsetY;
      this.dragAccumX = 0;
      this.dragAccumY = 0;
    }
    this.dragAccumX += dx;
    this.dragAccumY += dy;
    const ox = Math.max(-50, Math.min(50, Math.round(this.dragBaseX + (this.dragAccumX / rectW) * 140)));
    const oy = Math.max(-50, Math.min(50, Math.round(this.dragBaseY + (this.dragAccumY / rectH) * 140)));
    if (ox !== this.config.imageOffsetX || oy !== this.config.imageOffsetY) {
      this.dragMoved = true;
      this.config.imageOffsetX = ox;
      this.config.imageOffsetY = oy;
      this.rebuildProcessedImage();
      this.renderCurrentDisplay();
      this.emit();
    }
  }

  public endImageOffsetDrag(): void {
    const moved = this.dragMoved;
    this.dragActive = false;
    this.dragMoved = false;
    this.dragAccumX = 0;
    this.dragAccumY = 0;
    if (moved && this.sourceCanvas && this.activeViewTab === 'preview') {
      void this.prepareRendererForCurrentState(false);
    }
  }

  public togglePlay(): void {
    if (!this.hasGenerated || this.exporting) return;
    if (this.playing) this.pause();
    else {
      if (this.config.soundEnabled) getLiveAudioContext();
      if (this.currentTime >= this.duration - 0.04) {
        this.currentTime = 0;
        this.revealChimePlayed = false;
      }
      this.startLoop();
    }
  }

  public pause(): void {
    this.stopLoop();
    this.emit();
  }

  public restart(): void {
    if (!this.hasGenerated || this.exporting) return;
    if (this.config.soundEnabled) getLiveAudioContext();
    this.currentTime = 0;
    this.revealChimePlayed = false;
    this.startLoop();
    this.emit();
  }

  public finishRevealNow(): void {
    if (!this.hasGenerated || this.exporting) return;
    this.stopLoop();
    this.currentTime = this.duration;
    this.renderCurrentDisplay();
    this.emit();
  }

  public seek(t: number): void {
    if (!this.hasGenerated || this.exporting) return;
    this.currentTime = Math.max(0, Math.min(this.duration, t));
    const holdScaled = this.config.revealHoldSec / Math.max(0.25, this.config.animSpeed);
    const revealStart = Math.max(0.01, this.duration - holdScaled);
    this.revealChimePlayed = this.currentTime >= revealStart;
    this.renderCurrentDisplay();
    this.emitProgress();
  }

  public toggleLoop(): void {
    this.config.loopPlayback = !this.config.loopPlayback;
    this.emit();
  }

  public toggleSound(): void {
    this.config.soundEnabled = !this.config.soundEnabled;
    if (this.config.soundEnabled) getLiveAudioContext();
    this.emit();
  }

  public testFinalSound(): void {
    this.renderer.playRevealChime?.(this.config.soundVol, this.params);
  }

  private startLoop(): void {
    if (this.playing) return;
    this.playing = true;
    this.lastRafMs = performance.now();
    const tick = (now: number) => {
      if (!this.playing) return;
      const dt = Math.min(0.08, Math.max(0, (now - this.lastRafMs) / 1000));
      this.lastRafMs = now;
      const prev = this.currentTime;
      const next = prev + dt;
      const holdScaled = this.config.revealHoldSec / Math.max(0.25, this.config.animSpeed);
      const revealStart = Math.max(0.01, this.duration - holdScaled);

      let stoppedThisTick = false;
      if (next >= this.duration) {
        if (this.config.loopPlayback) {
          this.currentTime = 0;
          this.revealChimePlayed = false;
        } else {
          this.currentTime = this.duration;
          this.stopLoop();
          stoppedThisTick = true;
        }
      } else {
        this.currentTime = next;
      }

      if (this.config.soundEnabled && !this.exporting) {
        this.renderer.onLiveAudioTick?.({
          prevTime: prev,
          curTime: this.currentTime,
          durationSec: this.duration,
          holdSec: holdScaled,
          soundVol: this.config.soundVol,
          params: this.params,
        });
        if (!this.revealChimePlayed && this.currentTime >= revealStart) {
          this.revealChimePlayed = true;
          this.renderer.playRevealChime?.(this.config.soundVol, this.params);
        }
      }

      this.renderCurrentDisplay();
      if (stoppedThisTick) {
        this.emit();
      } else {
        this.emitProgress();
      }
      if (this.playing) {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
    this.emit();
  }

  private stopLoop(): void {
    this.playing = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private drawSceneWithOverlay(
    target: HTMLCanvasElement,
    timeSec: number,
    isPreview: boolean,
    suppressOverlay = false,
    compareMode = false,
  ): void {
    const holdScaled = this.config.revealHoldSec / Math.max(0.25, this.config.animSpeed);
    const dur = Math.max(0.2, this.duration || this.computeScaledDuration());
    const meta = this.renderer.renderFrame({
      canvas: target,
      timeSec,
      durationSec: dur,
      holdSec: holdScaled,
      config: this.config,
      params: this.params,
      isPreview,
      compareMode,
      resolvedTheme: this.resolvedTheme,
    });
    if (suppressOverlay || this.renderer.shouldSuppressOverlay?.(this.params)) return;
    const ctx = target.getContext('2d');
    if (ctx) {
      drawScene3dTextOverlay(ctx, target.width, target.height, {
        topText: this.config.topText,
        showCounters: this.config.showCounters,
        eyebrowText: meta.eyebrowText,
        headlineText: meta.headlineText,
        highlightHeadline: meta.highlightHeadline,
        watermark: this.config.watermark,
        milestonePop: meta.milestonePop ?? 0,
        textColor: this.config.overlayTextColor,
        strokeColor: this.config.overlayStrokeColor,
        accentColor: this.config.overlayAccentColor,
      });
    }
  }

  private renderCurrentDisplay(): void {
    this.syncDisplayCanvasSize();
    const canvas = this.displayCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (!this.processed) {
      ctx.fillStyle = this.resolvedTheme === 'light' ? '#ecebe6' : '#09090d';
      ctx.fillRect(0, 0, w, h);
      return;
    }

    if (this.activeViewTab === 'original') {
      ctx.fillStyle = this.resolvedTheme === 'light' ? '#ecebe6' : '#09090d';
      ctx.fillRect(0, 0, w, h);
      const box = getPreviewRectInCanvas(w, h, this.processed.originalCanvas.width, this.processed.originalCanvas.height, 0.88, 0.82);
      ctx.drawImage(this.processed.originalCanvas, box.x, box.y, box.w, box.h);
      return;
    }

    if (this.activeViewTab === 'preview') {
      const dur = Math.max(0.2, this.duration || this.computeScaledDuration());
      if (this.compareOriginal && this.compareSourcePreview) {
        const aspectRatio = w / Math.max(1, h);
        this.offscreenPreview.width = Math.min(720, w);
        this.offscreenPreview.height = Math.round(this.offscreenPreview.width / aspectRatio);
        this.drawSceneWithOverlay(this.offscreenPreview, dur, true, true, true);

        const bg = this.resolvedTheme === 'light' ? '#ecebe6' : '#0c0d12';
        renderSideBySideCompare({
          ctx,
          logicalW: w,
          logicalH: h,
          uiScale: Math.min(w, h) / 760,
          canvasBg: bg,
          rightTitle: this.def.compareRightTitle,
          contentAspect: aspectRatio,
          topInset: Math.round(Math.min(w, h) * 0.085),
          drawLeft: (box) => {
            if (!this.compareSourcePreview) return;
            const sw = this.compareSourcePreview.width;
            const sh = this.compareSourcePreview.height;
            const scale = Math.min(box.w / sw, box.h / sh);
            const dw = sw * scale;
            const dh = sh * scale;
            ctx.drawImage(
              this.compareSourcePreview,
              box.x + (box.w - dw) * 0.5,
              box.y + (box.h - dh) * 0.5,
              dw,
              dh,
            );
          },
          drawRight: (box) => {
            ctx.drawImage(this.offscreenPreview, box.x, box.y, box.w, box.h);
          },
        });
      } else {
        const directAspect = this.renderer.getDirectAspect?.(this.params) ?? null;
        if (directAspect && directAspect > 0) {
          this.drawSceneWithOverlay(canvas, dur, true, true);
        } else {
          this.drawSceneWithOverlay(canvas, dur, true);
        }
      }
      return;
    }

    const directAspect = this.renderer.getDirectAspect?.(this.params) ?? null;
    if (directAspect && directAspect > 0) {
      this.drawSceneWithOverlay(canvas, this.currentTime, false, true);
    } else {
      this.drawSceneWithOverlay(canvas, this.currentTime, false);
    }
  }

  private computeScaledBox(aspectRatio: number, maxSide: number): { width: number; height: number } {
    const safeA = Math.max(0.25, Math.min(4, aspectRatio));
    let width = safeA >= 1 ? maxSide : Math.round(maxSide * safeA);
    let height = safeA >= 1 ? Math.round(maxSide / safeA) : maxSide;
    width = Math.max(64, width - (width % 2));
    height = Math.max(64, height - (height % 2));
    return { width, height };
  }

  public async exportPng(): Promise<boolean> {
    if (!this.processed || this.exporting || this.isPreparing) return false;
    this.exporting = true;
    this.abortExport = false;
    this.emit();
    try {
      if (this.needsRegenerate) {
        const ok = await this.prepareRendererForCurrentState(false);
        if (!ok || !this.processed) {
          this.reportNotice('No se pudo preparar la imagen para exportar.', true);
          return false;
        }
      }
      const quality = getStoredVideoQuality();
      const directAspect = this.renderer.getDirectAspect?.(this.params) ?? null;
      const res = directAspect && directAspect > 0
        ? this.computeScaledBox(directAspect, getQualityLongSide(quality))
        : getExportResolution(this.config.aspect, quality);
      this.offscreenRender.width = res.width;
      this.offscreenRender.height = res.height;
      const t =
        this.activeViewTab === 'simulation' && this.hasGenerated
          ? this.currentTime
          : Math.max(0.2, this.duration || this.computeScaledDuration());
      this.drawSceneWithOverlay(this.offscreenRender, t, false, Boolean(directAspect));
      const seqAtStart = this.sourceSeq;
      return await new Promise<boolean>((resolve) => {
        this.offscreenRender.toBlob((blob) => {
          if (!blob) {
            this.reportNotice('No se pudo generar la imagen PNG.', true);
            resolve(false);
            return;
          }
          const suffix = directAspect ? `direct_${res.width}x${res.height}` : `${this.config.aspect.replace(':', 'x')}_${quality}`;
          triggerBlobDownload(blob, `${this.def.exportPrefix}_${suffix}.png`);
          if (seqAtStart === this.sourceSeq) {
            this.hasExportedCurrent = true;
            this.reportNotice('Imagen PNG exportada.', false);
          }
          resolve(true);
        }, 'image/png');
      });
    } finally {
      this.exporting = false;
      this.abortExport = false;
      this.emit();
    }
  }

  public async exportGif(): Promise<void> {
    if (this.exporting || this.isPreparing || !this.processed) return;
    this.stopLoop();
    this.exporting = true;
    this.abortExport = false;
    this.exportProgress = 2;
    this.exportMessage = 'Preparando GIF…';
    this.emit();

    try {
      if (!this.hasGenerated || this.needsRegenerate) {
        const ok = await this.prepareRendererForCurrentState(false);
        if (!ok) throw new Error('No se pudo preparar la simulación.');
        this.hasGenerated = true;
      }
      if (this.abortExport) throw new Error('Exportación cancelada.');

      const directAspect = this.renderer.getDirectAspect?.(this.params) ?? null;
      const baseRes = getExportResolution(this.config.aspect);
      const res = directAspect && directAspect > 0
        ? this.computeScaledBox(directAspect, 640)
        : this.computeScaledBox(baseRes.width / Math.max(1, baseRes.height), 560);
      this.offscreenRender.width = res.width;
      this.offscreenRender.height = res.height;

      const dur = Math.max(0.8, this.computeScaledDuration());
      this.duration = dur;
      // Sample the full reveal animation cleanly into a compact looping GIF (<= 48 frames, ~4s playback)
      const totalFrames = 42;
      const gifDurationSec = Math.min(4.8, Math.max(2.6, dur * 0.45));
      const blob = await exportAnimatedGifPipeline({
        width: res.width,
        height: res.height,
        totalFrames,
        durationSec: gifDurationSec,
        canvas: this.offscreenRender,
        renderFrame: (_idx, gifT) => {
          const simT = (gifT / gifDurationSec) * dur;
          this.drawSceneWithOverlay(this.offscreenRender, simT, false, Boolean(directAspect));
        },
        shouldAbort: () => this.abortExport,
        onProgress: (pct, msg) => {
          this.exportProgress = pct;
          this.exportMessage = msg;
          this.emit();
        },
      });
      const suffix = directAspect ? 'direct' : `${res.width}x${res.height}`;
      triggerBlobDownload(blob, `${this.def.exportPrefix}_${suffix}.gif`);
      this.hasExportedCurrent = true;
      this.reportNotice(`GIF animado exportado (${(blob.size / 1024).toFixed(0)} kB).`, false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error exportando GIF.';
      this.reportNotice(msg, msg !== 'Exportación cancelada.');
    } finally {
      this.exporting = false;
      this.abortExport = false;
      this.exportProgress = 0;
      this.exportMessage = '';
      this.renderCurrentDisplay();
      this.emit();
    }
  }

  public getSourcePreviewCanvas(): HTMLCanvasElement | null {
    return this.processed?.preparedCanvas ?? this.sourceCanvas;
  }

  public exportExtra(id: string, lang?: 'es' | 'en'): boolean {
    if (!this.processed || this.exporting || this.isPreparing || !this.renderer.exportExtra) return false;
    const result = this.renderer.exportExtra(id, this.params, this.config.sceneBgColor, lang);
    if (!result) {
      this.reportNotice('No se pudo exportar este formato.', true);
      return false;
    }
    const blob = new Blob([result.content], { type: result.mime });
    triggerBlobDownload(blob, result.filename);
    this.reportNotice(`Archivo ${result.filename} descargado.`, false);
    return true;
  }

  public async startOrAbortGifExport(): Promise<void> {
    if (this.exporting) {
      this.abortExport = true;
      this.exportMessage = 'Cancelando…';
      this.emit();
      return;
    }
    await this.exportGif();
  }

  public async exportVideo(format: SharedVideoFormat): Promise<void> {
    if (this.exporting || this.isPreparing || !this.processed) return;
    this.stopLoop();
    this.exporting = true;
    this.abortExport = false;
    this.exportProgress = 2;
    this.exportMessage = 'Preparando render…';
    this.emit();

    try {
      if (!this.hasGenerated || this.needsRegenerate) {
        const ok = await this.prepareRendererForCurrentState(false);
        if (!ok) throw new Error('No se pudo preparar la simulación.');
        this.hasGenerated = true;
      }
      if (this.abortExport) {
        throw new Error('Exportación cancelada.');
      }

      const quality = getStoredVideoQuality();
      const directAspect = this.renderer.getDirectAspect?.(this.params) ?? null;
      const res = directAspect && directAspect > 0
        ? this.computeScaledBox(directAspect, getQualityLongSide(quality))
        : getExportResolution(this.config.aspect, quality);
      this.offscreenRender.width = res.width;
      this.offscreenRender.height = res.height;
      const fps = 30;
      const dur = this.computeScaledDuration();
      this.duration = dur;
      const totalFrames = Math.max(30, Math.round(dur * fps));
      const holdScaled = this.config.revealHoldSec / Math.max(0.25, this.config.animSpeed);

      const result = await exportEncodedVideoPipeline({
        width: res.width,
        height: res.height,
        fps,
        totalFrames,
        format,
        canvas: this.offscreenRender,
        filenamePrefix: `${this.def.exportPrefix}_${directAspect ? `direct_${res.width}x${res.height}` : `${res.width}x${res.height}`}`,
        renderFrame: (_idx, tSec) => {
          this.drawSceneWithOverlay(this.offscreenRender, tSec, false, Boolean(directAspect));
        },
        audioEnabled: this.config.soundEnabled && Boolean(this.renderer.renderOfflineAudio),
        renderAudioBuffer: this.renderer.renderOfflineAudio
          ? () =>
              this.renderer.renderOfflineAudio!({
                durationSec: dur,
                holdSec: holdScaled,
                soundVol: this.config.soundVol,
                params: this.params,
              })
          : undefined,
        shouldAbort: () => this.abortExport,
        onProgress: (pct, msg) => {
          this.exportProgress = pct;
          this.exportMessage = msg;
          this.emit();
        },
      });
      triggerBlobDownload(result.blob, result.filename);
      this.hasExportedCurrent = true;
      this.reportNotice(`Video ${result.actualFormat.toUpperCase()} exportado.`, false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error exportando video.';
      this.reportNotice(msg, msg !== 'Exportación cancelada.');
    } finally {
      this.exporting = false;
      this.abortExport = false;
      this.exportProgress = 0;
      this.exportMessage = '';
      this.renderCurrentDisplay();
      this.emit();
    }
  }

  public async startOrAbortVideoExport(format: SharedVideoFormat): Promise<void> {
    if (this.exporting) {
      this.abortExport = true;
      this.exportMessage = 'Cancelando…';
      this.emit();
      return;
    }
    await this.exportVideo(format);
  }

  public suspend(): void {
    if (this.prepareTimer || this.pendingRebuildProcessed) {
      this.needsRegenerate = true;
    }
    this.abortExport = true;
    this.loadSeq++;
    this.prepareSeq++;
    this.isPreparing = false;
    this.clearNoticeTimer();
    this.clearPendingPrepare();
    this.stopLoop();
  }

  public dispose(): void {
    this.abortExport = true;
    this.loadSeq++;
    this.prepareSeq++;
    this.isPreparing = false;
    this.clearNoticeTimer();
    this.clearPendingPrepare();
    this.pendingRebuildProcessed = false;
    this.stopLoop();
    this.listeners.clear();
    this.progressListeners.clear();
    this.sourceCanvas = null;
    this.processed = null;
    this.compareSourcePreview = null;
    this.offscreenPreview.width = 0;
    this.offscreenPreview.height = 0;
    this.offscreenRender.width = 0;
    this.offscreenRender.height = 0;
    this.renderer.dispose();
  }
}
