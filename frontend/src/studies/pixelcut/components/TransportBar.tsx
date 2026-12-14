import React from 'react';
import type { PixelCutStudioEngine } from '../engine/studioEngine';
import type { StudioSnapshot, VideoFormat } from '../types/pixelcut';

interface TransportBarProps {
  engine: PixelCutStudioEngine;
  snapshot: StudioSnapshot;
  soundEnabled: boolean;
  loopPlayback: boolean;
  videoFormat: VideoFormat;
  onVideoFormatChange: (fmt: VideoFormat) => void;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = (s % 60).toFixed(1).padStart(4, '0');
  return `${m}:${r}`;
}

export const TransportBar: React.FC<TransportBarProps> = ({
  engine,
  snapshot,
  soundEnabled,
  loopPlayback,
  videoFormat,
  onVideoFormatChange,
}) => {
  const isBusy = snapshot.exporting;
  const noImage = !snapshot.hasImage;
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
            className="btn"
            disabled={isBusy || noImage}
            onClick={() => engine.togglePlay()}
          >
            {snapshot.playing ? '❚❚ Pausar' : '▶ Reproducir'}
          </button>
          <button
            type="button"
            className="btn"
            disabled={isBusy || noImage}
            title="Reiniciar desde 0 cortes"
            onClick={() => engine.restart()}
          >
            ↺
          </button>
          <button
            type="button"
            className="btn"
            disabled={isBusy || !snapshot.hasGenerated}
            title="Ir al reveal final"
            onClick={() => engine.finishRevealNow()}
          >
            ⏭
          </button>
          <button
            type="button"
            className={`btn ${loopPlayback ? 'is-on' : ''}`}
            disabled={isBusy}
            onClick={() => engine.toggleLoop()}
            title="Repetir en bucle"
          >
            ⟳ Bucle
          </button>
          <button
            type="button"
            className={`btn ${soundEnabled ? 'is-on' : ''}`}
            disabled={isBusy}
            onClick={() => engine.toggleSound()}
            title="Activar/silenciar audio ASMR"
          >
            {soundEnabled ? '🔊 Audio' : '🔇 Mudo'}
          </button>
        </div>

        <div className="scrub-wrap">
          <input
            type="range"
            className="range-input"
            min={0}
            max={Math.max(0.1, snapshot.duration)}
            step={0.02}
            disabled={isBusy || !snapshot.hasGenerated}
            value={snapshot.currentTime}
            onChange={(e) => engine.seek(parseFloat(e.target.value))}
          />
          <span className="progress-mono">
            {pct}% · {fmtTime(snapshot.currentTime)}/{fmtTime(snapshot.duration)}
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
          <select
            className="select-input"
            style={{ width: 'auto' }}
            value={videoFormat}
            disabled={isBusy || noImage}
            onChange={(e) => onVideoFormatChange(e.target.value as VideoFormat)}
          >
            <option value="mp4">MP4 1080p</option>
            <option value="mov">MOV QuickTime</option>
            <option value="webm">WebM</option>
          </select>
          <button
            type="button"
            className="btn btn-tiktok"
            disabled={isBusy || noImage}
            onClick={() => engine.exportVideo(videoFormat)}
          >
            {snapshot.exporting
              ? `${snapshot.exportProgress}%`
              : `Generar ${videoFormat.toUpperCase()}`}
          </button>
        </div>
      </footer>
    </>
  );
};
