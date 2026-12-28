import React, { useCallback, useEffect, useRef, useState } from 'react';
import { HubLanding } from './components/HubLanding';
import { SuiteNavbar } from './components/SuiteNavbar';
import type { RouteView, SharedSourcePayload, StudyId } from './config/brand';
import { CloseIcon, syncBrowserBrandForRoute } from './shared/brandIcons';
import { ConfirmReplaceModal } from './shared/ConfirmReplaceModal';
import { useI18n } from './shared/i18nContext';
import {
  loadInitialThemePref,
  persistThemePref,
  resolveTheme,
  type ResolvedTheme,
  type ThemePreference,
} from './shared/theme';
import { GenerativeLabEngine } from './shared/lab/labEngine';
import { LabWorkspace } from './shared/lab/LabWorkspace';
import { EXTRA_LAB_DEFS } from './studies/extraLabs';
import { FourierStudioEngine } from './studies/fourier/engine/studioEngine';
import {
  buildFourierInitialConfig,
  FourierWorkspace,
} from './studies/fourier/FourierWorkspace';
import { MuralStudioEngine } from './studies/mural/engine/studioEngine';
import {
  MURAL_INITIAL_CONFIG,
  MuralWorkspace,
} from './studies/mural/MuralWorkspace';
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
import {
  SOUNDFUNC_INITIAL_CONFIG,
  SoundFuncStudioEngine,
} from './studies/soundfunc/engine/studioEngine';
import { SoundFuncWorkspace } from './studies/soundfunc/SoundFuncWorkspace';

const ROUTE_STORAGE_KEY = 'prismStudioRoute';
const VALID_ROUTES = new Set<RouteView>([
  'hub',
  'fourier',
  'pixelcut',
  'paintstroke',
  'soundfunc',
  'mural',
  ...(Object.keys(EXTRA_LAB_DEFS) as StudyId[]),
]);

function getInitialRoute(): RouteView {
  try {
    // Clear legacy persistent localStorage route so closing a tab always returns to Hub
    localStorage.removeItem(ROUTE_STORAGE_KEY);
    const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase() as RouteView;
    if (VALID_ROUTES.has(hash)) return hash;
    const saved = sessionStorage.getItem(ROUTE_STORAGE_KEY) as RouteView | null;
    if (saved && VALID_ROUTES.has(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'hub';
}

interface PendingCrossHandoff {
  targetStudy: StudyId;
  targetImageName: string;
  targetSubjectNoun: string;
  payload: SharedSourcePayload;
}

export const App: React.FC = () => {
  const { t, locale } = useI18n();
  const tRef = useRef(t);
  tRef.current = t;
  const [route, setRouteState] = useState<RouteView>(getInitialRoute);
  const [themePref, setThemePref] = useState<ThemePreference>(loadInitialThemePref);
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() => resolveTheme(themePref));
  const resolvedThemeRef = useRef<ResolvedTheme>(resolvedTheme);
  resolvedThemeRef.current = resolvedTheme;

  const [stagedImage, setStagedImage] = useState<SharedSourcePayload | null>(null);
  const [stagedThumbUrl, setStagedThumbUrl] = useState('');
  const [suiteNotice, setSuiteNotice] = useState<string | null>(null);
  const [pendingHandoff, setPendingHandoff] = useState<PendingCrossHandoff | null>(null);
  const [handoffBusy, setHandoffBusy] = useState(false);

  // Independent studio engines, created lazily on first open and preserved across switches
  const fourierRef = useRef<FourierStudioEngine | null>(null);
  const pixelcutRef = useRef<PixelCutStudioEngine | null>(null);
  const paintRef = useRef<PaintStrokeStudioEngine | null>(null);
  const soundfuncRef = useRef<SoundFuncStudioEngine | null>(null);
  const muralRef = useRef<MuralStudioEngine | null>(null);
  const extraRefs = useRef<Partial<Record<StudyId, GenerativeLabEngine>>>({});

  const [sessionActiveMap, setSessionActiveMap] = useState<Record<StudyId, boolean>>({
    fourier: false,
    pixelcut: false,
    paintstroke: false,
    soundfunc: false,
    mural: false,
    stringart: false,
    dicemosaic: false,
    rubikmosaic: false,
    dominomosaic: false,
    ascii: false,
    fluid: false,
    pencilsketch: false,
    jellycut: false,
    laseretch: false,
    marbledrop: false,
    brickmosaic: false,
    pinart: false,
    voronoiglass: false,
    scratchboard: false,
  });
  const [activeHasImage, setActiveHasImage] = useState(false);
  const [activeBusy, setActiveBusy] = useState(false);
  const activeBusyRef = useRef(false);
  activeBusyRef.current = activeBusy;

  const routeRef = useRef<RouteView>(route);
  routeRef.current = route;

  const buildRouteUrl = (target: RouteView): string => {
    const base = window.location.pathname + window.location.search;
    return target === 'hub' ? base : `${base}#${target}`;
  };

  // Persist route in both sessionStorage and URL hash so links and browser Back/Forward work cleanly
  useEffect(() => {
    try {
      sessionStorage.setItem(ROUTE_STORAGE_KEY, route);
      const nextUrl = buildRouteUrl(route);
      if (window.location.pathname + window.location.search + window.location.hash !== nextUrl) {
        window.history.replaceState(null, '', nextUrl);
      }
    } catch {
      // ignore storage/history errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setRoute = useCallback((next: RouteView) => {
    if (activeBusyRef.current && next !== routeRef.current) {
      setSuiteNotice(t('app.busySwitch'));
      return;
    }
    if (next === routeRef.current) {
      setSuiteNotice(null);
      return;
    }
    setRouteState(next);
    setSuiteNotice(null);
    try {
      sessionStorage.setItem(ROUTE_STORAGE_KEY, next);
      window.history.pushState(null, '', buildRouteUrl(next));
    } catch {
      // ignore
    }
  }, [t]);

  useEffect(() => {
    if (!suiteNotice) return;
    const timerId = window.setTimeout(() => setSuiteNotice(null), 5000);
    return () => window.clearTimeout(timerId);
  }, [suiteNotice]);

  useEffect(() => {
    const onUrlChange = () => {
      const h = window.location.hash.replace(/^#\/?/, '').toLowerCase() as RouteView;
      const target: RouteView = VALID_ROUTES.has(h) ? h : 'hub';
      if (target === routeRef.current) return;
      if (activeBusyRef.current) {
        setSuiteNotice(tRef.current('app.busySwitch'));
        try {
          window.history.replaceState(null, '', buildRouteUrl(routeRef.current));
        } catch {
          // ignore
        }
        return;
      }
      setRouteState(target);
      setSuiteNotice(null);
      try {
        sessionStorage.setItem(ROUTE_STORAGE_KEY, target);
      } catch {
        // ignore
      }
    };
    window.addEventListener('hashchange', onUrlChange);
    window.addEventListener('popstate', onUrlChange);
    return () => {
      window.removeEventListener('hashchange', onUrlChange);
      window.removeEventListener('popstate', onUrlChange);
    };
  }, []);

  const getOrCreateFourier = useCallback((): FourierStudioEngine => {
    if (!fourierRef.current) {
      fourierRef.current = new FourierStudioEngine(buildFourierInitialConfig(resolvedThemeRef.current));
    }
    return fourierRef.current;
  }, []);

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

  const getOrCreateSoundFunc = useCallback((): SoundFuncStudioEngine => {
    if (!soundfuncRef.current) {
      soundfuncRef.current = new SoundFuncStudioEngine(SOUNDFUNC_INITIAL_CONFIG);
    }
    return soundfuncRef.current;
  }, []);

  const getOrCreateMural = useCallback((): MuralStudioEngine => {
    if (!muralRef.current) {
      muralRef.current = new MuralStudioEngine(MURAL_INITIAL_CONFIG);
    }
    return muralRef.current;
  }, []);

  const getOrCreateExtra = useCallback((id: StudyId): GenerativeLabEngine | null => {
    const def = EXTRA_LAB_DEFS[id];
    if (!def) return null;
    if (!extraRefs.current[id]) {
      extraRefs.current[id] = new GenerativeLabEngine(def);
    }
    return extraRefs.current[id]!;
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

  // Update browser favicon & tab title per active app and locale
  useEffect(() => {
    syncBrowserBrandForRoute(route, locale);
  }, [locale, route]);

  // Cleanup all instantiated engines on app unmount (clear refs so StrictMode remount starts fresh)
  useEffect(() => {
    return () => {
      fourierRef.current?.unmount();
      fourierRef.current = null;
      pixelcutRef.current?.suspend();
      pixelcutRef.current = null;
      paintRef.current?.suspend();
      paintRef.current = null;
      soundfuncRef.current?.suspend();
      soundfuncRef.current = null;
      muralRef.current?.suspend();
      muralRef.current = null;
      Object.values(extraRefs.current).forEach((eng) => eng?.dispose());
      extraRefs.current = {};
    };
  }, []);

  // Sync active sessions indicator + navbar state across route changes
  useEffect(() => {
    setSessionActiveMap({
      fourier: Boolean(fourierRef.current),
      pixelcut: Boolean(pixelcutRef.current),
      paintstroke: Boolean(paintRef.current),
      soundfunc: Boolean(soundfuncRef.current),
      mural: Boolean(muralRef.current),
      stringart: Boolean(extraRefs.current.stringart),
      dicemosaic: Boolean(extraRefs.current.dicemosaic),
      rubikmosaic: Boolean(extraRefs.current.rubikmosaic),
      dominomosaic: Boolean(extraRefs.current.dominomosaic),
      ascii: Boolean(extraRefs.current.ascii),
      fluid: Boolean(extraRefs.current.fluid),
      pencilsketch: Boolean(extraRefs.current.pencilsketch),
      jellycut: Boolean(extraRefs.current.jellycut),
      laseretch: Boolean(extraRefs.current.laseretch),
      marbledrop: Boolean(extraRefs.current.marbledrop),
      brickmosaic: Boolean(extraRefs.current.brickmosaic),
      pinart: Boolean(extraRefs.current.pinart),
      voronoiglass: Boolean(extraRefs.current.voronoiglass),
      scratchboard: Boolean(extraRefs.current.scratchboard),
    });
    if (route === 'hub') {
      setActiveHasImage(false);
      setActiveBusy(false);
      return;
    }
    if (route === 'fourier') {
      const eng = getOrCreateFourier();
      const s = eng.getSnapshot();
      setActiveHasImage(s.hasImage);
      setActiveBusy(s.isGenerating || s.isRecording);
      return eng.subscribe((snap) => {
        setActiveHasImage(snap.hasImage);
        setActiveBusy(snap.isGenerating || snap.isRecording);
      });
    }
    if (route === 'pixelcut') {
      const eng = getOrCreatePixelCut();
      const s = eng.getSnapshot();
      setActiveHasImage(s.hasImage);
      setActiveBusy(s.exporting);
      return eng.subscribe((snap) => {
        setActiveHasImage(snap.hasImage);
        setActiveBusy(snap.exporting);
      });
    }
    if (route === 'soundfunc') {
      const eng = getOrCreateSoundFunc();
      const s = eng.getSnapshot();
      setActiveHasImage(false);
      setActiveBusy(s.exporting || s.analyzing || s.ytLoading);
      return eng.subscribe((snap) => {
        setActiveHasImage(false);
        setActiveBusy(snap.exporting || snap.analyzing || snap.ytLoading);
      });
    }
    if (route === 'mural') {
      const eng = getOrCreateMural();
      const s = eng.getSnapshot();
      setActiveHasImage(s.hasImage);
      setActiveBusy(s.exporting);
      return eng.subscribe((snap) => {
        setActiveHasImage(snap.hasImage);
        setActiveBusy(snap.exporting);
      });
    }
    if (route === 'paintstroke') {
      const eng = getOrCreatePaintStroke();
      const s = eng.getSnapshot();
      setActiveHasImage(s.hasImage);
      setActiveBusy(s.exporting);
      return eng.subscribe((snap) => {
        setActiveHasImage(snap.hasImage);
        setActiveBusy(snap.exporting);
      });
    }
    if (EXTRA_LAB_DEFS[route]) {
      const eng = getOrCreateExtra(route);
      if (eng) {
        const s = eng.getSnapshot();
        setActiveHasImage(s.hasImage);
        setActiveBusy(s.exporting || s.isPreparing);
        return eng.subscribe((snap) => {
          setActiveHasImage(snap.hasImage);
          setActiveBusy(snap.exporting || snap.isPreparing);
        });
      }
    }
    setActiveHasImage(false);
    setActiveBusy(false);
    return undefined;
  }, [getOrCreateExtra, getOrCreateFourier, getOrCreateMural, getOrCreatePaintStroke, getOrCreatePixelCut, getOrCreateSoundFunc, route]);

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

  const executeStudyOpenWithImage = useCallback(
    (studyId: StudyId, payload: SharedSourcePayload) => {
      if (studyId === 'fourier') {
        const eng = getOrCreateFourier();
        eng.importExternalCanvas(payload.canvas, payload.name);
      } else if (studyId === 'pixelcut') {
        const eng = getOrCreatePixelCut();
        eng.importExternalCanvas(payload.canvas, payload.name);
      } else if (studyId === 'paintstroke') {
        const eng = getOrCreatePaintStroke();
        eng.importExternalCanvas(payload.canvas, payload.name);
      } else if (studyId === 'mural') {
        const eng = getOrCreateMural();
        eng.importExternalCanvas(payload.canvas, payload.name);
      } else if (EXTRA_LAB_DEFS[studyId]) {
        const eng = getOrCreateExtra(studyId);
        eng?.importExternalCanvas(payload.canvas, payload.name);
      } else {
        setRoute('soundfunc');
        return;
      }
      setRoute(studyId);
    },
    [getOrCreateExtra, getOrCreateFourier, getOrCreateMural, getOrCreatePaintStroke, getOrCreatePixelCut, setRoute],
  );

  const openStudyWithOptionalImage = useCallback(
    (studyId: StudyId, payload: SharedSourcePayload | null) => {
      if (activeBusyRef.current) {
        setSuiteNotice(t('app.busySend'));
        return;
      }
      if (!payload) {
        setRoute(studyId);
        return;
      }

      // Check whether destination study already has an unexported generated session
      if (studyId === 'fourier' && fourierRef.current) {
        const snap = fourierRef.current.getSnapshot();
        if (snap.isGenerating || snap.isRecording) {
          setSuiteNotice(t('app.studyBusy', { name: 'Fourier Studio' }));
          return;
        }
        if (snap.hasGenerated && !snap.hasExportedCurrent) {
          setPendingHandoff({
            targetStudy: 'fourier',
            targetImageName: snap.imageName || 'Fourier Studio',
            targetSubjectNoun: 'simulación',
            payload,
          });
          return;
        }
      } else if (studyId === 'pixelcut' && pixelcutRef.current) {
        const snap = pixelcutRef.current.getSnapshot();
        if (snap.exporting) {
          setSuiteNotice(t('app.studyBusy', { name: 'PixelCut 3D' }));
          return;
        }
        if (snap.hasGenerated && !snap.hasExportedCurrent) {
          setPendingHandoff({
            targetStudy: 'pixelcut',
            targetImageName: snap.imageName || 'PixelCut 3D',
            targetSubjectNoun: 'simulación 3D',
            payload,
          });
          return;
        }
      } else if (studyId === 'paintstroke' && paintRef.current) {
        const snap = paintRef.current.getSnapshot();
        if (snap.exporting) {
          setSuiteNotice(t('app.studyBusy', { name: 'PaintStroke 3D' }));
          return;
        }
        if (snap.hasGenerated && !snap.hasExportedCurrent) {
          setPendingHandoff({
            targetStudy: 'paintstroke',
            targetImageName: snap.imageName || 'PaintStroke 3D',
            targetSubjectNoun: 'pintura 3D',
            payload,
          });
          return;
        }
      } else if (studyId === 'mural' && muralRef.current) {
        const snap = muralRef.current.getSnapshot();
        if (snap.exporting) {
          setSuiteNotice(t('app.studyBusy', { name: 'MacroMural 3D' }));
          return;
        }
        if (snap.hasGenerated && !snap.hasExportedCurrent) {
          setPendingHandoff({
            targetStudy: 'mural',
            targetImageName: snap.imageName || 'MacroMural 3D',
            targetSubjectNoun: 'macromural 3D',
            payload,
          });
          return;
        }
      } else if (EXTRA_LAB_DEFS[studyId] && extraRefs.current[studyId]) {
        const eng = extraRefs.current[studyId]!;
        const snap = eng.getSnapshot();
        if (snap.exporting || snap.isPreparing) {
          setSuiteNotice(t('app.studyBusy', { name: eng.def.displayName }));
          return;
        }
        if (snap.hasGenerated && !snap.hasExportedCurrent) {
          setPendingHandoff({
            targetStudy: studyId,
            targetImageName: snap.imageName || eng.def.displayName,
            targetSubjectNoun: eng.def.subjectNoun,
            payload,
          });
          return;
        }
      }

      executeStudyOpenWithImage(studyId, payload);
    },
    [executeStudyOpenWithImage, setRoute, t],
  );

  const handleOpenFromHub = useCallback(
    (studyId: StudyId, withStagedImage: boolean) => {
      openStudyWithOptionalImage(studyId, withStagedImage ? stagedImage : null);
    },
    [openStudyWithOptionalImage, stagedImage],
  );

  const handleSendCurrentImageTo = useCallback(
    (targetStudy: StudyId) => {
      if (activeBusyRef.current) {
        setSuiteNotice(t('app.busyExport'));
        return;
      }
      let exported: SharedSourcePayload | null = null;
      if (route === 'fourier' && fourierRef.current) {
        exported = fourierRef.current.exportCurrentImageCanvas();
      } else if (route === 'pixelcut' && pixelcutRef.current) {
        exported = pixelcutRef.current.exportCurrentImageCanvas();
      } else if (route === 'paintstroke' && paintRef.current) {
        exported = paintRef.current.exportCurrentImageCanvas();
      } else if (route === 'mural' && muralRef.current) {
        exported = muralRef.current.exportCurrentImageCanvas();
      } else if (route !== 'hub' && extraRefs.current[route]) {
        exported = extraRefs.current[route]!.exportCurrentImageCanvas();
      }
      if (!exported) return;
      openStudyWithOptionalImage(targetStudy, exported);
    },
    [openStudyWithOptionalImage, route, t],
  );

  const exportTargetPng = async (study: StudyId): Promise<boolean> => {
    if (study === 'fourier' && fourierRef.current) return fourierRef.current.exportPng();
    if (study === 'pixelcut' && pixelcutRef.current) return pixelcutRef.current.exportPng();
    if (study === 'paintstroke' && paintRef.current) return paintRef.current.exportPng();
    if (study === 'mural' && muralRef.current) return muralRef.current.exportPng();
    if (extraRefs.current[study]) return extraRefs.current[study]!.exportPng();
    return false;
  };

  const exportTargetVideo = async (study: StudyId): Promise<void> => {
    if (study === 'fourier' && fourierRef.current) {
      await fourierRef.current.startOrAbortVideoExport('mp4');
    } else if (study === 'pixelcut' && pixelcutRef.current) {
      await pixelcutRef.current.exportVideo('mp4');
    } else if (study === 'paintstroke' && paintRef.current) {
      await paintRef.current.exportVideo('mp4');
    } else if (study === 'mural' && muralRef.current) {
      await muralRef.current.exportVideo('mp4');
    } else if (extraRefs.current[study]) {
      await extraRefs.current[study]!.exportVideo('mp4');
    }
  };

  return (
    <div className="app-root">
      <SuiteNavbar
        activeRoute={route}
        onSelectRoute={setRoute}
        activeStudyHasImage={activeHasImage}
        activeStudyBusy={activeBusy}
        onSendCurrentImageTo={handleSendCurrentImageTo}
        themePref={themePref}
        onThemeChange={setThemePref}
      />

      {suiteNotice && (
        <div className="drop-error-toast" role="alert">
          <span>{suiteNotice}</span>
          <button
            type="button"
            className="drop-error-toast-close"
            aria-label={t('app.closeNotice')}
            onClick={() => setSuiteNotice(null)}
          >
            <CloseIcon size={13} />
          </button>
        </div>
      )}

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

          {route === 'pixelcut' && (
            <PixelCutWorkspace engine={getOrCreatePixelCut()} resolvedTheme={resolvedTheme} />
          )}

          {route === 'paintstroke' && (
            <PaintStrokeWorkspace engine={getOrCreatePaintStroke()} resolvedTheme={resolvedTheme} />
          )}

          {route === 'soundfunc' && (
            <SoundFuncWorkspace engine={getOrCreateSoundFunc()} resolvedTheme={resolvedTheme} />
          )}

          {route === 'mural' && (
            <MuralWorkspace engine={getOrCreateMural()} resolvedTheme={resolvedTheme} />
          )}

          {route !== 'hub' && EXTRA_LAB_DEFS[route] && getOrCreateExtra(route) && (
            <LabWorkspace
              key={route}
              engine={getOrCreateExtra(route)!}
              resolvedTheme={resolvedTheme}
            />
          )}
        </div>
      </main>

      <ConfirmReplaceModal
        pending={
          pendingHandoff
            ? {
                kind: 'replace',
                label: pendingHandoff.payload.name || t('app.newImageLabel'),
                execute: () => {},
              }
            : null
        }
        currentImageName={pendingHandoff?.targetImageName ?? ''}
        videoFormat="mp4"
        subjectNoun={pendingHandoff?.targetSubjectNoun ?? 'simulación'}
        isBusy={handoffBusy}
        onCancel={() => {
          if (!handoffBusy) setPendingHandoff(null);
        }}
        onDiscardAndContinue={() => {
          if (!pendingHandoff) return;
          const cur = pendingHandoff;
          setPendingHandoff(null);
          executeStudyOpenWithImage(cur.targetStudy, cur.payload);
        }}
        onSavePngAndContinue={async () => {
          if (!pendingHandoff || handoffBusy) return;
          const cur = pendingHandoff;
          if (activeBusyRef.current) {
            setSuiteNotice(t('app.handoffBusy'));
            return;
          }
          const prevRoute = routeRef.current;
          const needsMountedCanvas =
            prevRoute !== cur.targetStudy &&
            (cur.targetStudy === 'pixelcut' ||
              cur.targetStudy === 'paintstroke' ||
              cur.targetStudy === 'mural');
          setHandoffBusy(true);
          try {
            if (needsMountedCanvas) {
              // Mount target WebGL canvas transiently without pushing history so exportPng() has displayCanvas
              setRouteState(cur.targetStudy);
              await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
            }
            const ok = await exportTargetPng(cur.targetStudy);
            if (!ok) {
              if (needsMountedCanvas) setRouteState(prevRoute);
              setSuiteNotice(t('app.handoffPngFailed'));
              return;
            }
            setPendingHandoff(null);
            executeStudyOpenWithImage(cur.targetStudy, cur.payload);
          } catch (err) {
            if (needsMountedCanvas) setRouteState(prevRoute);
            setSuiteNotice(err instanceof Error ? err.message : t('app.handoffPngError'));
          } finally {
            setHandoffBusy(false);
          }
        }}
        onExportVideoInstead={() => {
          if (!pendingHandoff || handoffBusy) return;
          const cur = pendingHandoff;
          if (activeBusyRef.current) {
            setSuiteNotice(t('app.busySwitch'));
            return;
          }
          setPendingHandoff(null);
          setRoute(cur.targetStudy);
          requestAnimationFrame(() => requestAnimationFrame(() => {
            void exportTargetVideo(cur.targetStudy).catch((err) => {
              setSuiteNotice(err instanceof Error ? err.message : t('app.handoffVideoError'));
            });
          }));
        }}
      />
    </div>
  );
};

export default App;
