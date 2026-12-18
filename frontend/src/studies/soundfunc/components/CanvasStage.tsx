import React, { useEffect, useRef } from 'react';
import { FullscreenIcon } from '../../../shared/brandIcons';
import type { ResolvedTheme } from '../../../shared/theme';
import { useStageViewportGestures } from '../../../shared/useStageViewportGestures';
import { FORMULA_PRESETS, SOUNDFUNC_PRESETS } from '../engine/presets';
import type { SoundFuncStudioEngine } from '../engine/studioEngine';
import type { CanvasAspect, SoundFuncSnapshot, StageTab } from '../types/soundfunc';
import { formatMidiNoteName, PianoRollEditor } from './PianoRollEditor';

interface CanvasStageProps {
  engine: SoundFuncStudioEngine;
  aspect: CanvasAspect;
  playbackSpeed: number;
  snapshot: SoundFuncSnapshot;
  resolvedTheme?: ResolvedTheme;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onStartPreset?: (id: string) => void;
  onStartFormulaPreset?: (id: string) => void;
}

const ASPECT_OPTIONS: ReadonlyArray<{ id: CanvasAspect; label: string; title: string }> = [
  { id: '9:16', label: '9:16', title: 'Vertical (1080×1920)' },
  { id: '1:1', label: '1:1', title: 'Cuadrado (1080×1080)' },
  { id: '16:9', label: '16:9', title: 'Horizontal (1920×1080)' },
];

function getInternalResolution(aspect: CanvasAspect): { w: number; h: number } {
  if (aspect === '9:16') return { w: 1080, h: 1920 };
  if (aspect === '1:1') return { w: 1080, h: 1080 };
  return { w: 1920, h: 1080 };
}

export const CanvasStage: React.FC<CanvasStageProps> = ({
  engine,
  aspect,
  playbackSpeed,
  snapshot,
  resolvedTheme = 'dark',
  isFullscreen,
  onToggleFullscreen,
  onStartPreset,
  onStartFormulaPreset,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    engine.attachDisplayCanvas(canvas);
    return () => {
      engine.detachDisplayCanvas();
    };
  }, [engine]);

  useEffect(() => {
    const { w, h } = getInternalResolution(aspect);
    engine.resizeDisplayCanvas(w, h);
  }, [aspect, engine]);

  const frameAspect =
    aspect === '16:9' ? { w: 16, h: 9 } : aspect === '1:1' ? { w: 1, h: 1 } : { w: 9, h: 16 };
  const isLightWorkspace = resolvedTheme === 'light';
  const showEditor = snapshot.activeViewTab === 'editor' && snapshot.hasTrack && snapshot.score !== null;

  const {
    zoom,
    pan,
    isPanning,
    allowTouchPan,
    resetViewport,
    stepZoom,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    handleDoubleClick,
  } = useStageViewportGestures({
    hostRef: viewportRef,
    minZoom: 0.5,
    maxZoom: 3.5,
    resetKey: snapshot.score?.id || 'empty',
    clickEnabled: false,
    onClickCanvas: () => {},
  });

  const gridSize = Math.max(14, Math.min(64, Math.round(26 * zoom)));
  const workspaceStyle: React.CSSProperties = {
    '--ws-dot': isLightWorkspace ? 'rgba(15, 23, 42, 0.11)' : 'rgba(255, 255, 255, 0.075)',
    backgroundSize: `${gridSize}px ${gridSize}px`,
    backgroundPosition: `calc(50% + ${pan.x.toFixed(1)}px) calc(50% + ${pan.y.toFixed(1)}px)`,
  } as React.CSSProperties;

  return (
    <div className="stage-main">
      <header className="stage-topbar macos-stage-bar">
        <div className="stage-topbar-left">
          <div className="macos-seg" role="tablist" aria-label="Vistas de SoundFunc">
            {(
              [
                { id: 'simulation', label: 'Gráfica y Fórmulas' },
                { id: 'editor', label: 'Piano Roll' },
              ] as Array<{ id: StageTab; label: string }>
            ).map((tab) => {
              const editorLocked = tab.id === 'editor' && snapshot.mode === 'formula';
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={snapshot.activeViewTab === tab.id}
                  disabled={snapshot.exporting || !snapshot.hasTrack || editorLocked}
                  title={editorLocked ? 'Modo Fórmula Libre usa ecuaciones matemáticas directas' : undefined}
                  className={`macos-seg-btn ${snapshot.activeViewTab === tab.id ? 'is-active' : ''}`}
                  onClick={() => engine.setViewTab(tab.id)}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="macos-seg" role="group" aria-label="Formato del lienzo">
            {ASPECT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={snapshot.exporting}
                aria-pressed={aspect === opt.id}
                title={opt.title}
                className={`macos-seg-btn ${aspect === opt.id ? 'is-active' : ''}`}
                onClick={() => engine.updateConfig({ aspect: opt.id })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="stage-stats-row">
          <span className="macos-stage-telemetry">
            {snapshot.hasTrack
              ? snapshot.mode === 'formula'
                ? `${snapshot.trackName} · ${snapshot.duration.toFixed(1)}s · ${(snapshot.bpm * Math.max(0.25, playbackSpeed)).toFixed(1).replace(/\.0$/, '')} BPM`
                : `${(snapshot.bpm * Math.max(0.25, playbackSpeed)).toFixed(1).replace(/\.0$/, '')} BPM · Paso ${snapshot.currentStep + 1}/${snapshot.totalSteps} · ${formatMidiNoteName(snapshot.activeMelodyMidi)}`
              : 'Esperando audio, fórmula o preset'}
          </span>
        </div>
      </header>

      <div
        ref={viewportRef}
        data-aspect={aspect}
        data-touch-pan={allowTouchPan && !showEditor ? 'true' : 'false'}
        style={workspaceStyle}
        className={`stage-viewport workspace-canvas-area ${isLightWorkspace ? 'is-light-ws' : 'is-dark-ws'} ${
          showEditor ? 'is-editor-mode' : ''
        } ${isPanning && !showEditor ? 'is-panning' : ''}`}
        onPointerDown={showEditor ? undefined : handlePointerDown}
        onPointerMove={showEditor ? undefined : handlePointerMove}
        onPointerUp={showEditor ? undefined : handlePointerUp}
        onPointerCancel={showEditor ? undefined : handlePointerCancel}
        onDoubleClick={showEditor ? undefined : handleDoubleClick}
      >
        <div
          className="canvas-frame"
          style={
            {
              '--frame-w': frameAspect.w,
              '--frame-h': frameAspect.h,
              display: showEditor ? 'none' : undefined,
              transform: `translate3d(${pan.x.toFixed(1)}px, ${pan.y.toFixed(1)}px, 0) scale(${zoom.toFixed(3)})`,
            } as React.CSSProperties
          }
        >
          <canvas ref={canvasRef} width={540} height={960} />
        </div>

        {showEditor && snapshot.score && (
          <PianoRollEditor
            engine={engine}
            score={snapshot.score}
            currentStep={snapshot.currentStep}
            playing={snapshot.playing}
          />
        )}

        {!snapshot.hasTrack && (
          <div className="stage-overlay workspace-empty-state">
            <h2 className="overlay-title">Espacio de trabajo SoundFunc</h2>
            <p className="overlay-desc">
              Convierte canciones de YouTube, audios MP3/WAV, archivos MIDI o presets en funciones matemáticas que suenan y se iluminan en tiempo real.
            </p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                className="macos-btn is-accent"
                onClick={() => {
                  const first = SOUNDFUNC_PRESETS[0];
                  if (!first) return;
                  if (onStartPreset) onStartPreset(first.id);
                  else engine.loadPreset(first.id);
                }}
              >
                Probar Dreamy Synth
              </button>
              <button
                type="button"
                className="macos-btn"
                onClick={() => {
                  const fp = FORMULA_PRESETS[0];
                  if (!fp) return;
                  if (onStartFormulaPreset) onStartFormulaPreset(fp.id);
                  else engine.loadFormulaPreset(fp.id);
                }}
              >
                Probar Drop (Fórmula)
              </button>
              <button
                type="button"
                className="macos-btn"
                onClick={() => document.getElementById('soundfuncFileInput')?.click()}
              >
                Subir Audio / MIDI…
              </button>
              <button
                type="button"
                className="macos-btn"
                onClick={() => void engine.startTabCapture()}
              >
                Capturar pestaña
              </button>
            </div>
          </div>
        )}

        {!showEditor && (
          <div className="workspace-zoom-hud" aria-label="Controles de zoom del área de trabajo">
            <button
              type="button"
              className="zoom-hud-btn"
              onClick={() => stepZoom(1 / 1.15)}
              title="Alejar"
              aria-label="Alejar"
            >
              −
            </button>
            <button
              type="button"
              className="zoom-hud-readout"
              onClick={resetViewport}
              title="Restablecer vista (100%)"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              className="zoom-hud-btn"
              onClick={() => stepZoom(1.15)}
              title="Acercar"
              aria-label="Acercar"
            >
              +
            </button>
            {(Math.abs(zoom - 1) > 0.01 || Math.hypot(pan.x, pan.y) > 2) && (
              <button
                type="button"
                className="zoom-hud-reset"
                title="Centrar en pantalla"
                onClick={resetViewport}
              >
                Centrar
              </button>
            )}
            <button
              type="button"
              className={`zoom-hud-btn zoom-fs-btn ${isFullscreen ? 'is-active' : ''}`}
              onClick={onToggleFullscreen}
              title={isFullscreen ? 'Salir de pantalla completa (Esc)' : 'Pantalla completa'}
              aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            >
              <FullscreenIcon active={isFullscreen} size={13} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
