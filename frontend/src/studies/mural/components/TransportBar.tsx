import React, { useCallback } from 'react';
import {
  formatTimeSec,
  FullscreenIcon,
  LoopIcon,
  PauseIcon,
  PlayIcon,
  rangeFillStyle,
  RestartIcon,
  SkipEndIcon,
  SoundIcon,
} from '../../../shared/brandIcons';
import { useI18n } from '../../../shared/i18nContext';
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
  const isBusy = snapshot.exporting;
  const noImage = !snapshot.hasImage;
  const maxDur = Math.max(0.1, snapshot.duration);
  const pct = snapshot.duration > 0 ? Math.round((snapshot.currentTime / snapshot.duration) * 100) : 0;

  return (
    <>
      {snapshot.exporting && (
        <div className="export-progress-banner">
          <span>{td(snapshot.exportMessage)}</span>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${snapshot.exportProgress}%` }} />
          </div>
          <span className="progress-mono">{snapshot.exportProgress}%</span>
        </div>
      )}

      <footer className="transport-bar" aria-label={tx('Controles de reproducción y exportación')}>
        <div className="transport-group">
          <button
            type="button"
            className="btn btn-icon-label btn-play-primary"
            disabled={isBusy || !snapshot.hasGenerated}
            aria-label={tx(snapshot.playing ? 'Pausar' : 'Reproducir')}
            title={tx(snapshot.playing ? 'Pausar' : 'Reproducir')}
            onClick={() => engine.togglePlay()}
          >
            {snapshot.playing ? <PauseIcon size={13} /> : <PlayIcon size={13} />}
            <span>{tx(snapshot.playing ? 'Pausar' : 'Reproducir')}</span>
          </button>
          <button
            type="button"
            className="btn btn-icon-label"
            disabled={isBusy || !snapshot.hasGenerated}
            title={tx('Reiniciar recorrido')}
            aria-label={tx('Reiniciar recorrido')}
            onClick={() => engine.restart()}
          >
            <RestartIcon size={13} />
          </button>
          <button
            type="button"
            className="btn btn-icon-label"
            disabled={isBusy || !snapshot.hasGenerated}
            title={tx('Ir al ángulo exacto')}
            aria-label={tx('Ir al ángulo exacto')}
            onClick={() => engine.finishRevealNow()}
          >
            <SkipEndIcon size={13} />
          </button>
          <button
            type="button"
            aria-pressed={loopPlayback}
            aria-label={tx(loopPlayback ? 'Desactivar bucle' : 'Activar bucle')}
            className={`btn btn-icon-label btn-loop ${loopPlayback ? 'is-loop-on' : 'is-loop-off'}`}
            disabled={isBusy}
            onClick={() => engine.toggleLoop()}
            title={tx('Repetir en bucle')}
          >
            <LoopIcon size={13} />
            <span>{tx('Bucle')}</span>
          </button>
          <button
            type="button"
            aria-pressed={soundEnabled}
            aria-label={tx(soundEnabled ? 'Silenciar audio' : 'Activar audio')}
            className={`btn btn-icon-label btn-sound ${soundEnabled ? 'is-sound-on' : 'is-sound-off'}`}
            disabled={isBusy}
            onClick={() => engine.toggleSound()}
            title={tx('Activar/silenciar audio')}
          >
            <SoundIcon enabled={soundEnabled} size={13} />
            <span>{tx(soundEnabled ? 'Audio' : 'Mudo')}</span>
          </button>
        </div>

        <div className="scrub-wrap">
          <input
            type="range"
            className="macos-range"
            style={rangeFillStyle(snapshot.currentTime, 0, maxDur)}
            min={0}
            max={maxDur}
            step={0.02}
            disabled={isBusy || !snapshot.hasGenerated}
            value={snapshot.currentTime}
            aria-label={tx('Progreso del mural')}
            onChange={(e) => engine.seek(parseFloat(e.target.value))}
          />
          <span className="progress-mono">
            {pct}% · {formatTimeSec(snapshot.currentTime)}/{formatTimeSec(snapshot.duration)}
          </span>
        </div>

        <div className="transport-group">
          <button
            type="button"
            className="btn"
            disabled={isBusy || noImage}
            title={tx('Exportar imagen PNG actual')}
            onClick={() => engine.exportPng()}
          >
            PNG
          </button>
          <button
            type="button"
            className="btn"
            disabled={isBusy || noImage}
            title={tx('Exportar animación en GIF89a')}
            onClick={() => void engine.startOrAbortGifExport()}
          >
            GIF
          </button>
          <select
            className="select-input"
            aria-label={tx('Formato de video')}
            style={{ width: 'auto' }}
            value={videoFormat}
            disabled={isBusy || noImage}
            onChange={(e) => onVideoFormatChange(e.target.value as VideoFormat)}
          >
            <option value="mp4">MP4</option>
            <option value="mov">MOV</option>
            <option value="webm">WebM</option>
          </select>
          <button
            type="button"
            className="btn btn-export-primary"
            disabled={noImage}
            title={
              snapshot.exporting
                ? tx('Clic para cancelar la exportación')
                : td(`Exportar ${videoFormat.toUpperCase()}`)
            }
            onClick={() => void engine.startOrAbortVideoExport(videoFormat)}
          >
            <span className={`record-dot ${snapshot.exporting ? 'is-recording' : ''}`} aria-hidden="true" />
            <span>
              {snapshot.exporting
                ? `${snapshot.exportProgress}%`
                : tx('Exportar')}
            </span>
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
