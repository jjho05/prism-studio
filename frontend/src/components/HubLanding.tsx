import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  STUDY_CATALOG,
  STUDIO_BRAND,
  type SharedSourcePayload,
  type StudyId,
} from '../config/brand';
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

  // Also support clipboard button directly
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

  useEffect(() => {
    // noop placeholder to keep effect clean
  }, []);

  return (
    <div className="hub-landing">
      {isDraggingOver && (
        <div className="global-drop-overlay" aria-hidden="true">
          <div className="global-drop-box">
            <strong>Suelta tu imagen aquí</strong>
            <span>Luego elige si la quieres abrir en Fourier, PixelCut 3D o PaintStroke 3D</span>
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
        <section className="hub-hero">
          <div className="hub-hero-copy">
            <span className="hub-eyebrow">{STUDIO_BRAND.name} · 3 motores independientes</span>
            <h1 className="hub-title">Tres formas de revelar una imagen en video</h1>
            <p className="hub-subtitle">
              Elige entre trazado matemático con epiciclos de Fourier, cortes exponenciales en bloques
              3D o pintura capa por capa sobre caballete. Cada estudio conserva su propia sesión y
              exporta listo para redes en 9:16, 1:1 o 16:9.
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
                  <strong>Sube o arrastra una foto opcional</strong>
                  <span>Para abrirla directo en el estudio que escojas (o Ctrl+V)</span>
                </div>
                <div className="hub-drop-actions">
                  <button
                    type="button"
                    className="hub-mini-btn"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    📁 Archivo
                  </button>
                  <button type="button" className="hub-mini-btn" onClick={() => void handlePasteButton()}>
                    📋 Pegar
                  </button>
                  <button
                    type="button"
                    className="hub-mini-btn"
                    onClick={() => setShowUrlBar((v) => !v)}
                  >
                    🔗 URL
                  </button>
                </div>
                {showUrlBar && (
                  <div className="hub-url-row">
                    <input
                      id="hubImageUrlInput"
                      type="url"
                      className="hub-url-input"
                      placeholder="https://..."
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
                  <span className="hub-staged-tag">Imagen lista para usar</span>
                  <strong title={stagedImage.name}>{stagedImage.name}</strong>
                  <span className="hub-staged-dims">
                    {stagedImage.canvas.width}×{stagedImage.canvas.height} · Elige abajo en qué
                    estudio abrirla
                  </span>
                </div>
                <button
                  type="button"
                  className="hub-mini-btn"
                  onClick={onClearStagedImage}
                  title="Quitar imagen preparada"
                >
                  ✕
                </button>
              </div>
            )}
          </div>
        </section>

        <section className="hub-cards-grid" aria-label="Catálogo de estudios">
          {STUDY_CATALOG.map((study) => {
            const hasSession = sessionActiveMap[study.id];
            return (
              <article
                key={study.id}
                className="hub-card"
                style={{ '--study-accent': study.accent } as React.CSSProperties}
              >
                <div className="hub-card-preview-wrap">
                  <StudyCardPreview studyId={study.id} isLight={resolvedTheme === 'light'} />
                  <span className="hub-card-badge">{study.badge}</span>
                  {hasSession && <span className="hub-card-session-pill">Sesión activa</span>}
                </div>

                <div className="hub-card-body">
                  <div className="hub-card-title-row">
                    <h2>{study.name}</h2>
                  </div>
                  <p className="hub-card-tagline">{study.tagline}</p>
                  <p className="hub-card-desc">{study.description}</p>

                  <ul className="hub-card-list">
                    {study.highlights.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>

                  <div className="hub-card-ideal">
                    <strong>Ideal para:</strong> {study.idealFor}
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
                        Abrir con mi imagen →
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
                      {hasSession ? `Continuar en ${study.shortName} →` : `Abrir ${study.name} →`}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>

        <footer className="hub-footer-strip">
          <span>✓ Formatos 9:16 · 1:1 · 16:9</span>
          <span>✓ Exportación MP4 1080p · MOV · WebM · PNG</span>
          <span>✓ Quita-fondo inteligente + Cuentagotas</span>
          <span>✓ Audio ASMR sincronizado</span>
          <span>✓ 100% local en tu navegador</span>
        </footer>
      </div>
    </div>
  );
};
