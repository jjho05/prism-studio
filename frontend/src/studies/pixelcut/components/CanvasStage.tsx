import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  EyedropperIcon,
  FullscreenIcon,
  MoveHandIcon,
  PauseIcon,
  PlayIcon,
  RestartIcon,
} from '../../../shared/brandIcons';
import { useStageFullscreen } from '../../../shared/useStageFullscreen';
import { BUILTIN_PRESETS } from '../engine/presets';
import type { PixelCutStudioEngine } from '../engine/studioEngine';
import type { CanvasAspect, StageTab, StudioSnapshot } from '../types/pixelcut';

interface CanvasStageProps {
  engine: PixelCutStudioEngine;
  aspect: CanvasAspect;
  snapshot: StudioSnapshot;
  onStartPreset?: (id: string) => void;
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
  snapshot,
  onStartPreset,
}) => {
  const stageRootRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { isFullscreen, toggleFullscreen } = useStageFullscreen(stageRootRef);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showOriginPip, setShowOriginPip] = useState(true);
  const dragRef = useRef({
    active: false,
    capturing: false,
    mode: 'pan' as 'pan' | 'moveImage',
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    ox: 0,
    oy: 0,
    moved: false,
  });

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

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    resetView();
  }, [snapshot.sourceSeq, resetView]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.008 : 0.0018));
      setZoom((z) => Math.max(0.5, Math.min(4, Number((z * factor).toFixed(3)))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const frameAspect =
    aspect === '16:9' ? { w: 16, h: 9 } : aspect === '1:1' ? { w: 1, h: 1 } : { w: 9, h: 16 };

  const isPreview = snapshot.activeViewTab === 'preview' && !snapshot.exporting;
  const allowTouchPan = (isPreview && snapshot.previewTool === 'move') || zoom > 1.02;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement;
    if (
      t.closest('button') ||
      t.closest('.mask-tools-pill') ||
      t.closest('.workspace-zoom-hud') ||
      t.closest('.workspace-origin-pip') ||
      t.closest('.stage-fullscreen-bar')
    ) {
      return;
    }
    const moveImageMode = isPreview && snapshot.previewTool === 'move';
    const shouldCapture = e.pointerType === 'mouse' || moveImageMode || zoom > 1.02;
    dragRef.current = {
      active: true,
      capturing: shouldCapture,
      mode: moveImageMode ? 'moveImage' : 'pan',
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      ox: pan.x,
      oy: pan.y,
      moved: false,
    };
    if (shouldCapture) {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active) return;

    if (d.mode === 'moveImage' && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const dx = e.clientX - d.lastX;
      const dy = e.clientY - d.lastY;
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      if (rect.width > 0 && rect.height > 0 && (Math.abs(dx) >= 1 || Math.abs(dy) >= 1)) {
        d.moved = true;
        engine.nudgeImageOffset(dx / rect.width, dy / rect.height);
      }
      return;
    }

    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) > 6) d.moved = true;
    if (d.capturing && d.moved) setPan({ x: d.ox + dx, y: d.oy + dy });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active) return;
    const wasMoved = d.moved;
    const wasCapturing = d.capturing;
    d.active = false;
    d.capturing = false;
    if (wasCapturing) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    if (!wasMoved && (e.button === 0 || e.pointerType !== 'mouse') && isPreview && snapshot.previewTool === 'eyedropper') {
      engine.handlePreviewCanvasClick(e.clientX, e.clientY);
    }
  };

  const showMaskTools = snapshot.hasImage && isPreview;

  return (
    <div ref={stageRootRef} className={`stage-main ${isFullscreen ? 'is-stage-fullscreen' : ''}`}>
      <header className="stage-topbar macos-stage-bar">
        <div className="stage-topbar-left">
          <div className="macos-seg" role="tablist" aria-label="Vistas del flujo">
            {(
              [
                { id: 'original', label: 'Original' },
                { id: 'preview', label: 'Vista previa' },
                { id: 'simulation', label: 'Simulación 3D' },
              ] as Array<{ id: StageTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                disabled={snapshot.exporting || !snapshot.hasImage}
                className={`macos-seg-btn ${snapshot.activeViewTab === tab.id ? 'is-active' : ''}`}
                onClick={() => engine.setViewTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="macos-seg" role="group" aria-label="Formato del lienzo">
            {ASPECT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={snapshot.exporting}
                title={opt.title}
                className={`macos-seg-btn ${aspect === opt.id ? 'is-active' : ''}`}
                onClick={() => engine.updateConfig({ aspect: opt.id })}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {snapshot.hasImage && snapshot.activeViewTab === 'preview' && (
            <button
              type="button"
              className={`macos-btn macos-btn-xs ${snapshot.compareOriginal ? 'is-active' : ''}`}
              onClick={() => engine.toggleCompareOriginal()}
            >
              {snapshot.compareOriginal ? 'Comparando' : 'Comparar'}
            </button>
          )}
        </div>

        <div className="stage-stats-row">
          <span className="macos-stage-telemetry">
            {snapshot.hasImage
              ? `${snapshot.currentCols}×${snapshot.currentRows} (${snapshot.currentPixels} px) · Cortes ${snapshot.currentCuts}/${snapshot.totalCuts}`
              : 'Esperando imagen'}
          </span>
        </div>
      </header>

      <div
        ref={viewportRef}
        data-aspect={aspect}
        data-touch-pan={allowTouchPan ? 'true' : 'false'}
        className={`stage-viewport ${
          isPreview && snapshot.hasImage
            ? snapshot.previewTool === 'eyedropper'
              ? 'is-eyedropper-ready'
              : 'is-move-ready'
            : ''
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={resetView}
      >
        {showMaskTools && (
          <div className="mask-tools-pill macos-hud-pill">
            <div className="macos-seg">
              <button
                type="button"
                className={`macos-seg-btn ${snapshot.previewTool === 'eyedropper' ? 'is-active' : ''}`}
                onClick={() => engine.setPreviewTool('eyedropper')}
                title="Clic en el fondo para borrar colores"
              >
                <EyedropperIcon size={12} />
                <span>Borrar color</span>
              </button>
              <button
                type="button"
                className={`macos-seg-btn ${snapshot.previewTool === 'move' ? 'is-active' : ''}`}
                onClick={() => engine.setPreviewTool('move')}
                title="Arrastra la imagen para acomodarla dentro del bloque"
              >
                <MoveHandIcon size={12} />
                <span>Mover imagen</span>
              </button>
            </div>
            {snapshot.customBgSeedCount > 0 && (
              <>
                <button type="button" className="macos-btn macos-btn-xs" onClick={() => engine.undoBgSeed()}>
                  Deshacer ({snapshot.customBgSeedCount})
                </button>
                <button type="button" className="macos-btn macos-btn-xs" onClick={() => engine.clearBgSeeds()}>
                  Limpiar
                </button>
              </>
            )}
            <button
              type="button"
              className="macos-btn macos-btn-xs is-accent"
              onClick={() => engine.generateSimulation()}
            >
              <PlayIcon size={11} />
              <span>Generar 3D</span>
            </button>
          </div>
        )}

        <div
          className="canvas-frame"
          style={
            {
              '--frame-w': frameAspect.w,
              '--frame-h': frameAspect.h,
              transform: `translate3d(${pan.x.toFixed(1)}px, ${pan.y.toFixed(1)}px, 0) scale(${zoom.toFixed(3)})`,
            } as React.CSSProperties
          }
        >
          <canvas ref={canvasRef} width={540} height={960} />
        </div>

        {!snapshot.hasImage && (
          <div className="stage-overlay workspace-empty-state">
            <h2 className="overlay-title">Espacio de trabajo PixelCut 3D</h2>
            <p className="overlay-desc">
              Arrastra una imagen aquí, pégala con Cmd/Ctrl+V, selecciónala o prueba un ejemplo al instante.
            </p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                className="macos-btn is-accent"
                onClick={() => document.getElementById('pixelcutFileInput')?.click()}
              >
                Seleccionar imagen…
              </button>
              <button
                type="button"
                className="macos-btn"
                onClick={() => {
                  const first = BUILTIN_PRESETS[0];
                  if (!first) return;
                  if (onStartPreset) onStartPreset(first.id);
                  else engine.loadPreset(first.id);
                }}
              >
                Probar ejemplo
              </button>
            </div>
          </div>
        )}

        {snapshot.activeViewTab === 'simulation' && snapshot.hasImage && snapshot.sourceThumbUrl && (
          <div className={`workspace-origin-pip ${showOriginPip ? '' : 'is-collapsed'}`}>
            <div className="origin-pip-head">
              <span className="origin-pip-label">Original</span>
              <button
                type="button"
                className="origin-pip-toggle"
                title={showOriginPip ? 'Minimizar miniatura' : 'Mostrar imagen original'}
                aria-label={showOriginPip ? 'Minimizar miniatura' : 'Mostrar imagen original'}
                onClick={() => setShowOriginPip((v) => !v)}
              >
                {showOriginPip ? '−' : '+'}
              </button>
            </div>
            {showOriginPip && (
              <div
                className="origin-pip-frame"
                title="Clic para editar encuadre o fondo en Vista previa"
                onClick={() => engine.setViewTab('preview')}
              >
                <img src={snapshot.sourceThumbUrl} alt="Imagen adaptada" draggable={false} />
              </div>
            )}
          </div>
        )}

        <div className="workspace-zoom-hud" aria-label="Controles de zoom del área de trabajo">
          <button
            type="button"
            className="zoom-hud-btn"
            onClick={() => setZoom((z) => Math.max(0.5, z / 1.15))}
            title="Alejar"
            aria-label="Alejar"
          >
            −
          </button>
          <button
            type="button"
            className="zoom-hud-readout"
            onClick={resetView}
            title="Restablecer vista (100%)"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            className="zoom-hud-btn"
            onClick={() => setZoom((z) => Math.min(4, z * 1.15))}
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
              onClick={resetView}
            >
              Centrar
            </button>
          )}
          <button
            type="button"
            className={`zoom-hud-btn zoom-fs-btn ${isFullscreen ? 'is-active' : ''}`}
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Salir de pantalla completa (Esc)' : 'Pantalla completa'}
            aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
          >
            <FullscreenIcon active={isFullscreen} size={13} />
          </button>
        </div>

        {isFullscreen && (
          <div className="stage-fullscreen-bar" role="toolbar" aria-label="Controles en pantalla completa">
            {snapshot.hasImage && (
              <>
                <button type="button" className="stage-fullscreen-btn" onClick={() => engine.togglePlay()}>
                  {snapshot.playing ? <PauseIcon size={12} /> : <PlayIcon size={12} />}
                  <span>{snapshot.playing ? 'Pausar' : 'Reproducir'}</span>
                </button>
                <button type="button" className="stage-fullscreen-btn" onClick={() => engine.restart()}>
                  <RestartIcon size={12} />
                  <span>Reiniciar</span>
                </button>
              </>
            )}
            <button type="button" className="stage-fullscreen-btn" onClick={toggleFullscreen}>
              <FullscreenIcon active size={12} />
              <span>Salir</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
