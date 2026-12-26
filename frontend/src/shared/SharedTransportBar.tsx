import React, { useLayoutEffect, useRef } from 'react';
import {
  formatTimeSec,
  FullscreenIcon,
  LoopIcon,
  PauseIcon,
  PlayIcon,
  RestartIcon,
  SkipEndIcon,
  SoundIcon,
} from './brandIcons';
import { COMMON_EN_MAP, lookupEn } from './i18nCommon';
import { useI18n } from './i18nContext';

export type SharedTransportVideoFormat = 'mp4' | 'mov' | 'webm';

export interface TransportProgressUpdate {
  value: number;
  max: number;
  fillPct: number;
  pct: number;
  curSec?: number;
  totalSec?: number;
  showClock?: boolean;
}

export function secondsTransportProgress(
  currentTime: number,
  duration: number,
): TransportProgressUpdate {
  const max = Math.max(0.1, duration);
  const fillPct = Math.max(0, Math.min(100, (currentTime / max) * 100));
  const pct = duration > 0 ? Math.round((currentTime / duration) * 100) : 0;
  return {
    value: currentTime,
    max,
    fillPct,
    pct,
    curSec: currentTime,
    totalSec: duration,
    showClock: true,
  };
}

export interface SharedTransportBarProps {
  playing: boolean;
  loopPlayback: boolean;
  soundEnabled: boolean;
  exporting: boolean;
  exportMessage?: string;
  exportProgress?: number;
  videoFormat: SharedTransportVideoFormat;
  isFullscreen?: boolean;

  disabledPlayback: boolean;
  disabledSeek?: boolean;
  disabledFinish?: boolean;
  disabledLoopSound?: boolean;
  disabledPng: boolean;
  disabledGif: boolean;
  disabledFormat: boolean;
  disabledVideo: boolean;

  scrubStep?: number;
  scrubMax?: number;
  scrubAriaLabel?: string;
  initialProgressText?: string;

  restartTitle?: string;
  restartAriaLabel?: string;
  finishTitle?: string;
  finishAriaLabel?: string;
  loopTitle?: string;
  soundTitle?: string;
  pngTitle?: string;
  gifTitle?: string;
  videoTitle?: string;
  videoLabel?: string;
  extraExportSlot?: React.ReactNode;

  subscribeProgress: (onUpdate: (update: TransportProgressUpdate) => void) => () => void;

  onTogglePlay: () => void;
  onRestart: () => void;
  onFinish: () => void;
  onToggleLoop: () => void;
  onToggleSound: () => void;
  onScrub: (value: number) => void;
  onExportPng: () => void;
  onExportGif: () => void;
  onVideoFormatChange: (fmt: SharedTransportVideoFormat) => void;
  onExportVideo: () => void;
  onToggleFullscreen?: () => void;
}

export const SharedTransportBar: React.FC<SharedTransportBarProps> = ({
  playing,
  loopPlayback,
  soundEnabled,
  exporting,
  exportMessage = '',
  exportProgress,
  videoFormat,
  isFullscreen = false,
  disabledPlayback,
  disabledSeek,
  disabledFinish,
  disabledLoopSound,
  disabledPng,
  disabledGif,
  disabledFormat,
  disabledVideo,
  scrubStep = 0.02,
  scrubMax = 0.1,
  scrubAriaLabel,
  initialProgressText = '0% · 0:00.0/0:00.0',
  restartTitle,
  restartAriaLabel,
  finishTitle,
  finishAriaLabel,
  loopTitle,
  soundTitle,
  pngTitle,
  gifTitle,
  videoTitle,
  videoLabel,
  extraExportSlot,
  subscribeProgress,
  onTogglePlay,
  onRestart,
  onFinish,
  onToggleLoop,
  onToggleSound,
  onScrub,
  onExportPng,
  onExportGif,
  onVideoFormatChange,
  onExportVideo,
  onToggleFullscreen,
}) => {
  const { locale } = useI18n();
  const tx = (s: string) => lookupEn(COMMON_EN_MAP, s, locale);
  const scrubRef = useRef<HTMLInputElement | null>(null);
  const progressLabelRef = useRef<HTMLSpanElement | null>(null);

  useLayoutEffect(() => {
    return subscribeProgress((u) => {
      if (scrubRef.current) {
        scrubRef.current.max = String(Math.max(0.1, u.max));
        scrubRef.current.value = String(u.value);
        scrubRef.current.style.setProperty(
          '--range-pct',
          `${Math.max(0, Math.min(100, u.fillPct)).toFixed(1)}%`,
        );
      }
      if (progressLabelRef.current) {
        const showClock = u.showClock !== false && u.totalSec !== undefined;
        progressLabelRef.current.textContent = showClock
          ? `${u.pct}% · ${formatTimeSec(u.curSec ?? 0)}/${formatTimeSec(u.totalSec ?? 0)}`
          : `${u.pct}%`;
      }
    });
  }, [subscribeProgress]);

  const resolvedVideoTitle =
    videoTitle ??
    (exporting
      ? tx('Clic para cancelar la exportación')
      : locale === 'en'
        ? `Export ${videoFormat.toUpperCase()}`
        : `Exportar ${videoFormat.toUpperCase()}`);

  const resolvedVideoLabel =
    videoLabel ??
    (exporting && exportProgress !== undefined ? `${exportProgress}%` : tx('Exportar'));

  return (
    <>
      {exporting && (
        <div className="export-progress-banner">
          <span>{exportMessage}</span>
          {exportProgress !== undefined && (
            <>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${exportProgress}%` }} />
              </div>
              <span className="progress-mono">{exportProgress}%</span>
            </>
          )}
        </div>
      )}

      <footer className="transport-bar" aria-label={tx('Controles de reproducción y exportación')}>
        <div className="transport-group">
          <button
            type="button"
            className="btn btn-icon-label btn-play-primary"
            disabled={disabledPlayback}
            aria-label={tx(playing ? 'Pausar' : 'Reproducir')}
            title={tx(playing ? 'Pausar' : 'Reproducir')}
            onClick={onTogglePlay}
          >
            {playing ? <PauseIcon size={13} /> : <PlayIcon size={13} />}
            <span>{tx(playing ? 'Pausar' : 'Reproducir')}</span>
          </button>
          <button
            type="button"
            className="btn btn-icon-label"
            disabled={disabledPlayback}
            title={restartTitle ?? tx('Reiniciar')}
            aria-label={restartAriaLabel ?? restartTitle ?? tx('Reiniciar')}
            onClick={onRestart}
          >
            <RestartIcon size={13} />
          </button>
          <button
            type="button"
            className="btn btn-icon-label"
            disabled={disabledFinish ?? disabledPlayback}
            title={finishTitle ?? tx('Ir al final')}
            aria-label={finishAriaLabel ?? finishTitle ?? tx('Ir al final')}
            onClick={onFinish}
          >
            <SkipEndIcon size={13} />
          </button>
          <button
            type="button"
            aria-pressed={loopPlayback}
            aria-label={tx(loopPlayback ? 'Desactivar bucle' : 'Activar bucle')}
            title={loopTitle ?? tx('Repetir en bucle')}
            className={`btn btn-icon-label btn-loop ${loopPlayback ? 'is-loop-on' : 'is-loop-off'}`}
            disabled={disabledLoopSound ?? exporting}
            onClick={onToggleLoop}
          >
            <LoopIcon size={13} />
            <span>{tx('Bucle')}</span>
          </button>
          <button
            type="button"
            aria-pressed={soundEnabled}
            aria-label={tx(soundEnabled ? 'Silenciar audio' : 'Activar audio')}
            title={soundTitle ?? tx('Activar/silenciar audio')}
            className={`btn btn-icon-label btn-sound ${soundEnabled ? 'is-sound-on' : 'is-sound-off'}`}
            disabled={disabledLoopSound ?? exporting}
            onClick={onToggleSound}
          >
            <SoundIcon enabled={soundEnabled} size={13} />
            <span>{tx(soundEnabled ? 'Audio' : 'Mudo')}</span>
          </button>
        </div>

        <div className="scrub-wrap">
          <input
            ref={scrubRef}
            type="range"
            className="macos-range"
            min={0}
            max={scrubMax}
            step={scrubStep}
            defaultValue={0}
            disabled={disabledSeek ?? disabledPlayback}
            aria-label={scrubAriaLabel ?? tx('Progreso de animación')}
            onInput={(e) => onScrub(parseFloat((e.target as HTMLInputElement).value))}
          />
          <span ref={progressLabelRef} className="progress-mono">
            {initialProgressText}
          </span>
        </div>

        <div className="transport-group">
          <button
            type="button"
            className="btn"
            disabled={disabledPng}
            title={pngTitle ?? tx('Exportar imagen PNG actual')}
            onClick={onExportPng}
          >
            PNG
          </button>
          <button
            type="button"
            className="btn"
            disabled={disabledGif}
            title={gifTitle ?? tx('Exportar animación en GIF89a')}
            onClick={onExportGif}
          >
            GIF
          </button>
          {extraExportSlot}
          <select
            className="select-input"
            aria-label={tx('Formato de video')}
            style={{ width: 'auto' }}
            value={videoFormat}
            disabled={disabledFormat}
            onChange={(e) => onVideoFormatChange(e.target.value as SharedTransportVideoFormat)}
          >
            <option value="mp4">MP4</option>
            <option value="mov">MOV</option>
            <option value="webm">WebM</option>
          </select>
          <button
            type="button"
            className="btn btn-export-primary"
            disabled={disabledVideo}
            title={resolvedVideoTitle}
            onClick={onExportVideo}
          >
            <span className={`record-dot ${exporting ? 'is-recording' : ''}`} aria-hidden="true" />
            <span>{resolvedVideoLabel}</span>
          </button>
          {onToggleFullscreen && (
            <button
              type="button"
              className={`btn btn-icon-label ${isFullscreen ? 'is-sound-on' : ''}`}
              aria-pressed={isFullscreen}
              title={tx(isFullscreen ? 'Salir de pantalla completa (Esc)' : 'Pantalla completa')}
              aria-label={tx(isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa')}
              onClick={onToggleFullscreen}
            >
              <FullscreenIcon active={isFullscreen} size={13} />
              {isFullscreen && <span>{tx('Salir')}</span>}
            </button>
          )}
        </div>
      </footer>
    </>
  );
};
