import React, { useState } from 'react';
import {
  CloseIcon,
  rangeFillStyle,
  STUDY_ACCENT_GRADIENT,
  StudyLogoIcon,
} from '../../../shared/brandIcons';
import { StudioCameraZoomSlider } from '../../../shared/StudioCameraControl';
import { SOUNDFUNC_PRESETS } from '../engine/presets';
import type {
  AudioMixMode,
  CameraMode,
  SoundFuncConfig,
  SoundFuncSnapshot,
  SoundFuncTheme,
  SynthTimbre,
} from '../types/soundfunc';

interface SidebarControlsProps {
  config: SoundFuncConfig;
  snapshot: SoundFuncSnapshot;
  isDragOverGlobal?: boolean;
  onUpdateConfig: (patch: Partial<SoundFuncConfig>) => void;
  onSelectPreset: (id: string) => void;
  onUploadFile: (file: File) => void;
  onFetchYoutubeInfo: (url: string) => void;
  onExtractYoutubeAudio: (url: string) => void;
  onToggleTabCapture: () => void;
  onReanalyze: () => void;
  onClearSource: () => void;
}

const TITLE_CHIPS: ReadonlyArray<{ label: string; text: string }> = [
  { label: 'Clásico', text: 'math functions you can hear' },
  { label: '¿Adivinas?', text: '¿ADIVINAS LA CANCIÓN?' },
  { label: 'Guess', text: 'CAN YOU GUESS\nTHE SONG?' },
  { label: 'Sin título', text: '' },
];

export const SidebarControls: React.FC<SidebarControlsProps> = ({
  config,
  snapshot,
  isDragOverGlobal = false,
  onUpdateConfig,
  onSelectPreset,
  onUploadFile,
  onFetchYoutubeInfo,
  onExtractYoutubeAudio,
  onToggleTabCapture,
  onReanalyze,
  onClearSource,
}) => {
  const [sourceTab, setSourceTab] = useState<'presets' | 'youtube' | 'file'>('presets');
  const [openStyleAdv, setOpenStyleAdv] = useState(false);
  const [openAnalysisAdv, setOpenAnalysisAdv] = useState(true);

  const isBusy = snapshot.exporting || snapshot.analyzing || snapshot.ytLoading;
  const activePreset = SOUNDFUNC_PRESETS.find((p) => snapshot.trackName === p.label);

  const summaryText = snapshot.hasTrack
    ? `${snapshot.bpm} BPM · ${snapshot.totalSteps} pasos · ${snapshot.scaleLabel}`
    : 'Esperando audio, MIDI o preset';

  const maxClipStart =
    snapshot.audioDurationTotalSec > 4
      ? Math.max(0, Math.floor(snapshot.audioDurationTotalSec - 4))
      : snapshot.ytVideoDurationSec > 4
        ? Math.max(0, Math.floor(snapshot.ytVideoDurationSec - 4))
        : 240;

  return (
    <aside className="sidebar macos-sidebar" aria-label="Inspector de SoundFunc">
      <header className="macos-toolbar">
        <div className="macos-brand-bar">
          <div className="macos-title-group">
            <span
              className="macos-app-badge"
              style={{ background: STUDY_ACCENT_GRADIENT.soundfunc }}
              aria-hidden="true"
            >
              <StudyLogoIcon id="soundfunc" size={19} />
            </span>
            <h1 className="macos-app-title">SoundFunc</h1>
          </div>
        </div>
      </header>

      <div className="macos-inspector-scroll">
        {/* SECCIÓN 1: FUENTE MUSICAL (PRESETS / YOUTUBE / ARCHIVO / PESTAÑA) */}
        <section className="macos-section">
          <div className="macos-section-head">
            <h2 className="macos-section-title">Audio y Fórmulas</h2>
            <span className="macos-meta-label">{snapshot.hasTrack ? `${snapshot.bpm} BPM` : 'Sin pista'}</span>
          </div>

          {snapshot.hasTrack && (
            <div className="sf-track-pill">
              <div className="sf-track-meta">
                <strong title={snapshot.trackName}>{snapshot.trackName}</strong>
                <span>{summaryText}</span>
              </div>
              <button
                type="button"
                className="macos-btn macos-btn-xs"
                disabled={isBusy}
                onClick={onClearSource}
                title="Quitar pista actual"
                aria-label="Quitar pista actual"
              >
                <CloseIcon size={12} />
              </button>
            </div>
          )}

          <div className="macos-seg macos-seg-grid3" role="tablist" aria-label="Fuente de audio">
            <button
              type="button"
              role="tab"
              aria-selected={sourceTab === 'presets'}
              className={`macos-seg-btn ${sourceTab === 'presets' ? 'is-active' : ''}`}
              onClick={() => setSourceTab('presets')}
            >
              Presets
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sourceTab === 'youtube'}
              className={`macos-seg-btn ${sourceTab === 'youtube' ? 'is-active' : ''}`}
              onClick={() => setSourceTab('youtube')}
            >
              YouTube
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sourceTab === 'file'}
              className={`macos-seg-btn ${sourceTab === 'file' ? 'is-active' : ''}`}
              onClick={() => setSourceTab('file')}
            >
              Archivo / Tab
            </button>
          </div>

          {sourceTab === 'presets' && (
            <div className="macos-preset-row">
              {SOUNDFUNC_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={isBusy}
                  className={`macos-preset-chip ${activePreset?.id === p.id ? 'is-selected' : ''}`}
                  onClick={() => onSelectPreset(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}

          {sourceTab === 'youtube' && (
            <div className="sf-source-box">
              <div className="sf-yt-row">
                <input
                  id="soundfuncYtUrlInput"
                  type="url"
                  className="macos-input"
                  disabled={isBusy}
                  placeholder="https://www.youtube.com/watch?v=..."
                  value={config.ytUrl}
                  onChange={(e) => onUpdateConfig({ ytUrl: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && config.ytUrl.trim()) {
                      e.preventDefault();
                      onExtractYoutubeAudio(config.ytUrl);
                    }
                  }}
                />
                <button
                  type="button"
                  className="macos-btn macos-btn-xs"
                  disabled={isBusy || !config.ytUrl.trim()}
                  onClick={() => onFetchYoutubeInfo(config.ytUrl)}
                  title="Ver título y duración del video"
                >
                  Info
                </button>
              </div>

              {snapshot.ytVideoTitle && (
                <div className="sf-yt-info-line" title={snapshot.ytVideoTitle}>
                  <strong>{snapshot.ytVideoTitle}</strong>
                  <span>{Math.round(snapshot.ytVideoDurationSec)}s</span>
                </div>
              )}

              <div className="sf-slice-grid">
                <label className="sf-slice-field">
                  <span>Inicio (s)</span>
                  <input
                    type="number"
                    className="macos-input"
                    min={0}
                    max={maxClipStart}
                    step={1}
                    disabled={isBusy}
                    value={config.clipStartSec}
                    onChange={(e) =>
                      onUpdateConfig({ clipStartSec: Math.max(0, parseInt(e.target.value || '0', 10)) })
                    }
                  />
                </label>
                <label className="sf-slice-field">
                  <span>Duración (s)</span>
                  <input
                    type="number"
                    className="macos-input"
                    min={4}
                    max={32}
                    step={1}
                    disabled={isBusy}
                    value={config.clipDurationSec}
                    onChange={(e) =>
                      onUpdateConfig({
                        clipDurationSec: Math.max(4, Math.min(32, parseInt(e.target.value || '16', 10))),
                      })
                    }
                  />
                </label>
              </div>

              <button
                type="button"
                className="macos-cta-btn is-primary"
                disabled={isBusy || !config.ytUrl.trim()}
                onClick={() => onExtractYoutubeAudio(config.ytUrl)}
              >
                {snapshot.ytLoading ? 'Extrayendo tramo de YouTube…' : 'Extraer y analizar YouTube'}
              </button>

              {snapshot.youtubeApiAvailable === false && (
                <p className="sf-inline-hint">
                  Enlace directo disponible en modo local (<code>python3 iniciar.py</code>). En navegador estático usa <strong>Archivo / Tab → Capturar pestaña</strong>.
                </p>
              )}
            </div>
          )}

          {sourceTab === 'file' && (
            <div className={`sf-source-box ${isDragOverGlobal ? 'is-drag-over' : ''}`}>
              <input
                id="soundfuncFileInput"
                type="file"
                accept=".mid,.midi,.mp3,.wav,.m4a,.aac,.ogg,.mp4,.mov,.webm,audio/*,video/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadFile(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                className="macos-btn"
                style={{ width: '100%' }}
                disabled={isBusy}
                onClick={() => document.getElementById('soundfuncFileInput')?.click()}
              >
                Subir Audio / Video / MIDI…
              </button>
              <button
                type="button"
                className={`macos-btn ${snapshot.isTabCapturing ? 'is-accent' : ''}`}
                style={{ width: '100%' }}
                disabled={snapshot.exporting || snapshot.analyzing}
                onClick={onToggleTabCapture}
              >
                {snapshot.isTabCapturing
                  ? `Detener captura (${snapshot.tabCaptureSec}s / 24s)`
                  : 'Capturar audio de pestaña (Chrome)'}
              </button>
              <p className="sf-inline-hint">
                Soporta arrastrar MP3, WAV, M4A, MP4 o archivos <code>.mid</code> directamente al estudio.
              </p>
            </div>
          )}
        </section>

        {/* SECCIÓN 2: TEXTO, TEMA Y CÁMARA */}
        <section className="macos-section">
          <div className="macos-section-head">
            <h2 className="macos-section-title">Título y plano cartesiano</h2>
            <span className="macos-meta-label">{config.aspect}</span>
          </div>

          <textarea
            className="macos-textarea"
            rows={2}
            disabled={isBusy}
            placeholder="math functions you can hear"
            value={config.topTitle}
            onChange={(e) => onUpdateConfig({ topTitle: e.target.value })}
          />

          <div className="macos-preset-row">
            {TITLE_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={isBusy}
                className={`macos-preset-chip ${config.topTitle === chip.text ? 'is-selected' : ''}`}
                onClick={() => onUpdateConfig({ topTitle: chip.text })}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="macos-prop-row">
            <span className="macos-prop-label">Tema gráfica</span>
            <div className="macos-seg macos-seg-grid4">
              {(
                [
                  { id: 'paper', label: 'Papel' },
                  { id: 'dark', label: 'Oscuro' },
                  { id: 'cream', label: 'Crema' },
                  { id: 'auto', label: 'Auto' },
                ] as Array<{ id: SoundFuncTheme; label: string }>
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={isBusy}
                  className={`macos-seg-btn ${config.graphTheme === t.id ? 'is-active' : ''}`}
                  onClick={() => onUpdateConfig({ graphTheme: t.id })}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="macos-prop-row">
            <span className="macos-prop-label">Cámara</span>
            <div className="macos-seg macos-seg-grid2">
              {(
                [
                  { id: 'overview', label: 'Centrado' },
                  { id: 'scroll', label: 'Seguimiento' },
                ] as Array<{ id: CameraMode; label: string }>
              ).map((cm) => (
                <button
                  key={cm.id}
                  type="button"
                  disabled={isBusy}
                  className={`macos-seg-btn ${config.cameraMode === cm.id ? 'is-active' : ''}`}
                  onClick={() => onUpdateConfig({ cameraMode: cm.id })}
                >
                  {cm.label}
                </button>
              ))}
            </div>
          </div>

          <StudioCameraZoomSlider
            value={config.cameraZoom}
            disabled={isBusy}
            onChange={(val) => onUpdateConfig({ cameraZoom: val })}
          />

          <div className="macos-disclosure">
            <button
              type="button"
              className="macos-disclosure-btn"
              aria-expanded={openStyleAdv}
              onClick={() => setOpenStyleAdv((v) => !v)}
            >
              <span className="macos-disclosure-title">
                <span className={`macos-disclosure-arrow ${openStyleAdv ? 'is-open' : ''}`}>›</span>
                Etiquetas, fórmulas y marca
              </span>
            </button>
            {openStyleAdv && (
              <div className="macos-disclosure-content">
                <label className="macos-toggle-row">
                  <span>Mostrar BPM bajo el título</span>
                  <span className="macos-switch">
                    <input
                      type="checkbox"
                      disabled={isBusy}
                      checked={config.showBpm}
                      onChange={(e) => onUpdateConfig({ showBpm: e.target.checked })}
                    />
                    <span className="macos-switch-track" />
                  </span>
                </label>
                <label className="macos-toggle-row">
                  <span>Fórmulas dinámicas en vivo</span>
                  <span className="macos-switch">
                    <input
                      type="checkbox"
                      disabled={isBusy}
                      checked={config.showFormulas}
                      onChange={(e) => onUpdateConfig({ showFormulas: e.target.checked })}
                    />
                    <span className="macos-switch-track" />
                  </span>
                </label>
                <label className="macos-toggle-row">
                  <span>Marca de agua en eje</span>
                  <span className="macos-switch">
                    <input
                      type="checkbox"
                      disabled={isBusy}
                      checked={config.showWatermark}
                      onChange={(e) => onUpdateConfig({ showWatermark: e.target.checked })}
                    />
                    <span className="macos-switch-track" />
                  </span>
                </label>
                {config.showWatermark && (
                  <div className="macos-prop-row">
                    <label htmlFor="inpSfWatermark" className="macos-prop-label">Marca</label>
                    <input
                      id="inpSfWatermark"
                      type="text"
                      className="macos-input"
                      disabled={isBusy}
                      value={config.watermark}
                      onChange={(e) => onUpdateConfig({ watermark: e.target.value })}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* SECCIÓN 3: SÍNTESIS SONORA Y ANÁLISIS DSP */}
        <section className="macos-section macos-section-last">
          <div className="macos-section-head">
            <h2 className="macos-section-title">Síntesis y extracción</h2>
            <span className="macos-meta-label">{config.playbackSpeed.toFixed(2)}×</span>
          </div>

          <div className="macos-prop-row">
            <label htmlFor="selSfTimbre" className="macos-prop-label">Timbre</label>
            <div className="macos-select-wrap">
              <select
                id="selSfTimbre"
                className="macos-select"
                disabled={isBusy}
                value={config.synthTimbre}
                onChange={(e) => onUpdateConfig({ synthTimbre: e.target.value as SynthTimbre })}
              >
                <option value="dreamy">Dreamy Synth (Viral)</option>
                <option value="epiano">Electric Piano suave</option>
                <option value="celesta">Celesta / Caja musical</option>
                <option value="chiptune">Chip 8-Bit</option>
                <option value="desmos">Desmos Audio Trace</option>
              </select>
            </div>
          </div>

          {snapshot.hasAudioBuffer && (
            <div className="macos-prop-row">
              <span className="macos-prop-label">Audio video</span>
              <div className="macos-seg macos-seg-grid3">
                {(
                  [
                    { id: 'synth', label: 'Synth' },
                    { id: 'blend', label: 'Comparar' },
                    { id: 'original', label: 'Original' },
                  ] as Array<{ id: AudioMixMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isBusy}
                    className={`macos-seg-btn ${config.audioMixMode === m.id ? 'is-active' : ''}`}
                    onClick={() => onUpdateConfig({ audioMixMode: m.id })}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="macos-slider-group">
            <div className="macos-slider-head">
              <span>Velocidad</span>
              <span className="macos-val-text">{config.playbackSpeed.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              className="macos-range"
              style={rangeFillStyle(config.playbackSpeed, 0.5, 1.8)}
              min={0.5}
              max={1.8}
              step={0.05}
              disabled={isBusy}
              value={config.playbackSpeed}
              onChange={(e) => onUpdateConfig({ playbackSpeed: parseFloat(e.target.value) })}
            />
          </div>

          <div className="macos-slider-group">
            <div className="macos-slider-head">
              <span>Volumen synth</span>
              <span className="macos-val-text">{config.soundVol}%</span>
            </div>
            <input
              type="range"
              className="macos-range"
              style={rangeFillStyle(config.soundVol, 0, 100)}
              min={0}
              max={100}
              step={5}
              disabled={isBusy || !config.soundEnabled}
              value={config.soundVol}
              onChange={(e) => onUpdateConfig({ soundVol: parseInt(e.target.value, 10) })}
            />
          </div>

          {(snapshot.hasAudioBuffer || snapshot.sourceKind === 'midi') && (
            <div className="macos-disclosure">
              <button
                type="button"
                className="macos-disclosure-btn"
                aria-expanded={openAnalysisAdv}
                onClick={() => setOpenAnalysisAdv((v) => !v)}
              >
                <span className="macos-disclosure-title">
                  <span className={`macos-disclosure-arrow ${openAnalysisAdv ? 'is-open' : ''}`}>›</span>
                  Análisis rítmico y recorte
                </span>
                <span className="macos-disclosure-meta">{snapshot.stepsPerBeat === 4 ? '1/16' : '1/8'}</span>
              </button>
              {openAnalysisAdv && (
                <div className="macos-disclosure-content">
                  <div className="macos-prop-row">
                    <span className="macos-prop-label">Rejilla</span>
                    <div className="macos-seg macos-seg-grid2">
                      <button
                        type="button"
                        disabled={isBusy}
                        className={`macos-seg-btn ${config.stepsPerBeat === 2 ? 'is-active' : ''}`}
                        onClick={() => onUpdateConfig({ stepsPerBeat: 2 })}
                      >
                        1/8 Corcheas
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        className={`macos-seg-btn ${config.stepsPerBeat === 4 ? 'is-active' : ''}`}
                        onClick={() => onUpdateConfig({ stepsPerBeat: 4 })}
                      >
                        1/16 Semic.
                      </button>
                    </div>
                  </div>

                  {snapshot.sourceKind !== 'youtube' && snapshot.sourceKind !== 'tab_capture' && snapshot.audioDurationTotalSec > 4 && (
                    <div className="macos-slider-group">
                      <div className="macos-slider-head">
                        <span>Inicio del fragmento</span>
                        <span className="macos-val-text">{config.clipStartSec}s</span>
                      </div>
                      <input
                        type="range"
                        className="macos-range"
                        style={rangeFillStyle(config.clipStartSec, 0, Math.max(1, maxClipStart))}
                        min={0}
                        max={Math.max(1, maxClipStart)}
                        step={1}
                        disabled={isBusy}
                        value={config.clipStartSec}
                        onChange={(e) => onUpdateConfig({ clipStartSec: parseInt(e.target.value, 10) })}
                      />
                    </div>
                  )}

                  <div className="macos-slider-group">
                    <div className="macos-slider-head">
                      <span>Duración del clip</span>
                      <span className="macos-val-text">{config.clipDurationSec}s</span>
                    </div>
                    <input
                      type="range"
                      className="macos-range"
                      style={rangeFillStyle(config.clipDurationSec, 6, 30)}
                      min={6}
                      max={30}
                      step={1}
                      disabled={isBusy}
                      value={config.clipDurationSec}
                      onChange={(e) => onUpdateConfig({ clipDurationSec: parseInt(e.target.value, 10) })}
                    />
                  </div>

                  {snapshot.hasAudioBuffer && (
                    <>
                      <div className="macos-slider-group">
                        <div className="macos-slider-head">
                          <span>Sensibilidad notas</span>
                          <span className="macos-val-text">{config.sensitivity}%</span>
                        </div>
                        <input
                          type="range"
                          className="macos-range"
                          style={rangeFillStyle(config.sensitivity, 20, 90)}
                          min={20}
                          max={90}
                          step={2}
                          disabled={isBusy}
                          value={config.sensitivity}
                          onChange={(e) => onUpdateConfig({ sensitivity: parseInt(e.target.value, 10) })}
                        />
                      </div>

                      <label className="macos-toggle-row">
                        <span>Cuantizar a escala musical</span>
                        <span className="macos-switch">
                          <input
                            type="checkbox"
                            disabled={isBusy}
                            checked={config.scaleSnap}
                            onChange={(e) => onUpdateConfig({ scaleSnap: e.target.checked })}
                          />
                          <span className="macos-switch-track" />
                        </span>
                      </label>
                    </>
                  )}

                  <div className="macos-prop-row">
                    <label htmlFor="inpSfBpm" className="macos-prop-label">BPM (0=Auto)</label>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      <input
                        id="inpSfBpm"
                        type="number"
                        className="macos-input"
                        min={0}
                        max={220}
                        step={0.5}
                        disabled={isBusy}
                        value={config.bpmOverride}
                        onChange={(e) =>
                          onUpdateConfig({ bpmOverride: Math.max(0, parseFloat(e.target.value || '0')) })
                        }
                      />
                      {snapshot.bpm > 0 && (
                        <>
                          <button
                            type="button"
                            className="macos-btn macos-btn-xs"
                            disabled={isBusy}
                            title="Mitad de tempo"
                            onClick={() =>
                              onUpdateConfig({ bpmOverride: Math.max(45, Math.round((snapshot.bpm * 0.5) * 10) / 10) })
                            }
                          >
                            ÷2
                          </button>
                          <button
                            type="button"
                            className="macos-btn macos-btn-xs"
                            disabled={isBusy}
                            title="Doble de tempo"
                            onClick={() =>
                              onUpdateConfig({ bpmOverride: Math.min(200, Math.round(snapshot.bpm * 2 * 10) / 10) })
                            }
                          >
                            ×2
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    className={`macos-cta-btn ${snapshot.needsReanalyze ? 'is-dirty' : 'is-synced'}`}
                    disabled={isBusy}
                    onClick={onReanalyze}
                  >
                    {snapshot.analyzing
                      ? 'Analizando ondas…'
                      : snapshot.needsReanalyze
                        ? 'Recalcular ecuaciones'
                        : 'Reanalizar fragmento'}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
};
