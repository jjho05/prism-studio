import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CloseIcon } from '../../shared/brandIcons';
import { ConfirmReplaceModal } from '../../shared/ConfirmReplaceModal';
import { readClipboardImageOrUrl } from '../../shared/dropHelper';
import { useI18n } from '../../shared/i18nContext';
import type { ResolvedTheme } from '../../shared/theme';
import { useGlobalImageDrop } from '../../shared/useGlobalImageDrop';
import { useGuardedSourceAction } from '../../shared/useGuardedSourceAction';
import { usePlaybackSpaceShortcut } from '../../shared/usePlaybackSpaceShortcut';
import { useStageFullscreen } from '../../shared/useStageFullscreen';
import { CanvasStage } from './components/CanvasStage';
import { SidebarControls } from './components/SidebarControls';
import { TransportBar } from './components/TransportBar';
import { FOURIER_PRESETS } from './engine/presets';
import type { FourierStudioEngine } from './engine/studioEngine';
import { trFourier, trFourierDyn } from './i18n';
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
    revealHoldSec: 3.5,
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
  const { locale } = useI18n();
  const tx = useCallback((s: string) => trFourier(s, locale), [locale]);
  const td = useCallback((s: string) => trFourierDyn(s, locale), [locale]);
  const [videoFormat, setVideoFormat] = useState<VideoFormat>('mp4');
  const [config, setConfig] = useState<StudioConfig>(() => engine.getConfig());
  const [snapshot, setSnapshot] = useState<StudioStatusSnapshot>(() => engine.getSnapshot());
  const stageColumnRef = useRef<HTMLElement | null>(null);
  const { isFullscreen, toggleFullscreen } = useStageFullscreen(stageColumnRef);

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

  const {
    pendingAction,
    confirmBusy,
    requestAction,
    handleCancel,
    handleDiscardAndContinue,
    handleSavePngAndContinue,
    handleExportVideoInstead,
  } = useGuardedSourceAction({
    hasGenerated: snapshot.hasGenerated,
    hasExportedCurrent: snapshot.hasExportedCurrent,
    isBusy: snapshot.isGenerating || snapshot.isRecording,
    onBusyNotice: (msg) => engine.reportNotice(msg, true),
    onExportPng: () => engine.exportPng(),
    onExportVideo: () => engine.startOrAbortVideoExport(videoFormat),
  });

  const onDropFile = useCallback(
    (f: File) =>
      requestAction({
        kind: 'replace',
        label: f.name || 'la nueva imagen',
        execute: () => engine.loadFromFile(f),
      }),
    [engine, requestAction],
  );

  const onDropUrl = useCallback(
    (u: string) =>
      requestAction({
        kind: 'replace',
        label: 'el enlace nuevo',
        execute: () => engine.loadFromUrl(u),
      }),
    [engine, requestAction],
  );

  const { isDraggingOver, dropError, clearDropError } = useGlobalImageDrop({
    enabled: !pendingAction,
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
    await readClipboardImageOrUrl({
      onBlob: (blob) =>
        requestAction({
          kind: 'replace',
          label: 'imagen del portapapeles',
          execute: () => engine.loadFromClipboardBlob(blob),
        }),
      onUrl: (clipText) =>
        requestAction({
          kind: 'replace',
          label: 'enlace del portapapeles',
          execute: () => engine.loadFromUrl(clipText),
        }),
      onError: (msg) => engine.reportNotice(msg, true),
    });
  }, [engine, requestAction, snapshot.isGenerating, snapshot.isRecording]);

  const showEngineFeedback =
    Boolean(snapshot.urlFeedback) && !snapshot.urlFeedback.startsWith('Cargando');
  const toastMessage = dropError || (showEngineFeedback ? snapshot.urlFeedback : '');
  const toastIsError = Boolean(dropError) || (showEngineFeedback && snapshot.urlFeedbackError);

  const isWaveView = snapshot.activeViewTab === 'waves';
  const canTogglePlayback = isWaveView
    ? !snapshot.isGenerating && !snapshot.isRecording
    : snapshot.hasGenerated && !snapshot.isGenerating && !snapshot.isRecording;

  usePlaybackSpaceShortcut({
    enabled: canTogglePlayback && !pendingAction,
    onTogglePlay: () => engine.togglePlayPause(),
  });

  const dismissToast = useCallback(() => {
    clearDropError();
    if (showEngineFeedback) {
      engine.reportNotice('', false);
    }
  }, [clearDropError, engine, showEngineFeedback]);

  return (
    <div className="study-workspace study-fourier">
      <div className="studio-shell">
        {isDraggingOver && (
          <div className="global-drop-overlay" aria-hidden="true">
            <div className="global-drop-box">
              <strong>{tx('Suelta tu imagen en Fourier Studio')}</strong>
              <span>{tx('PNG, JPG, WebP, SVG o imagen arrastrada del navegador')}</span>
            </div>
          </div>
        )}
        {toastMessage && (
          <div
            className={`drop-error-toast ${toastIsError ? '' : 'is-success'}`}
            role={toastIsError ? 'alert' : 'status'}
            aria-live={toastIsError ? 'assertive' : 'polite'}
            onClick={dismissToast}
          >
            <span>{td(toastMessage)}</span>
            <button
              type="button"
              className="drop-error-toast-close"
              aria-label={tx('Cerrar notificación')}
              onClick={(e) => {
                e.stopPropagation();
                dismissToast();
              }}
            >
              <CloseIcon size={13} />
            </button>
          </div>
        )}

        <SidebarControls
          config={config}
          snapshot={snapshot}
          isDragOverGlobal={isDraggingOver}
          onUpdateConfig={handleUpdateConfig}
          onLoadFile={(f) =>
            requestAction({
              kind: 'replace',
              label: f.name || 'la nueva imagen',
              execute: () => engine.loadFromFile(f),
            })
          }
          onLoadUrl={(u) => {
            const trimmed = u.trim();
            if (!trimmed) {
              engine.reportNotice('Pega un enlace de imagen válido antes de cargar.', true);
              return;
            }
            requestAction({
              kind: 'replace',
              label: 'el enlace ingresado',
              execute: () => engine.loadFromUrl(trimmed),
            });
          }}
          onSelectPreset={(id) => {
            const preset = FOURIER_PRESETS.find((p) => p.id === id);
            requestAction({
              kind: 'replace',
              label: `ejemplo "${preset?.label || id}"`,
              execute: () => engine.loadPreset(id),
            });
          }}
          onClearSource={() =>
            requestAction({
              kind: 'clear',
              label: '',
              execute: () => engine.clearSource(),
            })
          }
          onPasteClipboardClick={() => void handlePasteButtonClick()}
          onClearPickedBg={() => engine.clearAllBgSeeds()}
          onReset={() => {
            engine.updateConfig(buildFourierInitialConfig(resolvedTheme));
            engine.reportNotice('Ajustes restablecidos a los valores base.', false);
          }}
          onGenerate={() => void engine.generateSimulation(true)}
          onTestSound={() => engine.testSoundPreset()}
          videoFormat={videoFormat}
          onChangeVideoFormat={setVideoFormat}
          onExportPng={() => void engine.exportPng()}
          onExportGif={() => void engine.startOrAbortGifExport()}
          onExportVideo={() => void engine.startOrAbortVideoExport(videoFormat)}
        />

        <main ref={stageColumnRef} className={`stage-column ${isFullscreen ? 'is-stage-fullscreen' : ''}`}>
          <CanvasStage
            snapshot={snapshot}
            canvasBg={config.canvasBg}
            resolvedTheme={resolvedTheme}
            onMountCanvas={handleMountCanvas}
            onViewTabChange={(t: StageTab) => engine.setViewTab(t)}
            onAspectChange={(asp: CanvasAspect) => engine.setAspect(asp)}
            onCanvasClick={(x, y) => engine.handleCanvasClick(x, y)}
            onUndoBgSeed={() => engine.undoLastBgSeed()}
            onClearBgSeeds={() => engine.clearAllBgSeeds()}
            onToggleCompareOriginal={() => engine.toggleCompareOriginal()}
            onStartParametricPi={() =>
              requestAction({
                kind: 'replace',
                label: 'Curva π',
                execute: () => engine.loadParametricTest(),
              })
            }
            onReturnManualMode={() => {
              if (snapshot.isParametricSource) {
                requestAction({
                  kind: 'clear',
                  label: '',
                  execute: () => engine.returnToManualImageMode(),
                });
                return;
              }
              engine.returnToManualImageMode();
            }}
          />

          <TransportBar
            engine={engine}
            snapshot={snapshot}
            soundEnabled={config.soundEnabled}
            loopPlayback={config.loopPlayback}
            videoFormat={videoFormat}
            isFullscreen={isFullscreen}
            onToggleFullscreen={toggleFullscreen}
            onVideoFormatChange={setVideoFormat}
            onExportPng={() => void engine.exportPng()}
            onExportGif={() => void engine.startOrAbortGifExport()}
            onExportVideo={() => void engine.startOrAbortVideoExport(videoFormat)}
          />
        </main>

        <ConfirmReplaceModal
          pending={pendingAction ? { ...pendingAction, label: td(pendingAction.label) } : null}
          currentImageName={snapshot.hasImage ? td(snapshot.imageName) : tx('Sin imagen')}
          videoFormat={videoFormat}
          subjectNoun="simulación"
          isBusy={confirmBusy || snapshot.isGenerating || snapshot.isRecording}
          onCancel={handleCancel}
          onDiscardAndContinue={() => void handleDiscardAndContinue()}
          onSavePngAndContinue={() => void handleSavePngAndContinue()}
          onExportVideoInstead={handleExportVideoInstead}
        />
      </div>
    </div>
  );
};
