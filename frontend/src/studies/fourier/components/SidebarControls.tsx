import React, { useCallback, useState } from 'react';
import { rangeFillStyle } from '../../../shared/brandIcons';
import { useI18n } from '../../../shared/i18nContext';
import { StudioInspectorShell, type StudioRailTab } from '../../../shared/StudioInspectorShell';
import { StudioSourceSection } from '../../../shared/StudioSourceSection';
import type { SharedVideoFormat } from '../../../shared/videoExportCore';
import { isNoFillRenderMode } from '../engine/fourierMath';
import { FOURIER_PRESETS } from '../engine/presets';
import { trFourier, trFourierDyn } from '../i18n';
import type {
  BgMode,
  RenderMode,
  RevealMode,
  SoundPreset,
  StudioConfig,
  StudioStatusSnapshot,
  WaveLayoutMode,
  WaveSignalType,
} from '../types/fourier';

interface SidebarControlsProps {
  config: StudioConfig;
  snapshot: StudioStatusSnapshot;
  isDragOverGlobal?: boolean;
  onUpdateConfig: (partial: Partial<StudioConfig>) => void;
  onLoadFile: (file: File) => void;
  onLoadUrl: (url: string) => void;
  onSelectPreset: (id: string) => void;
  onClearSource: () => void;
  onPasteClipboardClick: () => void;
  onClearPickedBg: () => void;
  onReset: () => void;
  onGenerate: () => void;
  onTestSound: () => void;
  videoFormat: SharedVideoFormat;
  onChangeVideoFormat: (fmt: SharedVideoFormat) => void;
  onExportPng: () => void;
  onExportGif: () => void;
  onExportVideo: () => void;
}

const RENDER_MODE_ITEMS: ReadonlyArray<{ id: RenderMode; label: string }> = [
  { id: 'vectors_only', label: 'Trazos' },
  { id: 'tiktok_exact', label: 'Relleno' },
  { id: 'photo_exact', label: 'Foto HD' },
  { id: 'silhouette_only', label: 'Silueta' },
];

const CANVAS_BG_SWATCHES: ReadonlyArray<{ key: string; label: string; color?: string }> = [
  { key: 'auto', label: 'Automático (según tema)' },
  { key: '#000000', label: 'Negro puro (#000000)', color: '#000000' },
  { key: '#0b0e14', label: 'Obsidiana (#0b0e14)', color: '#0b0e14' },
  { key: '#0f172a', label: 'Azul medianoche (#0f172a)', color: '#0f172a' },
  { key: '#1e1b4b', label: 'Índigo profundo (#1e1b4b)', color: '#1e1b4b' },
  { key: '#064e3b', label: 'Esmeralda oscuro (#064e3b)', color: '#064e3b' },
  { key: '#e2e8f0', label: 'Gris pizarra (#e2e8f0)', color: '#e2e8f0' },
  { key: '#ffffff', label: 'Blanco puro (#ffffff)', color: '#ffffff' },
];

const STROKE_SWATCHES: ReadonlyArray<{ key: string; label: string; color?: string }> = [
  { key: 'none', label: 'Sin contorno (solo relleno)' },
  { key: 'auto', label: 'Automático (contraste)' },
  { key: 'white', label: 'Blanco (#f8fafc)', color: '#f8fafc' },
  { key: '#0b0e14', label: 'Negro (#0b0e14)', color: '#0b0e14' },
  { key: '#4db2ff', label: 'Azul (#4db2ff)', color: '#4db2ff' },
  { key: 'cyan', label: 'Cian (#22d3ee)', color: '#22d3ee' },
  { key: 'coral', label: 'Coral (#fb7185)', color: '#fb7185' },
  { key: '#facc15', label: 'Amarillo (#facc15)', color: '#facc15' },
  { key: 'image', label: 'Color de la imagen' },
];

interface CanvasBgPickerProps {
  config: StudioConfig;
  isBusy: boolean;
  onUpdateConfig: (partial: Partial<StudioConfig>) => void;
}

const CanvasBgPicker: React.FC<CanvasBgPickerProps> = ({ config, isBusy, onUpdateConfig }) => {
  const { locale } = useI18n();
  const tx = useCallback((s: string) => trFourier(s, locale), [locale]);
  const isCustomCanvasBgHex =
    config.canvasBgPref === 'custom' ||
    (config.canvasBgPref !== 'auto' &&
      !CANVAS_BG_SWATCHES.some((s) => s.key === config.canvasBgPref));
  const canvasBgLabel = config.canvasBgPref === 'auto' ? tx('Auto') : config.canvasBg;

  return (
    <div className="macos-color-block">
      <div className="macos-slider-head">
        <span>{tx('Color del fondo')}</span>
        <span id="lblCanvasBgHex" className="macos-val-text">{canvasBgLabel}</span>
      </div>
      <div id="selCanvasBg" className="macos-swatch-bar">
        {CANVAS_BG_SWATCHES.map((sw) => {
          const isSelected = config.canvasBgPref === sw.key;
          return (
            <button
              key={sw.key}
              type="button"
              aria-label={tx(sw.label)}
              title={tx(sw.label)}
              disabled={isBusy}
              className={`macos-swatch ${sw.key === 'auto' ? 'is-auto' : ''} ${
                isSelected ? 'is-selected' : ''
              }`}
              style={sw.color ? { backgroundColor: sw.color } : undefined}
              onClick={() =>
                onUpdateConfig(
                  sw.key === 'auto'
                    ? { canvasBgPref: 'auto' }
                    : { canvasBgPref: sw.key, canvasBg: sw.key },
                )
              }
            />
          );
        })}
        <label
          htmlFor="clrCanvasBgCustom"
          className={`macos-custom-color ${isCustomCanvasBgHex ? 'is-selected' : ''}`}
          style={isBusy ? { opacity: 0.45, pointerEvents: 'none' } : undefined}
          title={tx('Elegir cualquier color de fondo personalizado')}
        >
          <input
            id="clrCanvasBgCustom"
            type="color"
            aria-label={tx('Color de fondo personalizado')}
            disabled={isBusy}
            value={isCustomCanvasBgHex ? config.canvasBg : config.canvasBgCustomHex}
            onChange={(e) =>
              onUpdateConfig({
                canvasBgPref: 'custom',
                canvasBg: e.target.value,
                canvasBgCustomHex: e.target.value,
              })
            }
          />
        </label>
      </div>
    </div>
  );
};

export const SidebarControls: React.FC<SidebarControlsProps> = ({
  config,
  snapshot,
  isDragOverGlobal = false,
  onUpdateConfig,
  onLoadFile,
  onLoadUrl,
  onSelectPreset,
  onClearSource,
  onPasteClipboardClick,
  onClearPickedBg,
  onReset,
  onGenerate,
  onTestSound,
  videoFormat,
  onChangeVideoFormat,
  onExportPng,
  onExportGif,
  onExportVideo,
}) => {
  const { locale } = useI18n();
  const tx = useCallback((s: string) => trFourier(s, locale), [locale]);
  const td = useCallback((s: string) => trFourierDyn(s, locale), [locale]);
  const [activeTab, setActiveTab] = useState<StudioRailTab>('source');
  const [openBgAdv, setOpenBgAdv] = useState(false);
  const [openStyleAdv, setOpenStyleAdv] = useState(false);
  const [openFourierAdv, setOpenFourierAdv] = useState(false);

  const noFill = isNoFillRenderMode(config.renderMode);
  const isBusy = snapshot.isGenerating || snapshot.isRecording;
  const isCustomStrokeHex =
    config.strokeColorPref === 'custom' ||
    (config.strokeColorPref.startsWith('#') &&
      !STROKE_SWATCHES.some((s) => s.key === config.strokeColorPref));
  const strokeHexLabel =
    config.strokeColorPref === 'none'
      ? noFill
        ? tx('Auto')
        : tx('Sin contorno')
      : config.strokeColorPref === 'auto'
        ? tx('Auto')
        : config.strokeColorPref === 'white'
          ? '#f8fafc'
          : config.strokeColorPref === 'cyan'
            ? '#22d3ee'
            : config.strokeColorPref === 'coral'
              ? '#fb7185'
              : config.strokeColorPref === 'image'
                ? tx('Imagen')
                : config.strokeColorPref === 'custom'
                  ? config.strokeCustomHex
                  : config.strokeColorPref;

  return (
    <StudioInspectorShell
      studyId="fourier"
      displayName="Fourier Studio"
      badge={tx('FFT & Epiciclos')}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      showSourceDot={!snapshot.hasImage}
      onReset={onReset}
      isBusy={isBusy}
      hasSource={snapshot.hasImage || snapshot.activeViewTab === 'waves'}
      canExportVideo={snapshot.hasGenerated && snapshot.activeViewTab !== 'waves'}
      exporting={snapshot.isRecording}
      exportProgress={(() => {
        const m = snapshot.recordText.match(/(\d+)\s*%/);
        return m ? parseInt(m[1], 10) : undefined;
      })()}
      videoFormat={videoFormat}
      onChangeVideoFormat={onChangeVideoFormat}
      onExportPng={onExportPng}
      onExportGif={snapshot.activeViewTab === 'waves' ? undefined : onExportGif}
      onExportVideo={onExportVideo}
      footerDot={
        !snapshot.hasImage
          ? 'idle'
          : snapshot.hasGenerated && snapshot.needsRegenerate
            ? 'dirty'
            : 'ready'
      }
      footerMeta={
        !snapshot.hasImage
          ? tx('Sin imagen')
          : snapshot.isGenerating
            ? tx('Calculando…')
            : snapshot.hasGenerated && snapshot.needsRegenerate
              ? tx('Cambios pendientes')
              : snapshot.hasGenerated
                ? tx('Simulación lista')
                : tx('Listo para generar')
      }
      footerCta={
        <button
          id="btnGenerate"
          type="button"
          className={`macos-cta-btn macos-w-full ${
            snapshot.hasGenerated && snapshot.needsRegenerate
              ? 'is-dirty'
              : snapshot.hasGenerated
                ? 'is-synced'
                : 'is-primary'
          }`}
          disabled={!snapshot.hasImage || isBusy}
          onClick={onGenerate}
        >
          {snapshot.isGenerating
            ? tx('Calculando epiciclos…')
            : snapshot.hasGenerated && snapshot.needsRegenerate
              ? tx('Actualizar simulación')
              : snapshot.hasGenerated
                ? tx('Simulación al día · Recalcular')
                : tx('Generar simulación')}
        </button>
      }
    >
        {snapshot.activeViewTab === 'waves' ? (
          <>
            {/* =======================================================
                INSPECTOR DE ONDAS DE SEÑAL (FOURIER 1D)
               ======================================================= */}
            <section className="macos-section">
              <div className="macos-section-head">
                <h2 className="macos-section-title">{tx('Señal periódica')}</h2>
                <span className="macos-meta-label">{tx('Serie 1D')}</span>
              </div>

              <div className="macos-prop-row">
                <label htmlFor="selWaveSignal" className="macos-prop-label">{tx('Forma de onda')}</label>
                <div className="macos-select-wrap">
                  <select
                    id="selWaveSignal"
                    className="macos-select"
                    value={config.waveSignal}
                    onChange={(e) => onUpdateConfig({ waveSignal: e.target.value as WaveSignalType })}
                  >
                    <option value="square">{tx('Onda cuadrada')}</option>
                    <option value="sawtooth">{tx('Diente de sierra')}</option>
                    <option value="triangle">{tx('Onda triangular')}</option>
                    <option value="pulse">{tx('Tren de pulsos')}</option>
                    <option value="rectified">{tx('Senoidal rectificada')}</option>
                    {snapshot.hasGenerated && (
                      <option value="image_signal">{tx('Señal de tu imagen 2D')}</option>
                    )}
                  </select>
                </div>
              </div>

              <div className="macos-slider-group">
                <div className="macos-slider-head">
                  <span>{tx('Disposición visual')}</span>
                </div>
                <div className="macos-seg macos-seg-grid2" role="tablist" aria-label={tx('Disposición de gráficas')}>
                  {(
                    [
                      { id: 'grid_iterations', label: 'Cuadrícula 2×2' },
                      { id: 'harmonic_cascade', label: 'Onda por onda' },
                    ] as ReadonlyArray<{ id: WaveLayoutMode; label: string }>
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={config.waveLayout === item.id}
                      className={`macos-seg-btn ${config.waveLayout === item.id ? 'is-active' : ''}`}
                      onClick={() => onUpdateConfig({ waveLayout: item.id })}
                    >
                      {tx(item.label)}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section className="macos-section macos-section-last">
              <div className="macos-section-head">
                <h2 className="macos-section-title">{tx('Iteración y ondas')}</h2>
                <span className="macos-meta-label">N = {config.waveMaxHarmonics}</span>
              </div>

              <div className="macos-slider-group">
                <div className="macos-slider-head">
                  <span>{tx('Armónicos máximos (N)')}</span>
                  <span className="macos-val-text">{config.waveMaxHarmonics}</span>
                </div>
                <input
                  id="rngWaveHarmonics"
                  type="range"
                  aria-label={tx('Armónicos máximos (N)')}
                  className="macos-range"
                  style={rangeFillStyle(config.waveMaxHarmonics, 1, 60)}
                  min={1}
                  max={60}
                  step={1}
                  value={config.waveMaxHarmonics}
                  onChange={(e) => onUpdateConfig({ waveMaxHarmonics: Number(e.target.value) })}
                />
              </div>

              <div className="macos-slider-group">
                <div className="macos-slider-head">
                  <span>{tx('Velocidad de oscilación')}</span>
                  <span className="macos-val-text">{(config.speed / 10).toFixed(1)}×</span>
                </div>
                <input
                  type="range"
                  aria-label={tx('Velocidad de oscilación')}
                  className="macos-range"
                  style={rangeFillStyle(config.speed, 2, 30)}
                  min={2}
                  max={30}
                  step={1}
                  value={config.speed}
                  onChange={(e) => onUpdateConfig({ speed: Number(e.target.value) })}
                />
              </div>

              <div className="macos-slider-group">
                <div className="macos-slider-head">
                  <span>{tx('Grosor de trazo')}</span>
                  <span className="macos-val-text">{(config.strokeWidth / 10).toFixed(1)} px</span>
                </div>
                <input
                  type="range"
                  aria-label={tx('Grosor de trazo')}
                  className="macos-range"
                  style={rangeFillStyle(config.strokeWidth, 8, 45)}
                  min={8}
                  max={45}
                  step={1}
                  value={config.strokeWidth}
                  onChange={(e) => onUpdateConfig({ strokeWidth: Number(e.target.value) })}
                />
              </div>

              <div className="macos-slider-group">
                <div className="macos-slider-head">
                  <span>{tx('Opacidad de fasores')}</span>
                  <span className="macos-val-text">{config.circleAlpha}%</span>
                </div>
                <input
                  type="range"
                  aria-label={tx('Opacidad de fasores')}
                  className="macos-range"
                  style={rangeFillStyle(config.circleAlpha, 0, 100)}
                  min={0}
                  max={100}
                  step={2}
                  value={config.circleAlpha}
                  onChange={(e) => onUpdateConfig({ circleAlpha: Number(e.target.value) })}
                />
              </div>

              <CanvasBgPicker config={config} isBusy={isBusy} onUpdateConfig={onUpdateConfig} />

              <div className="macos-toggle-group">
                <label className="macos-toggle-row">
                  <span>{tx('Iterar automáticamente (1 → N)')}</span>
                  <span className="macos-switch">
                    <input
                      type="checkbox"
                      checked={config.waveAutoIterate}
                      onChange={(e) => onUpdateConfig({ waveAutoIterate: e.target.checked })}
                    />
                    <span className="macos-switch-track" />
                  </span>
                </label>

                <label className="macos-toggle-row">
                  <span>{tx('Animar ondas individuales')}</span>
                  <span className="macos-switch">
                    <input
                      type="checkbox"
                      checked={config.waveShowComponents}
                      onChange={(e) => onUpdateConfig({ waveShowComponents: e.target.checked })}
                    />
                    <span className="macos-switch-track" />
                  </span>
                </label>

                <label className="macos-toggle-row">
                  <span>{tx('Mostrar ecuación de la onda')}</span>
                  <span className="macos-switch">
                    <input
                      type="checkbox"
                      checked={config.showFormula}
                      onChange={(e) => onUpdateConfig({ showFormula: e.target.checked })}
                    />
                    <span className="macos-switch-track" />
                  </span>
                </label>
              </div>
            </section>
          </>
        ) : (
          <>
        {/* =======================================================
            SECCIÓN 1: IMAGEN DE ORIGEN Y MÁSCARA
           ======================================================= */}
        <div className={activeTab === 'source' ? undefined : 'studio-tab-hidden'}>
        <StudioSourceSection
          hasImage={snapshot.hasImage}
          imageName={snapshot.hasImage ? snapshot.imageName : tx('Sin imagen')}
          imageDims={snapshot.imageDims}
          summaryMeta={td(snapshot.previewSummaryMeta)}
          thumbUrl={snapshot.sourceThumbUrl}
          isBusy={isBusy}
          isDragOver={isDragOverGlobal}
          fileInputId="imageUpload"
          urlInputId="txtImageUrl"
          urlFeedback={td(snapshot.urlFeedback)}
          urlFeedbackError={snapshot.urlFeedbackError}
          presets={FOURIER_PRESETS.map((p) => ({ id: p.id, label: tx(p.label) }))}
          activePresetId={snapshot.activePresetId ?? undefined}
          onLoadFile={onLoadFile}
          onLoadUrl={onLoadUrl}
          onPasteClipboard={onPasteClipboardClick}
          onSelectPreset={onSelectPreset}
          onClearSource={onClearSource}
        >
          <div className="macos-prop-row">
            <label htmlFor="selBgMode" className="macos-prop-label">{tx('Recorte')}</label>
            <div className="macos-select-wrap">
              <select
                id="selBgMode"
                className="macos-select"
                disabled={isBusy}
                value={config.bgMode}
                onChange={(e) => onUpdateConfig({ bgMode: e.target.value as BgMode })}
              >
                <option value="auto">{tx('Automático (Bordes)')}</option>
                <option value="remove">{tx('Quitar fondo exterior')}</option>
                <option value="remove_holes">{tx('Quitar fondo y huecos')}</option>
                <option value="keep">{tx('Sin recorte (Original)')}</option>
              </select>
            </div>
          </div>

          {snapshot.pickedSeedsCount > 0 && (
            <button
              id="btnClearPickedBg"
              type="button"
              className="macos-btn macos-btn-ghost macos-w-full"
              disabled={isBusy}
              onClick={onClearPickedBg}
            >
              {td(`Restaurar ${snapshot.pickedSeedsCount} muestra(s) manuales`)}
            </button>
          )}

          <div className="macos-disclosure">
            <button
              type="button"
              className="macos-disclosure-btn"
              aria-expanded={openBgAdv}
              onClick={() => setOpenBgAdv((v) => !v)}
            >
              <span className="macos-disclosure-title">
                <span className={`macos-disclosure-arrow ${openBgAdv ? 'is-open' : ''}`}>›</span>
                {tx('Sensibilidad de recorte')}
              </span>
              <span className="macos-disclosure-meta">{config.bgTol}%</span>
            </button>
            {openBgAdv && (
              <div className="macos-disclosure-content">
                <div className="macos-slider-group">
                  <div className="macos-slider-head">
                    <span>{tx('Tolerancia de fondo')}</span>
                    <span id="valBgTol" className="macos-val-text">{config.bgTol}%</span>
                  </div>
                  <input
                    id="rngBgTol"
                    type="range"
                    aria-label={tx('Tolerancia de fondo')}
                    className="macos-range"
                    style={rangeFillStyle(config.bgTol, 5, 90)}
                    min={5}
                    max={90}
                    step={1}
                    value={config.bgTol}
                    disabled={isBusy}
                    onChange={(e) => onUpdateConfig({ bgTol: Number(e.target.value) })}
                  />
                </div>
              </div>
            )}
          </div>
        </StudioSourceSection>
        </div>

        {/* =======================================================
            SECCIÓN 2: ESTILO Y TRAZO
           ======================================================= */}
        <div className={activeTab === 'scene' ? undefined : 'studio-tab-hidden'}>
        <section className="macos-section">
          <div className="macos-section-head">
            <h2 className="macos-section-title">{tx('Estilo y trazo')}</h2>
            <span className="macos-meta-label">
              {config.traceMode === 'single' ? tx('1 trazo continuo') : `Multi ≤ ${config.maxArms}`}
            </span>
          </div>

          <div
            id="renderQuickTabs"
            className="macos-seg macos-seg-grid4"
            role="tablist"
            aria-label={tx('Modo de dibujo')}
          >
            {RENDER_MODE_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={config.renderMode === item.id}
                disabled={isBusy}
                className={`macos-seg-btn ${config.renderMode === item.id ? 'is-active' : ''}`}
                onClick={() => onUpdateConfig({ renderMode: item.id })}
              >
                {tx(item.label)}
              </button>
            ))}
          </div>

          <div
            id="selTraceMode"
            className="macos-seg macos-seg-grid2"
            role="tablist"
            aria-label={tx('Tipo de trazado y brazos')}
          >
            <button
              type="button"
              role="tab"
              aria-selected={config.traceMode === 'single'}
              disabled={isBusy}
              className={`macos-seg-btn ${config.traceMode === 'single' ? 'is-active' : ''}`}
              onClick={() => onUpdateConfig({ traceMode: 'single' })}
            >
              {tx('1 trazo (1 brazo)')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={config.traceMode === 'multi'}
              disabled={isBusy}
              className={`macos-seg-btn ${config.traceMode === 'multi' ? 'is-active' : ''}`}
              onClick={() => onUpdateConfig({ traceMode: 'multi' })}
            >
              {tx('Multibrazos')}
            </button>
          </div>

          {config.traceMode === 'multi' && (
            <div id="rowMaxArms" className="macos-slider-group">
              <div className="macos-slider-head">
                <span>{tx('Cantidad de brazos')}</span>
                <span id="valMaxArms" className="macos-val-text">{config.maxArms}</span>
              </div>
              <input
                id="rngMaxArms"
                type="range"
                aria-label={tx('Cantidad de brazos')}
                className="macos-range"
                style={rangeFillStyle(config.maxArms, 2, 48)}
                min={2}
                max={48}
                step={1}
                value={config.maxArms}
                disabled={isBusy}
                onChange={(e) => onUpdateConfig({ maxArms: Number(e.target.value) })}
              />
            </div>
          )}

          <div className="macos-color-block">
            <div className="macos-slider-head">
              <span>{tx('Color del contorno')}</span>
              <span id="lblStrokeHex" className="macos-val-text">{strokeHexLabel}</span>
            </div>
            <div id="selStrokeColor" className="macos-swatch-bar">
              {STROKE_SWATCHES.map((sw) => {
                const isNoneDisabled = sw.key === 'none' && noFill;
                const isSelected =
                  sw.key === 'auto' && noFill && config.strokeColorPref === 'none'
                    ? true
                    : config.strokeColorPref === sw.key;
                return (
                  <button
                    key={sw.key}
                    type="button"
                    aria-label={tx(sw.label)}
                    title={
                      isNoneDisabled
                        ? tx('Sin contorno solo aplica en modos con relleno (Relleno / Foto HD)')
                        : tx(sw.label)
                    }
                    disabled={isBusy || isNoneDisabled}
                    className={`macos-swatch ${
                      sw.key === 'none'
                        ? 'is-none'
                        : sw.key === 'auto'
                          ? 'is-auto'
                          : sw.key === 'image'
                            ? 'is-image'
                            : ''
                    } ${isSelected ? 'is-selected' : ''}`}
                    style={sw.color ? { backgroundColor: sw.color } : undefined}
                    onClick={() => onUpdateConfig({ strokeColorPref: sw.key })}
                  />
                );
              })}
              <label
                htmlFor="clrStrokeCustom"
                className={`macos-custom-color ${isCustomStrokeHex ? 'is-selected' : ''}`}
                style={isBusy ? { opacity: 0.45, pointerEvents: 'none' } : undefined}
                title={tx('Elegir cualquier color personalizado')}
              >
                <input
                  id="clrStrokeCustom"
                  type="color"
                  aria-label={tx('Color de trazo personalizado')}
                  disabled={isBusy}
                  value={config.strokeCustomHex}
                  onChange={(e) =>
                    onUpdateConfig({
                      strokeColorPref: 'custom',
                      strokeCustomHex: e.target.value,
                    })
                  }
                />
              </label>
            </div>
          </div>

          <CanvasBgPicker config={config} isBusy={isBusy} onUpdateConfig={onUpdateConfig} />

          {!(config.strokeColorPref === 'none' && !noFill) && (
            <div className="macos-slider-group">
              <div className="macos-slider-head">
                <span>{tx('Grosor de línea')}</span>
                <span id="valStrokeW" className="macos-val-text">
                  {(config.strokeWidth / 10).toFixed(1)} px
                </span>
              </div>
              <input
                id="rngStrokeW"
                type="range"
                aria-label={tx('Grosor de línea')}
                className="macos-range"
                style={rangeFillStyle(config.strokeWidth, 6, 60)}
                min={6}
                max={60}
                step={1}
                value={config.strokeWidth}
                disabled={isBusy}
                onChange={(e) => onUpdateConfig({ strokeWidth: Number(e.target.value) })}
              />
            </div>
          )}

          <div className="macos-disclosure">
            <button
              type="button"
              className="macos-disclosure-btn"
              aria-expanded={openStyleAdv}
              onClick={() => setOpenStyleAdv((v) => !v)}
            >
              <span className="macos-disclosure-title">
                <span className={`macos-disclosure-arrow ${openStyleAdv ? 'is-open' : ''}`}>›</span>
                {tx('Topología y secuencia')}
              </span>
              <span className="macos-disclosure-meta">
                {config.revealMode === 'progressive' ? tx('Progresiva') : tx('Directa')}
              </span>
            </button>
            {openStyleAdv && (
              <div className="macos-disclosure-content">
                <div className="macos-prop-row">
                  <label htmlFor="selRevealMode" className="macos-prop-label">{tx('Iteración')}</label>
                  <div className="macos-select-wrap">
                    <select
                      id="selRevealMode"
                      className="macos-select"
                      disabled={isBusy}
                      value={config.revealMode}
                      onChange={(e) => onUpdateConfig({ revealMode: e.target.value as RevealMode })}
                    >
                      <option value="progressive">{tx('Progresiva (2–5 etapas)')}</option>
                      <option value="simultaneous">{tx('Directa (100%)')}</option>
                    </select>
                  </div>
                </div>

                {config.traceMode === 'single' && (
                  <div id="rowBridgeStyle" className="macos-prop-row">
                    <label htmlFor="selBridgeStyle" className="macos-prop-label">{tx('Saltos TSP')}</label>
                    <div className="macos-select-wrap">
                      <select
                        id="selBridgeStyle"
                        className="macos-select"
                        disabled={isBusy}
                        value={config.bridgeStyle}
                        onChange={(e) =>
                          onUpdateConfig({ bridgeStyle: e.target.value as StudioConfig['bridgeStyle'] })
                        }
                      >
                        <option value="hidden">{tx('Ocultos (Calca limpia)')}</option>
                        <option value="faint">{tx('Sutiles')}</option>
                        <option value="solid">{tx('Línea continua')}</option>
                      </select>
                    </div>
                  </div>
                )}

                {!noFill && (
                  <div id="rowFillAlpha" className="macos-slider-group">
                    <div className="macos-slider-head">
                      <span>{tx('Opacidad de relleno')}</span>
                      <span id="valFillAlpha" className="macos-val-text">{config.fillAlpha}%</span>
                    </div>
                    <input
                      id="rngFillAlpha"
                      type="range"
                      aria-label={tx('Opacidad de relleno')}
                      className="macos-range"
                      style={rangeFillStyle(config.fillAlpha, 0, 100)}
                      min={0}
                      max={100}
                      step={2}
                      value={config.fillAlpha}
                      disabled={isBusy}
                      onChange={(e) => onUpdateConfig({ fillAlpha: Number(e.target.value) })}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
        </div>

        {/* =======================================================
            SECCIÓN 3: SERIES DE FOURIER
           ======================================================= */}
        <div className={activeTab === 'motor' ? undefined : 'studio-tab-hidden'}>
        <section className="macos-section macos-section-last">
          <div className="macos-section-head">
            <h2 className="macos-section-title">{tx('Series de Fourier')}</h2>
            <span id="lblEnergyPct" className="macos-meta-label">
              {snapshot.hasGenerated
                ? td(`${snapshot.parsevalEnergyPct.toFixed(1)}% energía`)
                : tx('FFT 2D')}
            </span>
          </div>

          <div className="macos-slider-group">
            <div className="macos-slider-head">
              <span>{tx('Detalle de contornos')}</span>
              <span id="valEdgeDetail" className="macos-val-text">{config.edgeDetail}%</span>
            </div>
            <input
              id="rngEdgeDetail"
              type="range"
              aria-label={tx('Detalle de contornos')}
              className="macos-range"
              style={rangeFillStyle(config.edgeDetail, 10, 100)}
              min={10}
              max={100}
              step={1}
              value={config.edgeDetail}
              disabled={isBusy}
              onChange={(e) => onUpdateConfig({ edgeDetail: Number(e.target.value) })}
            />
          </div>

          <div className="macos-slider-group">
            <div className="macos-slider-head">
              <span>{tx('Armónicos activos')}</span>
              <span id="valHarmonics" className="macos-val-text">{config.harmonicsPct}%</span>
            </div>
            <input
              id="rngHarmonics"
              type="range"
              aria-label={tx('Armónicos activos')}
              className="macos-range"
              style={rangeFillStyle(config.harmonicsPct, 1, 100)}
              min={1}
              max={100}
              step={1}
              value={config.harmonicsPct}
              disabled={isBusy}
              onChange={(e) => onUpdateConfig({ harmonicsPct: Number(e.target.value) })}
            />
          </div>

          <div className="macos-disclosure">
            <button
              type="button"
              className="macos-disclosure-btn"
              aria-expanded={openFourierAdv}
              onClick={() => setOpenFourierAdv((v) => !v)}
            >
              <span className="macos-disclosure-title">
                <span className={`macos-disclosure-arrow ${openFourierAdv ? 'is-open' : ''}`}>›</span>
                {tx('Calibración, vista y timbre')}
              </span>
              <span className="macos-disclosure-meta">
                {(config.speed / 10).toFixed(1)}×
              </span>
            </button>
            {openFourierAdv && (
              <div className="macos-disclosure-content">
                {config.smoothLevel !== undefined && (
                  <div className="macos-slider-group">
                    <div className="macos-slider-head">
                      <span>{tx('Suavizado previo')}</span>
                      <span id="valSmooth" className="macos-val-text">{config.smoothLevel}%</span>
                    </div>
                    <input
                      id="rngSmooth"
                      type="range"
                      aria-label={tx('Suavizado previo')}
                      className="macos-range"
                      style={rangeFillStyle(config.smoothLevel, 0, 100)}
                      min={0}
                      max={100}
                      step={1}
                      value={config.smoothLevel}
                      disabled={isBusy}
                      onChange={(e) => onUpdateConfig({ smoothLevel: Number(e.target.value) })}
                    />
                  </div>
                )}

                <div className="macos-slider-group">
                  <div className="macos-slider-head">
                    <span>{tx('Opacidad de epiciclos')}</span>
                    <span id="valCircleAlpha" className="macos-val-text">{config.circleAlpha}%</span>
                  </div>
                  <input
                    id="rngCircleAlpha"
                    type="range"
                    aria-label={tx('Opacidad de epiciclos')}
                    className="macos-range"
                    style={rangeFillStyle(config.circleAlpha, 0, 100)}
                    min={0}
                    max={100}
                    step={2}
                    value={config.circleAlpha}
                    disabled={isBusy}
                    onChange={(e) => onUpdateConfig({ circleAlpha: Number(e.target.value) })}
                  />
                </div>

                <div className="macos-slider-group">
                  <div className="macos-slider-head">
                    <span>{tx('Velocidad de trazo')}</span>
                    <span id="valSpeed" className="macos-val-text">
                      {(config.speed / 10).toFixed(1)}×
                    </span>
                  </div>
                  <input
                    id="rngSpeed"
                    type="range"
                    aria-label={tx('Velocidad de trazo')}
                    className="macos-range"
                    style={rangeFillStyle(config.speed, 3, 40)}
                    min={3}
                    max={40}
                    step={1}
                    value={config.speed}
                    disabled={isBusy}
                    onChange={(e) => onUpdateConfig({ speed: Number(e.target.value) })}
                  />
                </div>

                <div className="macos-toggle-group">
                  <label className="macos-toggle-row">
                    <span>{tx('Mostrar ecuación Σ(t)')}</span>
                    <span className="macos-switch">
                      <input
                        id="chkShowFormula"
                        type="checkbox"
                        checked={config.showFormula}
                        disabled={isBusy}
                        onChange={(e) => onUpdateConfig({ showFormula: e.target.checked })}
                      />
                      <span className="macos-switch-track" />
                    </span>
                  </label>
                  {!noFill && (
                    <label className="macos-toggle-row">
                      <span>{tx('Guía translúcida de imagen')}</span>
                      <span className="macos-switch">
                        <input
                          id="chkShowRefGhost"
                          type="checkbox"
                          checked={config.showRefGhost}
                          disabled={isBusy}
                          onChange={(e) => onUpdateConfig({ showRefGhost: e.target.checked })}
                        />
                        <span className="macos-switch-track" />
                      </span>
                    </label>
                  )}
                </div>

                <div className="macos-audio-card">
                  <div className="macos-audio-head">
                    <span className="macos-prop-label">{tx('Título y marca en video')}</span>
                    <button
                      type="button"
                      className="macos-btn macos-btn-xs"
                      disabled={isBusy}
                      onClick={() => onUpdateConfig({ topText: '', watermark: '' })}
                    >
                      {tx('Limpiar')}
                    </button>
                  </div>
                  <div className="macos-chip-row">
                    {[
                      { label: 'General', top: 'CAN YOU GUESS\nWHAT THIS IS?' },
                      { label: 'Fourier', top: 'FOURIER SERIES\nREVEAL' },
                      { label: '¿Qué es?', top: 'WHAT IS\nTHIS?' },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        className={`macos-btn macos-btn-xs ${config.topText === preset.top ? 'is-active' : ''}`}
                        disabled={isBusy}
                        onClick={() => onUpdateConfig({ topText: preset.top })}
                      >
                        {tx(preset.label)}
                      </button>
                    ))}
                  </div>
                  <textarea
                    className="macos-textarea"
                    rows={2}
                    placeholder={tx('Título opcional arriba...')}
                    aria-label={tx('Título superior del video')}
                    disabled={isBusy}
                    value={config.topText}
                    onChange={(e) => onUpdateConfig({ topText: e.target.value })}
                  />
                  <input
                    type="text"
                    className="macos-input"
                    placeholder={tx('Marca de agua opcional (@cuenta)')}
                    aria-label={tx('Marca de agua opcional')}
                    disabled={isBusy}
                    value={config.watermark}
                    onChange={(e) => onUpdateConfig({ watermark: e.target.value })}
                  />
                </div>

                <div className="macos-slider-group">
                  <div className="macos-slider-head">
                    <span>{tx('Pausa final (reveal)')}</span>
                    <span className="macos-val-text">{config.revealHoldSec.toFixed(1)}s</span>
                  </div>
                  <input
                    id="rngRevealHoldSec"
                    type="range"
                    aria-label={tx('Pausa final de revelación')}
                    className="macos-range"
                    style={rangeFillStyle(config.revealHoldSec, 1.0, 10.0)}
                    min={1.0}
                    max={10.0}
                    step={0.5}
                    value={config.revealHoldSec}
                    disabled={isBusy}
                    onChange={(e) => onUpdateConfig({ revealHoldSec: parseFloat(e.target.value) })}
                  />
                </div>

                <div className="macos-audio-card">
                  <div className="macos-audio-head">
                    <span className="macos-prop-label">{tx('Timbre de audio')}</span>
                    <button
                      id="btnTestSound"
                      type="button"
                      className="macos-btn macos-btn-xs"
                      disabled={isBusy || !config.soundEnabled}
                      onClick={onTestSound}
                    >
                      {tx('Probar')}
                    </button>
                  </div>
                  <div className="macos-select-wrap">
                    <select
                      id="selSoundPreset"
                      className="macos-select"
                      disabled={isBusy || !config.soundEnabled}
                      value={config.soundPreset}
                      onChange={(e) => onUpdateConfig({ soundPreset: e.target.value as SoundPreset })}
                    >
                      <option value="tiktok_crystal">{tx('Cristal armónico')}</option>
                      <option value="soft_harmonic">{tx('Armónico suave')}</option>
                      <option value="digital_pulse">{tx('Pulso digital')}</option>
                    </select>
                  </div>
                  <div className="macos-slider-group">
                    <div className="macos-slider-head">
                      <span>{tx('Volumen')}</span>
                      <span id="valSoundVol" className="macos-val-text">{config.soundVol}%</span>
                    </div>
                    <input
                      id="rngSoundVol"
                      type="range"
                      aria-label={tx('Volumen de audio')}
                      className="macos-range"
                      style={rangeFillStyle(config.soundVol, 0, 100)}
                      min={0}
                      max={100}
                      step={2}
                      value={config.soundVol}
                      disabled={isBusy || !config.soundEnabled}
                      onChange={(e) => onUpdateConfig({ soundVol: Number(e.target.value) })}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
        </div>
          </>
        )}
    </StudioInspectorShell>
  );
};
