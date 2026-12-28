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
import {
  EN_MARQUEE_ITEMS,
  ES_MARQUEE_ITEMS,
  getLocalizedCategoryLabel,
  getLocalizedStudyMeta,
} from '../shared/i18n';
import { COMMON_EN_MAP, lookupEn } from '../shared/i18nCommon';
import { useI18n } from '../shared/i18nContext';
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

const ASPECT_SPECS_BASE: ReadonlyArray<{ ratio: string; nameKey: 'hub.aspect916' | 'hub.aspect11' | 'hub.aspect169'; dims: string; w: number; h: number }> = [
  { ratio: '9:16', nameKey: 'hub.aspect916', dims: '1080 × 1920', w: 27, h: 48 },
  { ratio: '1:1', nameKey: 'hub.aspect11', dims: '1080 × 1080', w: 38, h: 38 },
  { ratio: '16:9', nameKey: 'hub.aspect169', dims: '1920 × 1080', w: 48, h: 27 },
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
  const { locale, t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const studiesRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [urlVal, setUrlVal] = useState('');
  const [showUrlBar, setShowUrlBar] = useState(false);
  const [activeCategory, setActiveCategory] = useState<'all' | StudyCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredId, setHoveredId] = useState<StudyId | null>(null);

  const marqueeItems = locale === 'en' ? EN_MARQUEE_ITEMS : ES_MARQUEE_ITEMS;
  const pipelineSteps = [
    { step: '01', title: t('hub.pipe1Title'), desc: t('hub.pipe1Desc'), tag: 'IMG · MP3 · MIDI · YT' },
    { step: '02', title: t('hub.pipe2Title'), desc: t('hub.pipe2Desc'), tag: locale === 'en' ? 'PREVIEW · DSP' : 'VISTA PREVIA · DSP' },
    { step: '03', title: t('hub.pipe3Title'), desc: t('hub.pipe3Desc'), tag: 'WEBGL · 2D · AUDIO' },
    { step: '04', title: t('hub.pipe4Title'), desc: t('hub.pipe4Desc'), tag: '1080P · AUDIO SYNC' },
  ];
  const workflowShortcuts = [
    { num: '01', title: t('hub.sc1Title'), detail: t('hub.sc1Detail'), keys: 'CMD / CTRL + V' },
    { num: '02', title: t('hub.sc2Title'), detail: t('hub.sc2Detail'), keys: 'DRAG & DROP' },
    { num: '03', title: t('hub.sc3Title'), detail: t('hub.sc3Detail'), keys: locale === 'en' ? 'EYEDROPPER' : 'CUENTAGOTAS' },
    { num: '04', title: t('hub.sc4Title'), detail: t('hub.sc4Detail'), keys: t('hub.sc4Key') },
    { num: '05', title: t('hub.sc5Title'), detail: t('hub.sc5Detail'), keys: t('hub.sc5Key') },
  ];

  const normalizedQ = searchQuery.trim().toLowerCase();
  const visibleStudies = STUDY_CATALOG.map((study, index) => ({ study, catalogIndex: index + 1 })).filter(
    ({ study }) => {
      if (activeCategory !== 'all' && study.category !== activeCategory) return false;
      if (!normalizedQ) return true;
      const meta = getLocalizedStudyMeta(study, locale);
      const hi = `${study.highlights.join(' ')} ${meta.highlights.join(' ')}`.toLowerCase();
      return (
        study.name.toLowerCase().includes(normalizedQ) ||
        study.shortName.toLowerCase().includes(normalizedQ) ||
        meta.badge.toLowerCase().includes(normalizedQ) ||
        meta.tagline.toLowerCase().includes(normalizedQ) ||
        meta.description.toLowerCase().includes(normalizedQ) ||
        study.badge.toLowerCase().includes(normalizedQ) ||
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
            reject(new Error(t('hub.errInvalidDims')));
            return;
          }
          resolve(el);
        };
        el.onerror = () => reject(new Error(t('hub.errLoadImage')));
        el.src = src;
      });
      onStageImage({ canvas: cloneSourceToCanvas(img), name });
    },
    [onStageImage, t],
  );

  const handleFile = useCallback(
    async (file: File) => {
      const url = URL.createObjectURL(file);
      try {
        await loadSrcAsCanvas(url, file.name || (locale === 'en' ? 'image.png' : 'imagen.png'), false);
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    [loadSrcAsCanvas, locale],
  );

  const handleUrl = useCallback(
    async (rawUrl: string) => {
      const clean = unwrapClientImageUrl(rawUrl);
      if (!clean) {
        throw new Error(t('hub.errInvalidUrl'));
      }
      const fallbackUrlName = locale === 'en' ? 'url_image.png' : 'imagen_url.png';
      if (clean.startsWith('data:image/')) {
        await loadSrcAsCanvas(clean, fallbackUrlName, false);
        setUrlVal('');
        setShowUrlBar(false);
        return;
      }
      await loadSrcAsCanvas(clean, fallbackUrlName, true);
      setUrlVal('');
      setShowUrlBar(false);
    },
    [loadSrcAsCanvas, locale, t],
  );

  const { isDraggingOver, dropError, clearDropError, setDropError } = useGlobalImageDrop({
    enabled: true,
    onFile: (f) => {
      void handleFile(f).catch((err) => {
        setDropError(err instanceof Error ? err.message : t('hub.errLoadFile'));
      });
    },
    onUrl: (u) => {
      void handleUrl(u).catch((err) => {
        setDropError(err instanceof Error ? err.message : t('hub.errCors'));
      });
    },
    ignoreUrlInputId: 'hubImageUrlInput',
  });

  const handleFileSafe = (file: File) => {
    void handleFile(file).catch((err) => {
      setDropError(err instanceof Error ? err.message : t('hub.errLoadFile'));
    });
  };

  const handleUrlSafe = (raw: string) => {
    void handleUrl(raw).catch((err) => {
      setDropError(err instanceof Error ? err.message : t('hub.errLoadUrl'));
    });
  };

  const handlePasteButton = useCallback(() => {
    void readClipboardImageOrUrl({
      onBlob: (blob, mimeType) => {
        const f = new File([blob], locale === 'en' ? 'clipboard_image.png' : 'pegado_portapapeles.png', {
          type: mimeType || 'image/png',
        });
        void handleFile(f).catch((err) => {
          setDropError(err instanceof Error ? err.message : t('hub.errPaste'));
        });
      },
      onUrl: (url) => {
        void handleUrl(url).catch((err) => {
          setDropError(err instanceof Error ? err.message : t('hub.errLoadPastedUrl'));
        });
      },
      onError: (msg) => setDropError(msg),
    });
  }, [handleFile, handleUrl, locale, setDropError, t]);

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
  const count = visibleStudies.length;
  const rem3 = count % 3;
  const rem2 = count % 2;
  const intakeSpan3 = rem3 === 1 ? 2 : rem3 === 2 ? 1 : 3;
  const intakeSpan2 = rem2 === 1 ? 1 : 2;
  const gridClasses = [
    'hub-cards-grid',
    showIntakeTile ? 'has-intake' : 'no-intake',
    `rem3-${rem3}`,
    `rem2-${rem2}`,
  ].join(' ');

  return (
    <div ref={containerRef} className="hub-landing">
      {isDraggingOver && (
        <div className="global-drop-overlay" aria-hidden="true">
          <div className="global-drop-box">
            <strong>{t('hub.dropTitle', { brand: STUDIO_BRAND.name })}</strong>
            <span>{t('hub.dropSub')}</span>
          </div>
        </div>
      )}
      {dropError && (
        <div className="drop-error-toast" role="alert">
          <span>{lookupEn(COMMON_EN_MAP, dropError, locale)}</span>
          <button
            type="button"
            className="drop-error-toast-close"
            aria-label={t('app.closeNotice')}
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
        <section className="hub-hero-editorial" aria-label={t('hub.heroAria')}>
          <PrismAmbientCanvas isLight={resolvedTheme === 'light'} />

          <div className="hub-hero-center">
            <span className="hub-hero-eyebrow">
              {t('hub.heroEyebrow', { count: STUDY_CATALOG.length })}
            </span>
            <h1 className="hub-hero-wordmark">
              {STUDIO_BRAND.name}<em>.</em>
            </h1>
            <p className="hub-hero-lead">
              {t('hub.heroLead')}
            </p>

            <div className="hub-hero-actions">
              <button type="button" className="hub-hero-btn-primary" onClick={scrollToStudies}>
                <span>{t('hub.exploreStudies')}</span>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 5v14M5 12l7 7 7-7" />
                </svg>
              </button>
              <button
                type="button"
                className="hub-hero-btn-ghost"
                onClick={() => fileInputRef.current?.click()}
              >
                <span>{stagedImage ? t('hub.changeBaseImage') : t('hub.loadBaseImage')}</span>
              </button>
            </div>

            {stagedImage && (
              <div className="hub-hero-staged-pill">
                {stagedThumbUrl && <img src={stagedThumbUrl} alt={stagedImage.name} />}
                <span>
                  <strong>{stagedImage.name}</strong> · {stagedImage.canvas.width}×{stagedImage.canvas.height}
                </span>
                <button
                  type="button"
                  aria-label={t('hub.removeBaseImage')}
                  onClick={onClearStagedImage}
                >
                  <CloseIcon size={11} />
                </button>
              </div>
            )}

            <p className="hub-hero-specs">
              {t('hub.heroSpecs', { count: STUDY_CATALOG.length })}
            </p>
          </div>

          {/* Interactive 12-icon Launch Dock */}
          <div className="hub-launch-dock-wrap" role="group" aria-label={t('hub.dockAria', { count: STUDY_CATALOG.length })}>
            <div className="hub-launch-dock">
              {STUDY_CATALOG.map((study) => {
                const activeSession = sessionActiveMap[study.id];
                const meta = getLocalizedStudyMeta(study, locale);
                return (
                  <button
                    key={study.id}
                    type="button"
                    className="hub-dock-tile"
                    style={{ '--study-accent': study.accent } as React.CSSProperties}
                    title={`${study.name} — ${meta.badge}`}
                    aria-label={t('hub.openLabAria', { name: study.name })}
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
                  <span> · {getLocalizedStudyMeta(hoveredStudy, locale).badge}</span>
                </>
              ) : (
                <span>{t('hub.dockDefaultCaption')}</span>
              )}
            </div>
          </div>
        </section>

        {/* Continuous Swiss Marquee Strip */}
        <div className="hub-marquee" aria-hidden="true">
          <div className="hub-marquee-track">
            {[...marqueeItems, ...marqueeItems].map((item, i) => (
              <span key={`${item}-${i}`} className="hub-marquee-item">
                <span className="hub-marquee-dot" />
                {item}
              </span>
            ))}
          </div>
        </div>

        {/* Section 01: Auto-balanced 3-col Hairline Grid + Quick Intake fill (zero orphans for any N) */}
        <div id="hub-studies" ref={studiesRef} className="hub-section-bar">
          <span className="hub-hud-label">{t('hub.sec01Label', { count: visibleStudies.length })}</span>
          <div className="hub-section-controls">
            <div className="hub-search-wrap">
              <svg className="hub-search-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              <input
                type="text"
                className="hub-search-input"
                placeholder={t('hub.filterPlaceholder')}
                aria-label={t('hub.filterAria')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="hub-search-clear"
                  aria-label={t('hub.clearFilter')}
                  onClick={() => setSearchQuery('')}
                >
                  <CloseIcon size={10} />
                </button>
              )}
            </div>
            <div className="hub-filter-bar" role="group" aria-label={t('hub.filterCatAria')}>
              <button
                type="button"
                aria-pressed={activeCategory === 'all'}
                className={`hub-filter-btn ${activeCategory === 'all' ? 'is-active' : ''}`}
                onClick={() => setActiveCategory('all')}
              >
                {t('hub.allCats', { count: STUDY_CATALOG.length })}
              </button>
              {STUDY_CATEGORIES.map((cat) => {
                const count = STUDY_CATALOG.filter((s) => s.category === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={activeCategory === cat.id}
                    className={`hub-filter-btn ${activeCategory === cat.id ? 'is-active' : ''}`}
                    onClick={() => setActiveCategory(cat.id)}
                  >
                    {getLocalizedCategoryLabel(cat, locale, true)} ({count})
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {visibleStudies.length === 0 ? (
          <div className="hub-empty-filter">
            <p>{t('hub.noMatches', { q: searchQuery })}</p>
            <button
              type="button"
              className="hub-mini-btn"
              onClick={() => {
                setSearchQuery('');
                setActiveCategory('all');
              }}
            >
              {t('hub.viewAll', { count: STUDY_CATALOG.length })}
            </button>
          </div>
        ) : (
          <section className={gridClasses} aria-label={t('hub.gridAria')}>
            {visibleStudies.map(({ study, catalogIndex }) => {
              const hasSession = sessionActiveMap[study.id];
              const meta = getLocalizedStudyMeta(study, locale);
              const chips = getCardChips(meta.highlights);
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
                        <span className="hub-session-badge" title={t('hub.sessionActiveTitle')}>
                          <span className="hub-session-dot" aria-hidden="true" />
                          {t('hub.sessionActive')}
                        </span>
                      )}
                      <span className="hub-hud-muted">{meta.badge}</span>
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
                        <p className="hub-card-tagline">{meta.tagline}</p>
                      </div>
                    </div>

                    <p className="hub-card-desc">{meta.description}</p>

                    <div className="hub-cap-list" role="group" aria-label={t('hub.capsAria')}>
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
                          <span>{t('hub.openWithImage')}</span>
                          <span aria-hidden="true">↗</span>
                        </button>
                        <button
                          type="button"
                          className="hub-card-secondary"
                          onClick={() => onOpenStudy(study.id, false)}
                          title={t('hub.openOnlyTitle')}
                        >
                          {t('hub.openOnly')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="hub-card-cta"
                        onClick={() => onOpenStudy(study.id, false)}
                      >
                        <span>{hasSession ? t('hub.returnTo', { name: study.shortName }) : t('hub.openStudy', { name: study.shortName })}</span>
                        <span aria-hidden="true">↗</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}

            {/* Quick Intake fills remaining row slots (1+2=3 on desktop for 19 labs, 1+1=2 on tablet) so zero dead cells remain */}
            {showIntakeTile && (
              <article
                className={`hub-card hub-intake-cell span3-${intakeSpan3} span2-${intakeSpan2}`}
                aria-label={t('hub.intakeAria')}
              >
                <div className="hub-card-topmeta">
                  <span className="hub-hud-label">{t('hub.intakeLabel')}</span>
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
                        <strong>{t('hub.intakeTitle')}</strong>
                        <span>
                          {t('hub.intakeDesc', { count: STUDY_CATALOG.filter((s) => s.inputKind === 'image').length })}
                        </span>
                      </div>
                      <div className="hub-drop-actions">
                        <button type="button" className="hub-mini-btn" onClick={() => fileInputRef.current?.click()}>
                          {t('hub.fileBtn')}
                        </button>
                        <button type="button" className="hub-mini-btn" onClick={handlePasteButton}>
                          {t('hub.pasteBtn')}
                        </button>
                        <button
                          type="button"
                          className={`hub-mini-btn ${showUrlBar ? 'is-active' : ''}`}
                          onClick={() => setShowUrlBar((v) => !v)}
                        >
                          {t('hub.urlBtn')}
                        </button>
                      </div>
                      {showUrlBar && (
                        <div className="hub-url-row">
                          <input
                            id="hubImageUrlInput"
                            type="url"
                            aria-label={t('source.urlInputAria')}
                            className="hub-url-input"
                            placeholder={t('source.urlPlaceholder')}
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
                            {t('hub.loadUrlBtn')}
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="hub-staged-card hub-staged-card-col">
                      {stagedThumbUrl && (
                        <img src={stagedThumbUrl} alt={stagedImage.name} className="hub-staged-preview" />
                      )}
                      <div className="hub-staged-info">
                        <span className="hub-staged-tag">
                          {t('hub.readyForCount', { count: STUDY_CATALOG.filter((s) => s.inputKind === 'image').length })}
                        </span>
                        <strong title={stagedImage.name}>{stagedImage.name}</strong>
                        <span className="hub-staged-dims">
                          {stagedImage.canvas.width}×{stagedImage.canvas.height} px
                        </span>
                      </div>
                      <button type="button" className="hub-mini-btn" onClick={onClearStagedImage}>
                        {t('hub.removeImageBtn')}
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
          <span className="hub-hud-label">{t('hub.sec02Label')}</span>
          <span className="hub-hud-muted">{t('hub.sec02Meta')}</span>
        </div>

        <section className="hub-pipeline-grid" aria-label={t('hub.pipelineAria')}>
          {pipelineSteps.map((item) => (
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
          <span className="hub-hud-label">{t('hub.sec03Label')}</span>
          <span className="hub-hud-muted">{t('hub.sec03Meta')}</span>
        </div>

        <section className="hub-specs-split" aria-label={t('hub.specsAria')}>
          <div className="hub-aspects-panel">
            <div className="hub-panel-lead">
              <h3>{t('hub.aspectsHeading')}</h3>
              <p>{t('hub.aspectsDesc')}</p>
            </div>
            <div className="hub-aspect-cards">
              {ASPECT_SPECS_BASE.map((sp) => (
                <div key={sp.ratio} className="hub-aspect-box">
                  <div className="hub-aspect-wire-wrap" aria-hidden="true">
                    <div
                      className="hub-aspect-wire"
                      style={{ width: `${sp.w}px`, height: `${sp.h}px` }}
                    />
                  </div>
                  <div className="hub-aspect-meta">
                    <strong>{sp.ratio}</strong>
                    <span>{t(sp.nameKey)}</span>
                    <code>{sp.dims}</code>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="hub-shortcuts-panel">
            <ul className="hub-index-list">
              {workflowShortcuts.map((sc) => (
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
            <span className="hub-hud-muted">{t('hub.footerSub')}</span>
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
              {t('hub.backToTop')}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
