import type { ResolvedTheme } from '../../../shared/theme';
import {
  exportEncodedVideoPipeline,
  getExportResolution,
  getStoredVideoQuality,
  type SharedVideoQuality,
} from '../../../shared/videoExportCore';
import type { CompiledFormulaModel, SoundFuncConfig, VideoFormat } from '../types/soundfunc';
import { renderSoundFuncFrame } from './renderer2d';
import { renderSoundFuncAudioOffline } from './synthEngine';

export async function exportSoundFuncVideo(params: {
  model: CompiledFormulaModel;
  config: SoundFuncConfig;
  originalBuffer: AudioBuffer | null;
  resolvedAppTheme: ResolvedTheme;
  format: VideoFormat;
  quality?: SharedVideoQuality;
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
    quality = getStoredVideoQuality(),
    fps = 30,
    shouldAbort,
    onProgress,
  } = params;
  const { width, height } = getExportResolution(config.aspect, quality);
  const rawDur = model.getDurationSec();
  const speed = Math.max(0.25, config.playbackSpeed);
  const playDuration = Math.max(0.5, rawDur / speed);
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

  const hasFormulaAudio = model.kind === 'formula' && config.soundVol > 0;
  const hasSynthScoreAudio = model.kind === 'score' && config.audioMixMode !== 'original' && config.soundVol > 0;
  const hasOrigAudio =
    model.kind === 'score' &&
    originalBuffer !== null &&
    config.audioMixMode !== 'synth' &&
    config.originalVol > 0;

  onProgress(2, `Preparando renderizado matemático ${quality.toUpperCase()}...`);

  return exportEncodedVideoPipeline({
    width,
    height,
    fps,
    totalFrames,
    format,
    canvas: renderCanvas,
    filenamePrefix: `soundfunc_${config.aspect.replace(':', 'x')}_${quality}`,
    audioEnabled: config.soundEnabled && (hasFormulaAudio || hasSynthScoreAudio || hasOrigAudio),
    shouldAbort,
    onProgress,
    renderFrame: (_frameIdx, tSec) => {
      const clampedT = Math.min(rawDur, tSec * speed);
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
        model,
        playbackSpeed: config.playbackSpeed,
        timbre: config.synthTimbre,
        mixMode: config.audioMixMode,
        soundVol: config.soundVol,
        originalVol: config.originalVol,
        originalBuffer,
        clipStartSec: config.clipStartSec,
        durationSec: playDuration,
        totalAudioSec: totalExportSec,
        sampleRate: 48000,
      }),
  });
}
