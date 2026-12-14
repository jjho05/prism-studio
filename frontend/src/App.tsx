import React, { useCallback, useEffect, useRef, useState } from 'react';
import { HubLanding } from './components/HubLanding';
import { SuiteNavbar } from './components/SuiteNavbar';
import type { RouteView, SharedSourcePayload, StudyId } from './config/brand';
import { syncBrowserBrandForRoute } from './shared/brandIcons';
import {
  loadInitialThemePref,
  persistThemePref,
  resolveTheme,
  type ResolvedTheme,
  type ThemePreference,
} from './shared/theme';
import { FourierStudioEngine } from './studies/fourier/engine/studioEngine';
import {
  buildFourierInitialConfig,
  FourierWorkspace,
} from './studies/fourier/FourierWorkspace';
import { PaintStrokeStudioEngine } from './studies/paintstroke/engine/studioEngine';
import {
  PAINTSTROKE_INITIAL_CONFIG,
  PaintStrokeWorkspace,
} from './studies/paintstroke/PaintStrokeWorkspace';
import { PixelCutStudioEngine } from './studies/pixelcut/engine/studioEngine';
import {
  PIXELCUT_INITIAL_CONFIG,
  PixelCutWorkspace,
} from './studies/pixelcut/PixelCutWorkspace';

const ROUTE_STORAGE_KEY = 'prismStudioRoute';
const VALID_ROUTES = new Set<RouteView>(['hub', 'fourier', 'pixelcut', 'paintstroke']);

function getInitialRoute(): RouteView {
  try {
    const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase() as RouteView;
    if (VALID_ROUTES.has(hash)) return hash;
    const saved = localStorage.getItem(ROUTE_STORAGE_KEY) as RouteView | null;
    if (saved && VALID_ROUTES.has(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'hub';
}

export const App: React.FC = () => {
  const [route, setRouteState] = useState<RouteView>(getInitialRoute);
  const [themePref, setThemePref] = useState<ThemePreference>(loadInitialThemePref);
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() => resolveTheme(themePref));

  const [stagedImage, setStagedImage] = useState<SharedSourcePayload | null>(null);
  const [stagedThumbUrl, setStagedThumbUrl] = useState('');

  // Independent studio engines, created lazily on first open and preserved across switches
  const fourierRef = useRef<FourierStudioEngine | null>(null);
  const pixelcutRef = useRef<PixelCutStudioEngine | null>(null);
  const paintRef = useRef<PaintStrokeStudioEngine | null>(null);

  const [sessionActiveMap, setSessionActiveMap] = useState<Record<StudyId, boolean>>({
    fourier: false,
    pixelcut: false,
    paintstroke: false,
  });
  const [activeHasImage, setActiveHasImage] = useState(false);

  const setRoute = useCallback((next: RouteView) => {
    setRouteState(next);
    try {
      localStorage.setItem(ROUTE_STORAGE_KEY, next);
      const nextHash = next === 'hub' ? '' : `#${next}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, '', nextHash || window.location.pathname + window.location.search);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const h = window.location.hash.replace(/^#\/?/, '').toLowerCase() as RouteView;
      if (VALID_ROUTES.has(h)) {
        setRouteState(h);
      } else if (!window.location.hash) {
        setRouteState('hub');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const getOrCreateFourier = useCallback((): FourierStudioEngine => {
    if (!fourierRef.current) {
      fourierRef.current = new FourierStudioEngine(buildFourierInitialConfig(resolvedTheme));
    }
    return fourierRef.current;
  }, [resolvedTheme]);

  const getOrCreatePixelCut = useCallback((): PixelCutStudioEngine => {
    if (!pixelcutRef.current) {
      pixelcutRef.current = new PixelCutStudioEngine(PIXELCUT_INITIAL_CONFIG);
    }
    return pixelcutRef.current;
  }, []);

  const getOrCreatePaintStroke = useCallback((): PaintStrokeStudioEngine => {
    if (!paintRef.current) {
      paintRef.current = new PaintStrokeStudioEngine(PAINTSTROKE_INITIAL_CONFIG);
    }
    return paintRef.current;
  }, []);

  // Theme sync across document + media query
  useEffect(() => {
    const apply = () => {
      const next = resolveTheme(themePref);
      setResolvedTheme(next);
      document.documentElement.setAttribute('data-theme', next);
    };
    apply();
    persistThemePref(themePref);
    if (themePref === 'auto' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = () => apply();
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, [themePref]);

  // Update browser favicon & tab title per active app
  useEffect(() => {
    syncBrowserBrandForRoute(route);
  }, [route]);

  // Cleanup all instantiated engines on app unmount
  useEffect(() => {
    return () => {
      fourierRef.current?.unmount();
      pixelcutRef.current?.suspend();
      paintRef.current?.suspend();
    };
  }, []);

  // Sync active sessions indicator + navbar "Enviar imagen" state after route transitions
  useEffect(() => {
    setSessionActiveMap({
      fourier: Boolean(fourierRef.current),
      pixelcut: Boolean(pixelcutRef.current),
      paintstroke: Boolean(paintRef.current),
    });
    if (route === 'hub') {
      setActiveHasImage(false);
      return;
    }
    if (route === 'fourier') {
      const eng = getOrCreateFourier();
      setActiveHasImage(eng.getSnapshot().hasImage);
      return eng.subscribe((snap) => setActiveHasImage(snap.hasImage));
    }
    if (route === 'pixelcut') {
      const eng = getOrCreatePixelCut();
      setActiveHasImage(eng.getSnapshot().hasImage);
      return eng.subscribe((snap) => setActiveHasImage(snap.hasImage));
    }
    const eng = getOrCreatePaintStroke();
    setActiveHasImage(eng.getSnapshot().hasImage);
    return eng.subscribe((snap) => setActiveHasImage(snap.hasImage));
  }, [getOrCreateFourier, getOrCreatePaintStroke, getOrCreatePixelCut, route]);

  const handleStageHubImage = useCallback((payload: SharedSourcePayload) => {
    setStagedImage(payload);
    try {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');
      if (ctx) {
        const s = Math.max(128 / payload.canvas.width, 128 / payload.canvas.height);
        const w = payload.canvas.width * s;
        const h = payload.canvas.height * s;
        ctx.drawImage(payload.canvas, (128 - w) * 0.5, (128 - h) * 0.5, w, h);
        setStagedThumbUrl(c.toDataURL('image/png'));
      }
    } catch {
      setStagedThumbUrl('');
    }
  }, []);

  const openStudyWithOptionalImage = useCallback(
    (studyId: StudyId, payload: SharedSourcePayload | null) => {
      if (studyId === 'fourier') {
        const eng = getOrCreateFourier();
        if (payload) eng.importExternalCanvas(payload.canvas, payload.name);
      } else if (studyId === 'pixelcut') {
        const eng = getOrCreatePixelCut();
        if (payload) eng.importExternalCanvas(payload.canvas, payload.name);
      } else {
        const eng = getOrCreatePaintStroke();
        if (payload) eng.importExternalCanvas(payload.canvas, payload.name);
      }
      setRoute(studyId);
    },
    [getOrCreateFourier, getOrCreatePaintStroke, getOrCreatePixelCut, setRoute],
  );

  const handleOpenFromHub = useCallback(
    (studyId: StudyId, withStagedImage: boolean) => {
      openStudyWithOptionalImage(studyId, withStagedImage ? stagedImage : null);
    },
    [openStudyWithOptionalImage, stagedImage],
  );

  const handleSendCurrentImageTo = useCallback(
    (targetStudy: StudyId) => {
      let exported: SharedSourcePayload | null = null;
      if (route === 'fourier' && fourierRef.current) {
        exported = fourierRef.current.exportCurrentImageCanvas();
      } else if (route === 'pixelcut' && pixelcutRef.current) {
        exported = pixelcutRef.current.exportCurrentImageCanvas();
      } else if (route === 'paintstroke' && paintRef.current) {
        exported = paintRef.current.exportCurrentImageCanvas();
      }
      if (!exported) return;
      openStudyWithOptionalImage(targetStudy, exported);
    },
    [openStudyWithOptionalImage, route],
  );

  return (
    <div className="app-root">
      <SuiteNavbar
        activeRoute={route}
        onSelectRoute={setRoute}
        activeStudyHasImage={activeHasImage}
        onSendCurrentImageTo={handleSendCurrentImageTo}
        sessionActiveMap={sessionActiveMap}
        themePref={themePref}
        onThemeChange={setThemePref}
      />

      <main className="suite-main">
        <div key={route} className="suite-view-stage">
          {route === 'hub' && (
            <HubLanding
              resolvedTheme={resolvedTheme}
              stagedImage={stagedImage}
              stagedThumbUrl={stagedThumbUrl}
              sessionActiveMap={sessionActiveMap}
              onStageImage={handleStageHubImage}
              onClearStagedImage={() => {
                setStagedImage(null);
                setStagedThumbUrl('');
              }}
              onOpenStudy={handleOpenFromHub}
            />
          )}

          {route === 'fourier' && (
            <FourierWorkspace engine={getOrCreateFourier()} resolvedTheme={resolvedTheme} />
          )}

          {route === 'pixelcut' && <PixelCutWorkspace engine={getOrCreatePixelCut()} />}

          {route === 'paintstroke' && (
            <PaintStrokeWorkspace engine={getOrCreatePaintStroke()} />
          )}
        </div>
      </main>
    </div>
  );
};

export default App;
