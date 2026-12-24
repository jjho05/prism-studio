import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import type { LabBaseConfig, LabControlDef, LabControlOption, LabSnapshot, LabStageTab } from './types';

interface LabWorkspaceProps {
  engine: GenerativeLabEngine;
  resolvedTheme?: ResolvedTheme;
}

type InspectorDomain = 'source' | 'motor' | 'audio' | 'text' | 'export';

const ASPECT_OPTIONS: ReadonlyArray<{ id: SharedCanvasAspect; label: string; title: string }> = [
  { id: '9:16', label: '9:16', title: 'Vertical (1080×1920)' },
  { id: '1:1', label: '1:1', title: 'Cuadrado (1080×1080)' },
  { id: '16:9', label: '16:9', title: 'Horizontal (1920×1080)' },
];

const EXPORT_TILES: ReadonlyArray<{ id: 'png' | SharedVideoFormat; title: string; ext: string }> = [
  { id: 'png', title: 'PNG', ext: '.png · HD' },
  { id: 'mp4', title: 'MP4', ext: '.mp4 · 1080p' },
  { id: 'mov', title: 'MOV', ext: '.mov · Apple' },
  { id: 'webm', title: 'WebM', ext: '.webm · Web' },
];

const DOMAIN_META: Record<InspectorDomain, { title: string; short: string }> = {
  source: { title: 'Fuente y encuadre', short: 'Fuente' },
  motor: { title: 'Motor y estilo', short: 'Motor' },
  audio: { title: 'Ritmo y audio', short: 'Audio' },
  text: { title: 'Textos en video', short: 'Texto' },
  export: { title: 'Salida y exportación', short: 'Export' },
};

function getInternalResolution(aspect: SharedCanvasAspect): { w: number; h: number } {
  if (aspect === '9:16') return { w: 1080, h: 1920 };
  if (aspect === '1:1') return { w: 1080, h: 1080 };
  return { w: 1920, h: 1080 };
}

function DomainIcon({ id }: { id: InspectorDomain }) {
  if (id === 'source') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <circle cx="8.5" cy="9.5" r="1.5" />
        <path d="M21 15l-4.5-4.5a1.5 1.5 0 0 0-2.12 0L6 19" />
      </svg>
    );
  }
  if (id === 'motor') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="4" y1="7" x2="20" y2="7" />
        <circle cx="9" cy="7" r="2" fill="currentColor" />
        <line x1="4" y1="12" x2="20" y2="12" />
        <circle cx="16" cy="12" r="2" fill="currentColor" />
        <line x1="4" y1="17" x2="20" y2="17" />
        <circle cx="11" cy="17" r="2" fill="currentColor" />
      </svg>
    );
  }
  if (id === 'audio') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 18V5l12-2v13" />
        <circle cx="6" cy="18" r="2.5" />
        <circle cx="18" cy="16" r="2.5" />
      </svg>
    );
  }
  if (id === 'text') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 6h16" />
        <path d="M12 6v13" />
        <path d="M8 19h8" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12" />
      <path d="M7 10l5 5 5-5" />
      <path d="M5 19h14" />
    </svg>
  );
}

interface AccordionBlockProps {
  title: string;
  meta?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

const AccordionBlock: React.FC<AccordionBlockProps> = ({ title, meta, open, onToggle, children }) => (
  <div className="studio-accordion">
    <button type="button" className="studio-accordion-head" aria-expanded={open} onClick={onToggle}>
      <span className="studio-accordion-title-wrap">
        <span className="studio-accordion-glyph" aria-hidden="true">{open ? '−' : '+'}</span>
        <span className="studio-accordion-title">{title}</span>
      </span>
      {meta && <span className="studio-accordion-meta">{meta}</span>}
    </button>
    {open && <div className="studio-accordion-body">{children}</div>}
  </div>
);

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

  // Hybrid 1C state: vertical icon rail + collapsible accordions + left searchable gallery
  const [activeDomain, setActiveDomain] = useState<InspectorDomain>('motor');
  const [openStyle, setOpenStyle] = useState(true);
  const [openPostFx, setOpenPostFx] = useState(false);
  const [openToggles, setOpenToggles] = useState(true);
  const [galleryCollapsed, setGalleryCollapsed] = useState(false);
  const [galleryQuery, setGalleryQuery] = useState('');
  const [galleryCategory, setGalleryCategory] = useState('ALL');

  const stageColumnRef = useRef<HTMLElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const { isFullscreen, toggleFullscreen } = useStageFullscreen(stageColumnRef);

  // Auto-enable left searchable gallery for labs with large grouped catalogs (e.g. MatrixASCII's 105 effects)
  const galleryControl = useMemo(() => {
    for (const c of def.controls) {
      if (c.kind === 'select' && c.options.length >= 16 && c.options.some((o) => Boolean(o.group))) {
        return c;
      }
    }
    return null;
  }, [def.controls]);

  const galleryGroups = useMemo(() => {
    if (!galleryControl) return [] as Array<{ name: string; items: LabControlOption[] }>;
    const map = new Map<string, LabControlOption[]>();
    const order: string[] = [];
    for (const opt of galleryControl.options) {
      const g = opt.group || 'Otros';
      let bucket = map.get(g);
      if (!bucket) {
        bucket = [];
        map.set(g, bucket);
        order.push(g);
      }
      bucket.push(opt);
    }
    return order.map((name) => ({ name, items: map.get(name)! }));
  }, [galleryControl]);

  const filteredGalleryGroups = useMemo(() => {
    const q = galleryQuery.trim().toLowerCase();
    return galleryGroups
      .filter((g) => galleryCategory === 'ALL' || g.name === galleryCategory)
      .map((g) => ({
        name: g.name,
        items: q
          ? g.items.filter(
              (item) =>
                item.label.toLowerCase().includes(q) ||
                item.value.toLowerCase().includes(q) ||
                g.name.toLowerCase().includes(q),
            )
          : g.items,
      }))
      .filter((g) => g.items.length > 0);
  }, [galleryGroups, galleryCategory, galleryQuery]);

  // Split motor controls cleanly into primary vs post-fx vs toggles for crisp accordions
  const { primaryControls, postFxControls, toggleControls } = useMemo(() => {
    const primary: LabControlDef[] = [];
    const postFx: LabControlDef[] = [];
    const toggles: LabControlDef[] = [];
    for (const c of def.controls) {
      if (galleryControl && c.key === galleryControl.key) continue;
      if (c.key.toLowerCase().startsWith('fx') || c.label.toLowerCase().includes('post-fx')) {
        postFx.push(c);
      } else if (c.kind === 'toggle') {
        toggles.push(c);
      } else {
        primary.push(c);
      }
    }
    return { primaryControls: primary, postFxControls: postFx, toggleControls: toggles };
  }, [def.controls, galleryControl]);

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

  const handleResetParams = useCallback(() => {
    if (snapshot.exporting || snapshot.isPreparing) return;
    for (const [k, v] of Object.entries(def.defaultParams)) {
      if (params[k] !== v) {
        engine.updateParam(k, v);
      }
    }
    engine.reportNotice('Ajustes restablecidos a los valores base.', false);
  }, [def.defaultParams, engine, params, snapshot.exporting, snapshot.isPreparing]);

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
    '--ws-dot': isLightWs ? 'rgba(10, 10, 14, 0.055)' : 'rgba(255, 255, 255, 0.04)',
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

  const renderSelectOptions = (options: ReadonlyArray<LabControlOption>) => {
    const hasGroups = options.some((o) => Boolean(o.group));
    if (!hasGroups) {
      return options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ));
    }
    const groups: Array<{ name: string; items: LabControlOption[] }> = [];
    const map = new Map<string, LabControlOption[]>();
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
      // Stacked full-width layout eliminates truncated labels/values cleanly
      return (
        <div className="studio-field-stack" key={ctrl.key}>
          <label className="studio-field-label" htmlFor={`${def.id}_${ctrl.key}`}>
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
      const defVal = typeof def.defaultParams[ctrl.key] === 'number' ? (def.defaultParams[ctrl.key] as number) : null;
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
            title={defVal !== null ? 'Doble clic para restablecer' : undefined}
            value={numVal}
            onDoubleClick={() => {
              if (!isBusy && defVal !== null) engine.updateParam(ctrl.key, defVal);
            }}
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
          style={{ width: 40, height: 22, padding: 0, cursor: 'pointer', borderRadius: 4 }}
          disabled={isBusy}
          value={String(val ?? '#ffffff')}
          onChange={(e) => engine.updateParam(ctrl.key, e.target.value)}
        />
      </div>
    );
  };

  const hasChanges = snapshot.hasGenerated && snapshot.needsRegenerate;
  const visiblePostFx = postFxControls.filter((c) => !c.visibleWhen || c.visibleWhen(params));
  const visibleToggles = toggleControls.filter((c) => !c.visibleWhen || c.visibleWhen(params));
  const activeGalleryVal = galleryControl ? String(params[galleryControl.key] ?? '') : '';

  const shellClasses = [
    'studio-shell',
    'has-rail',
    galleryControl ? 'has-gallery' : '',
    galleryControl && galleryCollapsed ? 'is-gallery-collapsed' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const inspectorPanel = (
    <aside className="sidebar macos-sidebar" aria-label={`Inspector de ${def.displayName}`}>
      <header className="macos-toolbar">
        <div className="macos-brand-bar">
          <div className="macos-title-group">
            <span
              className="macos-app-badge"
              style={{ background: STUDY_ACCENT_GRADIENT[def.studyId] }}
              aria-hidden="true"
            >
              <StudyLogoIcon id={def.studyId} size={15} />
            </span>
            <h1 className="macos-app-title">{def.displayName}</h1>
          </div>
          <span className="macos-meta-label" style={{ fontFamily: 'var(--font-mono)', fontSize: 10 }}>
            {def.badge}
          </span>
        </div>
      </header>

      <div className="studio-inspector-body">
        <nav className="studio-rail" aria-label="Secciones del inspector">
          {(['source', 'motor', 'audio', 'text', 'export'] as InspectorDomain[]).map((dom) => {
            const active = activeDomain === dom;
            const showDot = dom === 'source' && !snapshot.hasImage;
            return (
              <button
                key={dom}
                type="button"
                className={`studio-rail-btn ${active ? 'is-active' : ''}`}
                aria-label={DOMAIN_META[dom].title}
                aria-pressed={active}
                title={DOMAIN_META[dom].title}
                onClick={() => setActiveDomain(dom)}
              >
                <DomainIcon id={dom} />
                {showDot && <span className="studio-rail-dot" aria-hidden="true" />}
              </button>
            );
          })}
          <div className="studio-rail-spacer" />
          <button
            type="button"
            className="studio-rail-btn"
            disabled={isBusy}
            title="Restablecer ajustes del motor"
            aria-label="Restablecer ajustes del motor"
            onClick={handleResetParams}
          >
            <RestartIcon size={14} />
          </button>
        </nav>

        <div className="studio-inspector-col">
          <div className="studio-domain-bar">
            <span className="studio-domain-label">/ {DOMAIN_META[activeDomain].title}</span>
            {activeDomain === 'motor' && (
              <button
                type="button"
                className="studio-reset-btn"
                disabled={isBusy}
                onClick={handleResetParams}
              >
                Reset
              </button>
            )}
          </div>

          <div className="macos-inspector-scroll">
            {activeDomain === 'source' && (
              <StudioSourceSection
                hasImage={snapshot.hasImage}
                imageName={snapshot.imageName}
                imageDims={snapshot.imageDims}
                summaryMeta={snapshot.summaryMeta}
                thumbUrl={snapshot.sourceThumbUrl}
                isBusy={isBusy}
                isDragOver={isDraggingOver}
                fileInputId={`${fileInputId}_panel`}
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
                <div className="studio-field-stack">
                  <label className="studio-field-label" htmlFor={`${def.id}Fit`}>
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
                <div className="studio-field-stack">
                  <label className="studio-field-label" htmlFor={`${def.id}SlabAspect`}>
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
                    onDoubleClick={() => {
                      if (!isBusy) engine.updateConfig({ imageZoom: 1 });
                    }}
                    onChange={(e) => engine.updateConfig({ imageZoom: parseFloat(e.target.value) })}
                  />
                </div>
              </StudioSourceSection>
            )}

            {activeDomain === 'motor' && (
              <>
                {!snapshot.hasImage && (
                  <div className="macos-section" style={{ paddingBottom: 12 }}>
                    <div className="macos-dropzone" style={{ padding: '12px 10px' }} onClick={() => setActiveDomain('source')}>
                      <p className="macos-dropzone-title" style={{ fontSize: 11.5 }}>Carga una imagen para empezar</p>
                      <p className="macos-dropzone-hint">Haz clic aquí o pulsa Cmd/Ctrl+V</p>
                    </div>
                  </div>
                )}

                <AccordionBlock
                  title="Parámetros base"
                  meta={`${primaryControls.filter((c) => !c.visibleWhen || c.visibleWhen(params)).length}`}
                  open={openStyle}
                  onToggle={() => setOpenStyle((v) => !v)}
                >
                  {primaryControls.map(renderControl)}
                </AccordionBlock>

                {visibleToggles.length > 0 && (
                  <AccordionBlock
                    title="Opciones"
                    meta={`${visibleToggles.length}`}
                    open={openToggles}
                    onToggle={() => setOpenToggles((v) => !v)}
                  >
                    <div className="macos-toggle-group">
                      {visibleToggles.map(renderControl)}
                    </div>
                  </AccordionBlock>
                )}

                {visiblePostFx.length > 0 && (
                  <AccordionBlock
                    title="Post-FX CRT"
                    meta={`${visiblePostFx.length} capas`}
                    open={openPostFx}
                    onToggle={() => setOpenPostFx((v) => !v)}
                  >
                    {visiblePostFx.map(renderControl)}
                  </AccordionBlock>
                )}
              </>
            )}

            {activeDomain === 'audio' && (
              <div className="macos-section macos-section-last">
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
                    onDoubleClick={() => {
                      if (!isBusy) engine.updateConfig({ animSpeed: 1.0 });
                    }}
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
                    onDoubleClick={() => {
                      if (!isBusy) engine.updateConfig({ revealHoldSec: def.defaultHoldSec });
                    }}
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
                    onDoubleClick={() => {
                      if (!isBusy) engine.updateConfig({ soundVol: def.defaultSoundVol });
                    }}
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
              </div>
            )}

            {activeDomain === 'text' && (
              <div className="macos-section macos-section-last">
                <div className="studio-field-stack">
                  <label className="studio-field-label" htmlFor={`${def.id}TopText`}>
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
                <div className="studio-field-stack">
                  <label className="studio-field-label" htmlFor={`${def.id}Watermark`}>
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
              </div>
            )}

            {activeDomain === 'export' && (
              <div className="macos-section macos-section-last">
                <div className="studio-field-stack">
                  <span className="studio-field-label">Formato de salida</span>
                  <div className="studio-export-grid" role="group" aria-label="Formato de exportación">
                    {EXPORT_TILES.map((tile) => {
                      const active = tile.id === 'png' ? false : videoFormat === tile.id;
                      return (
                        <button
                          key={tile.id}
                          type="button"
                          className={`studio-export-tile ${active ? 'is-active' : ''}`}
                          disabled={isBusy || !snapshot.hasImage}
                          onClick={() => {
                            if (tile.id === 'png') {
                              engine.exportPng();
                            } else {
                              setVideoFormat(tile.id);
                            }
                          }}
                        >
                          <strong>{tile.title}</strong>
                          <span>{tile.ext}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <button
                  type="button"
                  className="macos-btn macos-w-full"
                  disabled={isBusy || !snapshot.hasImage}
                  onClick={() => engine.exportPng()}
                >
                  Descargar captura PNG
                </button>
                <button
                  type="button"
                  className="macos-btn macos-w-full is-accent"
                  disabled={!snapshot.hasImage}
                  onClick={() => void engine.startOrAbortVideoExport(videoFormat)}
                >
                  {snapshot.exporting
                    ? `Cancelar exportación (${snapshot.exportProgress}%)`
                    : `Exportar video ${videoFormat.toUpperCase()}`}
                </button>
              </div>
            )}
          </div>

          <footer className="studio-sticky-footer">
            <div className="studio-footer-meta">
              <span className="studio-footer-status">
                <span
                  className={`studio-footer-dot ${
                    !snapshot.hasImage ? '' : hasChanges ? 'is-dirty' : 'is-ready'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {!snapshot.hasImage
                    ? 'Sin imagen'
                    : snapshot.isPreparing
                      ? 'Procesando…'
                      : hasChanges
                        ? 'Cambios pendientes'
                        : snapshot.summaryMeta || 'Listo'}
                </span>
              </span>
              {snapshot.duration > 0 && <span>{formatTimeSec(snapshot.duration)}</span>}
            </div>
            <button
              type="button"
              className={`macos-cta-btn macos-w-full ${hasChanges ? 'is-dirty' : 'is-primary'}`}
              disabled={!snapshot.hasImage || isBusy}
              onClick={() => engine.generateSimulation()}
            >
              {snapshot.isPreparing
                ? 'Procesando…'
                : hasChanges
                  ? 'Actualizar animación'
                  : def.generateLabel}
            </button>
          </footer>
        </div>
      </div>
    </aside>
  );

  const galleryPane = galleryControl ? (
    <aside className="studio-gallery-pane" aria-label={`Estilos de ${def.displayName}`}>
      <div className="studio-gallery-head">
        <span className="studio-gallery-title">
          Estilos <span className="studio-gallery-count">{galleryControl.options.length}</span>
        </span>
        <button
          type="button"
          className="macos-icon-btn"
          aria-label="Ocultar galería de estilos"
          title="Ocultar galería"
          onClick={() => setGalleryCollapsed(true)}
        >
          <CloseIcon size={12} />
        </button>
      </div>

      <div className="studio-gallery-search-wrap">
        <svg className="studio-gallery-search-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <input
          type="text"
          className="studio-gallery-search"
          placeholder="Buscar efecto o categoría…"
          aria-label="Buscar efecto"
          value={galleryQuery}
          onChange={(e) => setGalleryQuery(e.target.value)}
        />
        {galleryQuery && (
          <button
            type="button"
            className="studio-gallery-search-clear"
            aria-label="Limpiar búsqueda"
            onClick={() => setGalleryQuery('')}
          >
            <CloseIcon size={11} />
          </button>
        )}
      </div>

      <div className="studio-gallery-cats" role="tablist" aria-label="Categorías">
        <button
          type="button"
          role="tab"
          aria-selected={galleryCategory === 'ALL'}
          className={`studio-gallery-cat-chip ${galleryCategory === 'ALL' ? 'is-active' : ''}`}
          onClick={() => setGalleryCategory('ALL')}
        >
          Todo
        </button>
        {galleryGroups.map((g) => (
          <button
            key={g.name}
            type="button"
            role="tab"
            aria-selected={galleryCategory === g.name}
            className={`studio-gallery-cat-chip ${galleryCategory === g.name ? 'is-active' : ''}`}
            onClick={() => setGalleryCategory(g.name)}
          >
            {g.name}
          </button>
        ))}
      </div>

      <div className="studio-gallery-scroll">
        {filteredGalleryGroups.length === 0 ? (
          <p className="macos-caption" style={{ textAlign: 'center', paddingTop: 20 }}>
            Sin resultados para "{galleryQuery}"
          </p>
        ) : (
          filteredGalleryGroups.map((g) => (
            <div key={g.name}>
              <div className="studio-gallery-group-label">
                <span>{g.name}</span>
                <span>{g.items.length}</span>
              </div>
              <div className="studio-gallery-grid">
                {g.items.map((opt) => {
                  const active = activeGalleryVal === opt.value;
                  const shortTitle = opt.label.split(' (')[0];
                  const subMatch = opt.label.match(/\(([^)]+)\)/);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={isBusy}
                      className={`studio-gallery-tile ${active ? 'is-active' : ''}`}
                      title={opt.label}
                      onClick={() => engine.updateParam(galleryControl.key, opt.value)}
                    >
                      <span className="studio-gallery-tile-name">{shortTitle}</span>
                      <span className="studio-gallery-tile-sub">{subMatch ? subMatch[1] : g.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  ) : null;

  return (
    <div
      className={`study-workspace study-3d study-${def.id}`}
      style={{ '--study-accent': def.accent } as React.CSSProperties}
    >
      <div className={shellClasses}>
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

        <input
          id={fileInputId}
          type="file"
          accept="image/*,.svg"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onDropFile(file);
            e.target.value = '';
          }}
        />

        {/* Option 1C: Left searchable gallery for huge catalogs (MatrixASCII), else Inspector sits Left */}
        {galleryControl ? galleryPane : inspectorPanel}

        <main ref={stageColumnRef} className={`stage-column ${isFullscreen ? 'is-stage-fullscreen' : ''}`}>
          <div className="stage-main">
            <header className="stage-topbar macos-stage-bar">
              <div className="stage-topbar-left">
                {galleryControl && galleryCollapsed && (
                  <button
                    type="button"
                    className="macos-btn macos-btn-xs"
                    onClick={() => setGalleryCollapsed(false)}
                  >
                    Estilos ({galleryControl.options.length})
                  </button>
                )}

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
                    className={`macos-btn macos-btn-xs ${hasChanges ? 'is-warning' : 'is-accent'}`}
                    onClick={() => engine.generateSimulation()}
                  >
                    <PlayIcon size={11} />
                    <span>{hasChanges ? 'Actualizar' : 'Animar'}</span>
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

        {/* When left gallery is active (MatrixASCII), Inspector docks cleanly on the Right */}
        {galleryControl ? inspectorPanel : null}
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
