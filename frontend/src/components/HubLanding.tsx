import React, { useCallback, useRef, useState } from 'react';
import {
  STUDY_CATALOG,
  STUDY_CATEGORIES,
  STUDIO_BRAND,
  type SharedSourcePayload,
  type StudyCategory,
  type StudyId,
} from '../config/brand';
import { CloseIcon, STUDY_ACCENT_GRADIENT, StudyLogoIcon } from '../shared/brandIcons';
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

const STUDY_CAPABILITIES: Record<StudyId, string[]> = {
  fourier: ['FFT 2D · Epiciclos', 'Curvas y Foto HD', 'MP4 · MOV · WebM'],
  pixelcut: ['Hasta 16,384 px', 'Cuchillo 3D · ASMR', '9:16 · 1:1 · 16:9'],
  paintstroke: ['4 técnicas · Óleo', 'Caballete 3D', '0 → 100% fluido'],
  soundfunc: ['YouTube · MP3 · MIDI', 'Fórmulas en vivo', 'Synth · Mezcla 1080p'],
  mural: ['~16,000 casas 3D', 'Órbita + Pintado', 'Halo · 4 atmósferas'],
  stringart: ['120–300 clavos', 'Mono o Hilo RGB', 'Cuerda pulsada'],
  dicemosaic: ['Hasta 18,000 dados', 'Bicolor 12 tonos', 'Shader SDF · ASMR'],
  rubikmosaic: ['Cubos 3×3 glossy', 'Paleta WCA 6 col', 'Ola de rotación'],
  dominomosaic: ['Caída física 72°', 'Color / Dos tonos', 'Cascada ASMR'],
  ascii: ['Matrix Katakana', 'CRT + Scanlines', 'Verde · Ámbar · Color'],
  fluid: ['Navier-Stokes GPU', 'Vórtices y humo', 'Loop infinito 1080p'],
};

const MARQUEE_ITEMS: ReadonlyArray<string> = [
  'FOURIER FFT 2D',
  'PIXELCUT 2ⁿ CORTES',
  'PAINTSTROKE ÓLEO 3D',
  'SOUNDFUNC · AUDIO A FÓRMULAS',
  'MACROMURAL 3D · SIERRA ANAMÓRFICA',
  'STRINGART · HILORAMA',
  'DICEMOSAIC 3D · DADOS 1–6',
  'RUBIKMOSAIC 3D · 6 COLORES',
  'DOMINOMOSAIC 3D · CASCADA',
  'MATRIXASCII · TERMINAL CRT',
  'FLUIDREVEAL · NAVIER-STOKES GPU',
  'PROCESAMIENTO 100% LOCAL',
];

const PIPELINE_STEPS: ReadonlyArray<{ step: string; title: string; desc: string; tag: string }> = [
  {
    step: '01',
    title: 'Ingesta universal',
    desc: 'Carga imágenes (PNG/SVG), pega con Cmd/Ctrl+V o ingresa música vía MP3, MIDI, captura de pestaña y YouTube en local.',
    tag: 'IMG · MP3 · MIDI · YT',
  },
  {
    step: '02',
    title: 'Encuadre y análisis',
    desc: 'Adapta proporciones o recorta fragmentos musicales con detector automático de BPM, escala y cuentagotas.',
    tag: 'VISTA PREVIA / DSP',
  },
  {
    step: '03',
    title: 'Síntesis en vivo',
    desc: 'Epiciclos de Fourier, cortes 3D en PixelCut, pinceladas en PaintStroke o ecuaciones sonoras en SoundFunc.',
    tag: 'WEBGL + AUDIO + 2D',
  },
  {
    step: '04',
    title: 'Salida multiformato',
    desc: 'Ajusta velocidad, timbre o bucle y exporta sin compresión de servidor en 1080p MP4, MOV, WebM o PNG.',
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
    detail: 'Funciona desde el Inicio o dentro de cualquier estudio activo',
    keys: 'CMD / CTRL + V',
  },
  {
    num: '02',
    title: 'Arrastrar y soltar archivos o URLs',
    detail: 'Compatible con archivos del Finder o imágenes arrastradas de otra pestaña',
    keys: 'DRAG & DROP',
  },
  {
    num: '03',
    title: 'Borrado de fondo por color',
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
    title: 'Cruzar imagen entre estudios',
    detail: 'Envía la imagen actual hacia otro motor sin perder tu sesión en curso',
    keys: 'ENVIAR IMAGEN ↗',
  },
];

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
  const normalizedQ = searchQuery.trim().toLowerCase();
  const visibleStudies = STUDY_CATALOG.filter((s) => {
    if (activeCategory !== 'all' && s.category !== activeCategory) return false;
    if (!normalizedQ) return true;
    const caps = STUDY_CAPABILITIES[s.id].join(' ').toLowerCase();
    return (
      s.name.toLowerCase().includes(normalizedQ) ||
      s.shortName.toLowerCase().includes(normalizedQ) ||
      s.badge.toLowerCase().includes(normalizedQ) ||
      s.tagline.toLowerCase().includes(normalizedQ) ||
      s.description.toLowerCase().includes(normalizedQ) ||
      caps.includes(normalizedQ)
    );
  });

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
        await loadSrcAsCanvas(url, file.name);
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    [loadSrcAsCanvas],
  );

  const handleUrl = useCallback(
    async (raw: string) => {
      const clean = unwrapClientImageUrl(raw.trim());
      if (!clean) return;
      const isDataUrl = /^data:image\//i.test(clean);
      const label = isDataUrl
        ? 'imagen_portapapeles.png'
        : clean.split('/').pop()?.split('?')[0] || 'imagen_url.png';
      try {
        await loadSrcAsCanvas(clean, label, !isDataUrl);
      } catch {
        if (!isDataUrl && /^https?:\/\//i.test(clean)) {
          try {
            const resp = await fetch(clean, { mode: 'cors' });
            if (!resp.ok) throw new Error('Error al descargar URL.');
            const blob = await resp.blob();
            await handleFile(new File([blob], label, { type: blob.type || 'image/png' }));
            return;
          } catch {
            // Fall through to readable CORS error
          }
        }
        throw new Error('URL bloqueada por CORS o inválida; descarga la foto o pégala con Cmd/Ctrl+V.');
      }
    },
    [handleFile, loadSrcAsCanvas],
  );

  const { isDraggingOver, dropError, clearDropError, setDropError } = useGlobalImageDrop({
    enabled: true,
    onFile: handleFile,
    onUrl: handleUrl,
    ignoreUrlInputId: 'hubImageUrlInput',
  });

  const handleFileSafe = useCallback(
    (file: File) => {
      setDropError(null);
      void handleFile(file).catch((err) => {
        setDropError(err instanceof Error ? err.message : 'No se pudo leer esa imagen.');
      });
    },
    [handleFile, setDropError],
  );

  const handleUrlSafe = useCallback(
    (raw: string) => {
      if (!raw.trim()) return;
      setDropError(null);
      void handleUrl(raw)
        .then(() => {
          setUrlVal('');
          setShowUrlBar(false);
        })
        .catch((err) => {
          setDropError(err instanceof Error ? err.message : 'No se pudo cargar ese enlace.');
        });
    },
    [handleUrl, setDropError],
  );

  const handlePasteButton = useCallback(() => {
    setDropError(null);
    void readClipboardImageOrUrl({
      onBlob: async (blob, mime) => {
        const ext = mime.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'png';
        await handleFile(new File([blob], `pegado.${ext}`, { type: mime || 'image/png' }));
      },
      onUrl: (url) => handleUrl(url),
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
        <div className="drop-error-toast" role="alert" onClick={clearDropError}>
          <span>{dropError}</span>
          <span className="drop-error-toast-close" aria-hidden="true">
            <CloseIcon size={13} />
          </span>
        </div>
      )}

      <div className="hub-frame">
        {/* Flagship Hero with Subtle Spectral Wave Backdrop */}
        <section className="hub-hero-grid" aria-label="Resumen de la suite">
          <PrismAmbientCanvas isLight={resolvedTheme === 'light'} />

          <div className="hub-hero-left">
            <div className="hub-hero-top">
              <h1 className="hub-title">
                Imagen y sonido en once{' '}
                <em>simulaciones.</em>
              </h1>
              <p className="hub-subtitle">
                Transforma imágenes en epiciclos, bloques cortados, óleo 3D, macromurales,
                hilorama, dados, cubos 3×3, dominó, lluvia ASCII o fluidos WebGL — y convierte
                música en ecuaciones sonoras.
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
                  <span>Cargar imagen base</span>
                </button>
              </div>
            </div>

            <dl className="hub-meta-strip">
              <div className="hub-meta-cell">
                <dt>{String(STUDY_CATALOG.length).padStart(2, '0')}</dt>
                <dd>Motores independientes</dd>
              </div>
              <div className="hub-meta-cell">
                <dt>16,384 px</dt>
                <dd>Resolución exponencial 2ⁿ</dd>
              </div>
              <div className="hub-meta-cell">
                <dt>100% Local</dt>
                <dd>MP4 · MOV · WebM · PNG</dd>
              </div>
            </dl>
          </div>

          <div className="hub-hero-right">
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

            <div className="hub-intake-head">
              <span className="hub-hud-label">ENTRADA RÁPIDA</span>
              <span className="hub-hud-muted">CMD+V / DROP</span>
            </div>

            {!stagedImage ? (
              <div className="hub-drop-card">
                <div
                  className="hub-drop-trigger"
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
                  <strong>Arrastra o pega una imagen</strong>
                  <span>PNG, JPG, WebP o SVG · lista para abrir en los 10 estudios de imagen</span>
                </div>
                <div className="hub-drop-actions">
                  <button
                    type="button"
                    className="hub-mini-btn"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                    <span>Archivo</span>
                  </button>
                  <button type="button" className="hub-mini-btn" onClick={handlePasteButton}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="8" y="2" width="8" height="4" rx="1" />
                      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                    </svg>
                    <span>Pegar</span>
                  </button>
                  <button
                    type="button"
                    className={`hub-mini-btn ${showUrlBar ? 'is-active' : ''}`}
                    onClick={() => setShowUrlBar((v) => !v)}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                    </svg>
                    <span>URL</span>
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
              </div>
            ) : (
              <div className="hub-staged-card">
                <img src={stagedThumbUrl} alt={stagedImage.name} className="hub-staged-thumb" />
                <div className="hub-staged-info">
                  <span className="hub-staged-tag">LISTA PARA ENVIAR</span>
                  <strong title={stagedImage.name}>{stagedImage.name}</strong>
                  <span className="hub-staged-dims">
                    {stagedImage.canvas.width}×{stagedImage.canvas.height} px
                  </span>
                </div>
                <button
                  type="button"
                  className="hub-mini-btn"
                  onClick={onClearStagedImage}
                  title="Quitar imagen preparada"
                  aria-label="Quitar imagen preparada"
                >
                  <CloseIcon size={12} />
                </button>
              </div>
            )}

            <p className="hub-intake-note">
              Si no cargas imagen aquí, cada estudio inicia en blanco con carga, pegado y ejemplos
              listos en un clic.
            </p>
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

        {/* Section 01: Estudios Disponibles */}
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

        {visibleStudies.length === 0 && (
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
        )}

        <section className="hub-cards-grid" aria-label="Estudios disponibles">
          {visibleStudies.map((study, idx) => {
            const hasSession = sessionActiveMap[study.id];
            const caps = STUDY_CAPABILITIES[study.id];
            return (
              <article
                key={study.id}
                className="hub-card"
                style={{ '--study-accent': study.accent } as React.CSSProperties}
              >
                <div className="hub-card-topmeta">
                  <span className="hub-hud-label">
                    {String(idx + 1).padStart(2, '0')} // {study.shortName.toUpperCase()}
                  </span>
                  <span className="hub-hud-muted">{study.badge}</span>
                </div>

                <div className="hub-card-preview-wrap">
                  <StudyCardPreview studyId={study.id} isLight={resolvedTheme === 'light'} />
                </div>

                <div className="hub-card-body">
                  <div className="hub-card-head">
                    <span
                      className="hub-card-app-icon"
                      style={{ background: STUDY_ACCENT_GRADIENT[study.id] }}
                    >
                      <StudyLogoIcon id={study.id} size={22} />
                    </span>
                    <div className="hub-card-titles">
                      <h2>{study.name}</h2>
                      <p className="hub-card-tagline">{study.tagline}</p>
                    </div>
                  </div>

                  <p className="hub-card-desc">{study.description}</p>

                  <div className="hub-cap-list" aria-label="Capacidades">
                    {caps.map((cap) => (
                      <span key={cap} className="hub-cap-chip">
                        {cap}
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
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M5 12h14M13 5l7 7-7 7" />
                        </svg>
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
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M5 12h14M13 5l7 7-7 7" />
                      </svg>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>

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
                  <kbd className="hub-index-key">{sc.keys}</kbd>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Flagship Footer */}
        <footer className="hub-bottom-footer">
          <div className="hub-footer-left">
            <span className="hub-footer-brand">{STUDIO_BRAND.name}</span>
            <span className="hub-hud-muted">PROCESAMIENTO Y EXPORTACIÓN EN NAVEGADOR</span>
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
