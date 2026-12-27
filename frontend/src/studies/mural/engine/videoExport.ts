import {
  exportEncodedVideoPipeline,
  getExportResolution,
  getStoredVideoQuality,
  type SharedVideoQuality,
} from '../../../shared/videoExportCore';
import type { MuralTimelinePlan, StudioConfig, VideoFormat } from '../types/mural';
import { renderMuralAudioTrackOffline } from './audioSynth';
import { compositeMuralSceneWithOverlay, MuralScene3D } from './scene3d';
import { evaluateMuralTimelineAt } from './timelinePlanner';

export async function exportMuralVideo(params: {
  config: StudioConfig;
  plan: MuralTimelinePlan;
  alphaMaskCanvas: HTMLCanvasElement;
  muralWorldW: number;
  muralWorldH: number;
  format: VideoFormat;
  quality?: SharedVideoQuality;
  fps?: number;
  shouldAbort?: () => boolean;
  onProgress: (pct: number, msg: string) => void;
}): Promise<{ blob: Blob; filename: string; actualFormat: VideoFormat }> {
  const {
    config,
    plan,
    alphaMaskCanvas,
    muralWorldW,
    muralWorldH,
    format,
    quality = getStoredVideoQuality(),
    fps = 30,
    shouldAbort,
    onProgress,
  } = params;
  const { width, height } = getExportResolution(config.aspect, quality);

  onProgress(2, `Construyendo cerro y casas en ${quality.toUpperCase()}...`);
  const exportScene = new MuralScene3D(width, height, config.environment);
  try {
    exportScene.setSize(width, height, config.aspect);
    exportScene.setMuralSource(alphaMaskCanvas, muralWorldW, muralWorldH);

    const compositeCanvas = document.createElement('canvas');
    compositeCanvas.width = width;
    compositeCanvas.height = height;

    const totalFrames = Math.max(1, Math.ceil(plan.totalDurationSec * fps));
    const houseCount = exportScene.getHouseCount();

    return await exportEncodedVideoPipeline({
      width,
      height,
      fps,
      totalFrames,
      format,
      canvas: compositeCanvas,
      filenamePrefix: `macromural_${config.aspect.replace(':', 'x')}_${quality}`,
      audioEnabled: config.soundEnabled && config.soundVol > 0,
      shouldAbort,
      onProgress,
      renderFrame: (_frameIndex, t) => {
        const pose = evaluateMuralTimelineAt(plan, t);
        exportScene.renderFrame({
          config,
          pose,
          muralWorldW,
          muralWorldH,
        });
        if (exportScene.isContextLost()) {
          throw new Error('Se perdió el contexto WebGL durante la exportación de video.');
        }
        compositeMuralSceneWithOverlay({
          targetCanvas: compositeCanvas,
          webglCanvas: exportScene.getDomCanvas(),
          config,
          pose,
          houseCount,
        });
      },
      renderAudioBuffer: async () =>
        renderMuralAudioTrackOffline(plan, config.soundPreset, config.soundVol, 48000),
    });
  } finally {
    exportScene.dispose();
  }
}
