import React, { useCallback, useEffect, useState } from 'react';
import { useGlobalImageDrop } from '../../shared/useGlobalImageDrop';
import { CanvasStage } from './components/CanvasStage';
import { SidebarControls } from './components/SidebarControls';
import { TransportBar } from './components/TransportBar';
import { unlockLiveAudio } from './engine/audioSynth';
import type { PixelCutStudioEngine } from './engine/studioEngine';
import type { StudioConfig, StudioSnapshot, VideoFormat } from './types/pixelcut';

export const PIXELCUT_INITIAL_CONFIG: StudioConfig = {
  topText: 'CAN YOU GUESS\nWHAT THIS IS?',
  showCounters: true,
  watermark: '@pixelcut.studio',
  aspect: '9:16',
  slabAspect: 'auto',
  material: 'clay_matte',
  environment: 'garden_table',
  sceneBgColor: 'auto',
  tableColor: 'auto',
  showGardenProps: true,
  cutSpeed: 1.0,
  roundPauseSec: 0.85,
  maxPixelsTarget: 16384,
  revealFinalPhoto: false,
  soundEnabled: true,
  soundPreset: 'soap_crisp',
  soundVol: 80,
  loopPlayback: true,
  bgMode: 'keep',
  bgTol: 34,
  blockBgStyle: 'solid',
  bgFillColor: '#8fa1b3',
  bgFillColor2: '#0f172a',
  fitMode: 'contain',
  imagePaddingPct: 0,
  imageZoom: 1.0,
  imageOffsetX: 0,
  imageOffsetY: 0,
};

interface PixelCutWorkspaceProps {
  engine: PixelCutStudioEngine;
}

export const PixelCutWorkspace: React.FC<PixelCutWorkspaceProps> = ({ engine }) => {
  const [config, setConfig] = useState<StudioConfig>(() => engine.getConfig());
  const [snapshot, setSnapshot] = useState<StudioSnapshot>(() => engine.getSnapshot());
  const [videoFormat, setVideoFormat] = useState<VideoFormat>('mp4');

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

  const onDropFile = useCallback((f: File) => engine.loadImageFile(f), [engine]);
  const onDropUrl = useCallback((u: string) => engine.loadImageUrl(u), [engine]);

  const { isDraggingOver, dropError, clearDropError } = useGlobalImageDrop({
    enabled: true,
    onFile: onDropFile,
    onUrl: onDropUrl,
    ignoreUrlInputId: 'pixelcutUrlInput',
  });

  return (
    <div className="study-3d">
      <div className="studio-shell">
        {isDraggingOver && (
          <div className="global-drop-overlay" aria-hidden="true">
            <div className="global-drop-box">
              <strong>Suelta tu imagen en PixelCut 3D</strong>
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
          onUpdateConfig={(patch) => engine.updateConfig(patch)}
          onSelectPreset={(id) => engine.loadPreset(id)}
          onUploadFile={(f) => engine.loadImageFile(f)}
          onLoadUrl={(u) => engine.loadImageUrl(u)}
          onAutoCenter={() => engine.autoCenterSubject()}
          onAutoPickBlockColor={() => engine.autoPickBlockColor()}
          onGenerateSimulation={() => engine.generateSimulation()}
          onTestRevealSound={() => engine.testRevealSound()}
        />

        <div className="stage-column">
          <CanvasStage engine={engine} aspect={config.aspect} snapshot={snapshot} />
          <TransportBar
            engine={engine}
            snapshot={snapshot}
            soundEnabled={config.soundEnabled}
            loopPlayback={config.loopPlayback}
            videoFormat={videoFormat}
            onVideoFormatChange={setVideoFormat}
          />
        </div>
      </div>
    </div>
  );
};
