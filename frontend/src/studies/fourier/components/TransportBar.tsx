import React, { useCallback, useEffect, useRef } from 'react';
import { FullscreenIcon } from '../../../shared/brandIcons';
import { useI18n } from '../../../shared/i18nContext';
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
  const scrubRef = useRef<HTMLInputElement | null>(null);
  const progressLabelRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const fmt = (sec: number) => {
      const safe = Math.max(0, sec);
      const m = Math.floor(safe / 60);
      const s = safe - m * 60;
      return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
    };
    return engine.subscribeProgress((prog, curSec = 0, totalSec = 0) => {
      if (scrubRef.current) {
        scrubRef.current.value = String(Math.round(prog * SCRUB_MAX));
        scrubRef.current.style.setProperty('--range-pct', `${(prog * 100).toFixed(1)}%`);
      }
      if (progressLabelRef.current) {
        const pct = Math.round(prog * 100);
        progressLabelRef.current.textContent =
          totalSec > 0 ? `${pct}% · ${fmt(curSec)}/${fmt(totalSec)}` : `${pct}%`;
      }
    });
  }, [engine]);

  const isWaveView = snapshot.activeViewTab === 'waves';
  const disabledPlayback = isWaveView
    ? snapshot.isGenerating || snapshot.isRecording
    : !snapshot.hasGenerated || snapshot.isGenerating || snapshot.isRecording;
  const disabledExportVideo = isWaveView || !snapshot.hasGenerated || snapshot.isGenerating;
  const playingNow = isWaveView ? snapshot.isWavePlaying : snapshot.isPlaying;

  return (
    <>
      {snapshot.isRecording && (
        <div className="export-progress-banner">
          <span>{td(snapshot.recordText)}</span>
        </div>
      )}

      <footer className="transport-bar" aria-label={tx('Controles de reproducción y exportación')}>
      <div className="transport-group">
        <button
          id="btnPlayPause"
          type="button"
          className="btn btn-icon-label btn-play-primary"
          disabled={disabledPlayback}
          aria-label={playingNow ? tx('Pausar') : tx('Reproducir')}
          title={playingNow ? tx('Pausar') : tx('Reproducir')}
          onClick={() => engine.togglePlayPause()}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            {playingNow ? (
              <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
            ) : (
              <path d="M8 5v14l11-7z" />
            )}
          </svg>
          <span>{playingNow ? tx('Pausar') : tx('Reproducir')}</span>
        </button>
        <button
          id="btnRestart"
          type="button"
          className="btn btn-icon-label"
          disabled={disabledPlayback}
          title={tx('Reiniciar animación')}
          aria-label={tx('Reiniciar animación')}
          onClick={() => engine.restartAnimation()}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
            <path d="M3 3v5h5" />
          </svg>
        </button>
        <button
          id="btnFinishReveal"
          type="button"
          className="btn btn-icon-label"
          disabled={disabledPlayback || isWaveView}
          title={tx('Ir al final (100%)')}
          aria-label={tx('Ir al final')}
          onClick={() => engine.finishRevealNow()}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M5 5l10 7-10 7V5zm12 0h2.5v14H17V5z" />
          </svg>
        </button>
        <button
          id="btnToggleLoop"
          type="button"
          aria-pressed={loopPlayback}
          aria-label={loopPlayback ? tx('Desactivar bucle') : tx('Activar bucle')}
          disabled={snapshot.isRecording}
          title={
            loopPlayback
              ? tx('Reproducción en bucle activada (se repite al terminar)')
              : tx('Reproducción en bucle desactivada (se detiene al final)')
          }
          className={`btn btn-icon-label btn-loop ${loopPlayback ? 'is-loop-on' : 'is-loop-off'}`}
          onClick={() => engine.toggleLoopPlayback()}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M17 2l4 4-4 4" />
            <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
            <path d="M7 22l-4-4 4-4" />
            <path d="M21 13v1a4 4 0 0 1-4 4H3" />
          </svg>
          <span>{tx('Bucle')}</span>
        </button>
        <button
          id="btnToggleSound"
          type="button"
          aria-pressed={soundEnabled}
          aria-label={soundEnabled ? tx('Silenciar audio') : tx('Activar audio')}
          disabled={snapshot.isRecording}
          title={soundEnabled ? tx('Sonido activado') : tx('Sonido silenciado')}
          className={`btn btn-icon-label btn-sound ${soundEnabled ? 'is-sound-on' : 'is-sound-off'}`}
          onClick={() => engine.toggleSound()}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none" />
            {soundEnabled ? (
              <>
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M18.5 5.5a9 9 0 0 1 0 13" />
              </>
            ) : (
              <>
                <line x1="22" y1="9" x2="16" y2="15" />
                <line x1="16" y1="9" x2="22" y2="15" />
              </>
            )}
          </svg>
          <span>{soundEnabled ? tx('Audio') : tx('Mudo')}</span>
        </button>
      </div>

      <div className="scrub-wrap">
        <input
          ref={scrubRef}
          id="rngScrub"
          type="range"
          className="macos-range"
          min={0}
          max={SCRUB_MAX}
          defaultValue={0}
          disabled={disabledPlayback || isWaveView}
          aria-label={tx('Progreso de animación')}
          onInput={(e) => {
            const val = Number((e.target as HTMLInputElement).value);
            engine.scrubTo(val / SCRUB_MAX);
          }}
        />
        <span ref={progressLabelRef} id="lblProgress" className="progress-mono">
          0%
        </span>
      </div>

      <div className="transport-group">
        <button
          id="btnExportPng"
          type="button"
          className="btn"
          disabled={(!snapshot.hasImage && !isWaveView) || snapshot.isGenerating || snapshot.isRecording}
          title={tx('Exportar imagen PNG actual')}
          onClick={onExportPng}
        >
          PNG
        </button>
        <button
          id="btnExportGif"
          type="button"
          className="btn"
          disabled={!snapshot.hasGenerated || isWaveView || snapshot.isGenerating || snapshot.isRecording}
          title={tx('Exportar animación en GIF89a')}
          onClick={onExportGif}
        >
          GIF
        </button>
        <select
          id="selVideoFormat"
          className="select-input"
          aria-label={tx('Formato de video')}
          style={{ width: 'auto' }}
          value={videoFormat}
          disabled={snapshot.isRecording || snapshot.isGenerating}
          onChange={(e) => onVideoFormatChange(e.target.value as VideoFormat)}
        >
          <option value="mp4">MP4</option>
          <option value="mov">MOV</option>
          <option value="webm">WebM</option>
        </select>
        <button
          id="btnExportVideo"
          type="button"
          className="btn btn-export-primary"
          disabled={disabledExportVideo}
          title={
            snapshot.isRecording
              ? tx('Clic para cancelar la exportación actual')
              : td(`Exportar ${videoFormat.toUpperCase()}`)
          }
          onClick={onExportVideo}
        >
          <span
            id="recordDot"
            className={`record-dot ${snapshot.isRecording ? 'is-recording' : ''}`}
            aria-hidden="true"
          />
          <span id="recordText">
            {snapshot.isRecording ? td(snapshot.recordText) : tx('Exportar')}
          </span>
        </button>
        {onToggleFullscreen && (
          <button
            type="button"
            className={`btn btn-icon-label ${isFullscreen ? 'is-sound-on' : ''}`}
            aria-pressed={isFullscreen}
            title={isFullscreen ? tx('Salir de pantalla completa (Esc)') : tx('Pantalla completa')}
            aria-label={isFullscreen ? tx('Salir de pantalla completa') : tx('Pantalla completa')}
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
