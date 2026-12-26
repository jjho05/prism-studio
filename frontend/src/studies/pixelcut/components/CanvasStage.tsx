import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  EyedropperIcon,
  MoveHandIcon,
  PlayIcon,
} from '../../../shared/brandIcons';
import { useI18n } from '../../../shared/i18nContext';
import type { ResolvedTheme } from '../../../shared/theme';
import { useStageViewportGestures } from '../../../shared/useStageViewportGestures';
import { BUILTIN_PRESETS } from '../engine/presets';
import type { PixelCutStudioEngine } from '../engine/studioEngine';
import { trPixelCut, trPixelCutDyn } from '../i18n';
import type { CanvasAspect, StageTab, StudioSnapshot } from '../types/pixelcut';

interface CanvasStageProps {
  engine: PixelCutStudioEngine;
  aspect: CanvasAspect;
  snapshot: StudioSnapshot;
  resolvedTheme?: ResolvedTheme;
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
  resolvedTheme = 'dark',
  onStartPreset,
}) => {
  const { locale } = useI18n();
  const tx = useCallback((s: string) => trPixelCut(s, locale), [locale]);
  const td = useCallback((s: string) => trPixelCutDyn(s, locale), [locale]);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const telemetryRef = useRef<HTMLSpanElement | null>(null);
  const [showOriginPip, setShowOriginPip] = useState(true);

  useLayoutEffect(() => {
    return engine.subscribeProgress((p) => {
      if (!telemetryRef.current) return;
      telemetryRef.current.textContent = !snapshot.hasImage
        ? tx('Esperando imagen')
        : snapshot.activeViewTab === 'original'
          ? tx('Imagen original')
          : snapshot.activeViewTab === 'preview' && !snapshot.hasGenerated
            ? td(`${snapshot.sourceAspectLabel} · Vista previa 100%`)
            : td(`${p.currentCols}×${p.currentRows} (${p.currentPixels} px) · Cortes ${p.currentCuts}/${p.totalCuts}`);
    });
  }, [engine, snapshot.hasImage, snapshot.activeViewTab, snapshot.hasGenerated, snapshot.sourceAspectLabel, tx, td]);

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

  const isPreview = snapshot.activeViewTab === 'preview' && !snapshot.exporting;
  const showMaskTools = snapshot.hasImage && isPreview;
  const moveImageMode = isPreview && snapshot.previewTool === 'move';
  const isLightWorkspace = resolvedTheme === 'light';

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
    maxZoom: 4,
    resetKey: snapshot.sourceSeq,
    clickEnabled: isPreview && snapshot.previewTool === 'eyedropper',
    customDragEnabled: moveImageMode,
    onClickCanvas: (clientX, clientY) => engine.handlePreviewCanvasClick(clientX, clientY),
    onCustomDragMove: ({ dx, dy }) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        engine.nudgeImageOffsetFromDrag(dx, dy, rect.width, rect.height);
      }
    },
    onCustomDragEnd: () => engine.endImageOffsetDrag(),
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
          <div className="macos-seg" role="tablist" aria-label={tx('Vistas del flujo')}>
            {(
              [
                { id: 'original', label: 'Original' },
                { id: 'preview', label: 'Vista previa' },
                { id: 'simulation', label: 'Simulación 3D' },
              ] as Array<{ id: StageTab; label: string }>
            ).map((tab) => {
              const tabDisabled =
                snapshot.exporting ||
                !snapshot.hasImage ||
                (tab.id === 'simulation' && !snapshot.hasGenerated);
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={snapshot.activeViewTab === tab.id}
                  disabled={tabDisabled}
                  title={
                    tab.id === 'simulation' && !snapshot.hasGenerated
                      ? tx('Primero pulsa Generar simulación 3D')
                      : undefined
                  }
                  className={`macos-seg-btn ${snapshot.activeViewTab === tab.id ? 'is-active' : ''}`}
                  onClick={() => engine.setViewTab(tab.id)}
                >
                  {tx(tab.label)}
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

          {snapshot.hasImage && snapshot.activeViewTab === 'preview' && (
            <button
              type="button"
              disabled={snapshot.exporting}
              aria-pressed={snapshot.compareOriginal}
              title={tx('Alternar comparativa lado a lado con la imagen original')}
              className={`macos-btn macos-btn-xs ${snapshot.compareOriginal ? 'is-active' : ''}`}
              onClick={() => engine.toggleCompareOriginal()}
            >
              {tx(snapshot.compareOriginal ? 'Comparando' : 'Comparar')}
            </button>
          )}
        </div>

        <div className="stage-stats-row">
          <span ref={telemetryRef} className="macos-stage-telemetry" />
        </div>
      </header>

      <div
        ref={viewportRef}
        data-aspect={aspect}
        data-touch-pan={allowTouchPan ? 'true' : 'false'}
        style={workspaceStyle}
        className={`stage-viewport workspace-canvas-area ${isLightWorkspace ? 'is-light-ws' : 'is-dark-ws'} ${
          isPanning ? 'is-panning' : ''
        } ${
          isPreview && snapshot.hasImage
            ? snapshot.previewTool === 'eyedropper'
              ? 'is-eyedropper-ready'
              : 'is-move-ready'
            : ''
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onDoubleClick={handleDoubleClick}
      >
        {showMaskTools && (
          <div className="mask-tools-pill macos-hud-pill">
            <div className="macos-seg">
              <button
                type="button"
                className={`macos-seg-btn ${snapshot.previewTool === 'eyedropper' ? 'is-active' : ''}`}
                onClick={() => engine.setPreviewTool('eyedropper')}
                title={tx('Clic en el fondo para borrar colores')}
              >
                <EyedropperIcon size={12} />
                <span>{tx('Borrar color')}</span>
              </button>
              <button
                type="button"
                className={`macos-seg-btn ${snapshot.previewTool === 'move' ? 'is-active' : ''}`}
                onClick={() => engine.setPreviewTool('move')}
                title={tx('Arrastra la imagen para acomodarla dentro del bloque')}
              >
                <MoveHandIcon size={12} />
                <span>{tx('Mover imagen')}</span>
              </button>
            </div>
            {snapshot.customBgSeedCount > 0 && (
              <>
                <button type="button" className="macos-btn macos-btn-xs" onClick={() => engine.undoBgSeed()}>
                  {td(`Deshacer (${snapshot.customBgSeedCount})`)}
                </button>
                <button type="button" className="macos-btn macos-btn-xs" onClick={() => engine.clearBgSeeds()}>
                  {tx('Limpiar')}
                </button>
              </>
            )}
            <button
              type="button"
              className={`macos-btn macos-btn-xs ${snapshot.hasGenerated && snapshot.needsRegenerate ? 'is-warning' : 'is-accent'}`}
              onClick={() => engine.generateSimulation()}
            >
              <PlayIcon size={11} />
              <span>{tx(snapshot.hasGenerated && snapshot.needsRegenerate ? 'Actualizar 3D' : 'Generar 3D')}</span>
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
          <canvas ref={canvasRef} width={1080} height={1920} />
        </div>

        {!snapshot.hasImage && (
          <div className="stage-overlay workspace-empty-state">
            <h2 className="overlay-title">{tx('Espacio de trabajo PixelCut 3D')}</h2>
            <p className="overlay-desc">
              {tx('Arrastra una imagen aquí, pégala con Cmd/Ctrl+V, selecciónala o prueba un ejemplo al instante.')}
            </p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                className="macos-btn is-accent"
                onClick={() => document.getElementById('pixelcutFileInput')?.click()}
              >
                {tx('Seleccionar imagen…')}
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
                {tx('Probar ejemplo')}
              </button>
            </div>
          </div>
        )}

        {snapshot.activeViewTab === 'simulation' && snapshot.hasImage && snapshot.sourceThumbUrl && (
          <div className={`workspace-origin-pip ${showOriginPip ? '' : 'is-collapsed'}`}>
            <div className="origin-pip-head">
              <span className="origin-pip-label">{tx('Original')}</span>
              <button
                type="button"
                className="origin-pip-toggle"
                title={tx(showOriginPip ? 'Minimizar miniatura' : 'Mostrar imagen original')}
                aria-label={tx(showOriginPip ? 'Minimizar miniatura' : 'Mostrar imagen original')}
                onClick={() => setShowOriginPip((v) => !v)}
              >
                {showOriginPip ? '−' : '+'}
              </button>
            </div>
            {showOriginPip && (
              <button
                type="button"
                className="origin-pip-frame"
                title={tx('Clic para editar encuadre o fondo en Vista previa')}
                aria-label={tx('Editar encuadre o fondo en Vista previa')}
                onClick={() => engine.setViewTab('preview')}
              >
                <img src={snapshot.sourceThumbUrl} alt={tx('Imagen adaptada')} draggable={false} />
              </button>
            )}
          </div>
        )}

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
      </div>
    </div>
  );
};
