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
} from '../../../shared/brandIcons';
import { useI18n } from '../../../shared/i18nContext';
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
  const tx = (s: string) => trSoundFunc(s, locale);
  const td = (s: string) => trSoundFuncDyn(s, locale);
  const isBusy = snapshot.exporting || snapshot.analyzing || snapshot.ytLoading;
  const noTrack = !snapshot.hasTrack;
  const scrubRef = useRef<HTMLInputElement | null>(null);
  const progressLabelRef = useRef<HTMLSpanElement | null>(null);

  useLayoutEffect(() => {
    return engine.subscribeProgress((p) => {
      const maxDur = Math.max(0.1, p.duration);
      const fillPct = Math.max(0, Math.min(100, (p.currentTime / maxDur) * 100));
      if (scrubRef.current) {
        scrubRef.current.max = String(maxDur);
        scrubRef.current.value = String(p.currentTime);
        scrubRef.current.style.setProperty('--range-pct', `${fillPct.toFixed(1)}%`);
      }
      if (progressLabelRef.current) {
        const pct = p.duration > 0 ? Math.round((p.currentTime / p.duration) * 100) : 0;
        progressLabelRef.current.textContent =
          `${pct}% · ${formatTimeSec(p.currentTime)}/${formatTimeSec(p.duration)}`;
      }
    });
  }, [engine]);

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
            disabled={isBusy || noTrack}
            aria-label={snapshot.playing ? tx('Pausar') : tx('Reproducir')}
            title={snapshot.playing ? tx('Pausar') : tx('Reproducir')}
            onClick={() => engine.togglePlay()}
          >
            {snapshot.playing ? <PauseIcon size={13} /> : <PlayIcon size={13} />}
            <span>{snapshot.playing ? tx('Pausar') : tx('Reproducir')}</span>
          </button>
          <button
            type="button"
            className="btn btn-icon-label"
            disabled={isBusy || noTrack}
            title={tx('Reiniciar al principio')}
            aria-label={tx('Reiniciar')}
            onClick={() => engine.restart()}
          >
            <RestartIcon size={13} />
          </button>
          <button
            type="button"
            className="btn btn-icon-label"
            disabled={isBusy || noTrack}
            title={tx('Ver gráfica completa al 100%')}
            aria-label={tx('Ir al final')}
            onClick={() => engine.finishRevealNow()}
          >
            <SkipEndIcon size={13} />
          </button>
          <button
            type="button"
            aria-pressed={loopPlayback}
            aria-label={loopPlayback ? tx('Desactivar bucle') : tx('Activar bucle')}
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
            aria-label={soundEnabled ? tx('Silenciar audio') : tx('Activar audio')}
            className={`btn btn-icon-label btn-sound ${soundEnabled ? 'is-sound-on' : 'is-sound-off'}`}
            disabled={isBusy}
            onClick={() => engine.toggleSound()}
            title={tx('Activar/silenciar audio')}
          >
            <SoundIcon enabled={soundEnabled} size={13} />
            <span>{soundEnabled ? tx('Audio') : tx('Mudo')}</span>
          </button>
        </div>

        <div className="scrub-wrap">
          <input
            ref={scrubRef}
            type="range"
            className="macos-range"
            min={0}
            max={0.1}
            step={0.01}
            defaultValue={0}
            disabled={isBusy || noTrack}
            aria-label={tx('Progreso de las funciones')}
            onInput={(e) => engine.seek(parseFloat((e.target as HTMLInputElement).value))}
          />
          <span ref={progressLabelRef} className="progress-mono">
            0% · 0:00.0/0:00.0
          </span>
        </div>

        <div className="transport-group">
          <button
            type="button"
            className="btn"
            disabled={isBusy || noTrack}
            title={tx('Descargar imagen PNG de este instante')}
            onClick={() => void engine.exportPng()}
          >
            PNG
          </button>
          <button
            type="button"
            className="btn"
            disabled={isBusy || noTrack}
            title={tx('Exportar animación en GIF89a')}
            onClick={() => void engine.startOrAbortGifExport()}
          >
            GIF
          </button>
          <button
            type="button"
            className="btn"
            disabled={isBusy || noTrack}
            title={tx('Descargar audio loop WAV 48 kHz sin silencio al final')}
            onClick={() => void engine.exportWav()}
          >
            WAV
          </button>
          <select
            className="select-input"
            aria-label={tx('Formato de video')}
            style={{ width: 'auto' }}
            value={videoFormat}
            disabled={isBusy || noTrack}
            onChange={(e) => onVideoFormatChange(e.target.value as VideoFormat)}
          >
            <option value="mp4">MP4</option>
            <option value="mov">MOV</option>
            <option value="webm">WebM</option>
          </select>
          <button
            type="button"
            className="btn btn-export-primary"
            disabled={isBusy || noTrack}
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
