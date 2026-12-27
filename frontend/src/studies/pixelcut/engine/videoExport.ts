import {
  exportEncodedVideoPipeline,
  getExportResolution,
  getStoredVideoQuality,
  type SharedVideoQuality,
} from '../../../shared/videoExportCore';
import type { StudioConfig, TimelinePlan, VideoFormat } from '../types/pixelcut';
import { renderAsmrAudioTrackOffline } from './audioSynth';
import type { SampledImage } from './pixelSampler';
import { compositeSceneWithOverlay, PixelCutScene3D } from './scene3d';
import { evaluateTimelineAt } from './timelinePlanner';

export async function exportPixelCutVideo(params: {
  config: StudioConfig;
  plan: TimelinePlan;
  sampledImage: SampledImage;
  slabWidth: number;
  slabDepth: number;
  format: VideoFormat;
  quality?: SharedVideoQuality;
  fps?: number;
  shouldAbort?: () => boolean;
  onProgress: (pct: number, msg: string) => void;
}): Promise<{ blob: Blob; filename: string; actualFormat: VideoFormat }> {
  const {
    config,
    plan,
    sampledImage,
    slabWidth,
    slabDepth,
    format,
    quality = getStoredVideoQuality(),
    fps = 30,
    shouldAbort,
    onProgress,
  } = params;
  const { width, height } = getExportResolution(config.aspect, quality);

  onProgress(2, `Preparando escena 3D en ${quality.toUpperCase()}...`);
  const exportScene = new PixelCutScene3D(width, height);
  try {
    exportScene.setSize(width, height, config.aspect);
    exportScene.setSourceTexture(sampledImage.sourceCanvas);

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
      filenamePrefix: `pixelcut_${config.aspect.replace(':', 'x')}_${quality}`,
      audioEnabled: config.soundEnabled && config.soundVol > 0,
      shouldAbort,
      onProgress,
      renderFrame: (_frameIndex, t) => {
        const ev = evaluateTimelineAt(plan, t, slabWidth, slabDepth);
        exportScene.renderFrame({
          config,
          sampledImage,
          slabWidth,
          slabDepth,
          xEdges: ev.xEdges,
          zEdges: ev.zEdges,
          activeCut: ev.activeCut,
          cutProgress: ev.cutProgress,
          kerfOpen: ev.kerfOpen,
          revealProgress: ev.revealProgress,
          phase: ev.phase,
          knifePose: ev.knifePose,
        });
        if (exportScene.isContextLost()) {
          throw new Error('Se perdió el contexto WebGL durante la exportación de video.');
        }
        compositeSceneWithOverlay({
          targetCanvas: compositeCanvas,
          webglCanvas: exportScene.getDomCanvas(),
          config,
          currentCuts: ev.currentCuts,
          currentPixels: ev.totalPixels,
          phase: ev.phase,
          revealProgress: ev.revealProgress,
          milestonePop: ev.milestonePop,
        });
      },
      renderAudioBuffer: async () =>
        renderAsmrAudioTrackOffline(plan, config.soundPreset, config.soundVol, 48000),
    });
  } finally {
    exportScene.dispose();
  }
}
