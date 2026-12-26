import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { useI18n } from '../../../shared/i18nContext';
import type { ResolvedTheme } from '../../../shared/theme';
import { useStageViewportGestures } from '../../../shared/useStageViewportGestures';
import { FORMULA_PRESETS, SOUNDFUNC_PRESETS } from '../engine/presets';
import type { SoundFuncStudioEngine } from '../engine/studioEngine';
import { trSoundFunc, trSoundFuncDyn } from '../i18n';
import type { CanvasAspect, SoundFuncSnapshot, StageTab } from '../types/soundfunc';
import { formatMidiNoteName, PianoRollEditor } from './PianoRollEditor';

interface CanvasStageProps {
  engine: SoundFuncStudioEngine;
  aspect: CanvasAspect;
  playbackSpeed: number;
  snapshot: SoundFuncSnapshot;
  resolvedTheme?: ResolvedTheme;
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
  onStartPreset,
  onStartFormulaPreset,
}) => {
  const { locale } = useI18n();
  const tx = useCallback((s: string) => trSoundFunc(s, locale), [locale]);
  const td = useCallback((s: string) => trSoundFuncDyn(s, locale), [locale]);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const telemetryRef = useRef<HTMLSpanElement | null>(null);

  useLayoutEffect(() => {
    return engine.subscribeProgress((p) => {
      if (!telemetryRef.current) return;
      const effBpm = (p.bpm * Math.max(0.25, playbackSpeed)).toFixed(1).replace(/\.0$/, '');
      telemetryRef.current.textContent = snapshot.hasTrack
        ? snapshot.mode === 'formula'
          ? `${td(snapshot.trackName)} · ${p.duration.toFixed(1)}s · ${effBpm} BPM`
          : `${effBpm} BPM · ${tx('Paso')} ${p.currentStep + 1}/${p.totalSteps} · ${formatMidiNoteName(p.activeMelodyMidi)}`
        : tx('Esperando audio, fórmula o preset');
    });
  }, [engine, snapshot.hasTrack, snapshot.mode, snapshot.trackName, playbackSpeed, tx, td]);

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
    '--ws-dot': isLightWorkspace ? 'rgba(10, 10, 14, 0.055)' : 'rgba(255, 255, 255, 0.04)',
    backgroundSize: `${gridSize}px ${gridSize}px`,
    backgroundPosition: `calc(50% + ${pan.x.toFixed(1)}px) calc(50% + ${pan.y.toFixed(1)}px)`,
  } as React.CSSProperties;

  return (
    <div className="stage-main">
      <header className="stage-topbar macos-stage-bar">
        <div className="stage-topbar-left">
          <div className="macos-seg" role="tablist" aria-label={tx('Vistas de SoundFunc')}>
            {(
              [
                { id: 'simulation', label: tx('Gráfica y Fórmulas') },
                { id: 'editor', label: tx('Piano Roll') },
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
                  title={editorLocked ? tx('Modo Fórmula Libre usa ecuaciones matemáticas directas') : undefined}
                  className={`macos-seg-btn ${snapshot.activeViewTab === tab.id ? 'is-active' : ''}`}
                  onClick={() => engine.setViewTab(tab.id)}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="macos-seg" role="group" aria-label={tx('Formato del lienzo')}>
            {ASPECT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={snapshot.exporting}
                aria-pressed={aspect === opt.id}
                title={tx(opt.title)}
                className={`macos-seg-btn ${aspect === opt.id ? 'is-active' : ''}`}
                onClick={() => engine.updateConfig({ aspect: opt.id })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="stage-stats-row">
          <span ref={telemetryRef} className="macos-stage-telemetry" />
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
            playing={snapshot.playing}
          />
        )}

        {!snapshot.hasTrack && (
          <div className="stage-overlay workspace-empty-state">
            <h2 className="overlay-title">{tx('Espacio de trabajo SoundFunc')}</h2>
            <p className="overlay-desc">
              {tx(
                'Convierte canciones de YouTube, audios MP3/WAV, archivos MIDI o presets en funciones matemáticas que suenan y se iluminan en tiempo real.',
              )}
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
                {tx('Probar Dreamy Synth')}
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
                {tx('Probar Drop (Fórmula)')}
              </button>
              <button
                type="button"
                className="macos-btn"
                onClick={() => document.getElementById('soundfuncFileInput')?.click()}
              >
                {tx('Subir Audio / MIDI…')}
              </button>
              <button
                type="button"
                className="macos-btn"
                onClick={() => void engine.startTabCapture()}
              >
                {tx('Capturar pestaña')}
              </button>
            </div>
          </div>
        )}

        {!showEditor && (
          <div className="workspace-zoom-hud" aria-label={tx('Controles de zoom del área de trabajo')}>
            {(Math.abs(zoom - 1) > 0.01 || Math.hypot(pan.x, pan.y) > 2) && (
              <button
                type="button"
                className="zoom-hud-reset"
                title={tx('Centrar en pantalla')}
                onClick={resetViewport}
              >
                {tx('Centrar')}
              </button>
            )}
            <button
              type="button"
              className="zoom-hud-btn"
              onClick={() => stepZoom(1 / 1.15)}
              title={tx('Alejar')}
              aria-label={tx('Alejar')}
            >
              −
            </button>
            <button
              type="button"
              className="zoom-hud-readout"
              onClick={resetViewport}
              title={tx('Restablecer vista (100%)')}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              className="zoom-hud-btn"
              onClick={() => stepZoom(1.15)}
              title={tx('Acercar')}
              aria-label={tx('Acercar')}
            >
              +
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
