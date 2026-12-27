import {
  exportEncodedVideoPipeline,
  getExportResolution,
  getStoredVideoQuality,
  type SharedVideoQuality,
} from '../../../shared/videoExportCore';
import type { PaintTimelinePlan, StudioConfig, VideoFormat } from '../types/paint';
import { renderBrushAudioTrackOffline } from './audioSynth';
import { IncrementalPaintRenderer } from './painterEngine';
import { compositePaintSceneWithOverlay, PaintStrokeScene3D } from './scene3d';
import { evaluatePaintTimelineAt } from './timelinePlanner';

export async function exportPaintStrokeVideo(params: {
  config: StudioConfig;
  plan: PaintTimelinePlan;
  sourceCanvas: HTMLCanvasElement;
  canvasWorldW: number;
  canvasWorldH: number;
  format: VideoFormat;
  quality?: SharedVideoQuality;
  fps?: number;
  shouldAbort?: () => boolean;
  onProgress: (pct: number, msg: string) => void;
}): Promise<{ blob: Blob; filename: string; actualFormat: VideoFormat }> {
  const {
    config,
    plan,
    sourceCanvas,
    canvasWorldW,
    canvasWorldH,
    format,
    quality = getStoredVideoQuality(),
    fps = 30,
    shouldAbort,
    onProgress,
  } = params;
  const { width, height } = getExportResolution(config.aspect, quality);

  onProgress(2, `Preparando caballete 3D en ${quality.toUpperCase()}...`);
  const exportScene = new PaintStrokeScene3D(width, height);
  let exportPainter: IncrementalPaintRenderer | null = null;
  try {
    exportScene.setSize(width, height, config.aspect);
    exportScene.setRevealPhotoSource(sourceCanvas, config.paintStyle);
    exportScene.setPaletteSwatches(plan.paletteSwatches ?? []);
    exportScene.resetMixPuddle();

    exportPainter = new IncrementalPaintRenderer(
      sourceCanvas.width,
      sourceCanvas.height,
      config.paintStyle,
      Boolean(plan.isAchromatic),
    );

    const compositeCanvas = document.createElement('canvas');
    compositeCanvas.width = width;
    compositeCanvas.height = height;

    const safeDuration = Math.max(0.5, Math.min(180, plan.totalDurationSec));
    const totalFrames = Math.max(1, Math.ceil(safeDuration * fps));

    return await exportEncodedVideoPipeline({
      width,
      height,
      fps,
      totalFrames,
      format,
      canvas: compositeCanvas,
      filenamePrefix: `paintstroke_${config.aspect.replace(':', 'x')}_${quality}`,
      audioEnabled: config.soundEnabled && config.soundVol > 0,
      shouldAbort,
      onProgress,
      renderFrame: (_frameIndex, t) => {
        const anchors = exportScene.getPaletteAnchors();
        const ev = evaluatePaintTimelineAt(plan, t, canvasWorldW, canvasWorldH, anchors);
        const paintCanvas = exportPainter!.renderAtState(
          plan.strokes,
          ev.completedCount,
          ev.activeStroke,
          ev.strokeDrawProgress,
        );
        const texRev = ev.completedCount * 100 + (ev.activeStroke ? Math.round(ev.strokeDrawProgress * 99) : 0);
        exportScene.renderFrame({
          config,
          paintCanvas,
          canvasWorldW,
          canvasWorldH,
          revealProgress: ev.revealProgress,
          phase: ev.phase,
          brushPose: ev.brushPose,
          texRevision: texRev,
          timeSec: t,
          cameraBias: ev.cameraBias,
          paletteMix: ev.brushPose.paletteMix ?? null,
        });
        if (exportScene.isContextLost()) {
          throw new Error('Se perdió el contexto WebGL durante la exportación de video.');
        }
        compositePaintSceneWithOverlay({
          targetCanvas: compositeCanvas,
          webglCanvas: exportScene.getDomCanvas(),
          config,
          currentStrokes: ev.completedCount + (ev.activeStroke ? 1 : 0),
          stageName: ev.currentStageName,
          detailPct: ev.detailPct,
          phase: ev.phase,
          revealProgress: ev.revealProgress,
          milestonePop: ev.milestonePop,
        });
      },
      renderAudioBuffer: async () =>
        renderBrushAudioTrackOffline(plan, config.soundPreset, config.soundVol, 48000),
    });
  } finally {
    exportPainter?.clearSnapshots();
    exportScene.dispose();
  }
}
