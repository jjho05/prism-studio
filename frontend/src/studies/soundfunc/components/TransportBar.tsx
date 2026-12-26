import React, { useCallback } from 'react';
import { useI18n } from '../../../shared/i18nContext';
import {
  secondsTransportProgress,
  SharedTransportBar,
  type TransportProgressUpdate,
} from '../../../shared/SharedTransportBar';
import type { SoundFuncStudioEngine } from '../engine/studioEngine';
import { trSoundFunc, trSoundFuncDyn } from '../i18n';
import type { SoundFuncSnapshot, VideoFormat } from '../types/soundfunc';

interface TransportBarProps {
  engine: SoundFuncStudioEngine;
  snapshot: SoundFuncSnapshot;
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
  const tx = useCallback((s: string) => trSoundFunc(s, locale), [locale]);
  const td = useCallback((s: string) => trSoundFuncDyn(s, locale), [locale]);

  const subscribeProgress = useCallback(
    (onUpdate: (u: TransportProgressUpdate) => void) =>
      engine.subscribeProgress((p) => onUpdate(secondsTransportProgress(p.currentTime, p.duration))),
    [engine],
  );

  const isBusy = snapshot.exporting || snapshot.analyzing || snapshot.ytLoading;
  const noTrack = !snapshot.hasTrack;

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
      disabledPlayback={isBusy || noTrack}
      disabledLoopSound={isBusy}
      disabledPng={isBusy || noTrack}
      disabledGif={isBusy || noTrack}
      disabledFormat={isBusy || noTrack}
      disabledVideo={noTrack || snapshot.analyzing || snapshot.ytLoading}
      scrubStep={0.01}
      scrubAriaLabel={tx('Progreso de las funciones')}
      restartTitle={tx('Reiniciar al principio')}
      restartAriaLabel={tx('Reiniciar')}
      finishTitle={tx('Ver gráfica completa al 100%')}
      finishAriaLabel={tx('Ir al final')}
      pngTitle={tx('Descargar imagen PNG de este instante')}
      extraExportSlot={
        <button
          type="button"
          className="btn"
          disabled={isBusy || noTrack}
          title={tx('Descargar audio loop WAV 48 kHz sin silencio al final')}
          onClick={() => void engine.exportWav()}
        >
          WAV
        </button>
      }
      subscribeProgress={subscribeProgress}
      onTogglePlay={() => engine.togglePlay()}
      onRestart={() => engine.restart()}
      onFinish={() => engine.finishRevealNow()}
      onToggleLoop={() => engine.toggleLoop()}
      onToggleSound={() => engine.toggleSound()}
      onScrub={(t) => engine.seek(t)}
      onExportPng={() => void engine.exportPng()}
      onExportGif={() => void engine.startOrAbortGifExport()}
      onVideoFormatChange={(fmt) => onVideoFormatChange(fmt as VideoFormat)}
      onExportVideo={() => void engine.startOrAbortVideoExport(videoFormat)}
      onToggleFullscreen={onToggleFullscreen}
    />
  );
};
