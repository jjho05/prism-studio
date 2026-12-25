import React from 'react';
import { RestartIcon, STUDY_ACCENT_GRADIENT, STUDY_ICON_INK, StudyLogoIcon } from './brandIcons';
import type { StudyId } from '../config/brand';
import { useI18n } from './i18nContext';
import type { SharedVideoFormat } from './videoExportCore';

export type StudioRailTab = 'source' | 'motor' | 'scene' | 'export';

export const STUDIO_RAIL_META: Record<StudioRailTab, { title: string; short: string }> = {
  source: { title: 'Fuente y encuadre', short: 'Fuente' },
  motor: { title: 'Motor y estilo', short: 'Motor' },
  scene: { title: 'Escena, texto y audio', short: 'Escena' },
  export: { title: 'Salida y exportación', short: 'Export' },
};

const EXPORT_TILES: ReadonlyArray<{ id: 'png' | SharedVideoFormat; title: string; ext: string }> = [
  { id: 'png', title: 'PNG', ext: '.png · HD' },
  { id: 'mp4', title: 'MP4', ext: '.mp4 · 1080p' },
  { id: 'mov', title: 'MOV', ext: '.mov · Apple' },
  { id: 'webm', title: 'WebM', ext: '.webm · Web' },
];

function RailIcon({ id }: { id: StudioRailTab }) {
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
  if (id === 'scene') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
        <path d="M12 12l8-4.5" />
        <path d="M12 12v9" />
        <path d="M12 12L4 7.5" />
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

export interface StudioAccordionProps {
  title: string;
  meta?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

export const StudioAccordion: React.FC<StudioAccordionProps> = ({
  title,
  meta,
  open,
  onToggle,
  children,
}) => (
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

interface StudioInspectorShellProps {
  studyId: StudyId;
  displayName: string;
  badge: string;
  activeTab: StudioRailTab;
  onSelectTab: (tab: StudioRailTab) => void;
  showSourceDot?: boolean;
  onReset?: () => void;
  isBusy?: boolean;
  hasSource?: boolean;
  canExportVideo?: boolean;
  exporting?: boolean;
  exportProgress?: number;
  videoFormat?: SharedVideoFormat;
  onChangeVideoFormat?: (fmt: SharedVideoFormat) => void;
  onExportPng?: () => void;
  onExportGif?: () => void;
  onExportVideo?: () => void;
  extraExports?: ReadonlyArray<{ id: string; label: string; ext: string }>;
  onExtraExport?: (id: string) => void;
  footerDot?: 'idle' | 'ready' | 'dirty';
  footerMeta?: string;
  footerRight?: string;
  footerCta?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Single unified 348px left-docked Inspector Shell used identically across ALL 11 Prism Studio labs:
 * - Same 44px vertical icon rail (Fuente, Motor, Escena, Export + Reset)
 * - Same / DOMAIN header bar
 * - Same 2×2 export tile matrix
 * - Same pinned sticky footer with live status dot & primary CTA
 */
export const StudioInspectorShell: React.FC<StudioInspectorShellProps> = ({
  studyId,
  displayName,
  badge,
  activeTab,
  onSelectTab,
  showSourceDot = false,
  onReset,
  isBusy = false,
  hasSource = false,
  canExportVideo,
  exporting = false,
  exportProgress = 0,
  videoFormat = 'mp4',
  onChangeVideoFormat,
  onExportPng,
  onExportGif,
  onExportVideo,
  extraExports,
  onExtraExport,
  footerDot = 'idle',
  footerMeta,
  footerRight,
  footerCta,
  children,
}) => {
  const { t } = useI18n();
  const canExportTab = Boolean(onExportPng && onExportVideo);
  const videoEnabled = canExportVideo ?? hasSource;
  const resolvedFooterMeta = footerMeta ?? t('inspector.defaultMeta');
  const tabTitle = (tab: StudioRailTab) =>
    tab === 'source'
      ? t('inspector.tab.source.title')
      : tab === 'motor'
        ? t('inspector.tab.motor.title')
        : tab === 'scene'
          ? t('inspector.tab.scene.title')
          : t('inspector.tab.export.title');

  return (
    <aside className="sidebar macos-sidebar" aria-label={t('inspector.aria', { name: displayName })}>
      <header className="macos-toolbar">
        <div className="macos-brand-bar">
          <div className="macos-title-group">
            <span
              className="macos-app-badge"
              style={{ background: STUDY_ACCENT_GRADIENT[studyId], color: STUDY_ICON_INK[studyId] }}
              aria-hidden="true"
            >
              <StudyLogoIcon id={studyId} size={15} />
            </span>
            <h1 className="macos-app-title">{displayName}</h1>
          </div>
          <span className="studio-badge-mono">{badge}</span>
        </div>
      </header>

      <div className="studio-inspector-body">
        <nav className="studio-rail" aria-label={t('inspector.sectionsAria')}>
          {(['source', 'motor', 'scene', 'export'] as StudioRailTab[]).map((tab) => {
            if (tab === 'export' && !canExportTab) return null;
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                className={`studio-rail-btn ${active ? 'is-active' : ''}`}
                aria-label={tabTitle(tab)}
                aria-pressed={active}
                title={tabTitle(tab)}
                onClick={() => onSelectTab(tab)}
              >
                <RailIcon id={tab} />
                {tab === 'source' && showSourceDot && (
                  <span className="studio-rail-dot" aria-hidden="true" />
                )}
              </button>
            );
          })}
          {onReset && (
            <>
              <div className="studio-rail-spacer" />
              <button
                type="button"
                className="studio-rail-btn"
                disabled={isBusy}
                title={t('inspector.resetTitle')}
                aria-label={t('inspector.resetTitle')}
                onClick={onReset}
              >
                <RestartIcon size={14} />
              </button>
            </>
          )}
        </nav>

        <div className="studio-inspector-col">
          <div className="studio-domain-bar">
            <span className="studio-domain-label">/ {tabTitle(activeTab)}</span>
            {onReset && activeTab === 'motor' && (
              <button
                type="button"
                className="studio-reset-btn"
                disabled={isBusy}
                onClick={onReset}
              >
                {t('inspector.resetBtn')}
              </button>
            )}
          </div>

          <div className="macos-inspector-scroll">
            {canExportTab && (
              <div className={`macos-section macos-section-last ${activeTab === 'export' ? '' : 'studio-tab-hidden'}`}>
                <div className="studio-field-stack">
                  <span className="studio-field-label">{t('inspector.outputFormat')}</span>
                  <div className="studio-export-grid" role="group" aria-label={t('inspector.exportFormatAria')}>
                    {EXPORT_TILES.map((tile) => {
                      const active = tile.id === 'png' ? false : videoFormat === tile.id;
                      return (
                        <button
                          key={tile.id}
                          type="button"
                          className={`studio-export-tile ${active ? 'is-active' : ''}`}
                          disabled={isBusy || !hasSource}
                          onClick={() => {
                            if (tile.id === 'png') {
                              onExportPng?.();
                            } else {
                              onChangeVideoFormat?.(tile.id);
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
                  disabled={isBusy || !hasSource}
                  onClick={() => onExportPng?.()}
                >
                  {t('inspector.downloadPng')}
                </button>
                {onExportGif && (
                  <button
                    type="button"
                    className="macos-btn macos-w-full"
                    disabled={isBusy || !hasSource}
                    onClick={() => onExportGif()}
                  >
                    {t('inspector.exportGif')}
                  </button>
                )}
                {extraExports && extraExports.length > 0 && onExtraExport && (
                  <div className="studio-field-stack" style={{ marginTop: 6 }}>
                    <span className="studio-field-label">{t('inspector.exportCode')}</span>
                    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(3, extraExports.length)}, 1fr)`, gap: 6 }}>
                      {extraExports.map((ex) => (
                        <button
                          key={ex.id}
                          type="button"
                          className="macos-btn macos-btn-xs"
                          disabled={isBusy || !hasSource}
                          title={`${ex.label} (${ex.ext})`}
                          onClick={() => onExtraExport(ex.id)}
                        >
                          {ex.ext}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  className="macos-btn macos-w-full is-accent"
                  disabled={!exporting && (!videoEnabled || isBusy)}
                  onClick={() => onExportVideo?.()}
                >
                  {exporting
                    ? t('inspector.cancelExport', { pct: exportProgress })
                    : t('inspector.exportVideo', { fmt: videoFormat.toUpperCase() })}
                </button>
              </div>
            )}
            <div className={activeTab === 'export' && canExportTab ? 'studio-tab-hidden' : undefined}>
              {children}
            </div>
          </div>

          {(footerCta || resolvedFooterMeta) && (
            <footer className="studio-sticky-footer">
              <div className="studio-footer-meta">
                <span className="studio-footer-status">
                  <span
                    className={`studio-footer-dot ${
                      footerDot === 'dirty' ? 'is-dirty' : footerDot === 'ready' ? 'is-ready' : ''
                    }`}
                    aria-hidden="true"
                  />
                  <span>{resolvedFooterMeta}</span>
                </span>
                {footerRight && <span>{footerRight}</span>}
              </div>
              {footerCta}
            </footer>
          )}
        </div>
      </div>
    </aside>
  );
};
