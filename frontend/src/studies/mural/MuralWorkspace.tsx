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
import { unlockLiveAudio } from './engine/audioSynth';
import { BUILTIN_PRESETS } from './engine/presets';
import type { MuralStudioEngine } from './engine/studioEngine';
import { trMural, trMuralDyn } from './i18n';
import type { StudioConfig, StudioSnapshot, VideoFormat } from './types/mural';

export const MURAL_INITIAL_CONFIG: StudioConfig = {
  topText: 'CAN YOU GUESS\nTHE MURAL?',
  showCounters: true,
  watermark: '@macromural.studio',
  aspect: '9:16',
  slabAspect: 'auto',
  muralMode: 'combo',
  coverageMode: 'full_hill',
  environment: 'cdmx_hill',
  houseDensity: 'dense',
  muralScale: 1.0,
  facadeRealism: 0.62,
  edgeFeather: 0.0,
  haloEnabled: true,
  haloColor: '#2596e8',
  orbitSide: 'left',
  cameraZoom: 1.0,
  animSpeed: 1.0,
  revealHoldSec: 5.5,
  soundEnabled: true,
  soundPreset: 'roller_soft',
  soundVol: 75,
  loopPlayback: true,
  bgMode: 'keep',
  bgTol: 34,
  blockBgStyle: 'solid',
  bgFillColor: '#2596e8',
  bgFillColor2: '#1e293b',
  fitMode: 'cover',
  imagePaddingPct: 0,
  imageZoom: 1.0,
  imageOffsetX: 0,
  imageOffsetY: 0,
  sceneBgColor: 'auto',
  overlayTextColor: 'auto',
  overlayStrokeColor: 'auto',
  overlayAccentColor: 'auto',
};

interface MuralWorkspaceProps {
  engine: MuralStudioEngine;
  resolvedTheme?: ResolvedTheme;
}

export const MuralWorkspace: React.FC<MuralWorkspaceProps> = ({
  engine,
  resolvedTheme = 'dark',
}) => {
  const { locale } = useI18n();
  const tx = useCallback((s: string) => trMural(s, locale), [locale]);
  const td = useCallback((s: string) => trMuralDyn(s, locale), [locale]);
  const [config, setConfig] = useState<StudioConfig>(() => engine.getConfig());
  const [snapshot, setSnapshot] = useState<StudioSnapshot>(() => engine.getSnapshot());
  const [videoFormat, setVideoFormat] = useState<VideoFormat>('mp4');
  const stageColumnRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    engine.setResolvedTheme(resolvedTheme);
  }, [engine, resolvedTheme]);

  const { isFullscreen, toggleFullscreen } = useStageFullscreen(stageColumnRef);

  useEffect(() => {
    const unsub = engine.subscribe((snap) => {
      setSnapshot(snap);
      setConfig(engine.getConfig());
    });
    const onUnlock = () => unlockLiveAudio();
    window.addEventListener('pointerdown', onUnlock, { once: true });
    window.addEventListener('keydown', onUnlock, { once: true });
    return () => {
      unsub();
      window.removeEventListener('pointerdown', onUnlock);
      window.removeEventListener('keydown', onUnlock);
      engine.suspend();
    };
  }, [engine]);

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
    isBusy: snapshot.exporting,
    onBusyNotice: (msg) => engine.reportNotice(msg, true),
    onExportPng: () => engine.exportPng(),
    onExportVideo: () => engine.exportVideo(videoFormat),
  });

  const onDropFile = useCallback(
    (f: File) =>
      requestAction({
        kind: 'replace',
        label: f.name || 'la nueva imagen',
        execute: () => engine.loadImageFile(f),
      }),
    [engine, requestAction],
  );

  const onDropUrl = useCallback(
    (u: string) =>
      requestAction({
        kind: 'replace',
        label: 'el enlace nuevo',
        execute: () => engine.loadImageUrl(u),
      }),
    [engine, requestAction],
  );

  const { isDraggingOver, dropError, clearDropError } = useGlobalImageDrop({
    enabled: !pendingAction,
    onFile: onDropFile,
    onUrl: onDropUrl,
    ignoreUrlInputId: 'muralUrlInput',
  });

  const handlePasteButtonClick = useCallback(async () => {
    if (snapshot.exporting) {
      engine.reportNotice('Espera a que termine la exportación actual.', true);
      return;
    }
    await readClipboardImageOrUrl({
      onBlob: (blob, mimeType) => {
        const file = new File([blob], 'pegado_portapapeles.png', { type: mimeType || 'image/png' });
        requestAction({
          kind: 'replace',
          label: 'imagen del portapapeles',
          execute: () => engine.loadImageFile(file),
        });
      },
      onUrl: (clipUrl) =>
        requestAction({
          kind: 'replace',
          label: 'enlace del portapapeles',
          execute: () => engine.loadImageUrl(clipUrl),
        }),
      onError: (msg) => engine.reportNotice(msg, true),
    });
  }, [engine, requestAction, snapshot.exporting]);

  const showEngineFeedback =
    Boolean(snapshot.urlFeedback) && !snapshot.urlFeedback.startsWith('Cargando');
  const toastMessage = dropError || (showEngineFeedback ? snapshot.urlFeedback : '');
  const toastIsError = Boolean(dropError) || (showEngineFeedback && snapshot.urlFeedbackError);

  usePlaybackSpaceShortcut({
    enabled: !snapshot.exporting && snapshot.hasGenerated && !pendingAction,
    onTogglePlay: () => engine.togglePlay(),
  });

  const dismissToast = useCallback(() => {
    clearDropError();
    if (showEngineFeedback) {
      engine.reportNotice('', false);
    }
  }, [clearDropError, engine, showEngineFeedback]);

  return (
    <div className="study-workspace study-3d study-mural">
      <div className="studio-shell">
        {isDraggingOver && (
          <div className="global-drop-overlay" aria-hidden="true">
            <div className="global-drop-box">
              <strong>{tx('Suelta tu imagen en MacroMural 3D')}</strong>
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
          onUpdateConfig={(patch) => engine.updateConfig(patch)}
          onSelectPreset={(id) => {
            const p = BUILTIN_PRESETS.find((item) => item.id === id);
            requestAction({
              kind: 'replace',
              label: `ejemplo "${p?.label || id}"`,
              execute: () => engine.loadPreset(id),
            });
          }}
          onUploadFile={(f) =>
            requestAction({
              kind: 'replace',
              label: f.name || 'la nueva imagen',
              execute: () => engine.loadImageFile(f),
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
              execute: () => engine.loadImageUrl(trimmed),
            });
          }}
          onPasteClipboard={() => void handlePasteButtonClick()}
          onClearSource={() =>
            requestAction({
              kind: 'clear',
              label: '',
              execute: () => engine.clearSource(),
            })
          }
          onAutoCenter={() => engine.autoCenterSubject()}
          onAutoPickHaloColor={() => engine.autoPickHaloColor()}
          onReset={() => {
            engine.updateConfig({
              ...MURAL_INITIAL_CONFIG,
              aspect: config.aspect,
            });
            engine.reportNotice('Ajustes restablecidos a los valores base.', false);
          }}
          onGenerateSimulation={() => engine.generateSimulation()}
          onTestFinalSound={() => engine.testFinalSound()}
          videoFormat={videoFormat}
          onChangeVideoFormat={setVideoFormat}
          onExportPng={() => void engine.exportPng()}
          onExportGif={() => void engine.startOrAbortGifExport()}
          onExportVideo={() => void engine.startOrAbortVideoExport(videoFormat)}
        />

        <main ref={stageColumnRef} className={`stage-column ${isFullscreen ? 'is-stage-fullscreen' : ''}`}>
          <CanvasStage
            engine={engine}
            aspect={config.aspect}
            snapshot={snapshot}
            resolvedTheme={resolvedTheme}
            onStartPreset={(id) => {
              const p = BUILTIN_PRESETS.find((item) => item.id === id);
              requestAction({
                kind: 'replace',
                label: `ejemplo "${p?.label || id}"`,
                execute: () => engine.loadPreset(id),
              });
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
          />
        </main>

        <ConfirmReplaceModal
          pending={pendingAction ? { ...pendingAction, label: td(pendingAction.label) } : null}
          currentImageName={td(snapshot.imageName)}
          videoFormat={videoFormat}
          subjectNoun="macromural 3D"
          isBusy={confirmBusy || snapshot.exporting}
          onCancel={handleCancel}
          onDiscardAndContinue={() => void handleDiscardAndContinue()}
          onSavePngAndContinue={() => void handleSavePngAndContinue()}
          onExportVideoInstead={handleExportVideoInstead}
        />
      </div>
    </div>
  );
};
