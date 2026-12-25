import React, { useCallback, useRef, useState } from 'react';
import {
  STUDY_CATALOG,
  STUDY_CATEGORIES,
  STUDIO_BRAND,
  type SharedSourcePayload,
  type StudyCategory,
  type StudyId,
} from '../config/brand';
import { CloseIcon, STUDY_ACCENT_GRADIENT, STUDY_ICON_INK, StudyLogoIcon } from '../shared/brandIcons';
import {
  cloneSourceToCanvas,
  readClipboardImageOrUrl,
  unwrapClientImageUrl,
} from '../shared/dropHelper';
import type { ResolvedTheme } from '../shared/theme';
import { useGlobalImageDrop } from '../shared/useGlobalImageDrop';
import { PrismAmbientCanvas } from './PrismAmbientCanvas';
import { StudyCardPreview } from './StudyCardPreview';

interface HubLandingProps {
  resolvedTheme: ResolvedTheme;
  stagedImage: SharedSourcePayload | null;
  stagedThumbUrl: string;
  sessionActiveMap: Record<StudyId, boolean>;
  onStageImage: (payload: SharedSourcePayload) => void;
  onClearStagedImage: () => void;
  onOpenStudy: (studyId: StudyId, withStagedImage: boolean) => void;
}

const MARQUEE_ITEMS: ReadonlyArray<string> = [
  'FOURIER · FFT 2D',
  'PIXELCUT 3D · 16,384 PX',
  'PAINTSTROKE 3D · ÓLEO IMPASTO',
  'SOUNDFUNC · AUDIO A FÓRMULAS',
  'MACROMURAL 3D · ~16,000 CASAS',
  'STRINGART · BASTIDOR ADAPTADO',
  'DICEMOSAIC 3D · BICOLOR 12 TONOS',
  'RUBIKCUBE 3D · CUBO GIGANTE N×N',
  'DOMINOMOSAIC 3D · CASCADA PIRAMIDAL',
  'MATRIXASCII · 105 EFECTOS Y CRT',
  'FLUIDREVEAL · NAVIER-STOKES GPU',
  'PENCILSKETCH · GRAFITO HB–6B',
  'PROCESAMIENTO 100% LOCAL',
];

const PIPELINE_STEPS: ReadonlyArray<{ step: string; title: string; desc: string; tag: string }> = [
  {
    step: '01',
    title: 'Ingesta universal',
    desc: 'Arrastra PNG/JPG/SVG, pega con Cmd/Ctrl+V o ingresa audio vía MP3, WAV, MIDI, captura de pestaña y YouTube.',
    tag: 'IMG · MP3 · MIDI · YT',
  },
  {
    step: '02',
    title: 'Encuadre y análisis',
    desc: 'Adapta proporciones, quita fondos con cuentagotas o recorta fragmentos musicales con detector automático de BPM.',
    tag: 'VISTA PREVIA · DSP',
  },
  {
    step: '03',
    title: 'Síntesis en 12 motores',
    desc: 'Epiciclos, bloques 2ⁿ, óleo, macromurales, hilorama, dados bicolor, cubo Rubik gigante, dominó, 105 efectos ASCII, fluidos, grafito a lápiz y fórmulas.',
    tag: 'WEBGL · 2D · AUDIO',
  },
  {
    step: '04',
    title: 'Salida multiformato',
    desc: 'Ajusta ritmo, pausa final y audio ASMR; exporta en local en 1080p MP4, MOV, WebM, WAV o PNG sin subir archivos.',
    tag: '1080P · AUDIO SYNC',
  },
];

const ASPECT_SPECS: ReadonlyArray<{ ratio: string; name: string; dims: string; w: number; h: number }> = [
  { ratio: '9:16', name: 'Vertical · Reels / Shorts', dims: '1080 × 1920', w: 27, h: 48 },
  { ratio: '1:1', name: 'Cuadrado · Feed Social', dims: '1080 × 1080', w: 38, h: 38 },
  { ratio: '16:9', name: 'Panorámico · YouTube', dims: '1920 × 1080', w: 48, h: 27 },
];

const WORKFLOW_SHORTCUTS: ReadonlyArray<{ num: string; title: string; detail: string; keys: string }> = [
  {
    num: '01',
    title: 'Pegar imagen desde el portapapeles',
    detail: 'Funciona desde el Inicio o dentro de cualquier estudio de imagen activo',
    keys: 'CMD / CTRL + V',
  },
  {
    num: '02',
    title: 'Arrastrar y soltar archivos o URLs',
    detail: 'Compatible con archivos locales o imágenes arrastradas desde otra pestaña',
    keys: 'DRAG & DROP',
  },
  {
    num: '03',
    title: 'Borrado de fondo por cuentagotas',
    detail: 'Haz clic en la Vista previa para eliminar el fondo con tolerancia ajustable',
    keys: 'CUENTAGOTAS',
  },
  {
    num: '04',
    title: 'Visualizador a pantalla completa',
    detail: 'Reproduce la animación en modo cine tanto en escritorio como en móvil',
    keys: 'PANTALLA COMPLETA',
  },
  {
    num: '05',
    title: 'Enviar imagen entre estudios',
    detail: 'Cruza la imagen actual hacia cualquiera de los otros motores de imagen sin perder tu sesión',
    keys: 'ENVIAR IMAGEN ↗',
  },
];

/** Short crisp chips derived directly from brand.ts STUDY_CATALOG (single source of truth). */
function getCardChips(highlights: ReadonlyArray<string>): Array<{ label: string; full: string }> {
  return highlights.slice(0, 3).map((h) => {
    const clean = h.split('(')[0].trim();
    return {
      label: clean.length > 34 ? `${clean.slice(0, 31).trim()}…` : clean,
      full: h,
    };
  });
}

export const HubLanding: React.FC<HubLandingProps> = ({
  resolvedTheme,
  stagedImage,
  stagedThumbUrl,
  sessionActiveMap,
  onStageImage,
  onClearStagedImage,
  onOpenStudy,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const studiesRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [urlVal, setUrlVal] = useState('');
  const [showUrlBar, setShowUrlBar] = useState(false);
  const [activeCategory, setActiveCategory] = useState<'all' | StudyCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredId, setHoveredId] = useState<StudyId | null>(null);

  const normalizedQ = searchQuery.trim().toLowerCase();
  const visibleStudies = STUDY_CATALOG.map((study, index) => ({ study, catalogIndex: index + 1 })).filter(
    ({ study }) => {
      if (activeCategory !== 'all' && study.category !== activeCategory) return false;
      if (!normalizedQ) return true;
      const hi = study.highlights.join(' ').toLowerCase();
      return (
        study.name.toLowerCase().includes(normalizedQ) ||
        study.shortName.toLowerCase().includes(normalizedQ) ||
        study.badge.toLowerCase().includes(normalizedQ) ||
        study.tagline.toLowerCase().includes(normalizedQ) ||
        study.description.toLowerCase().includes(normalizedQ) ||
        hi.includes(normalizedQ)
      );
    },
  );

  const loadSrcAsCanvas = useCallback(
    async (src: string, name: string, crossOrigin = false) => {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        if (crossOrigin) el.crossOrigin = 'anonymous';
        el.onload = () => {
          const w = el.naturalWidth || el.width;
          const h = el.naturalHeight || el.height;
          if (!w || !h) {
            reject(new Error('La imagen no tiene dimensiones válidas.'));
            return;
          }
          resolve(el);
        };
        el.onerror = () => reject(new Error('No se pudo cargar la imagen.'));
        el.src = src;
      });
      onStageImage({ canvas: cloneSourceToCanvas(img), name });
    },
    [onStageImage],
  );

  const handleFile = useCallback(
    async (file: File) => {
      const url = URL.createObjectURL(file);
      try {
        await loadSrcAsCanvas(url, file.name || 'imagen.png', false);
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    [loadSrcAsCanvas],
  );

  const handleUrl = useCallback(
    async (rawUrl: string) => {
      const clean = unwrapClientImageUrl(rawUrl);
      if (!clean) {
        throw new Error('Ingresa un enlace HTTP/HTTPS o data:image válido.');
      }
      if (clean.startsWith('data:image/')) {
        await loadSrcAsCanvas(clean, 'imagen_url.png', false);
        setUrlVal('');
        setShowUrlBar(false);
        return;
      }
      await loadSrcAsCanvas(clean, 'imagen_url.png', true);
      setUrlVal('');
      setShowUrlBar(false);
    },
    [loadSrcAsCanvas],
  );

  const { isDraggingOver, dropError, clearDropError, setDropError } = useGlobalImageDrop({
    enabled: true,
    onFile: (f) => {
      void handleFile(f).catch((err) => {
        setDropError(err instanceof Error ? err.message : 'No se pudo cargar el archivo.');
      });
    },
    onUrl: (u) => {
      void handleUrl(u).catch((err) => {
        setDropError(err instanceof Error ? err.message : 'La URL bloquea acceso CORS; copia y pega la imagen.');
      });
    },
    ignoreUrlInputId: 'hubImageUrlInput',
  });

  const handleFileSafe = (file: File) => {
    void handleFile(file).catch((err) => {
      setDropError(err instanceof Error ? err.message : 'No se pudo cargar el archivo.');
    });
  };

  const handleUrlSafe = (raw: string) => {
    void handleUrl(raw).catch((err) => {
      setDropError(err instanceof Error ? err.message : 'No se pudo cargar el enlace (CORS).');
    });
  };

  const handlePasteButton = useCallback(() => {
    void readClipboardImageOrUrl({
      onBlob: (blob, mimeType) => {
        const f = new File([blob], 'pegado_portapapeles.png', { type: mimeType || 'image/png' });
        void handleFile(f).catch((err) => {
          setDropError(err instanceof Error ? err.message : 'No se pudo pegar la imagen.');
        });
      },
      onUrl: (url) => {
        void handleUrl(url).catch((err) => {
          setDropError(err instanceof Error ? err.message : 'No se pudo cargar el enlace pegado.');
        });
      },
      onError: (msg) => setDropError(msg),
    });
  }, [handleFile, handleUrl, setDropError]);

  const scrollToStudies = () => {
    studiesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollToTop = () => {
    if (containerRef.current && containerRef.current.scrollHeight > containerRef.current.clientHeight + 20) {
      containerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const hoveredStudy = hoveredId ? STUDY_CATALOG.find((s) => s.id === hoveredId) ?? null : null;
  const showIntakeTile = activeCategory === 'all' && !normalizedQ;

  return (
    <div ref={containerRef} className="hub-landing">
      {isDraggingOver && (
        <div className="global-drop-overlay" aria-hidden="true">
          <div className="global-drop-box">
            <strong>Suelta tu imagen en {STUDIO_BRAND.name}</strong>
            <span>Prepárala aquí para abrirla directo en los estudios de imagen</span>
          </div>
        </div>
      )}
      {dropError && (
        <div className="drop-error-toast" role="alert">
          <span>{dropError}</span>
          <button
            type="button"
            className="drop-error-toast-close"
            aria-label="Cerrar notificación"
            onClick={clearDropError}
          >
            <CloseIcon size={13} />
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.svg"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFileSafe(f);
          e.target.value = '';
        }}
      />

      <div className="hub-frame">
        {/* Flagship Editorial Hero (ArtCraft + Rive inspired) */}
        <section className="hub-hero-editorial" aria-label="Resumen de la suite">
          <PrismAmbientCanvas isLight={resolvedTheme === 'light'} />

          <div className="hub-hero-center">
            <span className="hub-hero-eyebrow">
              SUITE CREATIVA LOCAL · {STUDY_CATALOG.length} MOTORES
            </span>
            <h1 className="hub-hero-wordmark">
              {STUDIO_BRAND.name}<em>.</em>
            </h1>
            <p className="hub-hero-lead">
              Convierte imágenes y sonido en simulaciones 2D/3D de alta retención.
              Sesiones independientes, cero servidores y exportación directa en 1080p.
            </p>

            <div className="hub-hero-actions">
              <button type="button" className="hub-hero-btn-primary" onClick={scrollToStudies}>
                <span>Explorar estudios</span>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 5v14M5 12l7 7 7-7" />
                </svg>
              </button>
              <button
                type="button"
                className="hub-hero-btn-ghost"
                onClick={() => fileInputRef.current?.click()}
              >
                <span>{stagedImage ? 'Cambiar imagen base' : 'Cargar imagen base'}</span>
              </button>
            </div>

            {stagedImage && (
              <div className="hub-hero-staged-pill">
                <img src={stagedThumbUrl} alt={stagedImage.name} />
                <span>
                  <strong>{stagedImage.name}</strong> · {stagedImage.canvas.width}×{stagedImage.canvas.height}
                </span>
                <button
                  type="button"
                  aria-label="Quitar imagen base"
                  onClick={onClearStagedImage}
                >
                  <CloseIcon size={11} />
                </button>
              </div>
            )}

            <p className="hub-hero-specs">
              {STUDY_CATALOG.length} MOTORES · 16,384 PX MAX · 105 EFECTOS ASCII · MP4 · MOV · WEBM · WAV · PNG
            </p>
          </div>

          {/* Interactive 11-icon Launch Dock */}
          <div className="hub-launch-dock-wrap" aria-label={`Acceso rápido a los ${STUDY_CATALOG.length} estudios`}>
            <div className="hub-launch-dock">
              {STUDY_CATALOG.map((study) => {
                const activeSession = sessionActiveMap[study.id];
                return (
                  <button
                    key={study.id}
                    type="button"
                    className="hub-dock-tile"
                    style={{ '--study-accent': study.accent } as React.CSSProperties}
                    title={`${study.name} — ${study.badge}`}
                    aria-label={`Abrir ${study.name}`}
                    onMouseEnter={() => setHoveredId(study.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onFocus={() => setHoveredId(study.id)}
                    onBlur={() => setHoveredId(null)}
                    onClick={() => onOpenStudy(study.id, Boolean(stagedImage && study.inputKind === 'image'))}
                  >
                    <span
                      className="hub-dock-squircle"
                      style={{ background: STUDY_ACCENT_GRADIENT[study.id], color: STUDY_ICON_INK[study.id] }}
                    >
                      <StudyLogoIcon id={study.id} size={20} />
                      {activeSession && <span className="hub-dock-live-dot" aria-hidden="true" />}
                    </span>
                    <span className="hub-dock-label">{study.shortName}</span>
                  </button>
                );
              })}
            </div>
            <div className="hub-dock-caption">
              {hoveredStudy ? (
                <>
                  <span
                    className="hub-dock-caption-dot"
                    style={{ background: hoveredStudy.accent }}
                    aria-hidden="true"
                  />
                  <strong>{hoveredStudy.name}</strong>
                  <span> · {hoveredStudy.badge}</span>
                </>
              ) : (
                <span>Haz clic en cualquier icono para abrir el laboratorio · Cmd/Ctrl+V para pegar imagen</span>
              )}
            </div>
          </div>
        </section>

        {/* Continuous Swiss Marquee Strip */}
        <div className="hub-marquee" aria-hidden="true">
          <div className="hub-marquee-track">
            {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, i) => (
              <span key={`${item}-${i}`} className="hub-marquee-item">
                <span className="hub-marquee-dot" />
                {item}
              </span>
            ))}
          </div>
        </div>

        {/* Section 01: Symmetrical 3×4 Hairline Grid (12 studies) + full-width Quick Intake bar */}
        <div id="hub-studies" ref={studiesRef} className="hub-section-bar">
          <span className="hub-hud-label">01 — ESTUDIOS DISPONIBLES ({visibleStudies.length})</span>
          <div className="hub-section-controls">
            <div className="hub-search-wrap">
              <svg className="hub-search-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              <input
                type="text"
                className="hub-search-input"
                placeholder="Filtrar estudios…"
                aria-label="Filtrar estudios por nombre o técnica"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="hub-search-clear"
                  aria-label="Limpiar filtro"
                  onClick={() => setSearchQuery('')}
                >
                  <CloseIcon size={10} />
                </button>
              )}
            </div>
            <div className="hub-filter-bar" role="tablist" aria-label="Filtrar estudios por categoría">
              <button
                type="button"
                role="tab"
                aria-selected={activeCategory === 'all'}
                className={`hub-filter-btn ${activeCategory === 'all' ? 'is-active' : ''}`}
                onClick={() => setActiveCategory('all')}
              >
                Todos ({STUDY_CATALOG.length})
              </button>
              {STUDY_CATEGORIES.map((cat) => {
                const count = STUDY_CATALOG.filter((s) => s.category === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={activeCategory === cat.id}
                    className={`hub-filter-btn ${activeCategory === cat.id ? 'is-active' : ''}`}
                    onClick={() => setActiveCategory(cat.id)}
                  >
                    {cat.shortLabel} ({count})
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {visibleStudies.length === 0 ? (
          <div className="hub-empty-filter">
            <p>No hay estudios que coincidan con «{searchQuery}».</p>
            <button
              type="button"
              className="hub-mini-btn"
              onClick={() => {
                setSearchQuery('');
                setActiveCategory('all');
              }}
            >
              Ver los {STUDY_CATALOG.length} estudios
            </button>
          </div>
        ) : (
          <section className="hub-cards-grid" aria-label="Estudios disponibles">
            {visibleStudies.map(({ study, catalogIndex }) => {
              const hasSession = sessionActiveMap[study.id];
              const chips = getCardChips(study.highlights);
              return (
                <article
                  key={study.id}
                  className="hub-card"
                  style={{ '--study-accent': study.accent } as React.CSSProperties}
                >
                  <div className="hub-card-topmeta">
                    <span className="hub-hud-label">
                      {String(catalogIndex).padStart(2, '0')} // {study.shortName.toUpperCase()}
                    </span>
                    <span className="hub-card-meta-right">
                      {hasSession && (
                        <span className="hub-session-badge" title="Tienes una sesión abierta en este lab">
                          <span className="hub-session-dot" aria-hidden="true" />
                          Activa
                        </span>
                      )}
                      <span className="hub-hud-muted">{study.badge}</span>
                    </span>
                  </div>

                  <div className="hub-card-preview-wrap">
                    <StudyCardPreview studyId={study.id} isLight={resolvedTheme === 'light'} />
                  </div>

                  <div className="hub-card-body">
                    <div className="hub-card-head">
                      <span
                        className="hub-card-app-icon"
                        style={{ background: STUDY_ACCENT_GRADIENT[study.id], color: STUDY_ICON_INK[study.id] }}
                      >
                        <StudyLogoIcon id={study.id} size={20} />
                      </span>
                      <div className="hub-card-titles">
                        <h2>{study.name}</h2>
                        <p className="hub-card-tagline">{study.tagline}</p>
                      </div>
                    </div>

                    <p className="hub-card-desc">{study.description}</p>

                    <div className="hub-cap-list" aria-label="Capacidades">
                      {chips.map((chip) => (
                        <span key={chip.full} className="hub-cap-chip" title={chip.full}>
                          {chip.label}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="hub-card-footer">
                    {stagedImage && study.inputKind === 'image' ? (
                      <div className="hub-card-dual-actions">
                        <button
                          type="button"
                          className="hub-card-cta"
                          onClick={() => onOpenStudy(study.id, true)}
                        >
                          <span>Abrir con imagen</span>
                          <span aria-hidden="true">↗</span>
                        </button>
                        <button
                          type="button"
                          className="hub-card-secondary"
                          onClick={() => onOpenStudy(study.id, false)}
                          title="Entrar sin reemplazar lo que ya tenías en este estudio"
                        >
                          Solo abrir
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="hub-card-cta"
                        onClick={() => onOpenStudy(study.id, false)}
                      >
                        <span>{hasSession ? `Volver a ${study.shortName}` : `Abrir ${study.shortName}`}</span>
                        <span aria-hidden="true">↗</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}

            {/* Full-width Quick Intake strip beneath symmetrical 3×4 grid (zero orphan) */}
            {showIntakeTile && (
              <article className="hub-card hub-intake-cell" aria-label="Preparar imagen base">
                <div className="hub-card-topmeta">
                  <span className="hub-hud-label">ENTRADA RÁPIDA</span>
                  <span className="hub-hud-muted">CMD+V · DROP · URL</span>
                </div>

                <div className="hub-intake-cell-body">
                  {!stagedImage ? (
                    <>
                      <div
                        className="hub-drop-trigger hub-drop-trigger-tall"
                        onClick={() => fileInputRef.current?.click()}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            fileInputRef.current?.click();
                          }
                        }}
                      >
                        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect x="3" y="4" width="18" height="16" rx="2" />
                          <circle cx="8.5" cy="9.5" r="1.5" />
                          <path d="M21 15l-4.5-4.5a1.5 1.5 0 0 0-2.12 0L6 19" />
                        </svg>
                        <strong>Prepara una imagen base</strong>
                        <span>
                          Arrastra PNG/JPG/WebP/SVG o pega aquí para abrirla directo en cualquiera de
                          los {STUDY_CATALOG.filter((s) => s.inputKind === 'image').length} motores de imagen.
                        </span>
                      </div>
                      <div className="hub-drop-actions">
                        <button type="button" className="hub-mini-btn" onClick={() => fileInputRef.current?.click()}>
                          Archivo
                        </button>
                        <button type="button" className="hub-mini-btn" onClick={handlePasteButton}>
                          Pegar
                        </button>
                        <button
                          type="button"
                          className={`hub-mini-btn ${showUrlBar ? 'is-active' : ''}`}
                          onClick={() => setShowUrlBar((v) => !v)}
                        >
                          URL
                        </button>
                      </div>
                      {showUrlBar && (
                        <div className="hub-url-row">
                          <input
                            id="hubImageUrlInput"
                            type="url"
                            aria-label="Enlace URL de imagen"
                            className="hub-url-input"
                            placeholder="https://ejemplo.com/imagen.png"
                            value={urlVal}
                            onChange={(e) => setUrlVal(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && urlVal.trim()) {
                                e.preventDefault();
                                handleUrlSafe(urlVal);
                              }
                            }}
                          />
                          <button
                            type="button"
                            className="hub-mini-btn is-accent"
                            disabled={!urlVal.trim()}
                            onClick={() => handleUrlSafe(urlVal)}
                          >
                            Cargar
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="hub-staged-card hub-staged-card-col">
                      <img src={stagedThumbUrl} alt={stagedImage.name} className="hub-staged-preview" />
                      <div className="hub-staged-info">
                        <span className="hub-staged-tag">
                          LISTA PARA LOS {STUDY_CATALOG.filter((s) => s.inputKind === 'image').length} MOTORES
                        </span>
                        <strong title={stagedImage.name}>{stagedImage.name}</strong>
                        <span className="hub-staged-dims">
                          {stagedImage.canvas.width}×{stagedImage.canvas.height} px
                        </span>
                      </div>
                      <button type="button" className="hub-mini-btn" onClick={onClearStagedImage}>
                        Quitar imagen
                      </button>
                    </div>
                  )}
                </div>
              </article>
            )}
          </section>
        )}

        {/* Section 02: Flujo y Pipeline */}
        <div className="hub-section-bar">
          <span className="hub-hud-label">02 — PIPELINE DE PRODUCCIÓN LOCAL</span>
          <span className="hub-hud-muted">CUATRO ETAPAS UNIFICADAS</span>
        </div>

        <section className="hub-pipeline-grid" aria-label="Etapas del flujo de trabajo">
          {PIPELINE_STEPS.map((item) => (
            <div key={item.step} className="hub-pipeline-cell">
              <div className="hub-pipeline-head">
                <span className="hub-pipeline-num">{item.step}</span>
                <span className="hub-hud-muted">{item.tag}</span>
              </div>
              <h3 className="hub-pipeline-title">{item.title}</h3>
              <p className="hub-pipeline-desc">{item.desc}</p>
            </div>
          ))}
        </section>

        {/* Section 03: Formatos y Atajos */}
        <div className="hub-section-bar">
          <span className="hub-hud-label">03 — FORMATOS, ASPECTOS Y ATAJOS</span>
          <span className="hub-hud-muted">SALIDA LISTA PARA PUBLICAR</span>
        </div>

        <section className="hub-specs-split" aria-label="Formatos de salida y atajos">
          <div className="hub-aspects-panel">
            <div className="hub-panel-lead">
              <h3>Tres encuadres adaptativos</h3>
              <p>
                Cambia la relación de aspecto en tiempo real dentro de cada laboratorio; en móvil el
                reproductor se ajusta al formato como YouTube y soporta pantalla completa.
              </p>
            </div>
            <div className="hub-aspect-cards">
              {ASPECT_SPECS.map((sp) => (
                <div key={sp.ratio} className="hub-aspect-box">
                  <div className="hub-aspect-wire-wrap" aria-hidden="true">
                    <div
                      className="hub-aspect-wire"
                      style={{ width: `${sp.w}px`, height: `${sp.h}px` }}
                    />
                  </div>
                  <div className="hub-aspect-meta">
                    <strong>{sp.ratio}</strong>
                    <span>{sp.name}</span>
                    <code>{sp.dims}</code>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="hub-shortcuts-panel">
            <ul className="hub-index-list">
              {WORKFLOW_SHORTCUTS.map((sc) => (
                <li key={sc.num} className="hub-index-row">
                  <span className="hub-index-num">{sc.num}</span>
                  <div className="hub-index-copy">
                    <strong>{sc.title}</strong>
                    <span>{sc.detail}</span>
                  </div>
                  {sc.num === '01' ? (
                    <kbd className="hub-index-key">{sc.keys}</kbd>
                  ) : (
                    <span className="hub-index-key">{sc.keys}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Architectural Directory Footer (ArtCraft-inspired) */}
        <footer className="hub-bottom-footer">
          <div className="hub-footer-left">
            <span className="hub-footer-brand">{STUDIO_BRAND.name}</span>
            <span className="hub-hud-muted">PROCESAMIENTO Y EXPORTACIÓN 100% EN TU NAVEGADOR</span>
          </div>
          <div className="hub-footer-links">
            {STUDY_CATALOG.map((study) => (
              <button
                key={study.id}
                type="button"
                className="hub-footer-link"
                onClick={() => onOpenStudy(study.id, false)}
              >
                {study.shortName} ↗
              </button>
            ))}
            <button type="button" className="hub-footer-link" onClick={scrollToTop}>
              Arriba ↑
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
