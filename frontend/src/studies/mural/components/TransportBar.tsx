import React, { useCallback } from 'react';
import { useI18n } from '../../../shared/i18nContext';
import {
  secondsTransportProgress,
  SharedTransportBar,
  type TransportProgressUpdate,
} from '../../../shared/SharedTransportBar';
import type { MuralStudioEngine } from '../engine/studioEngine';
import { trMural, trMuralDyn } from '../i18n';
import type { StudioSnapshot, VideoFormat } from '../types/mural';

interface TransportBarProps {
  engine: MuralStudioEngine;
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
  const tx = useCallback((s: string) => trMural(s, locale), [locale]);
  const td = useCallback((s: string) => trMuralDyn(s, locale), [locale]);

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
      scrubAriaLabel={tx('Progreso del mural')}
      restartTitle={tx('Reiniciar recorrido')}
      finishTitle={tx('Ir al ángulo exacto')}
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
