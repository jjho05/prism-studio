import React, { useEffect, useRef, useState } from 'react';
import { TrashIcon } from './brandIcons';
import { useI18n } from './i18nContext';

export interface SourcePresetOption {
  id: string;
  label: string;
}

interface StudioSourceSectionProps {
  hasImage: boolean;
  imageName: string;
  imageDims: string;
  summaryMeta: string;
  thumbUrl?: string;
  isBusy: boolean;
  isDragOver?: boolean;
  fileInputId: string;
  urlInputId: string;
  urlFeedback?: string;
  urlFeedbackError?: boolean;
  presets: ReadonlyArray<SourcePresetOption>;
  activePresetId?: string;
  onLoadFile: (file: File) => void;
  onLoadUrl: (url: string) => void;
  onPasteClipboard: () => void;
  onSelectPreset: (id: string) => void;
  onClearSource: () => void;
  children?: React.ReactNode;
}

/** Shared macOS inspector source card: Drop/Paste/URL intake, active card with Cambiar & Quitar, presets, and child mask controls. */
export const StudioSourceSection: React.FC<StudioSourceSectionProps> = ({
  hasImage,
  imageName,
  imageDims,
  summaryMeta,
  thumbUrl,
  isBusy,
  isDragOver = false,
  fileInputId,
  urlInputId,
  urlFeedback,
  urlFeedbackError = false,
  presets,
  activePresetId,
  onLoadFile,
  onLoadUrl,
  onPasteClipboard,
  onSelectPreset,
  onClearSource,
  children,
}) => {
  const { t } = useI18n();
  const isMac =
    typeof navigator !== 'undefined' &&
    /mac|iphone|ipad|ipod/i.test(`${navigator.platform || ''} ${navigator.userAgent || ''}`);
  const pasteShortcutLabel = isMac ? '⌘V' : 'Ctrl+V';
  const [urlInput, setUrlInput] = useState('');
  const [showUrlBar, setShowUrlBar] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDocDown = (e: PointerEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onDocKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        menuTriggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onDocDown);
    document.addEventListener('keydown', onDocKey);
    return () => {
      document.removeEventListener('pointerdown', onDocDown);
      document.removeEventListener('keydown', onDocKey);
    };
  }, [menuOpen]);

  const submitUrl = () => {
    const clean = urlInput.trim();
    if (!clean || isBusy) return;
    onLoadUrl(clean);
  };

  return (
    <section className="macos-section">
      <div className="macos-section-head">
        <h2 className="macos-section-title">{t('source.title')}</h2>
        <div className="macos-head-right" ref={menuWrapRef}>
          <span className="macos-meta-label">
            {hasImage ? imageDims || t('source.loaded') : t('source.empty')}
          </span>
          <button
            ref={menuTriggerRef}
            type="button"
            className={`macos-icon-btn ${menuOpen ? 'is-active' : ''}`}
            aria-label={t('source.moreAria')}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            title={t('source.moreTitle')}
            disabled={isBusy}
            onClick={() => setMenuOpen((v) => !v)}
          >
            ⋯
          </button>

          <div className={`macos-context-menu ${menuOpen ? 'is-open' : ''}`} role="menu">
            <button
              type="button"
              role="menuitem"
              className="macos-menu-item"
              disabled={isBusy}
              onClick={() => {
                setMenuOpen(false);
                onPasteClipboard();
              }}
            >
              <span>{t('source.pasteClipboard')}</span>
              <span className="macos-kbd">{pasteShortcutLabel}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="macos-menu-item"
              disabled={isBusy}
              onClick={() => {
                setMenuOpen(false);
                setShowUrlBar((v) => !v);
              }}
            >
              <span>{showUrlBar ? t('source.hideUrl') : t('source.importUrlMenu')}</span>
            </button>
            {hasImage && (
              <>
                <div className="macos-menu-sep" />
                <button
                  type="button"
                  role="menuitem"
                  className="macos-menu-item is-danger"
                  disabled={isBusy}
                  onClick={() => {
                    setMenuOpen(false);
                    onClearSource();
                  }}
                >
                  <span>{t('source.removeImage')}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <input
        ref={fileInputRef}
        id={fileInputId}
        type="file"
        accept="image/*,.svg"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onLoadFile(file);
          e.target.value = '';
        }}
      />

      {!hasImage ? (
        <div
          className={`macos-dropzone ${isDragOver ? 'is-dragover' : ''}`}
          onClick={(e) => {
            const target = e.target as HTMLElement;
            if (target.closest('button') || isBusy) return;
            fileInputRef.current?.click();
          }}
        >
          <svg className="macos-dropzone-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <rect x="3" y="4" width="18" height="16" rx="3" />
            <circle cx="8.5" cy="9.5" r="1.5" />
            <path d="M21 15l-4.5-4.5a1.5 1.5 0 0 0-2.12 0L6 19" />
          </svg>
          <p className="macos-dropzone-title">{t('source.dropTitle')}</p>
          <p className="macos-dropzone-hint">{t('source.dropHint')}</p>
          <div className="macos-dropzone-btns">
            <button
              type="button"
              className="macos-btn"
              disabled={isBusy}
              onClick={() => fileInputRef.current?.click()}
            >
              {t('source.selectBtn')}
            </button>
            <button
              type="button"
              className="macos-btn"
              disabled={isBusy}
              onClick={onPasteClipboard}
              title={t('source.pasteTitle')}
            >
              {t('source.pasteBtn')}
            </button>
            <button
              type="button"
              className={`macos-btn ${showUrlBar ? 'is-accent' : ''}`}
              aria-expanded={showUrlBar}
              disabled={isBusy}
              onClick={() => setShowUrlBar((v) => !v)}
              title={t('source.urlTitle')}
            >
              URL
            </button>
          </div>
        </div>
      ) : (
        <div className={`macos-file-card ${isDragOver ? 'is-dragover' : ''}`}>
          <div className="macos-file-info">
            {thumbUrl ? (
              <img src={thumbUrl} alt="" className="macos-file-thumb" draggable={false} />
            ) : (
              <span className="macos-file-badge" aria-hidden="true">IMG</span>
            )}
            <div className="macos-file-text">
              <span className="macos-file-name" title={imageName}>
                {imageName || t('source.activeImage')}
              </span>
              <span className="macos-file-sub" title={summaryMeta}>
                {summaryMeta}
              </span>
            </div>
          </div>
          <div className="macos-file-actions">
            <button
              type="button"
              className="macos-btn macos-btn-xs"
              disabled={isBusy}
              title={t('source.changeTitle')}
              onClick={() => fileInputRef.current?.click()}
            >
              {t('source.changeBtn')}
            </button>
            <button
              type="button"
              className="macos-btn macos-btn-xs is-danger-ghost"
              disabled={isBusy}
              title={t('source.removeTitle')}
              aria-label={t('source.removeAria')}
              onClick={onClearSource}
            >
              <TrashIcon size={11} />
              <span>{t('source.removeBtn')}</span>
            </button>
          </div>
        </div>
      )}

      <div className={`macos-url-drawer ${showUrlBar ? 'is-visible' : ''}`}>
        <div className="macos-url-bar">
          <input
            id={urlInputId}
            type="url"
            className="macos-input"
            aria-label={t('source.urlInputAria')}
            placeholder={t('source.urlPlaceholder')}
            value={urlInput}
            disabled={isBusy}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && urlInput.trim()) {
                e.preventDefault();
                submitUrl();
              }
            }}
          />
          <button
            type="button"
            className="macos-btn"
            disabled={isBusy || !urlInput.trim()}
            onClick={submitUrl}
          >
            {t('source.importBtn')}
          </button>
        </div>
        {urlFeedback && (
          <p className={`macos-feedback ${urlFeedbackError ? 'is-error' : ''}`}>
            {urlFeedback}
          </p>
        )}
      </div>

      <div className="macos-preset-row">
        {presets.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`macos-btn macos-btn-xs ${activePresetId === preset.id ? 'is-accent' : ''}`}
            disabled={isBusy}
            onClick={() => onSelectPreset(preset.id)}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {children}
    </section>
  );
};
