import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CloseIcon } from '../../shared/brandIcons';
import { ConfirmReplaceModal } from '../../shared/ConfirmReplaceModal';
import { useI18n } from '../../shared/i18nContext';
import type { ResolvedTheme } from '../../shared/theme';
import { useGuardedSourceAction } from '../../shared/useGuardedSourceAction';
import { usePlaybackSpaceShortcut } from '../../shared/usePlaybackSpaceShortcut';
import { useStageFullscreen } from '../../shared/useStageFullscreen';
import { CanvasStage } from './components/CanvasStage';
import { SidebarControls } from './components/SidebarControls';
import { TransportBar } from './components/TransportBar';
import { FORMULA_PRESETS, SOUNDFUNC_PRESETS } from './engine/presets';
import type { SoundFuncStudioEngine } from './engine/studioEngine';
import { unlockSoundFuncLiveAudio } from './engine/synthEngine';
import { trSoundFunc, trSoundFuncDyn } from './i18n';
import type { SoundFuncConfig, SoundFuncSnapshot, VideoFormat } from './types/soundfunc';

interface SoundFuncWorkspaceProps {
  engine: SoundFuncStudioEngine;
  resolvedTheme?: ResolvedTheme;
}

export const SoundFuncWorkspace: React.FC<SoundFuncWorkspaceProps> = ({
  engine,
  resolvedTheme = 'dark',
}) => {
  const { locale } = useI18n();
  const tx = (s: string) => trSoundFunc(s, locale);
  const td = (s: string) => trSoundFuncDyn(s, locale);
  const [config, setConfig] = useState<SoundFuncConfig>(() => engine.getConfig());
  const [snapshot, setSnapshot] = useState<SoundFuncSnapshot>(() => engine.getSnapshot());
  const [videoFormat, setVideoFormat] = useState<VideoFormat>('mp4');
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const dragDepthRef = useRef(0);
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
    void engine.checkYoutubeApi();
    const onUnlock = () => unlockSoundFuncLiveAudio();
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
    hasGenerated: snapshot.hasTrack,
    hasExportedCurrent: snapshot.hasExportedCurrent,
    isBusy: snapshot.exporting || snapshot.analyzing || snapshot.ytLoading,
    onBusyNotice: (msg) => engine.reportNotice(msg, true),
    onExportPng: () => engine.exportPng(),
    onExportVideo: () => engine.exportVideo(videoFormat),
  });

  // Global audio/MIDI file drag-and-drop
  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      if (pendingAction || !e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsDraggingOver(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (pendingAction || !e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setIsDraggingOver(false);
    };
    const onDrop = (e: DragEvent) => {
      if (pendingAction || !e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDraggingOver(false);
      const file = e.dataTransfer.files?.[0];
      if (!file) return;
      requestAction({
        kind: 'replace',
        label: file.name || 'la nueva pista',
        execute: () => engine.loadFile(file),
      });
    };
    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [engine, pendingAction, requestAction]);

  usePlaybackSpaceShortcut({
    enabled:
      !(snapshot.exporting || snapshot.analyzing || snapshot.ytLoading) &&
      snapshot.hasTrack &&
      !pendingAction,
    onTogglePlay: () => engine.togglePlay(),
  });

  const dismissToast = useCallback(() => {
    engine.reportNotice('', false);
  }, [engine]);

  return (
    <div className="study-workspace study-soundfunc">
      <div className="studio-shell">
        {isDraggingOver && (
          <div className="global-drop-overlay" aria-hidden="true">
            <div className="global-drop-box">
              <strong>{tx('Suelta tu audio o MIDI en SoundFunc')}</strong>
              <span>{tx('MP3, WAV, M4A, MP4, WebM o archivo MIDI (.mid)')}</span>
            </div>
          </div>
        )}

        {snapshot.feedback && (
          <div
            className={`drop-error-toast ${snapshot.feedbackError ? '' : 'is-success'}`}
            role={snapshot.feedbackError ? 'alert' : 'status'}
            aria-live={snapshot.feedbackError ? 'assertive' : 'polite'}
            onClick={dismissToast}
          >
            <span>{td(snapshot.feedback)}</span>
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
            const p = SOUNDFUNC_PRESETS.find((item) => item.id === id);
            requestAction({
              kind: 'replace',
              label: `preset "${p?.label || id}"`,
              execute: () => engine.loadPreset(id),
            });
          }}
          onSelectFormulaPreset={(id) => {
            const fp = FORMULA_PRESETS.find((item) => item.id === id);
            requestAction({
              kind: 'replace',
              label: `fórmula "${fp?.label || id}"`,
              execute: () => engine.loadFormulaPreset(id),
            });
          }}
          onApplyFormula={(code) => engine.applyFreeFormula(code)}
          onRandomFormula={() => engine.randomizeFormula()}
          onOpenScoreInFormula={() => engine.openScoreInFormulaEditor()}
          onUploadFile={(file) =>
            requestAction({
              kind: 'replace',
              label: file.name || 'la nueva pista',
              execute: () => engine.loadFile(file),
            })
          }
          onFetchYoutubeInfo={(url) => void engine.fetchYoutubeInfo(url)}
          onExtractYoutubeAudio={(url) =>
            requestAction({
              kind: 'replace',
              label: 'el audio de YouTube',
              execute: () => engine.loadYoutubeAudio(url),
            })
          }
          onToggleTabCapture={() => {
            if (snapshot.isTabCapturing) {
              engine.stopTabCapture();
              return;
            }
            requestAction({
              kind: 'replace',
              label: 'la captura de pestaña',
              execute: () => void engine.startTabCapture(),
            });
          }}
          onReanalyze={() => engine.reanalyzeSource()}
          onClearSource={() =>
            requestAction({
              kind: 'clear',
              label: '',
              execute: () => engine.clearSource(),
            })
          }
          onTestTimbre={() => engine.testTimbre()}
          onReset={() => {
            engine.updateConfig({
              graphTheme: 'paper',
              canvasBgColor: 'auto',
              textColor: 'auto',
              accentColor: 'auto',
              cameraMode: 'overview',
              cameraZoom: 1.0,
              synthTimbre: 'dreamy',
              audioMixMode: 'synth',
              drumMode: 'off',
              soundVol: 82,
              originalVol: 75,
              playbackSpeed: 1.0,
              stepsPerBeat: 2,
              sensitivity: 58,
              scaleSnap: true,
              showBpm: true,
              showFormulas: true,
              showWatermark: true,
            });
            engine.reportNotice('Ajustes restablecidos a los valores base.', false);
          }}
          videoFormat={videoFormat}
          onChangeVideoFormat={setVideoFormat}
          onExportPng={() => void engine.exportPng()}
          onExportGif={() => void engine.startOrAbortGifExport()}
          onExportVideo={() => void engine.startOrAbortVideoExport(videoFormat)}
        />

        <main
          ref={stageColumnRef}
          className={`stage-column ${isFullscreen ? 'is-stage-fullscreen' : ''}`}
        >
          <CanvasStage
            engine={engine}
            aspect={config.aspect}
            playbackSpeed={config.playbackSpeed}
            snapshot={snapshot}
            resolvedTheme={resolvedTheme}
            onStartPreset={(id) => {
              const p = SOUNDFUNC_PRESETS.find((item) => item.id === id);
              requestAction({
                kind: 'replace',
                label: `preset "${p?.label || id}"`,
                execute: () => engine.loadPreset(id),
              });
            }}
            onStartFormulaPreset={(id) => {
              const fp = FORMULA_PRESETS.find((item) => item.id === id);
              requestAction({
                kind: 'replace',
                label: `fórmula "${fp?.label || id}"`,
                execute: () => engine.loadFormulaPreset(id),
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
          currentImageName={td(snapshot.trackName)}
          videoFormat={videoFormat}
          subjectNoun="secuencia musical"
          isBusy={confirmBusy || snapshot.exporting || snapshot.analyzing || snapshot.ytLoading}
          onCancel={handleCancel}
          onDiscardAndContinue={handleDiscardAndContinue}
          onSavePngAndContinue={handleSavePngAndContinue}
          onExportVideoInstead={handleExportVideoInstead}
        />
      </div>
    </div>
  );
};
