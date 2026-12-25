import React, { useEffect, useRef, useState } from 'react';
import {
  STUDY_CATALOG,
  STUDY_CATEGORIES,
  STUDIO_BRAND,
  type RouteView,
  type StudyId,
} from '../config/brand';
import { StudyLogoIcon } from '../shared/brandIcons';
import { getLocalizedCategoryLabel, getLocalizedStudyMeta, type LocalePreference } from '../shared/i18n';
import { useI18n } from '../shared/i18nContext';
import type { ThemePreference } from '../shared/theme';

interface SuiteNavbarProps {
  activeRoute: RouteView;
  onSelectRoute: (route: RouteView) => void;
  activeStudyHasImage: boolean;
  activeStudyBusy?: boolean;
  onSendCurrentImageTo: (targetStudy: StudyId) => void;
  themePref: ThemePreference;
  onThemeChange: (pref: ThemePreference) => void;
}

export const SuiteNavbar: React.FC<SuiteNavbarProps> = ({
  activeRoute,
  onSelectRoute,
  activeStudyHasImage,
  activeStudyBusy = false,
  onSendCurrentImageTo,
  themePref,
  onThemeChange,
}) => {
  const { locale, localePref, setLocalePref, t } = useI18n();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const pickerTriggerRef = useRef<HTMLButtonElement | null>(null);
  const sendTriggerRef = useRef<HTMLButtonElement | null>(null);
  const pickerWrapRef = useRef<HTMLDivElement | null>(null);
  const sendWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPickerOpen(false);
    setSendOpen(false);
  }, [activeRoute, activeStudyBusy]);

  useEffect(() => {
    if (!pickerOpen && !sendOpen) return undefined;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (pickerOpen && pickerWrapRef.current && !pickerWrapRef.current.contains(target)) {
        setPickerOpen(false);
      }
      if (sendOpen && sendWrapRef.current && !sendWrapRef.current.contains(target)) {
        setSendOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const wasPicker = pickerOpen;
        const wasSend = sendOpen;
        setPickerOpen(false);
        setSendOpen(false);
        if (wasPicker) pickerTriggerRef.current?.focus();
        else if (wasSend) sendTriggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [pickerOpen, sendOpen]);

  const currentIdx = activeRoute === 'hub' ? -1 : STUDY_CATALOG.findIndex((s) => s.id === activeRoute);
  const currentStudy = currentIdx >= 0 ? STUDY_CATALOG[currentIdx] : null;
  const canSendImage = Boolean(currentStudy && currentStudy.inputKind === 'image' && activeStudyHasImage);
  const otherImageStudies =
    activeRoute === 'hub'
      ? []
      : STUDY_CATALOG.filter((s) => s.id !== activeRoute && s.inputKind === 'image');

  const stepStudy = (dir: -1 | 1) => {
    const len = STUDY_CATALOG.length;
    const nextIdx = currentIdx < 0 ? (dir > 0 ? 0 : len - 1) : (currentIdx + dir + len) % len;
    onSelectRoute(STUDY_CATALOG[nextIdx].id);
  };

  return (
    <header className="suite-navbar" aria-label={t('nav.aria')}>
      <div className="suite-nav-left">
        <button
          type="button"
          className={`suite-brand-btn ${activeRoute === 'hub' ? 'is-active' : ''}`}
          aria-current={activeRoute === 'hub' ? 'page' : undefined}
          onClick={(e) => {
            if (e.detail > 0) e.currentTarget.blur();
            onSelectRoute('hub');
          }}
          title={activeRoute === 'hub' ? t('nav.homeTitleActive') : t('nav.homeTitle')}
        >
          <span className="suite-logo-mark">
            <StudyLogoIcon id="hub" size={24} />
          </span>
          <span className="suite-brand-name">{STUDIO_BRAND.name}</span>
        </button>
      </div>

      {/* Grouped Scalable Studio Picker (handles 12 labs cleanly on desktop & mobile) */}
      <div className="suite-picker-wrap" ref={pickerWrapRef}>
        <div
          className="suite-picker-bar"
          style={{ '--study-accent': currentStudy?.accent || 'var(--accent)' } as React.CSSProperties}
        >
          <button
            type="button"
            className="suite-nav-arrow"
            aria-label={t('nav.prevStudy')}
            title={t('nav.prevStudy')}
            disabled={activeStudyBusy}
            onClick={() => stepStudy(-1)}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>

          <button
            ref={pickerTriggerRef}
            type="button"
            className={`suite-picker-trigger ${pickerOpen ? 'is-open' : ''} ${currentStudy ? 'has-study' : ''}`}
            aria-haspopup="menu"
            aria-expanded={pickerOpen}
            onClick={() => {
              setSendOpen(false);
              setPickerOpen((v) => !v);
            }}
          >
            <span
              className="suite-picker-icon"
              style={{ color: currentStudy?.accent || undefined }}
            >
              <StudyLogoIcon id={currentStudy ? currentStudy.id : 'hub'} size={17} />
            </span>
            <span className="suite-picker-label">
              <strong>{currentStudy ? currentStudy.name : t('nav.studiesCount', { count: STUDY_CATALOG.length })}</strong>
              <span className="suite-picker-sub">
                {currentStudy
                  ? getLocalizedStudyMeta(currentStudy, locale).badge
                  : t('nav.pickerSub')}
              </span>
            </span>
            <svg
              className="suite-picker-chevron"
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>

          <button
            type="button"
            className="suite-nav-arrow"
            aria-label={t('nav.nextStudy')}
            title={t('nav.nextStudy')}
            disabled={activeStudyBusy}
            onClick={() => stepStudy(1)}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>
        </div>

        {pickerOpen && (
          <div className="suite-picker-popover" role="menu" aria-label={t('nav.allLabs')}>
            <div className="suite-picker-popover-head">
              <button
                type="button"
                role="menuitem"
                className={`suite-picker-hub-btn ${activeRoute === 'hub' ? 'is-active' : ''}`}
                onClick={() => {
                  setPickerOpen(false);
                  onSelectRoute('hub');
                }}
              >
                <StudyLogoIcon id="hub" size={16} />
                <span>{t('nav.homeGallery', { count: STUDY_CATALOG.length })}</span>
              </button>
              <span className="suite-picker-hint">{t('nav.escToClose')}</span>
            </div>

            <div className="suite-picker-cols">
              {STUDY_CATEGORIES.map((cat) => {
                const items = STUDY_CATALOG.filter((s) => s.category === cat.id);
                return (
                  <div key={cat.id} className="suite-picker-col" role="group" aria-labelledby={`picker-cat-${cat.id}`}>
                    <div id={`picker-cat-${cat.id}`} className="suite-picker-cat-title">{getLocalizedCategoryLabel(cat, locale)}</div>
                    {items.map((study) => {
                      const active = activeRoute === study.id;
                      const meta = getLocalizedStudyMeta(study, locale);
                      return (
                        <button
                          key={study.id}
                          type="button"
                          role="menuitem"
                          aria-current={active ? 'page' : undefined}
                          className={`suite-picker-item ${active ? 'is-active' : ''}`}
                          style={{ '--study-accent': study.accent } as React.CSSProperties}
                          onClick={() => {
                            setPickerOpen(false);
                            onSelectRoute(study.id);
                          }}
                        >
                          <span className="suite-picker-item-icon" style={{ color: study.accent }}>
                            <StudyLogoIcon id={study.id} size={16} />
                          </span>
                          <span className="suite-picker-item-copy">
                            <strong>{study.name}</strong>
                            <span>{meta.badge}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="suite-nav-right">
        {canSendImage && otherImageStudies.length > 0 && (
          <div className="suite-send-wrap" ref={sendWrapRef}>
            <button
              ref={sendTriggerRef}
              type="button"
              className={`suite-send-btn ${sendOpen ? 'is-open' : ''}`}
              aria-label={t('nav.sendImageAria')}
              aria-haspopup="menu"
              aria-expanded={sendOpen}
              disabled={activeStudyBusy}
              onClick={() => {
                setPickerOpen(false);
                setSendOpen((v) => !v);
              }}
              title={t('nav.sendImageTitle')}
            >
              <span>{t('nav.sendImage')}</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M7 17L17 7M17 7H8M17 7V16" />
              </svg>
            </button>
            {sendOpen && (
              <div className="suite-send-menu suite-send-menu-grid" role="menu">
                <div className="suite-send-menu-head">{t('nav.useImageIn', { count: otherImageStudies.length })}</div>
                {otherImageStudies.map((target) => (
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
                      <span>{getLocalizedStudyMeta(target, locale).badge}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="suite-theme-seg suite-lang-seg" role="group" aria-label={t('nav.langGroupAria')}>
          {(['auto', 'es', 'en'] as LocalePreference[]).map((pref) => (
            <button
              key={pref}
              type="button"
              aria-pressed={localePref === pref}
              className={`suite-theme-btn ${localePref === pref ? 'is-active' : ''}`}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                setLocalePref(pref);
              }}
            >
              {pref === 'auto' ? t('nav.langAuto') : pref === 'es' ? t('nav.langEs') : t('nav.langEn')}
            </button>
          ))}
        </div>

        <div className="suite-theme-seg" role="group" aria-label={t('nav.themeGroupAria')}>
          {(['auto', 'light', 'dark'] as ThemePreference[]).map((pref) => (
            <button
              key={pref}
              type="button"
              aria-pressed={themePref === pref}
              className={`suite-theme-btn ${themePref === pref ? 'is-active' : ''}`}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onThemeChange(pref);
              }}
            >
              {pref === 'auto' ? t('nav.themeAuto') : pref === 'light' ? t('nav.themeLight') : t('nav.themeDark')}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
};
