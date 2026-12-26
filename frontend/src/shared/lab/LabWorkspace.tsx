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
} from '../brandIcons';
import { ConfirmReplaceModal } from '../ConfirmReplaceModal';
import { readClipboardImageOrUrl } from '../dropHelper';
import type { SharedImageFitMode, SharedSlabAspectMode } from '../imageFraming';
import { StudioColorAutoRow } from '../StudioColorControl';
import {
  StudioAccordion,
  StudioInspectorShell,
  type StudioRailTab,
} from '../StudioInspectorShell';
import { StudioSourceSection } from '../StudioSourceSection';
import type { ResolvedTheme } from '../theme';
import { useGlobalImageDrop } from '../useGlobalImageDrop';
import { useGuardedSourceAction } from '../useGuardedSourceAction';
import { usePlaybackSpaceShortcut } from '../usePlaybackSpaceShortcut';
import { useStageFullscreen } from '../useStageFullscreen';
import { useStageViewportGestures } from '../useStageViewportGestures';
import type { SharedCanvasAspect, SharedVideoFormat } from '../videoExportCore';
import { useI18n } from '../i18nContext';
import type { GenerativeLabEngine } from './labEngine';
import { trLabDynamic, trLabText } from './labI18n';
import { StyleGalleryThumb } from './StyleGalleryThumb';
import type { LabBaseConfig, LabControlDef, LabControlOption, LabSnapshot, LabStageTab } from './types';

interface SavedUserRecipe {
  id: string;
  name: string;
  subtitle: string;
  accent: string;
  params: Record<string, unknown>;
}

function readFavorites(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const HEX_ACCENT_RE = /^#[0-9a-f]{3,8}$/i;

function sanitizeRecipeParams(
  raw: Record<string, unknown>,
  defaultParams: Record<string, unknown>,
): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const key of Object.keys(raw)) {
    if (!Object.prototype.hasOwnProperty.call(defaultParams, key)) continue;
    const expected = defaultParams[key];
    const val = raw[key];
    if (typeof expected === 'number') {
      if (typeof val === 'number' && Number.isFinite(val)) clean[key] = val;
    } else if (typeof expected === 'boolean') {
      if (typeof val === 'boolean') clean[key] = val;
    } else if (typeof expected === 'string') {
      if (typeof val === 'string') clean[key] = val;
    }
  }
  return clean;
}

function readUserRecipes(
  key: string,
  defaultParams: Record<string, unknown>,
  defaultAccent: string,
): SavedUserRecipe[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: SavedUserRecipe[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      if (
        typeof r.id !== 'string' ||
        typeof r.name !== 'string' ||
        typeof r.subtitle !== 'string' ||
        !r.params ||
        typeof r.params !== 'object' ||
        Array.isArray(r.params)
      ) {
        continue;
      }
      const accent =
        typeof r.accent === 'string' && HEX_ACCENT_RE.test(r.accent)
          ? r.accent
          : defaultAccent;
      const params = sanitizeRecipeParams(r.params as Record<string, unknown>, defaultParams);
      out.push({ id: r.id, name: r.name, subtitle: r.subtitle, accent, params });
    }
    return out;
  } catch {
    return [];
  }
}

function writeJsonStorage(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors (private mode / file://)
  }
}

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
  const { locale } = useI18n();
  const tx = useCallback((s: string) => trLabText(s, locale), [locale]);
  const td = useCallback((s: string) => trLabDynamic(s, locale), [locale]);
  const def = engine.def;
  const [config, setConfig] = useState<LabBaseConfig>(() => engine.getConfig());
  const [params, setParams] = useState<Record<string, unknown>>(() => engine.getParams());
  const [snapshot, setSnapshot] = useState<LabSnapshot>(() => engine.getSnapshot());
  const [videoFormat, setVideoFormat] = useState<SharedVideoFormat>('mp4');
  const [showOriginPip, setShowOriginPip] = useState(true);

  const [activeTab, setActiveTab] = useState<StudioRailTab>('source');
  const [openStyle, setOpenStyle] = useState(true);
  const [openPostFx, setOpenPostFx] = useState(false);
  const [openToggles, setOpenToggles] = useState(true);
  const [openText, setOpenText] = useState(true);
  const [openColors, setOpenColors] = useState(true);
  const [openAudio, setOpenAudio] = useState(true);
  const [galleryCollapsed, setGalleryCollapsed] = useState(false);
  const [galleryQuery, setGalleryQuery] = useState('');
  const [galleryCategory, setGalleryCategory] = useState('ALL');
  const [galleryMode, setGalleryMode] = useState<'explore' | 'favorites' | 'recipes'>('explore');
  const favStorageKey = `prism_${def.id}_favs_v1`;
  const recipeStorageKey = `prism_${def.id}_recipes_v1`;
  const [favorites, setFavorites] = useState<string[]>(() => readFavorites(favStorageKey));
  const [userRecipes, setUserRecipes] = useState<SavedUserRecipe[]>(() =>
    readUserRecipes(recipeStorageKey, def.defaultParams, def.accent),
  );

  const toggleFavorite = useCallback(
    (id: string) => {
      setFavorites((prev) => {
        const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
        writeJsonStorage(favStorageKey, next);
        return next;
      });
    },
    [favStorageKey],
  );

  const handleSaveCurrentRecipe = useCallback(() => {
    const count = userRecipes.length + 1;
    const effectVal = String(params.effect ?? def.shortName);
    const nextRecipe: SavedUserRecipe = {
      id: `user_${Date.now()}`,
      name: `Receta #${count}`,
      subtitle: `${effectVal} · guardada`,
      accent: def.accent,
      params: { ...params },
    };
    setUserRecipes((prev) => {
      const next = [nextRecipe, ...prev].slice(0, 24);
      writeJsonStorage(recipeStorageKey, next);
      return next;
    });
    engine.reportNotice(`"${nextRecipe.name}" guardada en Recetas.`, false);
  }, [def.accent, def.shortName, engine, params, recipeStorageKey, userRecipes.length]);

  const handleDeleteUserRecipe = useCallback(
    (id: string) => {
      setUserRecipes((prev) => {
        const next = prev.filter((r) => r.id !== id);
        writeJsonStorage(recipeStorageKey, next);
        return next;
      });
    },
    [recipeStorageKey],
  );

  const isBusyRef = useRef(false);

  const stageColumnRef = useRef<HTMLElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrubRef = useRef<HTMLInputElement | null>(null);
  const progressClockRef = useRef<HTMLSpanElement | null>(null);
  const telemetryRef = useRef<HTMLSpanElement | null>(null);

  const { isFullscreen, toggleFullscreen } = useStageFullscreen(stageColumnRef);

  const galleryControl = useMemo(() => {
    for (const c of def.controls) {
      if (c.kind === 'select' && c.options.length >= 16 && c.options.some((o) => Boolean(o.group))) {
        return c;
      }
    }
    return null;
  }, [def.controls]);

  const handleShuffleStyle = useCallback(() => {
    if (!galleryControl || isBusyRef.current) return;
    const opts = galleryControl.options;
    if (opts.length === 0) return;
    const pick = opts[Math.floor(Math.random() * opts.length)];
    engine.updateParam(galleryControl.key, pick.value);
    engine.reportNotice(`Estilo aleatorio: ${pick.label.split(' (')[0]}`, false);
  }, [engine, galleryControl]);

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
      .map((g) => {
        const gDisplay = trLabText(g.name, locale).toLowerCase();
        return {
          name: g.name,
          items: q
            ? g.items.filter((item) => {
                const labelDisplay = trLabText(item.label, locale).toLowerCase();
                return (
                  labelDisplay.includes(q) ||
                  item.label.toLowerCase().includes(q) ||
                  item.value.toLowerCase().includes(q) ||
                  gDisplay.includes(q) ||
                  g.name.toLowerCase().includes(q)
                );
              })
            : g.items,
        };
      })
      .filter((g) => g.items.length > 0);
  }, [galleryGroups, galleryCategory, galleryQuery, locale]);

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
    return engine.subscribeProgress((p) => {
      const maxDur = Math.max(0.1, p.duration);
      const pct = p.duration > 0 ? Math.round((p.currentTime / p.duration) * 100) : 0;
      if (scrubRef.current) {
        scrubRef.current.max = String(maxDur);
        scrubRef.current.value = String(p.currentTime);
        const fill = rangeFillStyle(p.currentTime, 0, maxDur) as { '--range-pct'?: string };
        scrubRef.current.style.setProperty('--range-pct', fill['--range-pct'] ?? '0.0%');
      }
      if (progressClockRef.current) {
        progressClockRef.current.textContent = `${pct}% · ${formatTimeSec(p.currentTime)}/${formatTimeSec(p.duration)}`;
      }
      if (telemetryRef.current) {
        telemetryRef.current.textContent =
          p.phaseLabel === 'Sin imagen' ? tx('Esperando imagen') : td(p.phaseLabel);
      }
    });
  }, [engine, locale, tx, td]);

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
        label: f.name || tx('la nueva imagen'),
        execute: () => engine.loadImageFile(f),
      }),
    [engine, requestAction, tx],
  );

  const onDropUrl = useCallback(
    (u: string) =>
      requestAction({
        kind: 'replace',
        label: tx('el enlace nuevo'),
        execute: () => engine.loadImageUrl(u),
      }),
    [engine, requestAction, tx],
  );

  const { isDraggingOver, dropError, clearDropError } = useGlobalImageDrop({
    enabled: !pendingAction,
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
          label: tx('imagen del portapapeles'),
          execute: () => engine.loadImageFile(file),
        });
      },
      onUrl: (clipUrl) =>
        requestAction({
          kind: 'replace',
          label: tx('enlace del portapapeles'),
          execute: () => engine.loadImageUrl(clipUrl),
        }),
      onError: (msg) => engine.reportNotice(msg, true),
    });
  }, [engine, requestAction, snapshot.exporting]);

  const handleResetParams = useCallback(() => {
    if (snapshot.exporting || snapshot.isPreparing) return;
    const patch: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(def.defaultParams)) {
      if (params[k] !== v) patch[k] = v;
    }
    if (Object.keys(patch).length > 0) {
      engine.updateParams(patch);
      engine.reportNotice('Ajustes restablecidos a los valores base.', false);
    } else {
      engine.reportNotice('Ya están en los valores base.', false);
    }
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

  const hasCanvasMode = useMemo(
    () => def.controls.some((c) => c.key === 'canvasMode'),
    [def.controls],
  );
  const isDirectMode = Boolean(
    hasCanvasMode && String(params.canvasMode ?? 'direct') !== 'reel',
  );
  const useNaturalFrame = Boolean(
    snapshot.directAspect &&
      snapshot.directAspect > 0 &&
      !snapshot.compareOriginal &&
      snapshot.activeViewTab !== 'original',
  );

  const frameAspect = useNaturalFrame
    ? { w: snapshot.directAspect!, h: 1 }
    : config.aspect === '16:9'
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

  const isExporting = snapshot.exporting;
  const isBusy = snapshot.exporting || snapshot.isPreparing;
  isBusyRef.current = isBusy;

  usePlaybackSpaceShortcut({
    enabled: !isBusy && snapshot.hasGenerated && !pendingAction,
    onTogglePlay: () => engine.togglePlay(),
  });
  const hasChanges = snapshot.hasGenerated && snapshot.needsRegenerate;

  const showEngineFeedback =
    Boolean(snapshot.urlFeedback) && !snapshot.urlFeedback.startsWith('Cargando');
  const toastMessage = dropError || (showEngineFeedback ? snapshot.urlFeedback : '');
  const toastIsError = Boolean(dropError) || (showEngineFeedback && snapshot.urlFeedbackError);

  const renderSelectOptions = (options: ReadonlyArray<LabControlOption>) => {
    const hasGroups = options.some((o) => Boolean(o.group));
    if (!hasGroups) {
      return options.map((o) => (
        <option key={o.value} value={o.value}>
          {tx(o.label)}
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
      <optgroup key={g.name} label={tx(g.name)}>
        {g.items.map((o) => (
          <option key={o.value} value={o.value}>
            {tx(o.label)}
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
        <div className="studio-field-stack" key={ctrl.key}>
          <label className="studio-field-label" htmlFor={`${def.id}_${ctrl.key}`}>
            {td(ctrl.label)}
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
      const readout = ctrl.format ? ctrl.format(numVal) : `${numVal}${ctrl.unit || ''}`;
      const defVal =
        typeof def.defaultParams[ctrl.key] === 'number' ? (def.defaultParams[ctrl.key] as number) : null;
      return (
        <div className="macos-slider-group" key={ctrl.key}>
          <div className="macos-slider-head">
            <label htmlFor={`${def.id}_${ctrl.key}`}>{td(ctrl.label)}</label>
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
            disabled={isExporting}
            title={defVal !== null ? tx('Doble clic para restablecer') : undefined}
            value={numVal}
            onDoubleClick={() => {
              if (!isExporting && defVal !== null) engine.updateParam(ctrl.key, defVal);
            }}
            onChange={(e) => engine.updateParam(ctrl.key, parseFloat(e.target.value))}
          />
        </div>
      );
    }
    if (ctrl.kind === 'text') {
      return (
        <div className="studio-field-stack" key={ctrl.key}>
          <label className="studio-field-label" htmlFor={`${def.id}_${ctrl.key}`}>
            {td(ctrl.label)}
          </label>
          <input
            id={`${def.id}_${ctrl.key}`}
            type="text"
            className="macos-input"
            disabled={isBusy}
            placeholder={ctrl.placeholder ? tx(ctrl.placeholder) : undefined}
            value={String(val ?? '')}
            onChange={(e) => engine.updateParam(ctrl.key, e.target.value)}
          />
        </div>
      );
    }
    if (ctrl.kind === 'toggle') {
      return (
        <label className="macos-toggle-row" key={ctrl.key}>
          <span>{td(ctrl.label)}</span>
          <span className="macos-switch">
            <input
              type="checkbox"
              disabled={isBusy}
              checked={Boolean(val)}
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
          {td(ctrl.label)}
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

  return (
    <div
      className={`study-workspace study-3d study-${def.id}`}
      style={{ '--study-accent': def.accent } as React.CSSProperties}
    >
      <div className={shellClasses}>
        {isDraggingOver && (
          <div className="global-drop-overlay" aria-hidden="true">
            <div className="global-drop-box">
              <strong>{td(`Suelta tu imagen en ${def.displayName}`)}</strong>
              <span>{tx('PNG, JPG, WebP, SVG o imagen arrastrada del navegador')}</span>
            </div>
          </div>
        )}
        {toastMessage && (
          <div
            className={`drop-error-toast ${toastIsError ? '' : 'is-success'}`}
            role={toastIsError ? 'alert' : 'status'}
            aria-live={toastIsError ? 'assertive' : 'polite'}
            onClick={() => {
              clearDropError();
              if (showEngineFeedback) engine.reportNotice('', false);
            }}
          >
            <span>{td(toastMessage)}</span>
            <button
              type="button"
              className="drop-error-toast-close"
              aria-label={tx('Cerrar notificación')}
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

        {/* UNIFIED LEFT INSPECTOR — identical pixel position across ALL 12 labs */}
        <StudioInspectorShell
          studyId={def.studyId}
          displayName={def.displayName}
          badge={td(def.badge)}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          showSourceDot={!snapshot.hasImage}
          onReset={handleResetParams}
          isBusy={isBusy}
          hasSource={snapshot.hasImage}
          exporting={snapshot.exporting}
          exportProgress={snapshot.exportProgress}
          videoFormat={videoFormat}
          onChangeVideoFormat={setVideoFormat}
          onExportPng={() => engine.exportPng()}
          onExportGif={() => void engine.startOrAbortGifExport()}
          onExportVideo={() => void engine.startOrAbortVideoExport(videoFormat)}
          extraExports={def.extraExports?.map((ex) => ({ ...ex, label: tx(ex.label) }))}
          onExtraExport={(id) => engine.exportExtra(id)}
          footerDot={!snapshot.hasImage ? 'idle' : hasChanges ? 'dirty' : 'ready'}
          footerMeta={
            !snapshot.hasImage
              ? tx('Sin imagen')
              : snapshot.isPreparing
                ? tx('Procesando…')
                : hasChanges
                  ? tx('Cambios pendientes')
                  : snapshot.summaryMeta
                    ? td(snapshot.summaryMeta)
                    : tx('Listo')
          }
          footerRight={snapshot.duration > 0 ? formatTimeSec(snapshot.duration) : undefined}
          footerCta={
            <button
              type="button"
              className={`macos-cta-btn macos-w-full ${hasChanges ? 'is-dirty' : 'is-primary'}`}
              disabled={!snapshot.hasImage || isBusy}
              onClick={() => engine.generateSimulation()}
            >
              {snapshot.isPreparing
                ? tx('Procesando…')
                : hasChanges
                  ? tx('Actualizar animación')
                  : tx(def.generateLabel)}
            </button>
          }
        >
          <div className={activeTab === 'source' ? undefined : 'studio-tab-hidden'}>
            <StudioSourceSection
              hasImage={snapshot.hasImage}
              imageName={tx(snapshot.imageName)}
              imageDims={snapshot.imageDims}
              summaryMeta={td(snapshot.summaryMeta)}
              thumbUrl={snapshot.sourceThumbUrl}
              isBusy={isBusy}
              isDragOver={isDraggingOver}
              fileInputId={`${fileInputId}_panel`}
              urlInputId={urlInputId}
              urlFeedback={td(snapshot.urlFeedback)}
              urlFeedbackError={snapshot.urlFeedbackError}
              presets={def.presets.map((p) => ({ id: p.id, label: tx(p.label) }))}
              activePresetId={snapshot.activePresetId}
              onLoadFile={onDropFile}
              onLoadUrl={onDropUrl}
              onPasteClipboard={() => void handlePaste()}
              onSelectPreset={(id) => {
                const p = def.presets.find((item) => item.id === id);
                requestAction({
                  kind: 'replace',
                  label: td(`ejemplo "${p?.label || id}"`),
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
                  {tx('Encuadre')}
                </label>
                <div className="macos-select-wrap">
                  <select
                    id={`${def.id}Fit`}
                    className="macos-select"
                    disabled={isBusy}
                    value={config.fitMode}
                    onChange={(e) => engine.updateConfig({ fitMode: e.target.value as SharedImageFitMode })}
                  >
                    <option value="cover">{tx('Llenar')}</option>
                    <option value="contain">{tx('Ajustar')}</option>
                    <option value="stretch">{tx('Estirar')}</option>
                  </select>
                </div>
              </div>
              <div className="studio-field-stack">
                <label className="studio-field-label" htmlFor={`${def.id}SlabAspect`}>
                  {tx('Proporción')}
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
                    <option value="auto">{tx('Auto (según imagen)')}</option>
                    <option value="1:1">{tx('Cuadrado (1:1)')}</option>
                    <option value="4:5">{tx('Retrato (4:5)')}</option>
                    <option value="3:4">{tx('Póster (3:4)')}</option>
                    <option value="4:3">{tx('Clásico (4:3)')}</option>
                    <option value="16:9">{tx('Panorámico (16:9)')}</option>
                  </select>
                </div>
              </div>
              <div className="macos-slider-group">
                <div className="macos-slider-head">
                  <label htmlFor={`${def.id}Zoom`}>{tx('Zoom de imagen')}</label>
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
                  disabled={isExporting}
                  value={config.imageZoom}
                  onDoubleClick={() => {
                    if (!isExporting) engine.updateConfig({ imageZoom: 1 });
                  }}
                  onChange={(e) => engine.updateConfig({ imageZoom: parseFloat(e.target.value) })}
                />
              </div>
            </StudioSourceSection>
          </div>

          {activeTab === 'motor' && (
            <>
              {!snapshot.hasImage && (
                <div className="macos-section" style={{ paddingBottom: 12 }}>
                  <div
                    className="macos-dropzone"
                    role="button"
                    tabIndex={0}
                    style={{ padding: '12px 10px' }}
                    onClick={() => document.getElementById(fileInputId)?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        document.getElementById(fileInputId)?.click();
                      }
                    }}
                  >
                    <p className="macos-dropzone-title" style={{ fontSize: 11.5 }}>
                      {tx('Carga una imagen para empezar')}
                    </p>
                    <p className="macos-dropzone-hint">{tx('Clic aquí, arrastra o Cmd/Ctrl+V')}</p>
                  </div>
                </div>
              )}

              <StudioAccordion
                title={tx('Parámetros base')}
                meta={`${primaryControls.filter((c) => !c.visibleWhen || c.visibleWhen(params)).length}`}
                open={openStyle}
                onToggle={() => setOpenStyle((v) => !v)}
              >
                {primaryControls.map(renderControl)}
              </StudioAccordion>

              {visibleToggles.length > 0 && (
                <StudioAccordion
                  title={tx('Opciones')}
                  meta={`${visibleToggles.length}`}
                  open={openToggles}
                  onToggle={() => setOpenToggles((v) => !v)}
                >
                  <div className="macos-toggle-group">{visibleToggles.map(renderControl)}</div>
                </StudioAccordion>
              )}

              {visiblePostFx.length > 0 && (
                <StudioAccordion
                  title={tx('Post-FX CRT')}
                  meta={td(`${visiblePostFx.length} capas`)}
                  open={openPostFx}
                  onToggle={() => setOpenPostFx((v) => !v)}
                >
                  {visiblePostFx.map(renderControl)}
                </StudioAccordion>
              )}
            </>
          )}

          {activeTab === 'scene' && (
            <>
              <StudioAccordion
                title={tx('Textos en video')}
                open={openText}
                onToggle={() => setOpenText((v) => !v)}
              >
                {isDirectMode ? (
                  <p className="macos-caption" style={{ margin: 0 }}>
                    {locale === 'en' ? (
                      <>
                        In <strong>Image only</strong> mode no headlines or watermark are added. Switch to{' '}
                        <strong>Reel format</strong> if you want to export with overlays.
                      </>
                    ) : (
                      <>
                        En modo <strong>Solo imagen</strong> no se añaden títulos ni marca de agua. Cambia a{' '}
                        <strong>Formato Reel</strong> si quieres exportarlo con cabeceras.
                      </>
                    )}
                  </p>
                ) : (
                  <>
                    <div className="studio-field-stack">
                      <label className="studio-field-label" htmlFor={`${def.id}TopText`}>
                        {tx('Pregunta superior')}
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
                        {tx('Marca de agua')}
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
                    <label className="macos-toggle-row">
                      <span>{tx('Mostrar contadores y %')}</span>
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
                  </>
                )}
              </StudioAccordion>

              <StudioAccordion
                title={tx('Colores y apariencia')}
                meta={config.sceneBgColor === 'auto' ? 'Auto' : config.sceneBgColor.toUpperCase()}
                open={openColors}
                onToggle={() => setOpenColors((v) => !v)}
              >
                <StudioColorAutoRow
                  label={tx('Fondo del escenario')}
                  value={config.sceneBgColor}
                  fallbackHex="#0e1118"
                  swatches={['#0b0c10', '#18181b', '#ebe6dc', '#f8fafc', '#10211d']}
                  disabled={isBusy}
                  onChange={(sceneBgColor) => engine.updateConfig({ sceneBgColor })}
                />
                {!isDirectMode && (
                  <>
                    <StudioColorAutoRow
                      label={tx('Color de letras')}
                      value={config.overlayTextColor}
                      fallbackHex="#ffffff"
                      swatches={['#ffffff', '#111827', '#fef08a', '#38bdf8', '#34d399']}
                      disabled={isBusy}
                      onChange={(overlayTextColor) => engine.updateConfig({ overlayTextColor })}
                    />
                    <StudioColorAutoRow
                      label={tx('Contorno de texto')}
                      value={config.overlayStrokeColor}
                      fallbackHex="#000000"
                      swatches={['#000000', '#1e293b', '#ffffff']}
                      disabled={isBusy}
                      onChange={(overlayStrokeColor) => engine.updateConfig({ overlayStrokeColor })}
                    />
                    <StudioColorAutoRow
                      label={tx('Acento de revelado')}
                      value={config.overlayAccentColor}
                      fallbackHex="#fde047"
                      swatches={['#fde047', '#38bdf8', '#34d399', '#fb7185', '#f97316']}
                      disabled={isBusy}
                      onChange={(overlayAccentColor) => engine.updateConfig({ overlayAccentColor })}
                    />
                  </>
                )}
              </StudioAccordion>

              <StudioAccordion
                title={tx('Ritmo y audio')}
                meta={`${config.animSpeed.toFixed(1)}×`}
                open={openAudio}
                onToggle={() => setOpenAudio((v) => !v)}
              >
                <div className="macos-slider-group">
                  <div className="macos-slider-head">
                    <label htmlFor={`${def.id}Speed`}>{tx('Velocidad')}</label>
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
                    disabled={isExporting}
                    value={config.animSpeed}
                    onDoubleClick={() => {
                      if (!isExporting) engine.updateConfig({ animSpeed: 1.0 });
                    }}
                    onChange={(e) => engine.updateConfig({ animSpeed: parseFloat(e.target.value) })}
                  />
                </div>
                <div className="macos-slider-group">
                  <div className="macos-slider-head">
                    <label htmlFor={`${def.id}Hold`}>{tx('Pausa final')}</label>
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
                    disabled={isExporting}
                    value={config.revealHoldSec}
                    onDoubleClick={() => {
                      if (!isExporting) engine.updateConfig({ revealHoldSec: def.defaultHoldSec });
                    }}
                    onChange={(e) => engine.updateConfig({ revealHoldSec: parseFloat(e.target.value) })}
                  />
                </div>
                <div className="macos-slider-group">
                  <div className="macos-slider-head">
                    <label htmlFor={`${def.id}Vol`}>{tx('Volumen ASMR')}</label>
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
                    disabled={isExporting}
                    value={config.soundVol}
                    onDoubleClick={() => {
                      if (!isExporting) engine.updateConfig({ soundVol: def.defaultSoundVol });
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
                  {tx('Probar sonido final')}
                </button>
              </StudioAccordion>
            </>
          )}
        </StudioInspectorShell>

        <main ref={stageColumnRef} className={`stage-column ${isFullscreen ? 'is-stage-fullscreen' : ''}`}>
          <div className="stage-main">
            <header className="stage-topbar macos-stage-bar">
              <div className="stage-topbar-left">
                <div className="macos-seg" role="tablist" aria-label={tx('Vistas del flujo')}>
                  {(
                    [
                      { id: 'original', label: tx('Original') },
                      { id: 'preview', label: tx('Vista previa') },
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

                {hasCanvasMode && (
                  <div className="macos-seg" role="group" aria-label={tx('Modo de lienzo')}>
                    <button
                      type="button"
                      disabled={snapshot.exporting}
                      aria-pressed={isDirectMode}
                      title={tx('Edita la imagen directamente en su proporción real')}
                      className={`macos-seg-btn ${isDirectMode ? 'is-active' : ''}`}
                      onClick={() => engine.updateParam('canvasMode', 'direct')}
                    >
                      {tx('Solo imagen')}
                    </button>
                    <button
                      type="button"
                      disabled={snapshot.exporting}
                      aria-pressed={!isDirectMode}
                      title={tx('Formato vertical/cuadrado/horizontal con títulos y marca')}
                      className={`macos-seg-btn ${!isDirectMode ? 'is-active' : ''}`}
                      onClick={() => engine.updateParam('canvasMode', 'reel')}
                    >
                      {tx('Reel')}
                    </button>
                  </div>
                )}

                {!isDirectMode && (
                  <div className="macos-seg" role="group" aria-label={tx('Formato del video')}>
                    {ASPECT_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={snapshot.exporting}
                        aria-pressed={config.aspect === opt.id}
                        title={tx(opt.title)}
                        className={`macos-seg-btn ${config.aspect === opt.id ? 'is-active' : ''}`}
                        onClick={() => engine.updateConfig({ aspect: opt.id })}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {snapshot.hasImage && snapshot.activeViewTab === 'preview' && (
                  <button
                    type="button"
                    disabled={snapshot.exporting}
                    aria-pressed={snapshot.compareOriginal}
                    className={`macos-btn macos-btn-xs ${snapshot.compareOriginal ? 'is-active' : ''}`}
                    onClick={() => engine.toggleCompareOriginal()}
                  >
                    {snapshot.compareOriginal ? tx('Comparando') : tx('Comparar')}
                  </button>
                )}
              </div>

              <div className="stage-stats-row">
                <span ref={telemetryRef} className="macos-stage-telemetry" />
                {galleryControl && galleryCollapsed && (
                  <button
                    type="button"
                    className="macos-btn macos-btn-xs studio-gallery-reopen"
                    title={tx('Mostrar galería de estilos')}
                    onClick={() => setGalleryCollapsed(false)}
                  >
                    {td(`Estilos (${galleryControl.options.length})`)}
                  </button>
                )}
              </div>
            </header>

            <div
              ref={viewportRef}
              data-aspect={useNaturalFrame ? 'natural' : config.aspect}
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
                <div className="mask-tools-pill macos-hud-pill" role="toolbar" aria-label={tx('Herramientas de vista previa')}>
                  <div className="macos-seg">
                    <button
                      type="button"
                      disabled={snapshot.isPreparing}
                      aria-pressed={snapshot.previewTool === 'eyedropper'}
                      className={`macos-seg-btn ${snapshot.previewTool === 'eyedropper' ? 'is-active' : ''}`}
                      onClick={() => engine.setPreviewTool('eyedropper')}
                    >
                      <EyedropperIcon size={12} />
                      <span>{tx('Borrar color')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={snapshot.isPreparing}
                      aria-pressed={snapshot.previewTool === 'move'}
                      className={`macos-seg-btn ${snapshot.previewTool === 'move' ? 'is-active' : ''}`}
                      onClick={() => engine.setPreviewTool('move')}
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
                    className={`macos-btn macos-btn-xs ${hasChanges ? 'is-warning' : 'is-accent'}`}
                    onClick={() => engine.generateSimulation()}
                  >
                    <PlayIcon size={11} />
                    <span>{hasChanges ? tx('Actualizar') : tx('Animar')}</span>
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
                  <h2 className="overlay-title">{tx(def.emptyTitle)}</h2>
                  <p className="overlay-desc">{tx(def.emptyDescription)}</p>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <button
                      type="button"
                      className="macos-btn is-accent"
                      onClick={() => document.getElementById(fileInputId)?.click()}
                    >
                      {tx('Seleccionar imagen…')}
                    </button>
                    <button
                      type="button"
                      className="macos-btn"
                      onClick={() => {
                        const first = def.presets[0];
                        if (first) engine.loadPreset(first.id);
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
                      aria-label={showOriginPip ? tx('Minimizar referencia original') : tx('Mostrar referencia original')}
                      title={showOriginPip ? tx('Minimizar referencia') : tx('Mostrar referencia')}
                      onClick={() => setShowOriginPip((v) => !v)}
                    >
                      {showOriginPip ? '−' : '+'}
                    </button>
                  </div>
                  {showOriginPip && (
                    <button
                      type="button"
                      className="origin-pip-frame"
                      aria-label={tx('Ver imagen original en grande')}
                      title={tx('Ver imagen original')}
                      onClick={() => engine.setViewTab('original')}
                    >
                      <img src={snapshot.sourceThumbUrl} alt={tx('Referencia')} draggable={false} />
                    </button>
                  )}
                </div>
              )}

              <div className="workspace-zoom-hud" aria-label={tx('Controles de zoom del área de trabajo')}>
                {(Math.abs(zoom - 1) > 0.01 || Math.hypot(pan.x, pan.y) > 2) && (
                  <button type="button" className="zoom-hud-reset" onClick={resetViewport}>
                    {tx('Centrar')}
                  </button>
                )}
                <button type="button" className="zoom-hud-btn" onClick={() => stepZoom(1 / 1.15)} aria-label={tx('Alejar')}>
                  −
                </button>
                <button
                  type="button"
                  className="zoom-hud-readout"
                  aria-label={td(`Restablecer zoom (${Math.round(zoom * 100)}%)`)}
                  title={tx('Clic para restablecer vista (100%)')}
                  onClick={resetViewport}
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  className="zoom-hud-btn"
                  onClick={() => stepZoom(1.15)}
                  aria-label={tx('Acercar')}
                >
                  +
                </button>
              </div>
            </div>
          </div>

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
                disabled={isBusy || !snapshot.hasGenerated}
                aria-label={tx('Reiniciar')}
                onClick={() => engine.restart()}
              >
                <RestartIcon size={13} />
              </button>
              <button
                type="button"
                className="btn btn-icon-label"
                disabled={isBusy || !snapshot.hasGenerated}
                aria-label={tx('Ir al final')}
                onClick={() => engine.finishRevealNow()}
              >
                <SkipEndIcon size={13} />
              </button>
              <button
                type="button"
                aria-pressed={config.loopPlayback}
                aria-label={config.loopPlayback ? tx('Desactivar bucle') : tx('Activar bucle')}
                title={config.loopPlayback ? tx('Bucle activo') : tx('Activar bucle')}
                className={`btn btn-icon-label btn-loop ${config.loopPlayback ? 'is-loop-on' : 'is-loop-off'}`}
                disabled={isBusy}
                onClick={() => engine.toggleLoop()}
              >
                <LoopIcon size={13} />
                <span>{tx('Bucle')}</span>
              </button>
              <button
                type="button"
                aria-pressed={config.soundEnabled}
                aria-label={config.soundEnabled ? tx('Silenciar audio') : tx('Activar audio')}
                title={config.soundEnabled ? tx('Audio activo') : tx('Audio silenciado')}
                className={`btn btn-icon-label btn-sound ${config.soundEnabled ? 'is-sound-on' : 'is-sound-off'}`}
                disabled={isBusy}
                onClick={() => engine.toggleSound()}
              >
                <SoundIcon enabled={config.soundEnabled} size={13} />
                <span>{config.soundEnabled ? tx('Audio') : tx('Mudo')}</span>
              </button>
            </div>

            <div className="scrub-wrap">
              <input
                ref={scrubRef}
                type="range"
                className="macos-range"
                min={0}
                step={0.02}
                defaultValue={0}
                disabled={isExporting || !snapshot.hasGenerated}
                aria-label={tx('Progreso de animación')}
                onChange={(e) => engine.seek(parseFloat(e.target.value))}
              />
              <span ref={progressClockRef} className="progress-mono" />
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
              <button
                type="button"
                className="btn"
                disabled={isBusy || !snapshot.hasImage}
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
                disabled={isBusy || !snapshot.hasImage}
                onChange={(e) => setVideoFormat(e.target.value as SharedVideoFormat)}
              >
                <option value="mp4">MP4</option>
                <option value="mov">MOV</option>
                <option value="webm">WebM</option>
              </select>
              <button
                type="button"
                className="btn btn-export-primary"
                disabled={!snapshot.hasImage || (snapshot.isPreparing && !snapshot.exporting)}
                title={snapshot.exporting ? tx('Clic para cancelar') : td(`Exportar ${videoFormat.toUpperCase()}`)}
                onClick={() => void engine.startOrAbortVideoExport(videoFormat)}
              >
                <span className={`record-dot ${snapshot.exporting ? 'is-recording' : ''}`} aria-hidden="true" />
                <span>
                  {snapshot.exporting
                    ? `${snapshot.exportProgress}%`
                    : tx('Exportar')}
                </span>
              </button>
              <button
                type="button"
                className={`btn btn-icon-label ${isFullscreen ? 'is-sound-on' : ''}`}
                aria-pressed={isFullscreen}
                aria-label={isFullscreen ? tx('Salir de pantalla completa') : tx('Pantalla completa')}
                title={isFullscreen ? tx('Salir de pantalla completa (Esc)') : tx('Pantalla completa')}
                onClick={toggleFullscreen}
              >
                <FullscreenIcon active={isFullscreen} size={13} />
                {isFullscreen && <span>{tx('Salir')}</span>}
              </button>
            </div>
          </footer>
        </main>

        {/* Right-docked searchable visual gallery (Explore / Favorites / Recipes + live thumbnails) */}
        {galleryControl && !galleryCollapsed && (
          <aside className="studio-gallery-pane" aria-label={td(`Estilos de ${def.displayName}`)}>
            <div className="studio-gallery-head">
              <span className="studio-gallery-title">
                {tx('Estilos')} <span className="studio-gallery-count">{galleryControl.options.length}</span>
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <button
                  type="button"
                  className="macos-btn macos-btn-xs"
                  disabled={isBusy}
                  title={tx('Probar estilo aleatorio')}
                  onClick={handleShuffleStyle}
                >
                  {tx('Aleatorio')}
                </button>
                <button
                  type="button"
                  className="macos-icon-btn"
                  aria-label={tx('Ocultar galería de estilos')}
                  title={tx('Ocultar galería')}
                  onClick={() => setGalleryCollapsed(true)}
                >
                  <CloseIcon size={12} />
                </button>
              </div>
            </div>

            <div className="studio-gallery-mode-tabs" role="tablist" aria-label={tx('Sección de galería')}>
              <button
                type="button"
                role="tab"
                aria-selected={galleryMode === 'explore'}
                className={`studio-gallery-mode-tab ${galleryMode === 'explore' ? 'is-active' : ''}`}
                onClick={() => setGalleryMode('explore')}
              >
                {tx('Explorar')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={galleryMode === 'favorites'}
                className={`studio-gallery-mode-tab ${galleryMode === 'favorites' ? 'is-active' : ''}`}
                onClick={() => setGalleryMode('favorites')}
              >
                ★ {favorites.length}
              </button>
              {def.recipes && def.recipes.length > 0 && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={galleryMode === 'recipes'}
                  className={`studio-gallery-mode-tab ${galleryMode === 'recipes' ? 'is-active' : ''}`}
                  onClick={() => setGalleryMode('recipes')}
                >
                  {tx('Recetas')}
                </button>
              )}
            </div>

            {galleryMode !== 'recipes' && (
              <>
                <div className="studio-gallery-search-wrap">
                  <svg className="studio-gallery-search-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="11" cy="11" r="7" />
                    <path d="M20 20l-3.5-3.5" />
                  </svg>
                  <input
                    type="text"
                    className="studio-gallery-search"
                    placeholder={tx('Buscar efecto o categoría…')}
                    aria-label={tx('Buscar efecto')}
                    value={galleryQuery}
                    onChange={(e) => setGalleryQuery(e.target.value)}
                  />
                  {galleryQuery && (
                    <button
                      type="button"
                      className="studio-gallery-search-clear"
                      aria-label={tx('Limpiar búsqueda')}
                      onClick={() => setGalleryQuery('')}
                    >
                      <CloseIcon size={11} />
                    </button>
                  )}
                </div>

                {galleryMode === 'explore' && (
                  <div className="studio-gallery-cats" role="tablist" aria-label={tx('Categorías')}>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={galleryCategory === 'ALL'}
                      className={`studio-gallery-cat-chip ${galleryCategory === 'ALL' ? 'is-active' : ''}`}
                      onClick={() => setGalleryCategory('ALL')}
                    >
                      {tx('Todo')}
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
                        {tx(g.name)}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            <div className="studio-gallery-scroll">
              {galleryMode === 'recipes' && def.recipes ? (
                <div className="studio-recipes-list">
                  <button
                    type="button"
                    className="macos-btn macos-w-full is-accent"
                    disabled={isBusy}
                    onClick={handleSaveCurrentRecipe}
                  >
                    {tx('+ Guardar configuración actual')}
                  </button>
                  {userRecipes.length > 0 && (
                    <>
                      <div className="studio-gallery-group-label">
                        <span>{tx('Mis recetas')}</span>
                        <span>{userRecipes.length}</span>
                      </div>
                      {userRecipes.map((rec) => {
                        const rName = td(rec.name);
                        const rSub = td(rec.subtitle);
                        return (
                          <div key={rec.id} className="studio-recipe-card" style={{ borderLeftColor: rec.accent }}>
                            <button
                              type="button"
                              className="studio-recipe-apply"
                              disabled={isBusy}
                              onClick={() => {
                                engine.updateParams(sanitizeRecipeParams(rec.params, def.defaultParams));
                                engine.reportNotice(`Receta "${rec.name}" aplicada.`, false);
                              }}
                            >
                              <strong>{rName}</strong>
                              <span>{rSub}</span>
                            </button>
                            <button
                              type="button"
                              className="studio-recipe-del"
                              aria-label={td(`Eliminar ${rName}`)}
                              onClick={() => handleDeleteUserRecipe(rec.id)}
                            >
                              <CloseIcon size={11} />
                            </button>
                          </div>
                        );
                      })}
                    </>
                  )}
                  <div className="studio-gallery-group-label">
                    <span>{tx('Recetas curadas')}</span>
                    <span>{def.recipes.length}</span>
                  </div>
                  {def.recipes.map((rec) => (
                    <div key={rec.id} className="studio-recipe-card" style={{ borderLeftColor: rec.accent }}>
                      <button
                        type="button"
                        className="studio-recipe-apply"
                        disabled={isBusy}
                        onClick={() => {
                          engine.updateParams(rec.params);
                          engine.reportNotice(`Receta "${rec.name}" aplicada.`, false);
                        }}
                      >
                        <strong>{tx(rec.name)}</strong>
                        <span>{tx(rec.subtitle)}</span>
                      </button>
                    </div>
                  ))}
                </div>
              ) : (() => {
                const groupsToShow =
                  galleryMode === 'favorites'
                    ? filteredGalleryGroups
                        .map((g) => ({ ...g, items: g.items.filter((it) => favorites.includes(it.value)) }))
                        .filter((g) => g.items.length > 0)
                    : filteredGalleryGroups;

                if (groupsToShow.length === 0) {
                  return (
                    <p className="macos-caption" style={{ textAlign: 'center', paddingTop: 20 }}>
                      {galleryMode === 'favorites'
                        ? tx('Pulsa ★ en cualquier estilo para guardarlo aquí.')
                        : td(`Sin resultados para "${galleryQuery}"`)}
                    </p>
                  );
                }

                const srcCanvas = engine.getSourcePreviewCanvas();
                return groupsToShow.map((g) => {
                  const gLabel = tx(g.name);
                  return (
                    <div key={g.name}>
                      <div className="studio-gallery-group-label">
                        <span>{gLabel}</span>
                        <span>{g.items.length}</span>
                      </div>
                      <div className="studio-gallery-grid">
                        {g.items.map((opt) => {
                          const active = activeGalleryVal === opt.value;
                          const isFav = favorites.includes(opt.value);
                          const localizedLabel = tx(opt.label);
                          const shortTitle = localizedLabel.split(' (')[0];
                          const subMatch = localizedLabel.match(/\(([^)]+)\)/);
                          return (
                            <div
                              key={opt.value}
                              className={`studio-gallery-tile-wrap ${active ? 'is-active' : ''}`}
                            >
                              <button
                                type="button"
                                disabled={isBusy}
                                aria-pressed={active}
                                className={`studio-gallery-tile ${active ? 'is-active' : ''} ${def.renderStyleThumb ? 'has-thumb' : ''}`}
                                title={localizedLabel}
                                onClick={() => engine.updateParam(galleryControl.key, opt.value)}
                              >
                                {def.renderStyleThumb && (
                                  <StyleGalleryThumb
                                    effectId={opt.value}
                                    sourceCanvas={srcCanvas}
                                    params={params}
                                    sourceSeq={snapshot.sourceSeq}
                                    renderThumb={def.renderStyleThumb}
                                  />
                                )}
                                <span className="studio-gallery-tile-meta">
                                  <span className="studio-gallery-tile-name">{shortTitle}</span>
                                  <span className="studio-gallery-tile-sub">{subMatch ? subMatch[1] : gLabel}</span>
                                </span>
                              </button>
                              <button
                                type="button"
                                className={`studio-gallery-fav ${isFav ? 'is-fav' : ''}`}
                                aria-label={isFav ? td(`Quitar ${shortTitle} de favoritos`) : td(`Guardar ${shortTitle} en favoritos`)}
                                title={isFav ? tx('Quitar de favoritos') : tx('Añadir a favoritos')}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleFavorite(opt.value);
                                }}
                              >
                                {isFav ? '★' : '☆'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </aside>
        )}
      </div>

      <ConfirmReplaceModal
        pending={pendingAction}
        currentImageName={tx(snapshot.imageName)}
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
