import React, { useCallback } from 'react';
import { useI18n } from '../../../shared/i18nContext';
import {
  secondsTransportProgress,
  SharedTransportBar,
  type TransportProgressUpdate,
} from '../../../shared/SharedTransportBar';
import type { PixelCutStudioEngine } from '../engine/studioEngine';
import { trPixelCut, trPixelCutDyn } from '../i18n';
import type { StudioSnapshot, VideoFormat } from '../types/pixelcut';

interface TransportBarProps {
  engine: PixelCutStudioEngine;
  snapshot: StudioSnapshot;
  soundEnabled: boolean;
  loopPlayback: boolean;
  videoFormat: VideoFormat;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onVideoFormatChange: (fmt: VideoFormat) => void;
}

export const TransportBar: React.FC<TransportBarProps> = ({
  engine,
  snapshot,
  soundEnabled,
  loopPlayback,
  videoFormat,
  isFullscreen = false,
  onToggleFullscreen,
  onVideoFormatChange,
}) => {
  const { locale } = useI18n();
  const tx = useCallback((s: string) => trPixelCut(s, locale), [locale]);
  const td = useCallback((s: string) => trPixelCutDyn(s, locale), [locale]);

  const subscribeProgress = useCallback(
    (onUpdate: (u: TransportProgressUpdate) => void) =>
      engine.subscribeProgress((p) => onUpdate(secondsTransportProgress(p.currentTime, p.duration))),
    [engine],
  );

  const isBusy = snapshot.exporting;
  const noImage = !snapshot.hasImage;

  return (
    <SharedTransportBar
      playing={snapshot.playing}
      loopPlayback={loopPlayback}
      soundEnabled={soundEnabled}
      exporting={snapshot.exporting}
      exportMessage={td(snapshot.exportMessage)}
      exportProgress={snapshot.exportProgress}
      videoFormat={videoFormat}
      isFullscreen={isFullscreen}
      disabledPlayback={isBusy || !snapshot.hasGenerated}
      disabledLoopSound={isBusy}
      disabledPng={isBusy || noImage}
      disabledGif={isBusy || noImage}
      disabledFormat={isBusy || noImage}
      disabledVideo={noImage}
      scrubAriaLabel={tx('Progreso de cortes')}
      restartTitle={tx('Reiniciar desde 0 cortes')}
      finishTitle={tx('Ir al reveal final')}
      soundTitle={tx('Activar/silenciar audio ASMR')}
      subscribeProgress={subscribeProgress}
      onTogglePlay={() => engine.togglePlay()}
      onRestart={() => engine.restart()}
      onFinish={() => engine.finishRevealNow()}
      onToggleLoop={() => engine.toggleLoop()}
      onToggleSound={() => engine.toggleSound()}
      onScrub={(t) => engine.seek(t)}
      onExportPng={() => engine.exportPng()}
      onExportGif={() => void engine.startOrAbortGifExport()}
      onVideoFormatChange={(fmt) => onVideoFormatChange(fmt as VideoFormat)}
      onExportVideo={() => void engine.startOrAbortVideoExport(videoFormat)}
      onToggleFullscreen={onToggleFullscreen}
    />
  );
};
