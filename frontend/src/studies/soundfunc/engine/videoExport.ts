import type { ResolvedTheme } from '../../../shared/theme';
import { exportEncodedVideoPipeline, getExportResolution } from '../../../shared/videoExportCore';
import type { CompiledFormulaModel, SoundFuncConfig, VideoFormat } from '../types/soundfunc';
import { renderSoundFuncFrame } from './renderer2d';
import { renderSoundFuncAudioOffline } from './synthEngine';

export async function exportSoundFuncVideo(params: {
  model: CompiledFormulaModel;
  config: SoundFuncConfig;
  originalBuffer: AudioBuffer | null;
  resolvedAppTheme: ResolvedTheme;
  format: VideoFormat;
  fps?: number;
  shouldAbort?: () => boolean;
  onProgress: (pct: number, msg: string) => void;
}): Promise<{ blob: Blob; filename: string; actualFormat: VideoFormat }> {
  const {
    model,
    config,
    originalBuffer,
    resolvedAppTheme,
    format,
    fps = 30,
    shouldAbort,
    onProgress,
  } = params;
  const { width, height } = getExportResolution(config.aspect);
  const rawDur = model.getDurationSec();
  const playDuration = Math.max(2, rawDur / Math.max(0.25, config.playbackSpeed));
  const holdEndSec = 0.65;
  const totalExportSec = playDuration + holdEndSec;
  const totalFrames = Math.max(1, Math.ceil(totalExportSec * fps));

  const renderCanvas = document.createElement('canvas');
  renderCanvas.width = width;
  renderCanvas.height = height;
  const ctx = renderCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo crear el lienzo para exportar el video.');
  }

  onProgress(2, 'Preparando renderizado matemático 1080p...');

  return exportEncodedVideoPipeline({
    width,
    height,
    fps,
    totalFrames,
    format,
    canvas: renderCanvas,
    filenamePrefix: `soundfunc_${config.aspect.replace(':', 'x')}`,
    audioEnabled: config.soundEnabled && (config.soundVol > 0 || (originalBuffer !== null && config.originalVol > 0)),
    shouldAbort,
    onProgress,
    renderFrame: (_frameIdx, tSec) => {
      const clampedT = Math.min(rawDur, tSec * Math.max(0.25, config.playbackSpeed));
      renderSoundFuncFrame({
        ctx,
        width,
        height,
        model,
        config,
        currentTimeSec: clampedT,
        resolvedAppTheme,
      });
    },
    renderAudioBuffer: async () =>
      renderSoundFuncAudioOffline({
        score: model.score,
        playbackSpeed: config.playbackSpeed,
        timbre: config.synthTimbre,
        mixMode: config.audioMixMode,
        soundVol: config.soundVol,
        originalVol: config.originalVol,
        originalBuffer,
        clipStartSec: config.clipStartSec,
        durationSec: totalExportSec,
        sampleRate: 48000,
      }),
  });
}
