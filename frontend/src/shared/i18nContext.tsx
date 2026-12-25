import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  loadInitialLocalePref,
  persistLocalePref,
  resolveLocale,
  translate,
  type LocalePreference,
  type MessageKey,
  type ResolvedLocale,
} from './i18n';

interface I18nContextValue {
  localePref: LocalePreference;
  locale: ResolvedLocale;
  setLocalePref: (next: LocalePreference) => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [localePref, setLocalePrefState] = useState<LocalePreference>(loadInitialLocalePref);
  const [locale, setLocale] = useState<ResolvedLocale>(() => resolveLocale(localePref));

  useEffect(() => {
    const apply = () => {
      const next = resolveLocale(localePref);
      setLocale(next);
      document.documentElement.setAttribute('lang', next);
    };
    apply();
    persistLocalePref(localePref);
    if (localePref === 'auto') {
      window.addEventListener('languagechange', apply);
      return () => window.removeEventListener('languagechange', apply);
    }
    return undefined;
  }, [localePref]);

  const setLocalePref = useCallback((next: LocalePreference) => {
    setLocalePrefState(next);
  }, []);

  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars),
    [locale],
  );

  const value = useMemo<I18nContextValue>(
    () => ({ localePref, locale, setLocalePref, t }),
    [locale, localePref, setLocalePref, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (ctx) return ctx;
  return {
    localePref: 'auto',
    locale: 'es',
    setLocalePref: () => {},
    t: (key, vars) => translate('es', key, vars),
  };
}
