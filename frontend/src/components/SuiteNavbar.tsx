import React, { useEffect, useRef, useState } from 'react';
import { STUDY_CATALOG, STUDIO_BRAND, type RouteView, type StudyId } from '../config/brand';
import type { ThemePreference } from '../shared/theme';

interface SuiteNavbarProps {
  activeRoute: RouteView;
  onSelectRoute: (route: RouteView) => void;
  activeStudyHasImage: boolean;
  onSendCurrentImageTo: (targetStudy: StudyId) => void;
  sessionActiveMap: Record<StudyId, boolean>;
  themePref: ThemePreference;
  onThemeChange: (pref: ThemePreference) => void;
}

export const SuiteNavbar: React.FC<SuiteNavbarProps> = ({
  activeRoute,
  onSelectRoute,
  activeStudyHasImage,
  onSendCurrentImageTo,
  sessionActiveMap,
  themePref,
  onThemeChange,
}) => {
  const [sendOpen, setSendOpen] = useState(false);
  const sendWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSendOpen(false);
  }, [activeRoute]);

  useEffect(() => {
    if (!sendOpen) return;
    const onDown = (e: MouseEvent) => {
      if (sendWrapRef.current && !sendWrapRef.current.contains(e.target as Node)) {
        setSendOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [sendOpen]);

  const otherStudies =
    activeRoute === 'hub' ? [] : STUDY_CATALOG.filter((s) => s.id !== activeRoute);

  return (
    <header className="suite-navbar" aria-label="Navegación principal de la suite">
      <div className="suite-nav-left">
        <button
          type="button"
          className="suite-brand-btn"
          onClick={() => onSelectRoute('hub')}
          title="Ir al menú principal de estudios"
        >
          <span className="suite-logo-mark" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 2.8L21.2 18.6H2.8L12 2.8Z"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinejoin="round"
              />
              <path d="M12 2.8V18.6" stroke="currentColor" strokeWidth="1.5" opacity="0.65" />
              <circle cx="12" cy="13.5" r="2.1" fill="currentColor" />
            </svg>
          </span>
          <span className="suite-brand-name">{STUDIO_BRAND.name}</span>
        </button>

        <button
          type="button"
          className={`suite-home-pill ${activeRoute === 'hub' ? 'is-active' : ''}`}
          onClick={() => onSelectRoute('hub')}
        >
          Inicio
        </button>
      </div>

      <nav className="suite-switcher" aria-label="Estudios disponibles">
        {STUDY_CATALOG.map((study) => {
          const isCurrent = activeRoute === study.id;
          const hasSession = sessionActiveMap[study.id];
          return (
            <button
              key={study.id}
              type="button"
              className={`suite-study-tab ${isCurrent ? 'is-active' : ''}`}
              style={{ '--study-accent': study.accent } as React.CSSProperties}
              onClick={() => onSelectRoute(study.id)}
              title={`${study.name} — ${study.tagline}`}
            >
              <span className="suite-study-dot" />
              <span>{study.shortName}</span>
              {hasSession && !isCurrent && (
                <span className="suite-session-badge" title="Sesión abierta">
                  ●
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="suite-nav-right">
        {activeRoute !== 'hub' && activeStudyHasImage && (
          <div className="suite-send-wrap" ref={sendWrapRef}>
            <button
              type="button"
              className={`suite-send-btn ${sendOpen ? 'is-open' : ''}`}
              onClick={() => setSendOpen((v) => !v)}
              title="Enviar la imagen actual a otro estudio sin perder tu sesión"
            >
              <span>Enviar imagen a</span>
              <span aria-hidden="true">↗</span>
            </button>
            {sendOpen && (
              <div className="suite-send-menu" role="menu">
                <div className="suite-send-menu-head">Usar esta imagen en:</div>
                {otherStudies.map((target) => (
                  <button
                    key={target.id}
                    type="button"
                    role="menuitem"
                    className="suite-send-item"
                    onClick={() => {
                      setSendOpen(false);
                      onSendCurrentImageTo(target.id);
                    }}
                  >
                    <span
                      className="suite-study-dot"
                      style={{ background: target.accent, boxShadow: `0 0 8px ${target.accent}` }}
                    />
                    <div className="suite-send-item-txt">
                      <strong>{target.name}</strong>
                      <span>{target.badge}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="suite-theme-seg" role="group" aria-label="Tema de apariencia">
          {(['auto', 'light', 'dark'] as ThemePreference[]).map((pref) => (
            <button
              key={pref}
              type="button"
              className={`suite-theme-btn ${themePref === pref ? 'is-active' : ''}`}
              onClick={() => onThemeChange(pref)}
            >
              {pref === 'auto' ? 'Auto' : pref === 'light' ? 'Claro' : 'Oscuro'}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
};
