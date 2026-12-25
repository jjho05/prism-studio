import React, { useEffect, useRef, useState } from 'react';
import {
  rangeFillStyle,
  TrashIcon,
} from '../../../shared/brandIcons';
import { useI18n } from '../../../shared/i18nContext';
import { StudioCameraZoomSlider } from '../../../shared/StudioCameraControl';
import { StudioColorAutoRow } from '../../../shared/StudioColorControl';
import { StudioInspectorShell, type StudioRailTab } from '../../../shared/StudioInspectorShell';
import type { SharedVideoFormat } from '../../../shared/videoExportCore';
import { FORMULA_PRESETS, SOUNDFUNC_PRESETS } from '../engine/presets';
import { trSoundFunc, trSoundFuncDyn } from '../i18n';
import type {
  AudioMixMode,
  CameraMode,
  DrumMode,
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
  onSelectFormulaPreset: (id: string) => void;
  onApplyFormula: (code: string) => void;
  onRandomFormula: () => void;
  onOpenScoreInFormula: () => void;
  onUploadFile: (file: File) => void;
  onFetchYoutubeInfo: (url: string) => void;
  onExtractYoutubeAudio: (url: string) => void;
  onToggleTabCapture: () => void;
  onReanalyze: () => void;
  onClearSource: () => void;
  onTestTimbre: () => void;
  onReset: () => void;
  videoFormat: SharedVideoFormat;
  onChangeVideoFormat: (fmt: SharedVideoFormat) => void;
  onExportPng: () => void;
  onExportGif: () => void;
  onExportVideo: () => void;
}

const TITLE_CHIPS: ReadonlyArray<{ label: string; text: string }> = [
  { label: 'Clásico', text: 'math functions you can hear' },
  { label: '¿Adivinas?', text: 'CAN YOU GUESS THE SONG?' },
  { label: 'Drop', text: 'Wait for the Drop' },
  { label: 'Libre', text: '' },
];

const VISIBLE_FORMULA_PRESETS = FORMULA_PRESETS;

export const SidebarControls: React.FC<SidebarControlsProps> = ({
  config,
  snapshot,
  isDragOverGlobal = false,
  onUpdateConfig,
  onSelectPreset,
  onSelectFormulaPreset,
  onApplyFormula,
  onRandomFormula,
  onOpenScoreInFormula,
  onUploadFile,
  onFetchYoutubeInfo,
  onExtractYoutubeAudio,
  onToggleTabCapture,
  onReanalyze,
  onClearSource,
  onTestTimbre,
  onReset,
  videoFormat,
  onChangeVideoFormat,
  onExportPng,
  onExportGif,
  onExportVideo,
}) => {
  const { locale } = useI18n();
  const tx = (s: string) => trSoundFunc(s, locale);
  const td = (s: string) => trSoundFuncDyn(s, locale);
  const isEn = locale === 'en';
  const [activeTab, setActiveTab] = useState<StudioRailTab>('source');
  const [inputMode, setInputMode] = useState<'audio' | 'formula'>('audio');
  const [showYtDrawer, setShowYtDrawer] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openStyleAdv, setOpenStyleAdv] = useState(false);
  const [openAnalysisAdv, setOpenAnalysisAdv] = useState(false);
  const [openSyntaxHelp, setOpenSyntaxHelp] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!snapshot.hasTrack) return;
    setInputMode(snapshot.mode === 'formula' ? 'formula' : 'audio');
  }, [snapshot.mode, snapshot.hasTrack]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDocDown = (e: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onDocKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onDocKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onDocKey);
    };
  }, [menuOpen]);

  const isBusy = snapshot.exporting || snapshot.analyzing || snapshot.ytLoading;
  const activePreset =
    snapshot.mode === 'score'
      ? SOUNDFUNC_PRESETS.find((p) => snapshot.trackName === p.label)
      : undefined;
  const activeFormulaPreset =
    snapshot.mode === 'formula'
      ? VISIBLE_FORMULA_PRESETS.find((p) => snapshot.trackName === p.label)
      : undefined;

  const baseBpm = snapshot.bpm > 0 ? snapshot.bpm : 120;
  const effBpm = Number((baseBpm * Math.max(0.25, config.playbackSpeed)).toFixed(1));
  const effBpmLabel = effBpm.toFixed(1).replace(/\.0$/, '');
  const bpmMin = Math.max(30, Math.round(baseBpm * 0.35));
  const bpmMax = Math.min(260, Math.round(baseBpm * 2.0));
  const isTempoModified = Math.abs(config.playbackSpeed - 1) > 0.005;
  const applyBpm = (nextBpm: number) => {
    if (!Number.isFinite(nextBpm) || nextBpm <= 0) return;
    const clampedBpm = Math.max(bpmMin, Math.min(bpmMax, nextBpm));
    onUpdateConfig({ playbackSpeed: Math.max(0.25, Math.min(3.0, clampedBpm / baseBpm)) });
  };

  const formulaSpan = snapshot.mode === 'formula' && snapshot.hasTrack ? snapshot.halfSpanX : 8;
  const formulaSpanLabel = Number.isInteger(formulaSpan)
    ? String(formulaSpan)
    : String(Number(formulaSpan.toFixed(1)));
  const baseBpmLabel = baseBpm.toFixed(1).replace(/\.0$/, '');

  const summaryMeta = snapshot.hasTrack
    ? snapshot.mode === 'formula'
      ? `${snapshot.duration.toFixed(1)}s · ${effBpmLabel} BPM · x ∈ [-${formulaSpanLabel}, ${formulaSpanLabel}]`
      : `${effBpmLabel} BPM · ${snapshot.totalSteps} ${tx('pasos')} · ${td(snapshot.scaleLabel)}`
    : tx('Sin archivo');

  const sourceBadgeLabel =
    snapshot.sourceKind === 'midi'
      ? 'MID'
      : snapshot.sourceKind === 'youtube'
        ? 'YT'
        : snapshot.sourceKind === 'formula'
          ? 'f(x)'
          : snapshot.sourceKind === 'tab_capture'
            ? 'TAB'
            : 'AUD';

  const maxClipStart =
    snapshot.audioDurationTotalSec > 4
      ? Math.max(0, Math.round((snapshot.audioDurationTotalSec - 4) * 10) / 10)
      : snapshot.ytVideoDurationSec > 4
        ? Math.max(0, Math.round((snapshot.ytVideoDurationSec - 4) * 10) / 10)
        : 240;

  return (
    <StudioInspectorShell
      studyId="soundfunc"
      displayName="SoundFunc"
      badge={tx('Audio & Fórmulas')}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      showSourceDot={!snapshot.hasTrack}
      onReset={onReset}
      isBusy={isBusy}
      hasSource={snapshot.hasTrack}
      exporting={snapshot.exporting}
      exportProgress={snapshot.exportProgress}
      videoFormat={videoFormat}
      onChangeVideoFormat={onChangeVideoFormat}
      onExportPng={onExportPng}
      onExportGif={onExportGif}
      onExportVideo={onExportVideo}
      footerDot={
        !snapshot.hasTrack
          ? 'idle'
          : snapshot.needsReanalyze
            ? 'dirty'
            : 'ready'
      }
      footerMeta={
        !snapshot.hasTrack
          ? tx('Sin pista ni fórmula')
          : snapshot.analyzing
            ? tx('Analizando ondas…')
            : snapshot.needsReanalyze
              ? tx('Cambios pendientes')
              : `${effBpmLabel} BPM`
      }
      footerCta={
        snapshot.hasTrack && inputMode === 'audio' ? (
          <button
            type="button"
            className={`macos-cta-btn macos-w-full ${snapshot.needsReanalyze ? 'is-dirty' : 'is-synced'}`}
            disabled={isBusy}
            onClick={onReanalyze}
          >
            {snapshot.analyzing
              ? tx('Analizando ondas…')
              : snapshot.needsReanalyze
                ? tx('Recalcular ecuaciones')
                : tx('Reanalizar fragmento')}
          </button>
        ) : undefined
      }
    >
      <div className={activeTab === 'source' ? undefined : 'studio-tab-hidden'}>
        {/* SECCIÓN 1: AUDIO, YOUTUBE Y FÓRMULA (IDÉNTICA AL RESTO DE LABS) */}
        <section className="macos-section">
          <div className="macos-section-head">
            <h2 className="macos-section-title">{tx('Audio y Fórmulas')}</h2>
            <div className="macos-head-right" ref={menuWrapRef}>
              <span className="macos-meta-label">
                {snapshot.hasTrack
                  ? `${effBpmLabel} BPM`
                  : tx('Sin archivo')}
              </span>
              <button
                type="button"
                className={`macos-icon-btn ${menuOpen ? 'is-active' : ''}`}
                aria-label={tx('Más opciones de entrada')}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                title={tx('Más opciones')}
                disabled={isBusy}
                onClick={() => setMenuOpen((v) => !v)}
              >
                ⋯
              </button>

              <div className={`macos-context-menu ${menuOpen ? 'is-open' : ''}`} role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="macos-menu-item"
                  disabled={isBusy}
                  onClick={() => {
                    setMenuOpen(false);
                    setInputMode('audio');
                    fileInputRef.current?.click();
                  }}
                >
                  <span>{tx('Subir Audio / Video / MIDI…')}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="macos-menu-item"
                  disabled={isBusy}
                  onClick={() => {
                    setMenuOpen(false);
                    setInputMode('audio');
                    onToggleTabCapture();
                  }}
                >
                  <span>
                    {snapshot.isTabCapturing
                      ? tx('Detener captura de pestaña')
                      : tx('Capturar audio de pestaña')}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="macos-menu-item"
                  disabled={isBusy}
                  onClick={() => {
                    setMenuOpen(false);
                    setInputMode('audio');
                    setShowYtDrawer((v) => !v);
                  }}
                >
                  <span>
                    {showYtDrawer
                      ? tx('Ocultar enlace YouTube')
                      : tx('Importar desde YouTube…')}
                  </span>
                </button>
                {snapshot.hasTrack && (
                  <>
                    <div className="macos-menu-sep" />
                    <button
                      type="button"
                      role="menuitem"
                      className="macos-menu-item is-danger"
                      disabled={isBusy}
                      onClick={() => {
                        setMenuOpen(false);
                        onClearSource();
                      }}
                    >
                      <span>{tx('Quitar pista actual')}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="macos-seg macos-seg-grid2" role="tablist" aria-label={tx('Modo de entrada')}>
            <button
              type="button"
              role="tab"
              aria-selected={inputMode === 'audio'}
              className={`macos-seg-btn ${inputMode === 'audio' ? 'is-active' : ''}`}
              onClick={() => setInputMode('audio')}
            >
              {tx('Audio / MIDI / YT')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inputMode === 'formula'}
              className={`macos-seg-btn ${inputMode === 'formula' ? 'is-active' : ''}`}
              onClick={() => setInputMode('formula')}
            >
              {tx('Fórmula Libre')}
            </button>
          </div>

          <input
            ref={fileInputRef}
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

          {inputMode === 'audio' ? (
            <>
              {!snapshot.hasTrack ? (
                <div
                  className={`macos-dropzone ${isDragOverGlobal ? 'is-dragover' : ''}`}
                  role="button"
                  tabIndex={isBusy ? -1 : 0}
                  aria-label={tx('Cargar audio o MIDI haciendo clic o arrastrando')}
                  onKeyDown={(e) => {
                    if (isBusy) return;
                    if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onClick={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.closest('button') || isBusy) return;
                    fileInputRef.current?.click();
                  }}
                >
                  <svg className="macos-dropzone-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <path d="M9 18V5l12-2v13" />
                    <circle cx="6" cy="18" r="3" />
                    <circle cx="18" cy="16" r="3" />
                  </svg>
                  <p className="macos-dropzone-title">{tx('Arrastra un audio o MIDI aquí')}</p>
                  <p className="macos-dropzone-hint">{tx('MP3, WAV, M4A, MP4, .mid o enlace YouTube')}</p>
                  <div className="macos-dropzone-btns">
                    <button
                      type="button"
                      className="macos-btn"
                      disabled={isBusy}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {tx('Subir…')}
                    </button>
                    <button
                      type="button"
                      className={`macos-btn ${snapshot.isTabCapturing ? 'is-accent' : ''}`}
                      disabled={snapshot.exporting || snapshot.analyzing}
                      onClick={onToggleTabCapture}
                      title={tx('Capturar audio de otra pestaña del navegador')}
                    >
                      {snapshot.isTabCapturing ? `${snapshot.tabCaptureSec}s ■` : tx('Pestaña')}
                    </button>
                    <button
                      type="button"
                      className={`macos-btn ${showYtDrawer ? 'is-accent' : ''}`}
                      disabled={isBusy}
                      onClick={() => setShowYtDrawer((v) => !v)}
                      title={tx('Extraer fragmento de un video de YouTube')}
                    >
                      {tx('YouTube')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className={`macos-file-card ${isDragOverGlobal ? 'is-dragover' : ''}`}>
                  <div className="macos-file-info">
                    <span className="macos-file-badge" aria-hidden="true">{sourceBadgeLabel}</span>
                    <div className="macos-file-text">
                      <span className="macos-file-name" title={td(snapshot.trackName)}>
                        {td(snapshot.trackName) || tx('Pista activa')}
                      </span>
                      <span className="macos-file-sub" title={summaryMeta}>
                        {summaryMeta}
                      </span>
                    </div>
                  </div>
                  <div className="macos-file-actions">
                    <button
                      type="button"
                      className="macos-btn macos-btn-xs"
                      disabled={isBusy}
                      title={tx('Cambiar archivo de audio o MIDI')}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {tx('Cambiar')}
                    </button>
                    <button
                      type="button"
                      className="macos-btn macos-btn-xs is-danger-ghost"
                      disabled={isBusy}
                      title={tx('Quitar pista actual')}
                      aria-label={tx('Quitar pista actual')}
                      onClick={onClearSource}
                    >
                      <TrashIcon size={11} />
                      <span>{tx('Quitar')}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className={`macos-url-drawer ${showYtDrawer ? 'is-visible' : ''}`}>
                <div className="macos-url-bar">
                  <input
                    id="soundfuncYtUrlInput"
                    type="url"
                    className="macos-input"
                    aria-label={tx('Enlace de YouTube')}
                    placeholder="https://www.youtube.com/watch?v=..."
                    value={config.ytUrl}
                    disabled={isBusy}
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
                    className="macos-btn"
                    disabled={isBusy || !config.ytUrl.trim()}
                    onClick={() => onFetchYoutubeInfo(config.ytUrl)}
                    title={tx('Consultar título y duración')}
                  >
                    {tx('Info')}
                  </button>
                </div>

                {snapshot.ytVideoTitle && (
                  <p className="macos-feedback" title={snapshot.ytVideoTitle}>
                    {snapshot.ytVideoTitle} ({Math.round(snapshot.ytVideoDurationSec)}s)
                  </p>
                )}

                <div className="macos-slice-pair">
                  <div className="macos-prop-row">
                    <label htmlFor="inpYtStart" className="macos-prop-label">{tx('Inicio (s)')}</label>
                    <input
                      id="inpYtStart"
                      type="number"
                      className="macos-input"
                      min={0}
                      max={maxClipStart}
                      step={0.1}
                      disabled={isBusy}
                      value={config.clipStartSec}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        onUpdateConfig({ clipStartSec: Number.isFinite(val) ? Math.max(0, Math.min(maxClipStart, val)) : 0 });
                      }}
                    />
                  </div>
                  <div className="macos-prop-row">
                    <label htmlFor="inpYtDur" className="macos-prop-label">{tx('Tramo (s)')}</label>
                    <input
                      id="inpYtDur"
                      type="number"
                      className="macos-input"
                      min={6}
                      max={30}
                      step={0.1}
                      disabled={isBusy}
                      value={config.clipDurationSec}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        onUpdateConfig({
                          clipDurationSec: Number.isFinite(val) ? Math.max(6, Math.min(30, val)) : 16,
                        });
                      }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  className="macos-cta-btn is-primary"
                  disabled={isBusy || !config.ytUrl.trim()}
                  onClick={() => onExtractYoutubeAudio(config.ytUrl)}
                >
                  {snapshot.ytLoading ? tx('Extrayendo audio…') : tx('Extraer y analizar YouTube')}
                </button>

                {snapshot.youtubeApiAvailable === false && (
                  <p className="macos-caption">
                    {isEn ? (
                      <>
                        Direct link extraction requires running locally with <code>python3 iniciar.py</code>. In a static browser use <strong>Tab</strong>.
                      </>
                    ) : (
                      <>
                        Enlace directo disponible al abrir en local con <code>python3 iniciar.py</code>. En navegador estático usa <strong>Pestaña</strong>.
                      </>
                    )}
                  </p>
                )}
              </div>

              {snapshot.isTabCapturing && (
                <button
                  type="button"
                  className="macos-btn is-accent macos-w-full"
                  onClick={onToggleTabCapture}
                >
                  {isEn
                    ? `Stop capture (${snapshot.tabCaptureSec}s / 24s) & analyze`
                    : `Detener captura (${snapshot.tabCaptureSec}s / 24s) y analizar`}
                </button>
              )}

              <div className="macos-preset-row">
                {SOUNDFUNC_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={isBusy}
                    className={`macos-btn macos-btn-xs ${activePreset?.id === p.id ? 'is-active' : ''}`}
                    onClick={() => onSelectPreset(p.id)}
                  >
                    {p.label.replace(' Synth', '').replace(' Clockwork', '').replace(' Piano', '').replace(' 8-Bit', '')}
                  </button>
                ))}
              </div>

              {snapshot.hasTrack && snapshot.mode === 'score' && (
                <button
                  type="button"
                  className="macos-btn macos-w-full"
                  disabled={isBusy}
                  onClick={onOpenScoreInFormula}
                >
                  {tx('Abrir ecuaciones en Fórmula Libre')}
                </button>
              )}
            </>
          ) : (
            <>
              <div className="macos-preset-row">
                {VISIBLE_FORMULA_PRESETS.map((fp) => (
                  <button
                    key={fp.id}
                    type="button"
                    disabled={isBusy}
                    className={`macos-btn macos-btn-xs ${activeFormulaPreset?.id === fp.id ? 'is-active' : ''}`}
                    onClick={() => onSelectFormulaPreset(fp.id)}
                  >
                    {tx(fp.label.replace(' + Batería', ''))}
                  </button>
                ))}
              </div>

              <textarea
                id="inpSfFormula"
                aria-label={tx('Ecuaciones matemáticas en modo Fórmula Libre')}
                className="macos-textarea sf-formula-editor"
                rows={5}
                spellCheck={false}
                disabled={isBusy}
                placeholder="y = tan(x^3/20)"
                value={config.freeFormulaCode}
                onChange={(e) => onUpdateConfig({ freeFormulaCode: e.target.value })}
              />

              {snapshot.formulaError && (
                <p className="macos-feedback is-error" role="alert">
                  {td(snapshot.formulaError)}
                </p>
              )}

              <div className="sf-formula-actions">
                <button
                  type="button"
                  className="macos-cta-btn is-primary"
                  disabled={isBusy || !config.freeFormulaCode.trim()}
                  onClick={() => onApplyFormula(config.freeFormulaCode)}
                >
                  {tx('Aplicar y sonar')}
                </button>
                <button
                  type="button"
                  className="macos-btn"
                  disabled={isBusy}
                  onClick={onRandomFormula}
                  title={tx('Generar fórmula matemática aleatoria')}
                >
                  {tx('Random')}
                </button>
              </div>

              <div className="macos-slider-group">
                <div className="macos-slider-head">
                  <span>
                    {isEn
                      ? `Sweep duration (-${formulaSpanLabel} → ${formulaSpanLabel})`
                      : `Duración barrido (-${formulaSpanLabel} → ${formulaSpanLabel})`}
                  </span>
                  <span className="macos-val-text">{config.freeFormulaDurationSec.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  aria-label={tx('Duración barrido de fórmula')}
                  className="macos-range"
                  style={rangeFillStyle(config.freeFormulaDurationSec, 3, 20)}
                  min={3}
                  max={20}
                  step={0.1}
                  disabled={isBusy}
                  value={config.freeFormulaDurationSec}
                  onChange={(e) =>
                    onUpdateConfig({ freeFormulaDurationSec: parseFloat(e.target.value) })
                  }
                />
              </div>

              <div className="macos-disclosure">
                <button
                  type="button"
                  className="macos-disclosure-btn"
                  aria-expanded={openSyntaxHelp}
                  onClick={() => setOpenSyntaxHelp((v) => !v)}
                >
                  <span className="macos-disclosure-title">
                    <span className={`macos-disclosure-arrow ${openSyntaxHelp ? 'is-open' : ''}`}>›</span>
                    {tx('Sintaxis matemática')}
                  </span>
                </button>
                {openSyntaxHelp && (
                  <div className="macos-disclosure-content">
                    <p className="macos-caption">
                      {isEn ? (
                        <>
                          <code>y = 0</code> is F3; each <code>1/7.79</code> raises 1 semitone; <code>0/0</code> rests.
                          Supports <code>sin cos tan exp log mod floor abs piecewise</code>, <code>y2 = ...</code>, and <code>M(i) = ...</code>.
                        </>
                      ) : (
                        <>
                          <code>y = 0</code> es F3; cada <code>1/7.79</code> sube 1 semitono; <code>0/0</code> silencia.
                          Soporta <code>sin cos tan exp log mod floor abs piecewise</code>, <code>y2 = ...</code> y <code>M(i) = ...</code>.
                        </>
                      )}
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
      <div className={activeTab === 'scene' ? undefined : 'studio-tab-hidden'}>
        {/* SECCIÓN 2: TEXTO, TEMA Y CÁMARA */}
        <section className="macos-section">
          <div className="macos-section-head">
            <h2 className="macos-section-title">{tx('Título y plano cartesiano')}</h2>
            <span className="macos-meta-label">{config.aspect}</span>
          </div>

          <div className="macos-chip-row">
            {TITLE_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={isBusy}
                className={`macos-btn macos-btn-xs ${config.topTitle === chip.text ? 'is-active' : ''}`}
                onClick={() => onUpdateConfig({ topTitle: chip.text })}
              >
                {tx(chip.label)}
              </button>
            ))}
          </div>

          <textarea
            id="inpSfTopTitle"
            aria-label={tx('Título superior del gráfico')}
            className="macos-textarea"
            rows={2}
            disabled={isBusy}
            placeholder="math functions you can hear"
            value={config.topTitle}
            onChange={(e) => onUpdateConfig({ topTitle: e.target.value })}
          />

          <div className="macos-prop-row">
            <span className="macos-prop-label">{tx('Tema gráfica')}</span>
            <div className="macos-seg macos-seg-grid4">
              {(
                [
                  { id: 'paper', label: tx('Papel') },
                  { id: 'dark', label: tx('Oscuro') },
                  { id: 'cream', label: tx('Crema') },
                  { id: 'auto', label: tx('Auto') },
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

          <StudioColorAutoRow
            label={tx('Fondo de gráfica')}
            value={config.canvasBgColor}
            fallbackHex="#f2f2ef"
            swatches={['#f2f2ef', '#f8f2e4', '#0c0f16', '#131b26', '#18181b']}
            disabled={isBusy}
            onChange={(canvasBgColor) => onUpdateConfig({ canvasBgColor })}
          />
          <StudioColorAutoRow
            label={tx('Color de letras')}
            value={config.textColor}
            fallbackHex="#141414"
            swatches={['#141414', '#f8fafc', '#1e293b', '#fef08a', '#38bdf8']}
            disabled={isBusy}
            onChange={(textColor) => onUpdateConfig({ textColor })}
          />
          <StudioColorAutoRow
            label={tx('Color de acento')}
            value={config.accentColor}
            fallbackHex="#10b981"
            swatches={['#10b981', '#38bdf8', '#f59e0b', '#fb7185', '#a855f7']}
            disabled={isBusy}
            onChange={(accentColor) => onUpdateConfig({ accentColor })}
          />

          <div className="macos-prop-row">
            <span className="macos-prop-label">{tx('Cámara')}</span>
            <div className="macos-seg macos-seg-grid2">
              {(
                [
                  { id: 'overview', label: tx('Centrado') },
                  { id: 'scroll', label: tx('Seguimiento') },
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
            label={tx('Zoom de gráfica')}
            ariaLabel={tx('Zoom del plano cartesiano')}
            max={1.6}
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
                {tx('Etiquetas, fórmulas y marca')}
              </span>
            </button>
            {openStyleAdv && (
              <div className="macos-disclosure-content">
                <label className="macos-toggle-row">
                  <span>{tx('Mostrar BPM / dominio')}</span>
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
                  <span>{tx('Fórmulas dinámicas en vivo')}</span>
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
                  <span>{tx('Marca de agua en eje')}</span>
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
                    <label htmlFor="inpSfWatermark" className="macos-prop-label">{tx('Marca')}</label>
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
      </div>
      <div className={activeTab === 'motor' ? undefined : 'studio-tab-hidden'}>
        {/* SECCIÓN 3: SÍNTESIS SONORA, BATERÍA Y ANÁLISIS DSP */}
        <section className="macos-section macos-section-last">
          <div className="macos-section-head">
            <h2 className="macos-section-title">{tx('Síntesis y extracción')}</h2>
            <span className="macos-meta-label">{effBpmLabel} BPM</span>
          </div>

          <div className="macos-prop-row">
            <label htmlFor="selSfTimbre" className="macos-prop-label">{tx('Timbre')}</label>
            <div style={{ display: 'flex', gap: '6px', flex: 1, minWidth: 0 }}>
              <div className="macos-select-wrap" style={{ flex: 1, minWidth: 0 }}>
                <select
                  id="selSfTimbre"
                  className="macos-select"
                  disabled={isBusy || !config.soundEnabled}
                  value={config.synthTimbre}
                  onChange={(e) => onUpdateConfig({ synthTimbre: e.target.value as SynthTimbre })}
                >
                  <option value="dreamy">{tx('Dreamy Synth (Viral)')}</option>
                  <option value="epiano">{tx('Electric Piano suave')}</option>
                  <option value="celesta">{tx('Celesta / Caja musical')}</option>
                  <option value="chiptune">{tx('Chip 8-Bit')}</option>
                  <option value="desmos">{tx('Desmos Audio Trace')}</option>
                </select>
              </div>
              <button
                type="button"
                className="macos-btn macos-btn-xs"
                disabled={isBusy || !config.soundEnabled}
                onClick={onTestTimbre}
                title={tx('Escuchar muestra del timbre')}
              >
                {tx('Probar')}
              </button>
            </div>
          </div>

          {snapshot.mode === 'score' && (
            <div className="macos-prop-row">
              <span className="macos-prop-label">{tx('Batería math')}</span>
              <div className="macos-seg macos-seg-grid3">
                {(
                  [
                    { id: 'off', label: tx('Sin beat') },
                    { id: 'groove', label: tx('Groove') },
                    { id: 'drop', label: tx('Drop 7/7') },
                  ] as Array<{ id: DrumMode; label: string }>
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    disabled={isBusy || !config.soundEnabled}
                    className={`macos-seg-btn ${config.drumMode === d.id ? 'is-active' : ''}`}
                    onClick={() => onUpdateConfig({ drumMode: d.id })}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {snapshot.hasAudioBuffer && (
            <div className="macos-prop-row">
              <span className="macos-prop-label">{tx('Audio video')}</span>
              <div className="macos-seg macos-seg-grid3">
                {(
                  [
                    { id: 'synth', label: tx('Synth') },
                    { id: 'blend', label: tx('Comparar') },
                    { id: 'original', label: tx('Original') },
                  ] as Array<{ id: AudioMixMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isBusy || !config.soundEnabled}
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
              <span>{tx('Tempo (BPM)')}</span>
              <span className="macos-val-text" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span>
                  {effBpmLabel} BPM{isTempoModified ? ` · ${config.playbackSpeed.toFixed(2)}×` : ''}
                </span>
                {isTempoModified && (
                  <button
                    type="button"
                    className="macos-btn macos-btn-xs"
                    style={{ height: 18, padding: '0 6px', fontSize: 10 }}
                    disabled={isBusy}
                    title={td(`Restablecer al tempo original (${baseBpmLabel} BPM)`)}
                    onClick={() => onUpdateConfig({ playbackSpeed: 1.0 })}
                  >
                    {baseBpmLabel}
                  </button>
                )}
              </span>
            </div>
            <input
              type="range"
              className="macos-range"
              style={rangeFillStyle(effBpm, bpmMin, bpmMax)}
              min={bpmMin}
              max={bpmMax}
              step={0.1}
              disabled={isBusy}
              value={Math.max(bpmMin, Math.min(bpmMax, effBpm))}
              aria-label={tx('Tempo de reproducción en BPM')}
              onChange={(e) => applyBpm(parseFloat(e.target.value))}
            />
            <div className="macos-range-compact" style={{ marginTop: 6 }}>
              <input
                id="inpSfPlaybackBpm"
                type="number"
                className="macos-input"
                aria-label={tx('Valor exacto de BPM')}
                min={bpmMin}
                max={bpmMax}
                step={0.1}
                disabled={isBusy}
                value={effBpm}
                onChange={(e) => applyBpm(parseFloat(e.target.value))}
              />
              <button
                type="button"
                className="macos-btn macos-btn-xs"
                disabled={isBusy}
                title={tx('Mitad de BPM')}
                onClick={() => applyBpm(Math.round(effBpm * 0.5 * 10) / 10)}
              >
                ÷2
              </button>
              <button
                type="button"
                className="macos-btn macos-btn-xs"
                disabled={isBusy}
                title={tx('Doble de BPM')}
                onClick={() => applyBpm(Math.round(effBpm * 2 * 10) / 10)}
              >
                ×2
              </button>
            </div>
          </div>

          <div className="macos-audio-card">
            <div className="macos-audio-head">
              <span className="macos-prop-label">{tx('Nivel synth')}</span>
              <span className="macos-val-text">{config.soundVol}%</span>
            </div>
            <input
              type="range"
              className="macos-range"
              style={rangeFillStyle(config.soundVol, 0, 100)}
              min={0}
              max={100}
              step={1}
              disabled={isBusy || !config.soundEnabled}
              value={config.soundVol}
              aria-label={tx('Nivel de sintetizador')}
              onChange={(e) => onUpdateConfig({ soundVol: parseInt(e.target.value, 10) })}
            />

            {snapshot.hasAudioBuffer && config.audioMixMode !== 'synth' && (
              <>
                <div className="macos-audio-head" style={{ marginTop: 8 }}>
                  <span className="macos-prop-label">{tx('Nivel original')}</span>
                  <span className="macos-val-text">{config.originalVol}%</span>
                </div>
                <input
                  type="range"
                  className="macos-range"
                  style={rangeFillStyle(config.originalVol, 0, 100)}
                  min={0}
                  max={100}
                  step={1}
                  disabled={isBusy || !config.soundEnabled}
                  value={config.originalVol}
                  aria-label={tx('Volumen de la pista original')}
                  onChange={(e) => onUpdateConfig({ originalVol: parseInt(e.target.value, 10) })}
                />
              </>
            )}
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
                  {tx('Análisis rítmico y recorte')}
                </span>
                <span className="macos-disclosure-meta">{snapshot.stepsPerBeat === 4 ? '1/16' : '1/8'}</span>
              </button>
              {openAnalysisAdv && (
                <div className="macos-disclosure-content">
                  <div className="macos-prop-row">
                    <span className="macos-prop-label">{tx('Rejilla')}</span>
                    <div className="macos-seg macos-seg-grid2">
                      <button
                        type="button"
                        disabled={isBusy}
                        className={`macos-seg-btn ${config.stepsPerBeat === 2 ? 'is-active' : ''}`}
                        onClick={() => onUpdateConfig({ stepsPerBeat: 2 })}
                      >
                        {tx('1/8 Corcheas')}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        className={`macos-seg-btn ${config.stepsPerBeat === 4 ? 'is-active' : ''}`}
                        onClick={() => onUpdateConfig({ stepsPerBeat: 4 })}
                      >
                        {tx('1/16 Semic.')}
                      </button>
                    </div>
                  </div>

                  {snapshot.sourceKind !== 'youtube' && snapshot.sourceKind !== 'tab_capture' && snapshot.audioDurationTotalSec > 4 && (
                    <div className="macos-slider-group">
                      <div className="macos-slider-head">
                        <span>{tx('Inicio del fragmento')}</span>
                        <span className="macos-val-text">{config.clipStartSec.toFixed(1).replace(/\.0$/, '')}s</span>
                      </div>
                      <input
                        type="range"
                        aria-label={tx('Inicio del fragmento')}
                        className="macos-range"
                        style={rangeFillStyle(config.clipStartSec, 0, Math.max(1, maxClipStart))}
                        min={0}
                        max={Math.max(1, maxClipStart)}
                        step={0.1}
                        disabled={isBusy}
                        value={config.clipStartSec}
                        onChange={(e) => onUpdateConfig({ clipStartSec: parseFloat(e.target.value) })}
                      />
                    </div>
                  )}

                  <div className="macos-slider-group">
                    <div className="macos-slider-head">
                      <span>{tx('Duración del clip')}</span>
                      <span className="macos-val-text">{config.clipDurationSec.toFixed(1).replace(/\.0$/, '')}s</span>
                    </div>
                    <input
                      type="range"
                      aria-label={tx('Duración del clip')}
                      className="macos-range"
                      style={rangeFillStyle(config.clipDurationSec, 6, 30)}
                      min={6}
                      max={30}
                      step={0.1}
                      disabled={isBusy}
                      value={config.clipDurationSec}
                      onChange={(e) => onUpdateConfig({ clipDurationSec: parseFloat(e.target.value) })}
                    />
                  </div>

                  {snapshot.hasAudioBuffer && (
                    <>
                      <div className="macos-slider-group">
                        <div className="macos-slider-head">
                          <span>{tx('Sensibilidad notas')}</span>
                          <span className="macos-val-text">{config.sensitivity}%</span>
                        </div>
                        <input
                          type="range"
                          aria-label={tx('Sensibilidad de notas')}
                          className="macos-range"
                          style={rangeFillStyle(config.sensitivity, 20, 90)}
                          min={20}
                          max={90}
                          step={1}
                          disabled={isBusy}
                          value={config.sensitivity}
                          onChange={(e) => onUpdateConfig({ sensitivity: parseInt(e.target.value, 10) })}
                        />
                      </div>

                      <label className="macos-toggle-row">
                        <span>{tx('Cuantizar a escala musical')}</span>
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
                    <label htmlFor="inpSfBpm" className="macos-prop-label">{tx('BPM (0=Auto)')}</label>
                    <div className="macos-range-compact">
                      <input
                        id="inpSfBpm"
                        type="number"
                        className="macos-input"
                        min={0}
                        max={260}
                        step={0.1}
                        disabled={isBusy}
                        value={config.bpmOverride}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          onUpdateConfig({ bpmOverride: Number.isFinite(val) ? Math.max(0, Math.min(260, val)) : 0 });
                        }}
                      />
                      {snapshot.bpm > 0 && (
                        <>
                          <button
                            type="button"
                            className="macos-btn macos-btn-xs"
                            disabled={isBusy}
                            title={tx('Mitad de tempo')}
                            onClick={() =>
                              onUpdateConfig({ bpmOverride: Math.max(30, Math.round((snapshot.bpm * 0.5) * 10) / 10) })
                            }
                          >
                            ÷2
                          </button>
                          <button
                            type="button"
                            className="macos-btn macos-btn-xs"
                            disabled={isBusy}
                            title={tx('Doble de tempo')}
                            onClick={() =>
                              onUpdateConfig({ bpmOverride: Math.min(260, Math.round(snapshot.bpm * 2 * 10) / 10) })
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
                      ? tx('Analizando ondas…')
                      : snapshot.needsReanalyze
                        ? tx('Recalcular ecuaciones')
                        : tx('Reanalizar fragmento')}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </StudioInspectorShell>
  );
};
