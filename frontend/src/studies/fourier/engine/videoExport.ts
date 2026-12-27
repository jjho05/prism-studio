import { exportEncodedVideoPipeline, triggerBlobDownload } from '../../../shared/videoExportCore';
import type { ExtractionResult, FourierStage, StudioConfig, VideoFormat } from '../types/fourier';
import { analyzeFourierAudioScore, renderAudioTrackOffline, type FourierAudioScore } from './audioSynth';
import {
  advanceCursorToTimeline,
  computeTimelineSchedule,
  drawPosterLayerTo,
  renderCompositeFrame,
  type StageLayout,
  type TimelineCursor,
} from './renderer2d';

export { triggerBlobDownload };

export async function exportFourierVideoOffline(params: {
  width: number;
  height: number;
  logicalWidth?: number;
  logicalHeight?: number;
  format: VideoFormat;
  timelineStages: ReadonlyArray<FourierStage>;
  extraction: ExtractionResult | null;
  layout: StageLayout | null;
  audioScore: FourierAudioScore | null;
  config: StudioConfig;
  energyPct: number;
  shouldAbort: () => boolean;
  onStatus: (label: string) => void;
}): Promise<{ blob: Blob; filename: string; elapsedSec: number; fps: number; actualFormat: VideoFormat }> {
  const {
    width,
    height,
    logicalWidth = width,
    logicalHeight = height,
    format,
    timelineStages,
    extraction,
    layout,
    audioScore,
    config,
    energyPct,
    shouldAbort,
    onStatus,
  } = params;
  const exportScale = width / Math.max(1, logicalWidth);

  const tStart = performance.now();
  const speed = config.speed / 10;
  const strokeW = config.strokeWidth / 10;
  const fillAlpha = config.fillAlpha / 100;
  const circleAlpha = config.circleAlpha / 100;

  const sched = computeTimelineSchedule(timelineStages, speed);
  const drawDurationSec = sched.totalDurationSec;
  const holdSec = 0.25;
  const totalDurationSec = drawDurationSec + holdSec;
  const scoreForExport = analyzeFourierAudioScore(timelineStages, logicalWidth, logicalHeight, speed) ?? audioScore;

  const fps = 30;
  const drawFrames = Math.max(1, Math.round(drawDurationSec * fps));
  const totalFrames = Math.max(1, Math.round(totalDurationSec * fps));

  const offCanvas = document.createElement('canvas');
  offCanvas.width = width;
  offCanvas.height = height;
  const offCtx = offCanvas.getContext('2d');
  if (!offCtx) throw new Error('Contexto offscreen 2D no disponible.');

  const offSharp = document.createElement('canvas');
  offSharp.width = width;
  offSharp.height = height;
  drawPosterLayerTo(offSharp.getContext('2d')!, width, height, exportScale, extraction, layout);

  const offLines = document.createElement('canvas');
  offLines.width = width;
  offLines.height = height;
  const offLinesCtx = offLines.getContext('2d')!;

  const offComp = document.createElement('canvas');
  offComp.width = width;
  offComp.height = height;
  const offCompCtx = offComp.getContext('2d')!;

  const offCursor: TimelineCursor = { stageIndex: -1, stepIndex: -1 };
  const finalArms = timelineStages.length > 0 ? timelineStages[timelineStages.length - 1].arms : [];
  const soundVol = config.soundEnabled ? config.soundVol / 100 : 0;

  const res = await exportEncodedVideoPipeline({
    width,
    height,
    fps,
    totalFrames,
    format,
    canvas: offCanvas,
    filenamePrefix: `fourier_studio_${Date.now()}`,
    audioEnabled: Boolean(config.soundEnabled && soundVol > 0),
    renderAudioBuffer: async () =>
      soundVol > 0
        ? renderAudioTrackOffline(scoreForExport, drawDurationSec, totalDurationSec, soundVol, config.soundPreset)
        : null,
    shouldAbort,
    onProgress: (pct, msg) => onStatus(pct < 99 ? `${msg} (${pct}%)` : msg),
    renderFrame: (f) => {
      const prog = Math.min(1.0, f / Math.max(1, drawFrames - 1));
      const resolved = advanceCursorToTimeline(
        timelineStages,
        offCursor,
        prog,
        offLinesCtx,
        strokeW,
        config.bridgeStyle,
        config.canvasBg,
        1.0 * exportScale,
        logicalWidth,
        logicalHeight,
        speed,
      );
      renderCompositeFrame({
        targetCtx: offCtx,
        linesCanvas: offLines,
        sharpCanvas: offSharp,
        compCanvas: offComp,
        compCtx: offCompCtx,
        bufW: width,
        bufH: height,
        logicalW: logicalWidth,
        logicalH: logicalHeight,
        scale: exportScale,
        progress: prog,
        fillAlpha,
        circleAlpha,
        strokeWidthPx: strokeW,
        bridgeStyle: config.bridgeStyle,
        renderMode: config.renderMode,
        canvasBg: config.canvasBg,
        showGhost: config.showRefGhost,
        showFormula: config.showFormula,
        topText: config.topText,
        watermark: config.watermark,
        stageInfo: resolved,
        fallbackArms: finalArms,
        energyPct,
      });
    },
  });

  return {
    blob: res.blob,
    filename: res.filename,
    elapsedSec: (performance.now() - tStart) / 1000,
    fps,
    actualFormat: res.actualFormat,
  };
}
