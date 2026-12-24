import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CloseIcon,
  EyedropperIcon,
  formatTimeSec,
  FullscreenIcon,
  LoopIcon,
  MoveHandIcon,
  PauseIcon,
  PlayIcon,
  rangeFillStyle,
  RestartIcon,
  SkipEndIcon,
  SoundIcon,
  STUDY_ACCENT_GRADIENT,
  StudyLogoIcon,
} from '../brandIcons';
import { ConfirmReplaceModal } from '../ConfirmReplaceModal';
import { readClipboardImageOrUrl } from '../dropHelper';
import type { SharedImageFitMode, SharedSlabAspectMode } from '../imageFraming';
import { StudioSourceSection } from '../StudioSourceSection';
import type { ResolvedTheme } from '../theme';
import { useGlobalImageDrop } from '../useGlobalImageDrop';
import { useGuardedSourceAction } from '../useGuardedSourceAction';
import { useStageFullscreen } from '../useStageFullscreen';
import { useStageViewportGestures } from '../useStageViewportGestures';
import type { SharedCanvasAspect, SharedVideoFormat } from '../videoExportCore';
import type { GenerativeLabEngine } from './labEngine';
import type { LabBaseConfig, LabControlDef, LabSnapshot, LabStageTab } from './types';

interface LabWorkspaceProps {
  engine: GenerativeLabEngine;
  resolvedTheme?: ResolvedTheme;
}

const ASPECT_OPTIONS: ReadonlyArray<{ id: SharedCanvasAspect; label: string; title: string }> = [
  { id: '9:16', label: '9:16', title: 'Vertical (1080×1920)' },
  { id: '1:1', label: '1:1', title: 'Cuadrado (1080×1080)' },
  { id: '16:9', label: '16:9', title: 'Horizontal (1920×1080)' },
];

function getInternalResolution(aspect: SharedCanvasAspect): { w: number; h: number } {
  if (aspect === '9:16') return { w: 1080, h: 1920 };
  if (aspect === '1:1') return { w: 1080, h: 1080 };
  return { w: 1920, h: 1080 };
}

export const LabWorkspace: React.FC<LabWorkspaceProps> = ({
  engine,
  resolvedTheme = 'dark',
}) => {
  const def = engine.def;
  const [config, setConfig] = useState<LabBaseConfig>(() => engine.getConfig());
  const [params, setParams] = useState<Record<string, unknown>>(() => engine.getParams());
  const [snapshot, setSnapshot] = useState<LabSnapshot>(() => engine.getSnapshot());
  const [videoFormat, setVideoFormat] = useState<SharedVideoFormat>('mp4');
  const [showOriginPip, setShowOriginPip] = useState(true);

  const stageColumnRef = useRef<HTMLElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const { isFullscreen, toggleFullscreen } = useStageFullscreen(stageColumnRef);

  useEffect(() => {
    engine.setResolvedTheme(resolvedTheme);
  }, [engine, resolvedTheme]);

  useEffect(() => {
    const unsub = engine.subscribe((snap) => {
      setSnapshot(snap);
      setConfig(engine.getConfig());
      setParams(engine.getParams());
    });
    return () => {
      unsub();
      engine.suspend();
    };
  }, [engine]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    engine.attachDisplayCanvas(canvas);
    return () => {
      engine.detachDisplayCanvas();
    };
  }, [engine]);

  useEffect(() => {
    const { w, h } = getInternalResolution(config.aspect);
    engine.resizeDisplayCanvas(w, h);
  }, [config.aspect, engine]);

  const {
    pendingAction,
    confirmBusy,
    requestAction,
    handleCancel,
    handleDiscardAndContinue,
    handleSavePngAndContinue,
    handleExportVideoInstead,
  } = useGuardedSourceAction({
    hasGenerated: snapshot.hasGenerated,
    hasExportedCurrent: snapshot.hasExportedCurrent,
    isBusy: snapshot.exporting,
    onBusyNotice: (msg) => engine.reportNotice(msg, true),
    onExportPng: () => engine.exportPng(),
    onExportVideo: () => engine.exportVideo(videoFormat),
  });

  const fileInputId = `${def.id}FileInput`;
  const urlInputId = `${def.id}UrlInput`;

  const onDropFile = useCallback(
    (f: File) =>
      requestAction({
        kind: 'replace',
        label: f.name || 'la nueva imagen',
        execute: () => engine.loadImageFile(f),
      }),
    [engine, requestAction],
  );

  const onDropUrl = useCallback(
    (u: string) =>
      requestAction({
        kind: 'replace',
        label: 'el enlace nuevo',
        execute: () => engine.loadImageUrl(u),
      }),
    [engine, requestAction],
  );

  const { isDraggingOver, dropError, clearDropError } = useGlobalImageDrop({
    enabled: true,
    onFile: onDropFile,
    onUrl: onDropUrl,
    ignoreUrlInputId: urlInputId,
  });

  const handlePaste = useCallback(async () => {
    if (snapshot.exporting) {
      engine.reportNotice('Espera a que termine la exportación actual.', true);
      return;
    }
    await readClipboardImageOrUrl({
      onBlob: (blob, mimeType) => {
        const file = new File([blob], 'pegado_portapapeles.png', { type: mimeType || 'image/png' });
        requestAction({
          kind: 'replace',
          label: 'imagen del portapapeles',
          execute: () => engine.loadImageFile(file),
        });
      },
      onUrl: (clipUrl) =>
        requestAction({
          kind: 'replace',
          label: 'enlace del portapapeles',
          execute: () => engine.loadImageUrl(clipUrl),
        }),
      onError: (msg) => engine.reportNotice(msg, true),
    });
  }, [engine, requestAction, snapshot.exporting]);

  const isPreview = snapshot.activeViewTab === 'preview' && !snapshot.exporting;
  const moveImageMode = isPreview && snapshot.previewTool === 'move';
  const isLightWs = resolvedTheme === 'light';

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
    onClickCanvas: (cx, cy) => engine.handlePreviewCanvasClick(cx, cy),
    onCustomDragMove: ({ dx, dy }) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        engine.nudgeImageOffsetFromDrag(dx, dy, rect.width, rect.height);
      }
    },
    onCustomDragEnd: () => engine.endImageOffsetDrag(),
  });

  const frameAspect =
    config.aspect === '16:9'
      ? { w: 16, h: 9 }
      : config.aspect === '1:1'
        ? { w: 1, h: 1 }
        : { w: 9, h: 16 };

  const gridSize = Math.max(14, Math.min(64, Math.round(26 * zoom)));
  const workspaceStyle: React.CSSProperties = {
    '--ws-dot': isLightWs ? 'rgba(15, 23, 42, 0.11)' : 'rgba(255, 255, 255, 0.075)',
    backgroundSize: `${gridSize}px ${gridSize}px`,
    backgroundPosition: `calc(50% + ${pan.x.toFixed(1)}px) calc(50% + ${pan.y.toFixed(1)}px)`,
  } as React.CSSProperties;

  const isBusy = snapshot.exporting || snapshot.isPreparing;
  const maxDur = Math.max(0.1, snapshot.duration);
  const pct = snapshot.duration > 0 ? Math.round((snapshot.currentTime / snapshot.duration) * 100) : 0;

  const showEngineFeedback =
    Boolean(snapshot.urlFeedback) && !snapshot.urlFeedback.startsWith('Cargando');
  const toastMessage = dropError || (showEngineFeedback ? snapshot.urlFeedback : '');
  const toastIsError = Boolean(dropError) || (showEngineFeedback && snapshot.urlFeedbackError);

  const renderSelectOptions = (options: ReadonlyArray<{ value: string; label: string; group?: string }>) => {
    const hasGroups = options.some((o) => Boolean(o.group));
    if (!hasGroups) {
      return options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ));
    }
    const groups: Array<{ name: string; items: typeof options }> = [];
    const map = new Map<string, Array<{ value: string; label: string; group?: string }>>();
    for (const o of options) {
      const gName = o.group || 'Otros';
      let bucket = map.get(gName);
      if (!bucket) {
        bucket = [];
        map.set(gName, bucket);
        groups.push({ name: gName, items: bucket });
      }
      bucket.push(o);
    }
    return groups.map((g) => (
      <optgroup key={g.name} label={g.name}>
        {g.items.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </optgroup>
    ));
  };

  const renderControl = (ctrl: LabControlDef) => {
    if (ctrl.visibleWhen && !ctrl.visibleWhen(params)) return null;
    const val = params[ctrl.key];
    if (ctrl.kind === 'select') {
      return (
        <div className="macos-prop-row" key={ctrl.key}>
          <label className="macos-prop-label" htmlFor={`${def.id}_${ctrl.key}`}>
            {ctrl.label}
          </label>
          <div className="macos-select-wrap">
            <select
              id={`${def.id}_${ctrl.key}`}
              className="macos-select"
              disabled={isBusy}
              value={String(val ?? '')}
              onChange={(e) => engine.updateParam(ctrl.key, e.target.value)}
            >
              {renderSelectOptions(ctrl.options)}
            </select>
          </div>
        </div>
      );
    }
    if (ctrl.kind === 'slider') {
      const numVal = typeof val === 'number' ? val : ctrl.min;
      const readout = ctrl.format
        ? ctrl.format(numVal)
        : `${numVal}${ctrl.unit || ''}`;
      return (
        <div className="macos-slider-group" key={ctrl.key}>
          <div className="macos-slider-head">
            <label htmlFor={`${def.id}_${ctrl.key}`}>{ctrl.label}</label>
            <span className="macos-val-text">{readout}</span>
          </div>
          <input
            id={`${def.id}_${ctrl.key}`}
            type="range"
            className="macos-range"
            style={rangeFillStyle(numVal, ctrl.min, ctrl.max)}
            min={ctrl.min}
            max={ctrl.max}
            step={ctrl.step}
            disabled={isBusy}
            value={numVal}
            onChange={(e) => engine.updateParam(ctrl.key, parseFloat(e.target.value))}
          />
        </div>
      );
    }
    if (ctrl.kind === 'toggle') {
      const checked = Boolean(val);
      return (
        <label className="macos-toggle-row" key={ctrl.key}>
          <span>{ctrl.label}</span>
          <span className="macos-switch">
            <input
              type="checkbox"
              disabled={isBusy}
              checked={checked}
              onChange={(e) => engine.updateParam(ctrl.key, e.target.checked)}
            />
            <span className="macos-switch-track" />
          </span>
        </label>
      );
    }
    return (
      <div className="macos-prop-row" key={ctrl.key}>
        <label className="macos-prop-label" htmlFor={`${def.id}_${ctrl.key}`}>
          {ctrl.label}
        </label>
        <input
          id={`${def.id}_${ctrl.key}`}
          type="color"
          className="macos-swatch"
          style={{ width: 42, height: 24, padding: 0, cursor: 'pointer' }}
          disabled={isBusy}
          value={String(val ?? '#ffffff')}
          onChange={(e) => engine.updateParam(ctrl.key, e.target.value)}
        />
      </div>
    );
  };

  return (
    <div
      className={`study-workspace study-3d study-${def.id}`}
      style={{ '--study-accent': def.accent } as React.CSSProperties}
    >
      <div className="studio-shell">
        {isDraggingOver && (
          <div className="global-drop-overlay" aria-hidden="true">
            <div className="global-drop-box">
              <strong>Suelta tu imagen en {def.displayName}</strong>
              <span>PNG, JPG, WebP, SVG o imagen arrastrada del navegador</span>
            </div>
          </div>
        )}
        {toastMessage && (
          <div
            className={`drop-error-toast ${toastIsError ? '' : 'is-success'}`}
            role="status"
            aria-live="polite"
            onClick={() => {
              clearDropError();
              if (showEngineFeedback) engine.reportNotice('', false);
            }}
          >
            <span>{toastMessage}</span>
            <button
              type="button"
              className="drop-error-toast-close"
              aria-label="Cerrar notificación"
              onClick={(e) => {
                e.stopPropagation();
                clearDropError();
                if (showEngineFeedback) engine.reportNotice('', false);
              }}
            >
              <CloseIcon size={13} />
            </button>
          </div>
        )}

        <aside className="sidebar macos-sidebar" aria-label={`Inspector de ${def.displayName}`}>
          <header className="macos-toolbar">
            <div className="macos-brand-bar">
              <div className="macos-title-group">
                <span
                  className="macos-app-badge"
                  style={{ background: STUDY_ACCENT_GRADIENT[def.studyId] }}
                  aria-hidden="true"
                >
                  <StudyLogoIcon id={def.studyId} size={19} />
                </span>
                <h1 className="macos-app-title">{def.displayName}</h1>
              </div>
            </div>
          </header>

          <div className="macos-inspector-scroll">
            <StudioSourceSection
              hasImage={snapshot.hasImage}
              imageName={snapshot.imageName}
              imageDims={snapshot.imageDims}
              summaryMeta={snapshot.summaryMeta}
              thumbUrl={snapshot.sourceThumbUrl}
              isBusy={isBusy}
              isDragOver={isDraggingOver}
              fileInputId={fileInputId}
              urlInputId={urlInputId}
              urlFeedback={snapshot.urlFeedback}
              urlFeedbackError={snapshot.urlFeedbackError}
              presets={def.presets.map((p) => ({ id: p.id, label: p.label }))}
              activePresetId={snapshot.activePresetId}
              onLoadFile={(f) =>
                requestAction({
                  kind: 'replace',
                  label: f.name || 'la nueva imagen',
                  execute: () => engine.loadImageFile(f),
                })
              }
              onLoadUrl={(u) =>
                requestAction({
                  kind: 'replace',
                  label: 'el enlace ingresado',
                  execute: () => engine.loadImageUrl(u),
                })
              }
              onPasteClipboard={() => void handlePaste()}
              onSelectPreset={(id) => {
                const p = def.presets.find((item) => item.id === id);
                requestAction({
                  kind: 'replace',
                  label: `ejemplo "${p?.label || id}"`,
                  execute: () => engine.loadPreset(id),
                });
              }}
              onClearSource={() =>
                requestAction({
                  kind: 'clear',
                  label: '',
                  execute: () => engine.clearSource(),
                })
              }
            >
              <div className="macos-prop-row">
                <label className="macos-prop-label" htmlFor={`${def.id}Fit`}>
                  Encuadre
                </label>
                <div className="macos-select-wrap">
                  <select
                    id={`${def.id}Fit`}
                    className="macos-select"
                    disabled={isBusy}
                    value={config.fitMode}
                    onChange={(e) => engine.updateConfig({ fitMode: e.target.value as SharedImageFitMode })}
                  >
                    <option value="cover">Llenar</option>
                    <option value="contain">Ajustar</option>
                    <option value="stretch">Estirar</option>
                  </select>
                </div>
              </div>
              <div className="macos-prop-row">
                <label className="macos-prop-label" htmlFor={`${def.id}SlabAspect`}>
                  Proporción
                </label>
                <div className="macos-select-wrap">
                  <select
                    id={`${def.id}SlabAspect`}
                    className="macos-select"
                    disabled={isBusy}
                    value={config.slabAspect}
                    onChange={(e) =>
                      engine.updateConfig({ slabAspect: e.target.value as SharedSlabAspectMode })
                    }
                  >
                    <option value="auto">Auto (según imagen)</option>
                    <option value="1:1">Cuadrado (1:1)</option>
                    <option value="4:5">Retrato (4:5)</option>
                    <option value="3:4">Póster (3:4)</option>
                    <option value="4:3">Clásico (4:3)</option>
                    <option value="16:9">Panorámico (16:9)</option>
                  </select>
                </div>
              </div>

              <div className="macos-slider-group">
                <div className="macos-slider-head">
                  <label htmlFor={`${def.id}Zoom`}>Zoom de imagen</label>
                  <span className="macos-val-text">{Math.round(config.imageZoom * 100)}%</span>
                </div>
                <input
                  id={`${def.id}Zoom`}
                  type="range"
                  className="macos-range"
                  style={rangeFillStyle(config.imageZoom, 0.5, 2.2)}
                  min={0.5}
                  max={2.2}
                  step={0.02}
                  disabled={isBusy}
                  value={config.imageZoom}
                  onChange={(e) => engine.updateConfig({ imageZoom: parseFloat(e.target.value) })}
                />
              </div>
            </StudioSourceSection>

            <section className="macos-section">
              <div className="macos-section-head">
                <h2 className="macos-section-title">Motor y estilo</h2>
                <span className="macos-meta-label">{def.badge}</span>
              </div>
              {def.controls.filter((c) => c.kind !== 'toggle').map(renderControl)}
              {def.controls.some((c) => c.kind === 'toggle' && (!c.visibleWhen || c.visibleWhen(params))) && (
                <div className="macos-toggle-group">
                  {def.controls.filter((c) => c.kind === 'toggle').map(renderControl)}
                </div>
              )}
            </section>

            <section className="macos-section">
              <div className="macos-section-head">
                <h2 className="macos-section-title">Ritmo y audio</h2>
              </div>
              <div className="macos-slider-group">
                <div className="macos-slider-head">
                  <label htmlFor={`${def.id}Speed`}>Velocidad</label>
                  <span className="macos-val-text">{config.animSpeed.toFixed(1)}×</span>
                </div>
                <input
                  id={`${def.id}Speed`}
                  type="range"
                  className="macos-range"
                  style={rangeFillStyle(config.animSpeed, 0.4, 2.4)}
                  min={0.4}
                  max={2.4}
                  step={0.1}
                  disabled={isBusy}
                  value={config.animSpeed}
                  onChange={(e) => engine.updateConfig({ animSpeed: parseFloat(e.target.value) })}
                />
              </div>
              <div className="macos-slider-group">
                <div className="macos-slider-head">
                  <label htmlFor={`${def.id}Hold`}>Pausa final</label>
                  <span className="macos-val-text">{config.revealHoldSec.toFixed(1)}s</span>
                </div>
                <input
                  id={`${def.id}Hold`}
                  type="range"
                  className="macos-range"
                  style={rangeFillStyle(config.revealHoldSec, 1.0, 8.0)}
                  min={1.0}
                  max={8.0}
                  step={0.5}
                  disabled={isBusy}
                  value={config.revealHoldSec}
                  onChange={(e) => engine.updateConfig({ revealHoldSec: parseFloat(e.target.value) })}
                />
              </div>
              <div className="macos-slider-group">
                <div className="macos-slider-head">
                  <label htmlFor={`${def.id}Vol`}>Volumen ASMR</label>
                  <span className="macos-val-text">{config.soundVol}%</span>
                </div>
                <input
                  id={`${def.id}Vol`}
                  type="range"
                  className="macos-range"
                  style={rangeFillStyle(config.soundVol, 0, 100)}
                  min={0}
                  max={100}
                  step={1}
                  disabled={isBusy}
                  value={config.soundVol}
                  onChange={(e) => engine.updateConfig({ soundVol: parseInt(e.target.value, 10) })}
                />
              </div>
              <button
                type="button"
                className="macos-btn macos-btn-xs"
                disabled={isBusy}
                onClick={() => engine.testFinalSound()}
              >
                Probar sonido final
              </button>
            </section>

            <section className="macos-section macos-section-last">
              <div className="macos-section-head">
                <h2 className="macos-section-title">Textos en video</h2>
              </div>
              <div className="macos-slider-group">
                <label className="macos-prop-label" htmlFor={`${def.id}TopText`}>
                  Pregunta superior
                </label>
                <textarea
                  id={`${def.id}TopText`}
                  className="macos-input macos-textarea"
                  rows={2}
                  disabled={isBusy}
                  value={config.topText}
                  onChange={(e) => engine.updateConfig({ topText: e.target.value })}
                />
              </div>
              <div className="macos-slider-group">
                <label className="macos-prop-label" htmlFor={`${def.id}Watermark`}>
                  Marca de agua
                </label>
                <input
                  id={`${def.id}Watermark`}
                  type="text"
                  className="macos-input"
                  disabled={isBusy}
                  value={config.watermark}
                  onChange={(e) => engine.updateConfig({ watermark: e.target.value })}
                />
              </div>
              <div className="macos-toggle-group">
                <label className="macos-toggle-row">
                  <span>Mostrar contadores y %</span>
                  <span className="macos-switch">
                    <input
                      type="checkbox"
                      disabled={isBusy}
                      checked={config.showCounters}
                      onChange={(e) => engine.updateConfig({ showCounters: e.target.checked })}
                    />
                    <span className="macos-switch-track" />
                  </span>
                </label>
              </div>
              <button
                type="button"
                className={`macos-cta-btn macos-w-full ${
                  snapshot.hasGenerated && snapshot.needsRegenerate ? 'is-dirty' : 'is-primary'
                }`}
                style={{ marginTop: 10 }}
                disabled={!snapshot.hasImage || isBusy}
                onClick={() => engine.generateSimulation()}
              >
                {snapshot.isPreparing
                  ? 'Procesando…'
                  : snapshot.hasGenerated && snapshot.needsRegenerate
                    ? 'Actualizar animación'
                    : def.generateLabel}
              </button>
            </section>
          </div>
        </aside>

        <main ref={stageColumnRef} className={`stage-column ${isFullscreen ? 'is-stage-fullscreen' : ''}`}>
          <div className="stage-main">
            <header className="stage-topbar macos-stage-bar">
              <div className="stage-topbar-left">
                <div className="macos-seg" role="tablist" aria-label="Vistas del flujo">
                  {(
                    [
                      { id: 'original', label: 'Original' },
                      { id: 'preview', label: 'Vista previa' },
                      { id: 'simulation', label: def.shortName },
                    ] as Array<{ id: LabStageTab; label: string }>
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
                        className={`macos-seg-btn ${snapshot.activeViewTab === tab.id ? 'is-active' : ''}`}
                        onClick={() => engine.setViewTab(tab.id)}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="macos-seg" role="group" aria-label="Formato del video">
                  {ASPECT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={snapshot.exporting}
                      aria-pressed={config.aspect === opt.id}
                      title={opt.title}
                      className={`macos-seg-btn ${config.aspect === opt.id ? 'is-active' : ''}`}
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
                    className={`macos-btn macos-btn-xs ${snapshot.compareOriginal ? 'is-active' : ''}`}
                    onClick={() => engine.toggleCompareOriginal()}
                  >
                    {snapshot.compareOriginal ? 'Comparando' : 'Comparar'}
                  </button>
                )}
              </div>

              <div className="stage-stats-row">
                <span className="macos-stage-telemetry">
                  {snapshot.hasImage ? snapshot.phaseLabel : 'Esperando imagen'}
                </span>
              </div>
            </header>

            <div
              ref={viewportRef}
              data-aspect={config.aspect}
              data-touch-pan={allowTouchPan ? 'true' : 'false'}
              style={workspaceStyle}
              className={`stage-viewport workspace-canvas-area ${isLightWs ? 'is-light-ws' : 'is-dark-ws'} ${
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
              {snapshot.hasImage && isPreview && (
                <div className="mask-tools-pill macos-hud-pill">
                  <div className="macos-seg">
                    <button
                      type="button"
                      className={`macos-seg-btn ${snapshot.previewTool === 'eyedropper' ? 'is-active' : ''}`}
                      onClick={() => engine.setPreviewTool('eyedropper')}
                    >
                      <EyedropperIcon size={12} />
                      <span>Borrar color</span>
                    </button>
                    <button
                      type="button"
                      className={`macos-seg-btn ${snapshot.previewTool === 'move' ? 'is-active' : ''}`}
                      onClick={() => engine.setPreviewTool('move')}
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
                    className={`macos-btn macos-btn-xs ${snapshot.hasGenerated && snapshot.needsRegenerate ? 'is-warning' : 'is-accent'}`}
                    onClick={() => engine.generateSimulation()}
                  >
                    <PlayIcon size={11} />
                    <span>{snapshot.hasGenerated && snapshot.needsRegenerate ? 'Actualizar' : 'Animar'}</span>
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
                  <h2 className="overlay-title">{def.emptyTitle}</h2>
                  <p className="overlay-desc">{def.emptyDescription}</p>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <button
                      type="button"
                      className="macos-btn is-accent"
                      onClick={() => document.getElementById(fileInputId)?.click()}
                    >
                      Seleccionar imagen…
                    </button>
                    <button
                      type="button"
                      className="macos-btn"
                      onClick={() => {
                        const first = def.presets[0];
                        if (first) engine.loadPreset(first.id);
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
                      onClick={() => setShowOriginPip((v) => !v)}
                    >
                      {showOriginPip ? '−' : '+'}
                    </button>
                  </div>
                  {showOriginPip && (
                    <button
                      type="button"
                      className="origin-pip-frame"
                      onClick={() => engine.setViewTab('preview')}
                    >
                      <img src={snapshot.sourceThumbUrl} alt="Referencia" draggable={false} />
                    </button>
                  )}
                </div>
              )}

              <div className="workspace-zoom-hud" aria-label="Controles de zoom del área de trabajo">
                {(Math.abs(zoom - 1) > 0.01 || Math.hypot(pan.x, pan.y) > 2) && (
                  <button type="button" className="zoom-hud-reset" onClick={resetViewport}>
                    Centrar
                  </button>
                )}
                <button type="button" className="zoom-hud-btn" onClick={() => stepZoom(1 / 1.15)} aria-label="Alejar">
                  −
                </button>
                <button type="button" className="zoom-hud-readout" onClick={resetViewport}>
                  {Math.round(zoom * 100)}%
                </button>
                <button type="button" className="zoom-hud-btn" onClick={() => stepZoom(1.15)} aria-label="Acercar">
                  +
                </button>
                <button
                  type="button"
                  className={`zoom-hud-btn zoom-fs-btn ${isFullscreen ? 'is-active' : ''}`}
                  onClick={toggleFullscreen}
                  aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
                >
                  <FullscreenIcon active={isFullscreen} size={13} />
                </button>
              </div>
            </div>
          </div>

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
                className="btn btn-icon-label"
                disabled={isBusy || !snapshot.hasGenerated}
                onClick={() => engine.togglePlay()}
              >
                {snapshot.playing ? <PauseIcon size={13} /> : <PlayIcon size={13} />}
                <span>{snapshot.playing ? 'Pausar' : 'Reproducir'}</span>
              </button>
              <button
                type="button"
                className="btn btn-icon-label"
                disabled={isBusy || !snapshot.hasGenerated}
                aria-label="Reiniciar"
                onClick={() => engine.restart()}
              >
                <RestartIcon size={13} />
              </button>
              <button
                type="button"
                className="btn btn-icon-label"
                disabled={isBusy || !snapshot.hasGenerated}
                aria-label="Ir al final"
                onClick={() => engine.finishRevealNow()}
              >
                <SkipEndIcon size={13} />
              </button>
              <button
                type="button"
                aria-pressed={config.loopPlayback}
                className={`btn btn-icon-label btn-loop ${config.loopPlayback ? 'is-loop-on' : 'is-loop-off'}`}
                disabled={isBusy}
                onClick={() => engine.toggleLoop()}
              >
                <LoopIcon size={13} />
                <span>Bucle</span>
              </button>
              <button
                type="button"
                aria-pressed={config.soundEnabled}
                className={`btn btn-icon-label btn-sound ${config.soundEnabled ? 'is-sound-on' : 'is-sound-off'}`}
                disabled={isBusy}
                onClick={() => engine.toggleSound()}
              >
                <SoundIcon enabled={config.soundEnabled} size={13} />
                <span>{config.soundEnabled ? 'Audio' : 'Mudo'}</span>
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
                aria-label="Progreso de animación"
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
                disabled={isBusy || !snapshot.hasImage}
                onClick={() => engine.exportPng()}
              >
                PNG
              </button>
              <select
                className="select-input"
                style={{ width: 'auto' }}
                value={videoFormat}
                disabled={isBusy || !snapshot.hasImage}
                onChange={(e) => setVideoFormat(e.target.value as SharedVideoFormat)}
              >
                <option value="mp4">MP4 1080p</option>
                <option value="mov">MOV QuickTime</option>
                <option value="webm">WebM</option>
              </select>
              <button
                type="button"
                className="btn btn-tiktok"
                disabled={!snapshot.hasImage}
                onClick={() => void engine.startOrAbortVideoExport(videoFormat)}
              >
                <span className={`record-dot ${snapshot.exporting ? 'is-recording' : ''}`} aria-hidden="true" />
                <span>
                  {snapshot.exporting
                    ? `Cancelar (${snapshot.exportProgress}%)`
                    : `Generar ${videoFormat.toUpperCase()}`}
                </span>
              </button>
              <button
                type="button"
                className={`btn btn-icon-label ${isFullscreen ? 'is-sound-on' : ''}`}
                aria-pressed={isFullscreen}
                onClick={toggleFullscreen}
              >
                <FullscreenIcon active={isFullscreen} size={13} />
                {isFullscreen && <span>Salir</span>}
              </button>
            </div>
          </footer>
        </main>
      </div>

      <ConfirmReplaceModal
        pending={pendingAction}
        currentImageName={snapshot.imageName}
        videoFormat={videoFormat}
        subjectNoun={def.subjectNoun}
        isBusy={confirmBusy}
        onCancel={handleCancel}
        onDiscardAndContinue={handleDiscardAndContinue}
        onSavePngAndContinue={handleSavePngAndContinue}
        onExportVideoInstead={handleExportVideoInstead}
      />
    </div>
  );
};
