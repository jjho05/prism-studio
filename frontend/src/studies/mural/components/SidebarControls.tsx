import React, { useCallback, useState } from 'react';
import {
  AutoPaletteIcon,
  CrosshairIcon,
  rangeFillStyle,
  RestartIcon,
} from '../../../shared/brandIcons';
import { useI18n } from '../../../shared/i18nContext';
import { StudioCameraZoomSlider } from '../../../shared/StudioCameraControl';
import { StudioColorAutoRow } from '../../../shared/StudioColorControl';
import { StudioInspectorShell, type StudioRailTab } from '../../../shared/StudioInspectorShell';
import { StudioSourceSection } from '../../../shared/StudioSourceSection';
import type { SharedVideoFormat } from '../../../shared/videoExportCore';
import { BUILTIN_PRESETS } from '../engine/presets';
import { trMural, trMuralDyn } from '../i18n';
import type {
  BgMode,
  HouseDensity,
  ImageFitMode,
  MuralCoverageMode,
  MuralEnvironment,
  MuralMode,
  SlabAspectMode,
  SoundPreset,
  StudioConfig,
  StudioSnapshot,
} from '../types/mural';

interface SidebarControlsProps {
  config: StudioConfig;
  snapshot: StudioSnapshot;
  isDragOverGlobal?: boolean;
  onUpdateConfig: (patch: Partial<StudioConfig>) => void;
  onSelectPreset: (id: string) => void;
  onUploadFile: (file: File) => void;
  onLoadUrl: (url: string) => void;
  onPasteClipboard: () => void;
  onClearSource: () => void;
  onAutoCenter: () => void;
  onAutoPickHaloColor: () => void;
  onReset: () => void;
  onGenerateSimulation: () => void;
  onTestFinalSound: () => void;
  videoFormat: SharedVideoFormat;
  onChangeVideoFormat: (fmt: SharedVideoFormat) => void;
  onExportPng: () => void;
  onExportGif: () => void;
  onExportVideo: () => void;
}

const HALO_SWATCHES = ['#2596e8', '#0ea5e9', '#10b981', '#f97316', '#e11d48', '#8b5cf6', '#f8fafc'];

const TITLE_PRESETS: ReadonlyArray<{ label: string; text: string }> = [
  { label: 'Mural', text: 'CAN YOU GUESS\nTHE MURAL?' },
  { label: 'Colonia', text: 'ONE MURAL ON\nTHE WHOLE HILL' },
  { label: 'Ángulo', text: 'WAIT FOR THE\nEXACT ANGLE' },
  { label: '¿Qué es?', text: 'CAN YOU GUESS\nWHAT THIS IS?' },
];

export const SidebarControls: React.FC<SidebarControlsProps> = ({
  config,
  snapshot,
  isDragOverGlobal = false,
  onUpdateConfig,
  onSelectPreset,
  onUploadFile,
  onLoadUrl,
  onPasteClipboard,
  onClearSource,
  onAutoCenter,
  onAutoPickHaloColor,
  onReset,
  onGenerateSimulation,
  onTestFinalSound,
  videoFormat,
  onChangeVideoFormat,
  onExportPng,
  onExportGif,
  onExportVideo,
}) => {
  const { locale } = useI18n();
  const tx = useCallback((s: string) => trMural(s, locale), [locale]);
  const td = useCallback((s: string) => trMuralDyn(s, locale), [locale]);
  const [activeTab, setActiveTab] = useState<StudioRailTab>('source');
  const [openFramingAdv, setOpenFramingAdv] = useState(false);
  const [openHaloAdv, setOpenHaloAdv] = useState(false);
  const [openColorsAdv, setOpenColorsAdv] = useState(false);
  const [openAudioAdv, setOpenAudioAdv] = useState(false);

  const isBusy = snapshot.exporting;
  const activePreset = snapshot.activePresetId
    ? BUILTIN_PRESETS.find((p) => p.id === snapshot.activePresetId)
    : undefined;
  const summaryMeta = td(
    snapshot.hasImage
      ? `${snapshot.sourceAspectLabel} · ${snapshot.houseCount > 0 ? `${snapshot.houseCount} casas` : 'Cerro listo'}`
      : 'Esperando imagen',
  );

  return (
    <StudioInspectorShell
      studyId="mural"
      displayName="MacroMural 3D"
      badge={tx('Mural Anamórfico')}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      showSourceDot={!snapshot.hasImage}
      onReset={onReset}
      isBusy={isBusy}
      hasSource={snapshot.hasImage}
      exporting={snapshot.exporting}
      exportProgress={snapshot.exportProgress}
      videoFormat={videoFormat}
      onChangeVideoFormat={onChangeVideoFormat}
      onExportPng={onExportPng}
      onExportGif={onExportGif}
      onExportVideo={onExportVideo}
      footerDot={
        !snapshot.hasImage
          ? 'idle'
          : snapshot.hasGenerated && snapshot.needsRegenerate
            ? 'dirty'
            : 'ready'
      }
      footerMeta={tx(
        !snapshot.hasImage
          ? 'Sin imagen'
          : snapshot.hasGenerated && snapshot.needsRegenerate
            ? 'Cambios pendientes'
            : snapshot.hasGenerated
              ? 'Mural listo'
              : 'Listo para generar',
      )}
      footerCta={
        <button
          type="button"
          className={`macos-cta-btn macos-w-full ${
            !snapshot.hasGenerated
              ? 'is-primary'
              : snapshot.needsRegenerate
                ? 'is-dirty'
                : 'is-synced'
          }`}
          disabled={!snapshot.hasImage || isBusy}
          onClick={onGenerateSimulation}
        >
          {tx(
            !snapshot.hasGenerated
              ? 'Generar MacroMural'
              : snapshot.needsRegenerate
                ? 'Actualizar MacroMural'
                : 'Al día · Repetir animación',
          )}
        </button>
      }
    >
      <div className={activeTab === 'source' ? undefined : 'studio-tab-hidden'}>
        {/* SECCIÓN 1: IMAGEN, ENCUADRE Y RECORTE */}
        <StudioSourceSection
          hasImage={snapshot.hasImage}
          imageName={td(snapshot.imageName)}
          imageDims={snapshot.sourceAspectLabel}
          summaryMeta={summaryMeta}
          thumbUrl={snapshot.sourceThumbUrl}
          isBusy={isBusy}
          isDragOver={isDragOverGlobal}
          fileInputId="muralFileInput"
          urlInputId="muralUrlInput"
          urlFeedback={td(snapshot.urlFeedback)}
          urlFeedbackError={snapshot.urlFeedbackError}
          presets={BUILTIN_PRESETS.map((p) => ({ id: p.id, label: tx(p.label) }))}
          activePresetId={activePreset?.id}
          onLoadFile={onUploadFile}
          onLoadUrl={onLoadUrl}
          onPasteClipboard={onPasteClipboard}
          onSelectPreset={onSelectPreset}
          onClearSource={onClearSource}
        >
          <div className="macos-prop-row">
            <label htmlFor="selMuralAspect" className="macos-prop-label">{tx('Proporción')}</label>
            <div className="macos-select-wrap">
              <select
                id="selMuralAspect"
                className="macos-select"
                disabled={isBusy}
                value={config.slabAspect}
                onChange={(e) => onUpdateConfig({ slabAspect: e.target.value as SlabAspectMode })}
              >
                <option value="auto">{tx('Auto (según imagen)')}</option>
                <option value="1:1">{tx('Cuadrado (1:1)')}</option>
                <option value="3:4">{tx('Póster (3:4)')}</option>
                <option value="4:5">{tx('Retrato (4:5)')}</option>
                <option value="4:3">{tx('Clásico (4:3)')}</option>
                <option value="16:9">{tx('Panorámico (16:9)')}</option>
              </select>
            </div>
          </div>

          <div className="macos-prop-row">
            <label htmlFor="selMuralFit" className="macos-prop-label">{tx('Encuadre')}</label>
            <div className="macos-select-wrap">
              <select
                id="selMuralFit"
                className="macos-select"
                disabled={isBusy}
                value={config.fitMode}
                onChange={(e) => onUpdateConfig({ fitMode: e.target.value as ImageFitMode })}
              >
                <option value="contain">{tx('Ajustar completo')}</option>
                <option value="cover">{tx('Llenar (recortar)')}</option>
                <option value="stretch">{tx('Estirar al área')}</option>
              </select>
            </div>
          </div>

          <div className="macos-prop-row">
            <label htmlFor="selMuralBgMode" className="macos-prop-label">{tx('Recorte fondo')}</label>
            <div className="macos-select-wrap">
              <select
                id="selMuralBgMode"
                className="macos-select"
                disabled={isBusy}
                value={config.bgMode}
                onChange={(e) => onUpdateConfig({ bgMode: e.target.value as BgMode })}
              >
                <option value="keep">{tx('Mantener original')}</option>
                <option value="auto">{tx('Auto (bordes/alpha)')}</option>
                <option value="remove">{tx('Quitar exterior')}</option>
                <option value="remove_holes">{tx('Quitar + huecos')}</option>
              </select>
            </div>
          </div>

          {(config.bgMode !== 'keep' || snapshot.customBgSeedCount > 0) && (
            <div className="macos-slider-group">
              <div className="macos-slider-head">
                <span>{tx('Tolerancia de recorte')}</span>
                <span className="macos-val-text">{config.bgTol}</span>
              </div>
              <input
                type="range"
                aria-label={tx('Tolerancia de recorte')}
                className="macos-range"
                style={rangeFillStyle(config.bgTol, 8, 100)}
                min={8}
                max={100}
                step={2}
                disabled={isBusy}
                value={config.bgTol}
                onChange={(e) => onUpdateConfig({ bgTol: parseInt(e.target.value, 10) })}
              />
            </div>
          )}

          <div className="macos-disclosure">
            <button
              type="button"
              className="macos-disclosure-btn"
              aria-expanded={openFramingAdv}
              onClick={() => setOpenFramingAdv((v) => !v)}
            >
              <span className="macos-disclosure-title">
                <span className={`macos-disclosure-arrow ${openFramingAdv ? 'is-open' : ''}`}>›</span>
                {tx('Encuadre y posición')}
              </span>
              <span className="macos-disclosure-meta">{config.imageZoom.toFixed(2)}×</span>
            </button>
            {openFramingAdv && (
              <div className="macos-disclosure-content">
                <div className="macos-chip-row">
                  <button
                    type="button"
                    className="macos-btn macos-btn-xs"
                    disabled={isBusy || !snapshot.hasImage}
                    onClick={onAutoCenter}
                  >
                    <CrosshairIcon size={11} />
                    <span>{tx('Centrar sujeto')}</span>
                  </button>
                  <button
                    type="button"
                    className="macos-btn macos-btn-xs"
                    disabled={isBusy}
                    onClick={() =>
                      onUpdateConfig({ imageZoom: 1, imageOffsetX: 0, imageOffsetY: 0, imagePaddingPct: 0 })
                    }
                  >
                    <RestartIcon size={11} />
                    <span>{tx('Reset encuadre')}</span>
                  </button>
                </div>

                <div className="macos-two-col">
                  <div className="macos-slider-group">
                    <div className="macos-slider-head">
                      <span>{tx('Margen')}</span>
                      <span className="macos-val-text">{config.imagePaddingPct}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label={tx('Margen de imagen')}
                      className="macos-range"
                      style={rangeFillStyle(config.imagePaddingPct, 0, 25)}
                      min={0}
                      max={25}
                      step={1}
                      disabled={isBusy}
                      value={config.imagePaddingPct}
                      onChange={(e) => onUpdateConfig({ imagePaddingPct: parseInt(e.target.value, 10) })}
                    />
                  </div>
                  <div className="macos-slider-group">
                    <div className="macos-slider-head">
                      <span>{tx('Zoom')}</span>
                      <span className="macos-val-text">{config.imageZoom.toFixed(2)}×</span>
                    </div>
                    <input
                      type="range"
                      aria-label={tx('Zoom de imagen')}
                      className="macos-range"
                      style={rangeFillStyle(config.imageZoom, 0.5, 2.2)}
                      min={0.5}
                      max={2.2}
                      step={0.05}
                      disabled={isBusy}
                      value={config.imageZoom}
                      onChange={(e) => onUpdateConfig({ imageZoom: parseFloat(e.target.value) })}
                    />
                  </div>
                </div>

                <div className="macos-two-col">
                  <div className="macos-slider-group">
                    <div className="macos-slider-head">
                      <span>{tx('Mover X')}</span>
                      <span className="macos-val-text">{config.imageOffsetX}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label={tx('Mover imagen en X')}
                      className="macos-range"
                      style={rangeFillStyle(config.imageOffsetX, -50, 50)}
                      min={-50}
                      max={50}
                      step={1}
                      disabled={isBusy}
                      value={config.imageOffsetX}
                      onChange={(e) => onUpdateConfig({ imageOffsetX: parseInt(e.target.value, 10) })}
                    />
                  </div>
                  <div className="macos-slider-group">
                    <div className="macos-slider-head">
                      <span>{tx('Mover Y')}</span>
                      <span className="macos-val-text">{config.imageOffsetY}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label={tx('Mover imagen en Y')}
                      className="macos-range"
                      style={rangeFillStyle(config.imageOffsetY, -50, 50)}
                      min={-50}
                      max={50}
                      step={1}
                      disabled={isBusy}
                      value={config.imageOffsetY}
                      onChange={(e) => onUpdateConfig({ imageOffsetY: parseInt(e.target.value, 10) })}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </StudioSourceSection>
      </div>
      <div className={activeTab === 'scene' ? undefined : 'studio-tab-hidden'}>
        {/* SECCIÓN 2: CERRO, HALO Y TEXTOS */}
        <section className="macos-section">
          <div className="macos-section-head">
            <h2 className="macos-section-title">{tx('Cerro y textos')}</h2>
            <span className="macos-meta-label">{tx('Escenario 3D')}</span>
          </div>

          <div className="macos-prop-row">
            <label htmlFor="selMuralEnv" className="macos-prop-label">{tx('Ambiente')}</label>
            <div className="macos-select-wrap">
              <select
                id="selMuralEnv"
                className="macos-select"
                disabled={isBusy}
                value={config.environment}
                onChange={(e) => onUpdateConfig({ environment: e.target.value as MuralEnvironment })}
              >
                <option value="cdmx_hill">{tx('Cerro CDMX (día)')}</option>
                <option value="golden_sunset">{tx('Atardecer dorado')}</option>
                <option value="night_city">{tx('Noche urbana')}</option>
                <option value="coastal_hill">{tx('Cerro costero')}</option>
              </select>
            </div>
          </div>

          <StudioCameraZoomSlider
            value={config.cameraZoom}
            min={0.8}
            max={1.5}
            disabled={isBusy}
            onChange={(cameraZoom) => onUpdateConfig({ cameraZoom })}
          />

          <div className="macos-toggle-group">
            <label className="macos-toggle-row">
              <span>{tx('Mostrar contador (CASAS / %)')}</span>
              <span className="macos-switch">
                <input
                  type="checkbox"
                  disabled={isBusy}
                  checked={config.showCounters}
                  onChange={(e) => onUpdateConfig({ showCounters: e.target.checked })}
                />
                <span className="macos-switch-track" />
              </span>
            </label>
          </div>

          <div className="macos-chip-row">
            {TITLE_PRESETS.map((tp) => (
              <button
                key={tp.label}
                type="button"
                className={`macos-btn macos-btn-xs ${config.topText === tp.text ? 'is-active' : ''}`}
                disabled={isBusy}
                onClick={() => onUpdateConfig({ topText: tp.text })}
              >
                {tx(tp.label)}
              </button>
            ))}
          </div>

          <textarea
            id="inpMuralTopText"
            className="macos-textarea"
            aria-label={tx('Texto superior del mural')}
            disabled={isBusy}
            value={config.topText}
            onChange={(e) => onUpdateConfig({ topText: e.target.value })}
            placeholder={tx('¿RECONOCES\nESTE MURAL?')}
          />

          <input
            id="inpMuralWatermark"
            type="text"
            className="macos-input"
            aria-label={tx('Marca de agua del mural')}
            disabled={isBusy}
            value={config.watermark}
            onChange={(e) => onUpdateConfig({ watermark: e.target.value })}
            placeholder={tx('Marca de agua (@cuenta)')}
          />

          <div className="macos-disclosure">
            <button
              type="button"
              className="macos-disclosure-btn"
              aria-expanded={openColorsAdv}
              onClick={() => setOpenColorsAdv((v) => !v)}
            >
              <span className="macos-disclosure-title">
                <span className={`macos-disclosure-arrow ${openColorsAdv ? 'is-open' : ''}`}>›</span>
                {tx('Colores de fondo y letras')}
              </span>
              <span className="macos-disclosure-meta">
                {config.sceneBgColor === 'auto' ? tx('Auto') : config.sceneBgColor.toUpperCase()}
              </span>
            </button>
            {openColorsAdv && (
              <div className="macos-disclosure-content">
                <StudioColorAutoRow
                  label={tx('Cielo / fondo')}
                  value={config.sceneBgColor}
                  fallbackHex="#3b7ab8"
                  swatches={['#3b7ab8', '#0d1526', '#d97757', '#18181b', '#e5e7eb']}
                  disabled={isBusy}
                  onChange={(sceneBgColor) => onUpdateConfig({ sceneBgColor })}
                />
                <StudioColorAutoRow
                  label={tx('Color de letras')}
                  value={config.overlayTextColor}
                  fallbackHex="#ffffff"
                  swatches={['#ffffff', '#111827', '#fef08a', '#38bdf8', '#34d399']}
                  disabled={isBusy}
                  onChange={(overlayTextColor) => onUpdateConfig({ overlayTextColor })}
                />
                <StudioColorAutoRow
                  label={tx('Contorno de texto')}
                  value={config.overlayStrokeColor}
                  fallbackHex="#000000"
                  swatches={['#000000', '#1e293b', '#ffffff']}
                  disabled={isBusy}
                  onChange={(overlayStrokeColor) => onUpdateConfig({ overlayStrokeColor })}
                />
                <StudioColorAutoRow
                  label={tx('Acento de revelado')}
                  value={config.overlayAccentColor}
                  fallbackHex="#fde047"
                  swatches={['#fde047', '#38bdf8', '#34d399', '#fb7185', '#f97316']}
                  disabled={isBusy}
                  onChange={(overlayAccentColor) => onUpdateConfig({ overlayAccentColor })}
                />
              </div>
            )}
          </div>

          <div className="macos-disclosure">
            <button
              type="button"
              className="macos-disclosure-btn"
              aria-expanded={openHaloAdv}
              onClick={() => setOpenHaloAdv((v) => !v)}
            >
              <span className="macos-disclosure-title">
                <span className={`macos-disclosure-arrow ${openHaloAdv ? 'is-open' : ''}`}>›</span>
                {tx('Halo en casas vecinas')}
              </span>
              <span className="macos-disclosure-meta">
                {config.haloEnabled ? config.haloColor : tx('Apagado')}
              </span>
            </button>
            {openHaloAdv && (
              <div className="macos-disclosure-content">
                <label className="macos-toggle-row">
                  <span>{tx('Pintar zona de halo (estilo Ecatepec)')}</span>
                  <span className="macos-switch">
                    <input
                      type="checkbox"
                      disabled={isBusy}
                      checked={config.haloEnabled}
                      onChange={(e) => onUpdateConfig({ haloEnabled: e.target.checked })}
                    />
                    <span className="macos-switch-track" />
                  </span>
                </label>

                {config.haloEnabled && (
                  <div className="macos-color-block">
                    <div className="macos-slider-head">
                      <span>{tx('Color del halo')}</span>
                      <button
                        type="button"
                        className="macos-btn macos-btn-xs"
                        disabled={isBusy || !snapshot.hasImage}
                        onClick={onAutoPickHaloColor}
                      >
                        <AutoPaletteIcon size={11} />
                        <span>{tx('Auto')}</span>
                      </button>
                    </div>
                    <div className="macos-swatch-bar">
                      {HALO_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={hex}
                          title={hex}
                          disabled={isBusy}
                          className={`macos-swatch ${config.haloColor.toLowerCase() === hex ? 'is-selected' : ''}`}
                          style={{ backgroundColor: hex }}
                          onClick={() => onUpdateConfig({ haloColor: hex })}
                        />
                      ))}
                      <label
                        className={`macos-custom-color ${
                          !HALO_SWATCHES.includes(config.haloColor.toLowerCase()) ? 'is-selected' : ''
                        }`}
                        style={isBusy ? { opacity: 0.45, pointerEvents: 'none' } : undefined}
                        title={tx('Color personalizado')}
                      >
                        <span
                          className="macos-custom-color-dot"
                          style={{ backgroundColor: config.haloColor }}
                        />
                        <input
                          type="color"
                          disabled={isBusy}
                          aria-label={tx('Color personalizado del halo')}
                          value={config.haloColor}
                          onChange={(e) => onUpdateConfig({ haloColor: e.target.value })}
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
      <div className={activeTab === 'motor' ? undefined : 'studio-tab-hidden'}>
        {/* SECCIÓN 3: MURAL ANAMÓRFICO Y AUDIO */}
        <section className="macos-section macos-section-last">
          <div className="macos-section-head">
            <h2 className="macos-section-title">{tx('Mural anamórfico')}</h2>
            <span className="macos-meta-label">
              {snapshot.houseCount > 0 ? td(`${snapshot.houseCount} casas`) : tx('Órbita & Pintura')}
            </span>
          </div>

          <div className="macos-prop-row">
            <label htmlFor="selMuralCoverage" className="macos-prop-label">{tx('Cobertura')}</label>
            <div className="macos-select-wrap">
              <select
                id="selMuralCoverage"
                className="macos-select"
                disabled={isBusy}
                value={config.coverageMode}
                onChange={(e) => {
                  const next = e.target.value as MuralCoverageMode;
                  onUpdateConfig({
                    coverageMode: next,
                    edgeFeather: next === 'full_hill' ? 0 : 0.22,
                    fitMode: next === 'full_hill' ? 'cover' : 'contain',
                  });
                }}
              >
                <option value="full_hill">{tx('Todo el cerro (adaptable)')}</option>
                <option value="hero_center">{tx('Colonia central (con halo)')}</option>
              </select>
            </div>
          </div>

          <div className="macos-prop-row">
            <label htmlFor="selMuralMode" className="macos-prop-label">{tx('Animación')}</label>
            <div className="macos-select-wrap">
              <select
                id="selMuralMode"
                className="macos-select"
                disabled={isBusy}
                value={config.muralMode}
                onChange={(e) => onUpdateConfig({ muralMode: e.target.value as MuralMode })}
              >
                <option value="combo">{tx('Órbita + Pintado (viral)')}</option>
                <option value="orbit">{tx('Ángulo secreto (órbita)')}</option>
                <option value="paint">{tx('Pintado en vivo (ola)')}</option>
              </select>
            </div>
          </div>

          <div className="macos-prop-row">
            <label htmlFor="selMuralDensity" className="macos-prop-label">{tx('Densidad')}</label>
            <div className="macos-select-wrap">
              <select
                id="selMuralDensity"
                className="macos-select"
                disabled={isBusy}
                value={config.houseDensity}
                onChange={(e) => onUpdateConfig({ houseDensity: e.target.value as HouseDensity })}
              >
                <option value="medium">{tx('Media (~8,000 casas)')}</option>
                <option value="dense">{tx('Densa (~12,000 casas)')}</option>
                <option value="ultra">{tx('Ultra (~16,000 casas)')}</option>
              </select>
            </div>
          </div>

          <div className="macos-slider-group">
            <div className="macos-slider-head">
              <span>{tx('Tamaño del mural')}</span>
              <span className="macos-val-text">{Math.round(config.muralScale * 100)}%</span>
            </div>
            <input
              type="range"
              aria-label={tx('Tamaño del mural')}
              className="macos-range"
              style={rangeFillStyle(config.muralScale, 0.4, 2.2)}
              min={0.4}
              max={2.2}
              step={0.02}
              disabled={isBusy}
              value={config.muralScale}
              onChange={(e) => onUpdateConfig({ muralScale: parseFloat(e.target.value) })}
            />
          </div>

          <div className="macos-slider-group">
            <div className="macos-slider-head">
              <span>{tx('Borde suave (casa por casa)')}</span>
              <span className="macos-val-text">{Math.round(config.edgeFeather * 100)}%</span>
            </div>
            <input
              type="range"
              aria-label={tx('Borde suave casa por casa')}
              className="macos-range"
              style={rangeFillStyle(config.edgeFeather, 0, 1)}
              min={0}
              max={1}
              step={0.02}
              disabled={isBusy}
              value={config.edgeFeather}
              onChange={(e) => onUpdateConfig({ edgeFeather: parseFloat(e.target.value) })}
            />
          </div>

          <div className="macos-slider-group">
            <div className="macos-slider-head">
              <span>{tx('Realismo en fachadas y ventanas')}</span>
              <span className="macos-val-text">{Math.round(config.facadeRealism * 100)}%</span>
            </div>
            <input
              type="range"
              aria-label={tx('Realismo en fachadas y ventanas')}
              className="macos-range"
              style={rangeFillStyle(config.facadeRealism, 0, 1)}
              min={0}
              max={1}
              step={0.01}
              disabled={isBusy}
              value={config.facadeRealism}
              onChange={(e) => onUpdateConfig({ facadeRealism: parseFloat(e.target.value) })}
            />
          </div>

          <div className="macos-slider-group">
            <div className="macos-slider-head">
              <span>{tx('Velocidad')}</span>
              <span className="macos-val-text">{config.animSpeed.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              aria-label={tx('Velocidad de animación')}
              className="macos-range"
              style={rangeFillStyle(config.animSpeed, 0.4, 2.5)}
              min={0.4}
              max={2.5}
              step={0.1}
              disabled={isBusy}
              value={config.animSpeed}
              onChange={(e) => onUpdateConfig({ animSpeed: parseFloat(e.target.value) })}
            />
          </div>

          <div className="macos-disclosure">
            <button
              type="button"
              className="macos-disclosure-btn"
              aria-expanded={openAudioAdv}
              onClick={() => setOpenAudioAdv((v) => !v)}
            >
              <span className="macos-disclosure-title">
                <span className={`macos-disclosure-arrow ${openAudioAdv ? 'is-open' : ''}`}>›</span>
                {tx('Giro, pausa final y audio')}
              </span>
              <span className="macos-disclosure-meta">{config.revealHoldSec.toFixed(1)}s</span>
            </button>
            {openAudioAdv && (
              <div className="macos-disclosure-content">
                <div className="macos-prop-row">
                  <label htmlFor="selMuralOrbitSide" className="macos-prop-label">{tx('Entrada órbita')}</label>
                  <div className="macos-select-wrap">
                    <select
                      id="selMuralOrbitSide"
                      className="macos-select"
                      disabled={isBusy}
                      value={config.orbitSide}
                      onChange={(e) =>
                        onUpdateConfig({ orbitSide: e.target.value as 'left' | 'right' })
                      }
                    >
                      <option value="left">{tx('Desde la izquierda')}</option>
                      <option value="right">{tx('Desde la derecha')}</option>
                    </select>
                  </div>
                </div>

                <div className="macos-slider-group">
                  <div className="macos-slider-head">
                    <span>{tx('Pausa final de revelación')}</span>
                    <span className="macos-val-text">{config.revealHoldSec.toFixed(1)}s</span>
                  </div>
                  <input
                    type="range"
                    aria-label={tx('Pausa final de revelación')}
                    className="macos-range"
                    style={rangeFillStyle(config.revealHoldSec, 1.5, 10)}
                    min={1.5}
                    max={10}
                    step={0.1}
                    disabled={isBusy}
                    value={config.revealHoldSec}
                    onChange={(e) => onUpdateConfig({ revealHoldSec: parseFloat(e.target.value) })}
                  />
                </div>

                <div className="macos-audio-card">
                  <div className="macos-audio-head">
                    <span className="macos-prop-label">{tx('Ambiente sonoro')}</span>
                    <button
                      type="button"
                      className="macos-btn macos-btn-xs"
                      disabled={isBusy || !config.soundEnabled}
                      onClick={onTestFinalSound}
                      title={tx('Escuchar acorde final')}
                    >
                      {tx('Probar')}
                    </button>
                  </div>
                  <div className="macos-select-wrap">
                    <select
                      id="selMuralSoundPreset"
                      className="macos-select"
                      aria-label={tx('Ambiente sonoro')}
                      value={config.soundPreset}
                      disabled={isBusy || !config.soundEnabled}
                      onChange={(e) =>
                        onUpdateConfig({ soundPreset: e.target.value as SoundPreset })
                      }
                    >
                      <option value="roller_soft">{tx('Rodillo suave')}</option>
                      <option value="spray_mist">{tx('Aerosol urbano')}</option>
                      <option value="aerial_wind">{tx('Brisa de cerro')}</option>
                    </select>
                  </div>
                  <div className="macos-slider-group">
                    <div className="macos-slider-head">
                      <span>{tx('Volumen')}</span>
                      <span className="macos-val-text">{config.soundVol}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label={tx('Volumen de audio')}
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
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </StudioInspectorShell>
  );
};
