import React from 'react';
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
import type { PaintStrokeStudioEngine } from '../engine/studioEngine';
import type { StudioSnapshot, VideoFormat } from '../types/paint';

interface TransportBarProps {
  engine: PaintStrokeStudioEngine;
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
  const isBusy = snapshot.exporting;
  const noImage = !snapshot.hasImage;
  const maxDur = Math.max(0.1, snapshot.duration);
  const pct = snapshot.duration > 0 ? Math.round((snapshot.currentTime / snapshot.duration) * 100) : 0;

  return (
    <>
      {snapshot.exporting && (
        <div className="export-progress-banner">
          <span>{snapshot.exportMessage}</span>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${snapshot.exportProgress}%` }} />
          </div>
          <span className="progress-mono">{snapshot.exportProgress}%</span>
        </div>
      )}

      <footer className="transport-bar" aria-label="Controles de reproducción y exportación">
        <div className="transport-group">
          <button
            type="button"
            className="btn btn-icon-label btn-play-primary"
            disabled={isBusy || !snapshot.hasGenerated}
            aria-label={snapshot.playing ? 'Pausar' : 'Reproducir'}
            title={snapshot.playing ? 'Pausar' : 'Reproducir'}
            onClick={() => engine.togglePlay()}
          >
            {snapshot.playing ? <PauseIcon size={13} /> : <PlayIcon size={13} />}
            <span>{snapshot.playing ? 'Pausar' : 'Reproducir'}</span>
          </button>
          <button
            type="button"
            className="btn btn-icon-label"
            disabled={isBusy || !snapshot.hasGenerated}
            title="Reiniciar desde lienzo en blanco"
            aria-label="Reiniciar desde lienzo en blanco"
            onClick={() => engine.restart()}
          >
            <RestartIcon size={13} />
          </button>
          <button
            type="button"
            className="btn btn-icon-label"
            disabled={isBusy || !snapshot.hasGenerated}
            title="Ir al cuadro terminado"
            aria-label="Ir al cuadro terminado"
            onClick={() => engine.finishRevealNow()}
          >
            <SkipEndIcon size={13} />
          </button>
          <button
            type="button"
            aria-pressed={loopPlayback}
            aria-label={loopPlayback ? 'Desactivar bucle' : 'Activar bucle'}
            className={`btn btn-icon-label btn-loop ${loopPlayback ? 'is-loop-on' : 'is-loop-off'}`}
            disabled={isBusy}
            onClick={() => engine.toggleLoop()}
            title="Repetir en bucle"
          >
            <LoopIcon size={13} />
            <span>Bucle</span>
          </button>
          <button
            type="button"
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? 'Silenciar audio' : 'Activar audio'}
            className={`btn btn-icon-label btn-sound ${soundEnabled ? 'is-sound-on' : 'is-sound-off'}`}
            disabled={isBusy}
            onClick={() => engine.toggleSound()}
            title="Activar/silenciar audio ASMR"
          >
            <SoundIcon enabled={soundEnabled} size={13} />
            <span>{soundEnabled ? 'Audio' : 'Mudo'}</span>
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
            aria-label="Progreso de pintura"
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
            title="Exportar imagen PNG actual"
            onClick={() => engine.exportPng()}
          >
            PNG
          </button>
          <button
            type="button"
            className="btn"
            disabled={isBusy || noImage}
            title="Exportar animación en GIF89a"
            onClick={() => void engine.startOrAbortGifExport()}
          >
            GIF
          </button>
          <select
            className="select-input"
            aria-label="Formato de video"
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
            title={snapshot.exporting ? 'Clic para cancelar la exportación' : `Exportar ${videoFormat.toUpperCase()}`}
            onClick={() => void engine.startOrAbortVideoExport(videoFormat)}
          >
            <span className={`record-dot ${snapshot.exporting ? 'is-recording' : ''}`} aria-hidden="true" />
            <span>
              {snapshot.exporting
                ? `${snapshot.exportProgress}%`
                : 'Exportar'}
            </span>
          </button>
          {onToggleFullscreen && (
            <button
              type="button"
              className={`btn btn-icon-label ${isFullscreen ? 'is-sound-on' : ''}`}
              aria-pressed={isFullscreen}
              title={isFullscreen ? 'Salir de pantalla completa (Esc)' : 'Pantalla completa'}
              aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
              onClick={onToggleFullscreen}
            >
              <FullscreenIcon active={isFullscreen} size={13} />
              {isFullscreen && <span>Salir</span>}
            </button>
          )}
        </div>
      </footer>
    </>
  );
};
