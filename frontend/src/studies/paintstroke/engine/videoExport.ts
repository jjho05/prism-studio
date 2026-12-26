import { exportEncodedVideoPipeline, getExportResolution } from '../../../shared/videoExportCore';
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
    fps = 30,
    shouldAbort,
    onProgress,
  } = params;
  const { width, height } = getExportResolution(config.aspect);

  onProgress(2, 'Preparando caballete 3D en 1080p...');
  const exportScene = new PaintStrokeScene3D(width, height);
  let exportPainter: IncrementalPaintRenderer | null = null;
  try {
    exportScene.setSize(width, height, config.aspect);
    exportScene.setRevealPhotoSource(sourceCanvas, config.paintStyle);

    exportPainter = new IncrementalPaintRenderer(
      sourceCanvas.width,
      sourceCanvas.height,
      config.paintStyle,
      Boolean(plan.isAchromatic),
    );

    const compositeCanvas = document.createElement('canvas');
    compositeCanvas.width = width;
    compositeCanvas.height = height;

    const totalFrames = Math.max(1, Math.ceil(plan.totalDurationSec * fps));

    return await exportEncodedVideoPipeline({
      width,
      height,
      fps,
      totalFrames,
      format,
      canvas: compositeCanvas,
      filenamePrefix: `paintstroke_${config.aspect.replace(':', 'x')}`,
      audioEnabled: config.soundEnabled && config.soundVol > 0,
      shouldAbort,
      onProgress,
      renderFrame: (_frameIndex, t) => {
        const ev = evaluatePaintTimelineAt(plan, t, canvasWorldW, canvasWorldH);
        const paintCanvas = exportPainter!.renderAtState(
          plan.strokes,
          ev.completedCount,
          ev.activeStroke,
          ev.strokeDrawProgress,
        );
        const texRev = ev.completedCount * 100 + Math.round(ev.strokeDrawProgress * 99);
        exportScene.renderFrame({
          config,
          paintCanvas,
          canvasWorldW,
          canvasWorldH,
          revealProgress: ev.revealProgress,
          phase: ev.phase,
          brushPose: ev.brushPose,
          texRevision: texRev,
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
