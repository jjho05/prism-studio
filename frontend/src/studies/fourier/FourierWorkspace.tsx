import React, { useCallback, useEffect, useState } from 'react';
import type { ResolvedTheme } from '../../shared/theme';
import { useGlobalImageDrop } from '../../shared/useGlobalImageDrop';
import { CanvasStage } from './components/CanvasStage';
import { SidebarControls } from './components/SidebarControls';
import { TransportBar } from './components/TransportBar';
import type { FourierStudioEngine } from './engine/studioEngine';
import type {
  CanvasAspect,
  StageTab,
  StudioConfig,
  StudioStatusSnapshot,
  VideoFormat,
} from './types/fourier';

const STROKE_BLUE_DARK = '#4db2ff';
const STROKE_BLUE_LIGHT = '#268ef5';

export function buildFourierInitialConfig(theme: ResolvedTheme): StudioConfig {
  const isLight = theme === 'light';
  return {
    bgMode: 'auto',
    bgTol: 36,
    renderMode: 'vectors_only',
    strokeColorPref: 'auto',
    strokeCustomHex: isLight ? STROKE_BLUE_LIGHT : STROKE_BLUE_DARK,
    canvasBg: isLight ? '#f4f6fa' : '#000000',
    canvasBgPref: 'auto',
    canvasBgCustomHex: isLight ? '#e2e8f0' : '#0f172a',
    traceMode: 'single',
    bridgeStyle: 'hidden',
    revealMode: 'progressive',
    smoothLevel: 25,
    edgeDetail: 58,
    maxArms: 12,
    harmonicsPct: 82,
    strokeWidth: 16,
    fillAlpha: 92,
    circleAlpha: 84,
    speed: 10,
    soundEnabled: true,
    soundPreset: 'tiktok_crystal',
    soundVol: 70,
    showFormula: true,
    showRefGhost: false,
    topText: '',
    watermark: '',
    loopPlayback: true,
    waveSignal: 'square',
    waveLayout: 'grid_iterations',
    waveMaxHarmonics: 25,
    waveAutoIterate: true,
    waveShowComponents: true,
  };
}

interface FourierWorkspaceProps {
  engine: FourierStudioEngine;
  resolvedTheme: ResolvedTheme;
}

export const FourierWorkspace: React.FC<FourierWorkspaceProps> = ({ engine, resolvedTheme }) => {
  const [videoFormat, setVideoFormat] = useState<VideoFormat>('mp4');
  const [config, setConfig] = useState<StudioConfig>(() => engine.getConfig());
  const [snapshot, setSnapshot] = useState<StudioStatusSnapshot>(() => engine.getSnapshot());

  useEffect(() => {
    const unsub = engine.subscribe((snap) => {
      setSnapshot(snap);
      setConfig(engine.getConfig());
    });
    return () => {
      unsub();
      engine.suspend();
    };
  }, [engine]);

  useEffect(() => {
    const cur = engine.getConfig();
    if (cur.canvasBgPref === 'auto') {
      const targetBg = resolvedTheme === 'light' ? '#f4f6fa' : '#000000';
      if (cur.canvasBg !== targetBg) {
        engine.updateConfig({ canvasBg: targetBg });
      }
    }
  }, [engine, resolvedTheme]);

  const executeDirectSourceAction = useCallback(
    (execute: () => Promise<void> | void) => {
      const liveSnap = engine.getSnapshot();
      if (liveSnap.isRecording || liveSnap.isGenerating) {
        engine.reportNotice('Espera a que termine la operación actual antes de cambiar de imagen.', true);
        return;
      }
      void execute();
    },
    [engine],
  );

  const onDropFile = useCallback(
    (f: File) => executeDirectSourceAction(() => engine.loadFromFile(f)),
    [engine, executeDirectSourceAction],
  );
  const onDropUrl = useCallback(
    (u: string) => executeDirectSourceAction(() => engine.loadFromUrl(u)),
    [engine, executeDirectSourceAction],
  );

  const { isDraggingOver, dropError, clearDropError } = useGlobalImageDrop({
    enabled: true,
    onFile: onDropFile,
    onUrl: onDropUrl,
    ignoreUrlInputId: 'txtImageUrl',
  });

  const handleUpdateConfig = useCallback(
    (partial: Partial<StudioConfig>) => {
      let nextPartial = partial;
      if (partial.canvasBgPref === 'auto' && !partial.canvasBg) {
        const autoHex = resolvedTheme === 'light' ? '#f4f6fa' : '#000000';
        nextPartial = { ...partial, canvasBg: autoHex };
      }
      setConfig((prev) => ({ ...prev, ...nextPartial }));
      engine.updateConfig(nextPartial);
    },
    [engine, resolvedTheme],
  );

  const handleMountCanvas = useCallback(
    (canvas: HTMLCanvasElement | null, host: HTMLElement | null) => {
      engine.mountCanvas(canvas, host);
    },
    [engine],
  );

  const handlePasteButtonClick = useCallback(async () => {
    if (snapshot.isRecording || snapshot.isGenerating) {
      engine.reportNotice('Espera a que termine la operación actual.', true);
      return;
    }
    if (!navigator.clipboard || !navigator.clipboard.read) {
      engine.reportNotice(
        'Acceso al portapapeles restringido por el navegador. Presiona Cmd/Ctrl + V sobre la ventana.',
        true,
      );
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          executeDirectSourceAction(() => engine.loadFromClipboardBlob(blob));
          return;
        }
      }
      if (navigator.clipboard.readText) {
        const clipText = (await navigator.clipboard.readText()).trim();
        if (/^(https?:\/\/|data:image\/)/i.test(clipText)) {
          executeDirectSourceAction(() => engine.loadFromUrl(clipText));
          return;
        }
      }
      engine.reportNotice('No se encontró ninguna imagen ni enlace válido en el portapapeles.', true);
    } catch {
      engine.reportNotice(
        'El navegador no permitió leer el portapapeles con el botón. Presiona Cmd/Ctrl + V directo.',
        true,
      );
    }
  }, [engine, executeDirectSourceAction, snapshot.isGenerating, snapshot.isRecording]);

  return (
    <div className="study-fourier">
      <div className="studio-shell">
        {isDraggingOver && (
          <div className="global-drop-overlay" aria-hidden="true">
            <div className="global-drop-box">
              <strong>Suelta tu imagen en Fourier Studio</strong>
              <span>PNG, JPG, WebP, SVG o imagen arrastrada del navegador</span>
            </div>
          </div>
        )}
        {dropError && (
          <div className="drop-error-toast" role="alert" onClick={clearDropError}>
            <span>{dropError}</span>
            <strong>✕</strong>
          </div>
        )}

        <SidebarControls
          config={config}
          snapshot={snapshot}
          onUpdateConfig={handleUpdateConfig}
          onLoadFile={(f) => executeDirectSourceAction(() => engine.loadFromFile(f))}
          onLoadUrl={(u) => {
            const trimmed = u.trim();
            if (!trimmed) {
              engine.reportNotice('Pega un enlace de imagen válido antes de cargar.', true);
              return;
            }
            executeDirectSourceAction(() => engine.loadFromUrl(trimmed));
          }}
          onSelectPreset={(id) => executeDirectSourceAction(() => engine.loadPreset(id))}
          onClearSource={() => executeDirectSourceAction(() => engine.clearSource())}
          onPasteClipboardClick={() => void handlePasteButtonClick()}
          onClearPickedBg={() => engine.clearAllBgSeeds()}
          onGenerate={() => void engine.generateSimulation(true)}
          onTestSound={() => engine.testSoundPreset()}
        />

        <main className="stage-column">
          <CanvasStage
            snapshot={snapshot}
            canvasBg={config.canvasBg}
            onMountCanvas={handleMountCanvas}
            onViewTabChange={(t: StageTab) => engine.setViewTab(t)}
            onAspectChange={(asp: CanvasAspect) => engine.setAspect(asp)}
            onCanvasClick={(x, y) => engine.handleCanvasClick(x, y)}
            onUndoBgSeed={() => engine.undoLastBgSeed()}
            onClearBgSeeds={() => engine.clearAllBgSeeds()}
            onCompareOriginalChange={(active) => engine.setCompareOriginal(active)}
            onToggleCompareOriginal={() => engine.toggleCompareOriginal()}
            onStartParametricPi={() => executeDirectSourceAction(() => engine.loadParametricTest())}
            onReturnManualMode={() => engine.returnToManualImageMode()}
            onTogglePlay={() => engine.togglePlayPause()}
            onRestart={() => engine.restartAnimation()}
          />

          <TransportBar
            engine={engine}
            snapshot={snapshot}
            soundEnabled={config.soundEnabled}
            loopPlayback={config.loopPlayback}
            videoFormat={videoFormat}
            onVideoFormatChange={setVideoFormat}
            onExportPng={() => void engine.exportPng()}
            onExportVideo={() => void engine.startOrAbortVideoExport(videoFormat)}
          />
        </main>
      </div>
    </div>
  );
};
