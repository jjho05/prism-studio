import React, { useCallback } from 'react';
import { useI18n } from '../../../shared/i18nContext';
import {
  SharedTransportBar,
  type TransportProgressUpdate,
} from '../../../shared/SharedTransportBar';
import type { FourierStudioEngine } from '../engine/studioEngine';
import { trFourier, trFourierDyn } from '../i18n';
import type { StudioStatusSnapshot, VideoFormat } from '../types/fourier';

interface TransportBarProps {
  engine: FourierStudioEngine;
  snapshot: StudioStatusSnapshot;
  soundEnabled: boolean;
  loopPlayback: boolean;
  videoFormat: VideoFormat;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onVideoFormatChange: (fmt: VideoFormat) => void;
  onExportPng: () => void;
  onExportGif: () => void;
  onExportVideo: () => void;
}

const SCRUB_MAX = 2000;

export const TransportBar: React.FC<TransportBarProps> = ({
  engine,
  snapshot,
  soundEnabled,
  loopPlayback,
  videoFormat,
  isFullscreen = false,
  onToggleFullscreen,
  onVideoFormatChange,
  onExportPng,
  onExportGif,
  onExportVideo,
}) => {
  const { locale } = useI18n();
  const tx = useCallback((s: string) => trFourier(s, locale), [locale]);
  const td = useCallback((s: string) => trFourierDyn(s, locale), [locale]);

  const subscribeProgress = useCallback(
    (onUpdate: (u: TransportProgressUpdate) => void) =>
      engine.subscribeProgress((prog, curSec = 0, totalSec = 0) =>
        onUpdate({
          value: Math.round(prog * SCRUB_MAX),
          max: SCRUB_MAX,
          fillPct: prog * 100,
          pct: Math.round(prog * 100),
          curSec,
          totalSec,
          showClock: totalSec > 0,
        }),
      ),
    [engine],
  );

  const isWaveView = snapshot.activeViewTab === 'waves';
  const disabledPlayback = isWaveView
    ? snapshot.isGenerating || snapshot.isRecording
    : !snapshot.hasGenerated || snapshot.isGenerating || snapshot.isRecording;

  return (
    <SharedTransportBar
      playing={isWaveView ? snapshot.isWavePlaying : snapshot.isPlaying}
      loopPlayback={loopPlayback}
      soundEnabled={soundEnabled}
      exporting={snapshot.isRecording}
      exportMessage={td(snapshot.recordText)}
      exportProgress={(() => {
        const m = snapshot.recordText.match(/(\d+)\s*%/);
        return m ? parseInt(m[1], 10) : undefined;
      })()}
      videoFormat={videoFormat}
      isFullscreen={isFullscreen}
      disabledPlayback={disabledPlayback}
      disabledSeek={disabledPlayback || isWaveView}
      disabledFinish={disabledPlayback || isWaveView}
      disabledLoopSound={snapshot.isRecording}
      disabledPng={(!snapshot.hasImage && !isWaveView) || snapshot.isGenerating || snapshot.isRecording}
      disabledGif={!snapshot.hasGenerated || isWaveView || snapshot.isGenerating || snapshot.isRecording}
      disabledFormat={snapshot.isRecording || snapshot.isGenerating}
      disabledVideo={isWaveView || !snapshot.hasGenerated || snapshot.isGenerating}
      scrubStep={1}
      scrubMax={SCRUB_MAX}
      initialProgressText="0%"
      restartTitle={tx('Reiniciar animación')}
      finishTitle={tx('Ir al final (100%)')}
      finishAriaLabel={tx('Ir al final')}
      loopTitle={
        loopPlayback
          ? tx('Reproducción en bucle activada (se repite al terminar)')
          : tx('Reproducción en bucle desactivada (se detiene al final)')
      }
      soundTitle={soundEnabled ? tx('Sonido activado') : tx('Sonido silenciado')}
      videoTitle={
        snapshot.isRecording
          ? tx('Clic para cancelar la exportación actual')
          : td(`Exportar ${videoFormat.toUpperCase()}`)
      }
      subscribeProgress={subscribeProgress}
      onTogglePlay={() => engine.togglePlayPause()}
      onRestart={() => engine.restartAnimation()}
      onFinish={() => engine.finishRevealNow()}
      onToggleLoop={() => engine.toggleLoopPlayback()}
      onToggleSound={() => engine.toggleSound()}
      onScrub={(val) => engine.scrubTo(val / SCRUB_MAX)}
      onExportPng={onExportPng}
      onExportGif={onExportGif}
      onVideoFormatChange={(fmt) => onVideoFormatChange(fmt as VideoFormat)}
      onExportVideo={onExportVideo}
      onToggleFullscreen={onToggleFullscreen}
    />
  );
};
