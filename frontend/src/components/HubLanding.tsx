import React, { useCallback, useRef, useState } from 'react';
import {
  STUDY_CATALOG,
  STUDIO_BRAND,
  type SharedSourcePayload,
  type StudyId,
} from '../config/brand';
import { STUDY_ACCENT_GRADIENT, StudyLogoIcon } from '../shared/brandIcons';
import { cloneSourceToCanvas } from '../shared/dropHelper';
import type { ResolvedTheme } from '../shared/theme';
import { useGlobalImageDrop } from '../shared/useGlobalImageDrop';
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
  fourier: ['FFT 2D + Epiciclos', 'Curvas y Foto HD', 'MP4 · MOV · WebM'],
  pixelcut: ['Hasta 16,384 px', 'Cuchillo 3D + ASMR', '9:16 · 1:1 · 16:9'],
  paintstroke: ['4 estilos pictóricos', 'Pincel 3D + Caballete', '0 → 100% fluido'],
};

export const HubLanding: React.FC<HubLandingProps> = ({
  resolvedTheme,
  stagedImage,
  stagedThumbUrl,
  sessionActiveMap,
  onStageImage,
  onClearStagedImage,
  onOpenStudy,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [urlVal, setUrlVal] = useState('');
  const [showUrlBar, setShowUrlBar] = useState(false);

  const loadSrcAsCanvas = useCallback(
    async (src: string, name: string, crossOrigin = false) => {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        if (crossOrigin) el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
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
    async (rawUrl: string) => {
      const clean = rawUrl.trim();
      if (!clean) return;
      const isDataUrl = /^data:image\//i.test(clean);
      const label = isDataUrl ? 'imagen_pegada.png' : clean.split('/').pop()?.split('?')[0] || 'Imagen URL';
      try {
        await loadSrcAsCanvas(clean, label, !isDataUrl);
      } catch {
        if (!isDataUrl && /^https?:\/\//i.test(clean)) {
          const resp = await fetch(clean, { mode: 'cors' });
          if (!resp.ok) throw new Error('HTTP error');
          const blob = await resp.blob();
          const file = new File([blob], label, { type: blob.type || 'image/png' });
          await handleFile(file);
          return;
        }
        throw new Error('CORS blocked');
      }
    },
    [handleFile, loadSrcAsCanvas],
  );

  const { isDraggingOver, dropError, clearDropError } = useGlobalImageDrop({
    enabled: true,
    onFile: handleFile,
    onUrl: handleUrl,
    ignoreUrlInputId: 'hubImageUrlInput',
  });

  const handlePasteButton = async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          await handleFile(new File([blob], 'portapapeles.png', { type: imgType }));
          return;
        }
      }
    } catch {
      // Clipboard API restricted; user can press Ctrl/Cmd+V
    }
  };

  return (
    <div className="hub-landing">
      {isDraggingOver && (
        <div className="global-drop-overlay" aria-hidden="true">
          <div className="global-drop-box">
            <strong>Suelta tu imagen aquí</strong>
            <span>Elige después si quieres abrirla en Fourier, PixelCut 3D o PaintStroke 3D</span>
          </div>
        </div>
      )}
      {dropError && (
        <div className="drop-error-toast" role="alert" onClick={clearDropError}>
          <span>{dropError}</span>
          <strong>✕</strong>
        </div>
      )}

      <div className="hub-inner">
        <section className="hub-hero-shell">
          <div className="hub-hero-glow" aria-hidden="true" />
          <div className="hub-header-bar">
            <div className="hub-header-copy">
              <div className="hub-eyebrow-row">
                <span className="hub-eyebrow-prism" aria-hidden="true" />
                <span className="hub-eyebrow">{STUDIO_BRAND.name}</span>
                <span className="hub-eyebrow-sep" aria-hidden="true">/</span>
                <span className="hub-eyebrow-muted">Suite creativa local</span>
              </div>
              <h1 className="hub-title">Una imagen, tres motores visuales.</h1>
              <p className="hub-subtitle">
                Cada estudio mantiene su propia sesión, cámara y parámetros. Elige uno para empezar
                desde cero o carga una imagen aquí para abrirla directo.
              </p>
            </div>

            <div className="hub-drop-panel">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.svg"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
                e.target.value = '';
              }}
            />

            {!stagedImage ? (
              <div className="hub-drop-card">
                <div
                  className="hub-drop-trigger"
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
                  }}
                >
                  <strong>Suelta o pega una imagen aquí</strong>
                  <span>Arrastra un archivo, presiona Cmd/Ctrl+V o usa los accesos rápidos</span>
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
                  <button type="button" className="hub-mini-btn" onClick={() => void handlePasteButton()}>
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
                      className="hub-url-input"
                      placeholder="https://ejemplo.com/imagen.png"
                      value={urlVal}
                      onChange={(e) => setUrlVal(e.target.value)}
                    />
                    <button
                      type="button"
                      className="hub-mini-btn is-accent"
                      onClick={() => {
                        void handleUrl(urlVal);
                        setShowUrlBar(false);
                      }}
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
                  <span className="hub-staged-tag">Imagen preparada</span>
                  <strong title={stagedImage.name}>{stagedImage.name}</strong>
                  <span className="hub-staged-dims">
                    {stagedImage.canvas.width}×{stagedImage.canvas.height} · Elige estudio abajo
                  </span>
                </div>
                <button
                  type="button"
                  className="hub-mini-btn"
                  onClick={onClearStagedImage}
                  title="Quitar imagen preparada"
                  aria-label="Quitar imagen preparada"
                >
                  ✕
                </button>
              </div>
            )}
            </div>
          </div>
        </section>

        <section className="hub-cards-grid" aria-label="Estudios disponibles">
          {STUDY_CATALOG.map((study) => {
            const hasSession = sessionActiveMap[study.id];
            const caps = STUDY_CAPABILITIES[study.id];
            return (
              <article
                key={study.id}
                className="hub-card"
                style={{ '--study-accent': study.accent } as React.CSSProperties}
              >
                <div className="hub-card-preview-wrap">
                  <StudyCardPreview studyId={study.id} isLight={resolvedTheme === 'light'} />
                  <span className="hub-card-badge">{study.badge}</span>
                  {hasSession && <span className="hub-card-session-pill">En sesión</span>}
                </div>

                <div className="hub-card-body">
                  <div className="hub-card-head">
                    <span
                      className="hub-card-app-icon"
                      style={{ background: STUDY_ACCENT_GRADIENT[study.id] }}
                    >
                      <StudyLogoIcon id={study.id} size={17} />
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
                  {stagedImage ? (
                    <div className="hub-card-dual-actions">
                      <button
                        type="button"
                        className="hub-card-cta"
                        onClick={() => onOpenStudy(study.id, true)}
                      >
                        <span>Abrir con imagen</span>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M5 12h14M13 5l7 7-7 7" />
                      </svg>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      </div>
    </div>
  );
};
