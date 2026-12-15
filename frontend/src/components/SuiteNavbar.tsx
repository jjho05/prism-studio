import React, { useEffect, useRef, useState } from 'react';
import { STUDY_CATALOG, STUDIO_BRAND, type RouteView, type StudyId } from '../config/brand';
import { StudyLogoIcon } from '../shared/brandIcons';
import type { ThemePreference } from '../shared/theme';

interface SuiteNavbarProps {
  activeRoute: RouteView;
  onSelectRoute: (route: RouteView) => void;
  activeStudyHasImage: boolean;
  activeStudyBusy?: boolean;
  onSendCurrentImageTo: (targetStudy: StudyId) => void;
  sessionActiveMap: Record<StudyId, boolean>;
  themePref: ThemePreference;
  onThemeChange: (pref: ThemePreference) => void;
}

export const SuiteNavbar: React.FC<SuiteNavbarProps> = ({
  activeRoute,
  onSelectRoute,
  activeStudyHasImage,
  activeStudyBusy = false,
  onSendCurrentImageTo,
  sessionActiveMap,
  themePref,
  onThemeChange,
}) => {
  const [sendOpen, setSendOpen] = useState(false);
  const sendWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSendOpen(false);
  }, [activeRoute, activeStudyBusy]);

  useEffect(() => {
    if (!sendOpen) return undefined;
    const onDown = (e: MouseEvent) => {
      if (sendWrapRef.current && !sendWrapRef.current.contains(e.target as Node)) {
        setSendOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSendOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [sendOpen]);

  const otherStudies =
    activeRoute === 'hub' ? [] : STUDY_CATALOG.filter((s) => s.id !== activeRoute);

  return (
    <header className="suite-navbar" aria-label="Navegación principal de la suite">
      <div className="suite-nav-left">
        <button
          type="button"
          className={`suite-brand-btn ${activeRoute === 'hub' ? 'is-active' : ''}`}
          aria-current={activeRoute === 'hub' ? 'page' : undefined}
          onClick={() => onSelectRoute('hub')}
          title={activeRoute === 'hub' ? 'Menú principal de estudios' : 'Volver al menú principal'}
        >
          <span className="suite-logo-mark">
            <StudyLogoIcon id="hub" size={18} />
          </span>
          <span className="suite-brand-name">{STUDIO_BRAND.name}</span>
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
              aria-current={isCurrent ? 'page' : undefined}
              style={{ '--study-accent': study.accent } as React.CSSProperties}
              onClick={() => onSelectRoute(study.id)}
              title={`${study.name} — ${study.tagline}`}
            >
              <span className="suite-study-icon" style={{ color: isCurrent ? study.accent : undefined }}>
                <StudyLogoIcon id={study.id} size={14} />
              </span>
              <span>{study.shortName}</span>
              {hasSession && !isCurrent && (
                <span className="suite-session-dot" title="Sesión activa" aria-hidden="true" />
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
              aria-label="Enviar imagen actual a otro estudio"
              aria-haspopup="menu"
              aria-expanded={sendOpen}
              disabled={activeStudyBusy}
              onClick={() => setSendOpen((v) => !v)}
              title="Enviar la imagen actual a otro estudio sin perder tu sesión"
            >
              <span>Enviar imagen</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M7 17L17 7M17 7H8M17 7V16" />
              </svg>
            </button>
            {sendOpen && (
              <div className="suite-send-menu" role="menu">
                <div className="suite-send-menu-head">Usar imagen en</div>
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
                    <span className="suite-send-item-icon" style={{ color: target.accent }}>
                      <StudyLogoIcon id={target.id} size={15} />
                    </span>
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
              aria-pressed={themePref === pref}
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
