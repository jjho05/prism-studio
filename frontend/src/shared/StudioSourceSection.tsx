import React, { useEffect, useRef, useState } from 'react';
import { TrashIcon } from './brandIcons';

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
  const [urlInput, setUrlInput] = useState('');
  const [showUrlBar, setShowUrlBar] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDocDown = (e: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onDocKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onDocKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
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
        <h2 className="macos-section-title">Imagen</h2>
        <div className="macos-head-right" ref={menuWrapRef}>
          <span className="macos-meta-label">
            {hasImage ? imageDims || 'Cargada' : 'Sin archivo'}
          </span>
          <button
            type="button"
            className={`macos-icon-btn ${menuOpen ? 'is-active' : ''}`}
            aria-label="Más opciones de entrada"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            title="Más opciones"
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
              <span>Pegar desde portapapeles</span>
              <span className="macos-kbd">⌘V</span>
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
              <span>{showUrlBar ? 'Ocultar enlace URL' : 'Importar desde enlace URL…'}</span>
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
                  <span>Quitar imagen</span>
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
          role="button"
          tabIndex={isBusy ? -1 : 0}
          aria-label="Cargar imagen haciendo clic, arrastrando o pegando"
          onKeyDown={(e) => {
            if (isBusy) return;
            if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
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
          <p className="macos-dropzone-title">Arrastra una imagen o haz clic</p>
          <p className="macos-dropzone-hint">PNG, JPG, WebP, SVG o pega con Cmd/Ctrl+V</p>
          <div className="macos-dropzone-btns">
            <button
              type="button"
              className="macos-btn"
              disabled={isBusy}
              onClick={() => fileInputRef.current?.click()}
            >
              Seleccionar…
            </button>
            <button
              type="button"
              className="macos-btn"
              disabled={isBusy}
              onClick={onPasteClipboard}
              title="Pegar imagen (Cmd/Ctrl+V)"
            >
              Pegar
            </button>
            <button
              type="button"
              className={`macos-btn ${showUrlBar ? 'is-accent' : ''}`}
              disabled={isBusy}
              onClick={() => setShowUrlBar((v) => !v)}
              title="Cargar desde enlace URL"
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
                {imageName || 'Imagen activa'}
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
              title="Reemplazar por otra imagen"
              onClick={() => fileInputRef.current?.click()}
            >
              Cambiar
            </button>
            <button
              type="button"
              className="macos-btn macos-btn-xs is-danger-ghost"
              disabled={isBusy}
              title="Quitar imagen actual y volver al espacio vacío"
              aria-label="Quitar imagen actual"
              onClick={onClearSource}
            >
              <TrashIcon size={11} />
              <span>Quitar</span>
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
            aria-label="Enlace URL de imagen"
            placeholder="https://ejemplo.com/imagen.png"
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
            Importar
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
