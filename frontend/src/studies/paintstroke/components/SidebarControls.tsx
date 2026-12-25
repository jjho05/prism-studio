import React, { useState } from 'react';
import {
  AutoPaletteIcon,
  CrosshairIcon,
  rangeFillStyle,
  RestartIcon,
} from '../../../shared/brandIcons';
import { StudioCameraZoomSlider } from '../../../shared/StudioCameraControl';
import { StudioInspectorShell, type StudioRailTab } from '../../../shared/StudioInspectorShell';
import { StudioSourceSection } from '../../../shared/StudioSourceSection';
import type { SharedVideoFormat } from '../../../shared/videoExportCore';
import { BUILTIN_PRESETS } from '../engine/presets';
import type {
  BgMode,
  BlockBgStyle,
  DetailLevel,
  ImageFitMode,
  PaintOrder,
  PaintStyle,
  SceneEnvironment,
  SlabAspectMode,
  SoundPreset,
  StudioConfig,
  StudioSnapshot,
} from '../types/paint';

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
  onAutoPickBlockColor: () => void;
  onReset: () => void;
  onGenerateSimulation: () => void;
  onTestFinalSound: () => void;
  videoFormat: SharedVideoFormat;
  onChangeVideoFormat: (fmt: SharedVideoFormat) => void;
  onExportPng: () => void;
  onExportGif: () => void;
  onExportVideo: () => void;
}

const BG_SWATCHES = ['#f5f2eb', '#1e293b', '#0f172a', '#e2e8f0', '#ffffff', '#065f46', '#7c2d12'];

const TITLE_PRESETS: ReadonlyArray<{ label: string; text: string }> = [
  { label: 'Pintura', text: 'CAN YOU GUESS\nTHE PAINTING?' },
  { label: 'Animal', text: 'CAN YOU GUESS\nTHE ANIMAL?' },
  { label: 'Retrato', text: 'WHO AM I\nPAINTING?' },
  { label: '¿Qué es?', text: '¿ADIVINAS\nQUÉ ES?' },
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
  onAutoPickBlockColor,
  onReset,
  onGenerateSimulation,
  onTestFinalSound,
  videoFormat,
  onChangeVideoFormat,
  onExportPng,
  onExportGif,
  onExportVideo,
}) => {
  const [activeTab, setActiveTab] = useState<StudioRailTab>('source');
  const [openFramingAdv, setOpenFramingAdv] = useState(false);
  const [openSceneAdv, setOpenSceneAdv] = useState(false);
  const [openAudioAdv, setOpenAudioAdv] = useState(false);

  const isBusy = snapshot.exporting;
  const activePreset = snapshot.activePresetId
    ? BUILTIN_PRESETS.find((p) => p.id === snapshot.activePresetId)
    : undefined;
  const summaryMeta = snapshot.hasImage
    ? `${snapshot.sourceAspectLabel} · Lienzo ${snapshot.canvasWorldW.toFixed(1)}×${snapshot.canvasWorldH.toFixed(1)}`
    : 'Esperando imagen';

  return (
    <StudioInspectorShell
      studyId="paintstroke"
      displayName="PaintStroke 3D"
      badge="Óleo & Pincel 3D"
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
      footerMeta={
        !snapshot.hasImage
          ? 'Sin imagen'
          : snapshot.hasGenerated && snapshot.needsRegenerate
            ? 'Cambios pendientes'
            : snapshot.hasGenerated
              ? 'Pintura lista'
              : 'Listo para pintar'
      }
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
          {!snapshot.hasGenerated
            ? 'Generar pintura 3D'
            : snapshot.needsRegenerate
              ? 'Actualizar pintura 3D'
              : 'Pintura al día · Repintar'}
        </button>
      }
    >
      <div className={activeTab === 'source' ? undefined : 'studio-tab-hidden'}>
        {/* SECCIÓN 1: IMAGEN, ENCUADRE Y LIENZO */}
        <StudioSourceSection
          hasImage={snapshot.hasImage}
          imageName={snapshot.imageName}
          imageDims={snapshot.sourceAspectLabel}
          summaryMeta={summaryMeta}
          thumbUrl={snapshot.sourceThumbUrl}
          isBusy={isBusy}
          isDragOver={isDragOverGlobal}
          fileInputId="paintstrokeFileInput"
          urlInputId="paintstrokeUrlInput"
          urlFeedback={snapshot.urlFeedback}
          urlFeedbackError={snapshot.urlFeedbackError}
          presets={BUILTIN_PRESETS.map((p) => ({ id: p.id, label: p.label }))}
          activePresetId={activePreset?.id}
          onLoadFile={onUploadFile}
          onLoadUrl={onLoadUrl}
          onPasteClipboard={onPasteClipboard}
          onSelectPreset={onSelectPreset}
          onClearSource={onClearSource}
        >
          <div className="macos-prop-row">
            <label htmlFor="selCanvasAspect" className="macos-prop-label">Lienzo 3D</label>
            <div className="macos-select-wrap">
              <select
                id="selCanvasAspect"
                className="macos-select"
                disabled={isBusy}
                value={config.slabAspect}
                onChange={(e) => onUpdateConfig({ slabAspect: e.target.value as SlabAspectMode })}
              >
                <option value="auto">Auto (según imagen)</option>
                <option value="1:1">Cuadrado (1:1)</option>
                <option value="3:4">Póster (3:4)</option>
                <option value="4:5">Retrato (4:5)</option>
                <option value="4:3">Clásico (4:3)</option>
                <option value="16:9">Panorámico (16:9)</option>
              </select>
            </div>
          </div>

          <div className="macos-prop-row">
            <label htmlFor="selPaintFit" className="macos-prop-label">Encuadre</label>
            <div className="macos-select-wrap">
              <select
                id="selPaintFit"
                className="macos-select"
                disabled={isBusy}
                value={config.fitMode}
                onChange={(e) => onUpdateConfig({ fitMode: e.target.value as ImageFitMode })}
              >
                <option value="contain">Ajustar completo</option>
                <option value="cover">Llenar (recortar)</option>
                <option value="stretch">Estirar al lienzo</option>
              </select>
            </div>
          </div>

          <div className="macos-prop-row">
            <label htmlFor="selPaintBgMode" className="macos-prop-label">Recorte fondo</label>
            <div className="macos-select-wrap">
              <select
                id="selPaintBgMode"
                className="macos-select"
                disabled={isBusy}
                value={config.bgMode}
                onChange={(e) => onUpdateConfig({ bgMode: e.target.value as BgMode })}
              >
                <option value="keep">Mantener original</option>
                <option value="auto">Auto (bordes/alpha)</option>
                <option value="remove">Quitar exterior</option>
                <option value="remove_holes">Quitar + huecos</option>
              </select>
            </div>
          </div>

          {(config.bgMode !== 'keep' || snapshot.customBgSeedCount > 0) && (
            <div className="macos-slider-group">
              <div className="macos-slider-head">
                <span>Tolerancia de recorte</span>
                <span className="macos-val-text">{config.bgTol}</span>
              </div>
              <input
                type="range"
                aria-label="Tolerancia de recorte"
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

          <div className="macos-prop-row">
            <label htmlFor="selCanvasFillStyle" className="macos-prop-label">Base lienzo</label>
            <div className="macos-select-wrap">
              <select
                id="selCanvasFillStyle"
                className="macos-select"
                disabled={isBusy}
                value={config.blockBgStyle}
                onChange={(e) => onUpdateConfig({ blockBgStyle: e.target.value as BlockBgStyle })}
              >
                <option value="solid">Color sólido</option>
                <option value="gradient">Degradado</option>
                <option value="blur">Blur espejo</option>
              </select>
            </div>
          </div>

          {config.blockBgStyle !== 'blur' && (
            <div className="macos-color-block">
              <div className="macos-slider-head">
                <span>Color base del lienzo</span>
                <button
                  type="button"
                  className="macos-btn macos-btn-xs"
                  disabled={isBusy || !snapshot.hasImage}
                  onClick={onAutoPickBlockColor}
                >
                  <AutoPaletteIcon size={11} />
                  <span>Color auto</span>
                </button>
              </div>
              <div className="macos-swatch-bar">
                {BG_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={hex}
                    title={hex}
                    disabled={isBusy}
                    className={`macos-swatch ${config.bgFillColor.toLowerCase() === hex ? 'is-selected' : ''}`}
                    style={{ backgroundColor: hex }}
                    onClick={() => onUpdateConfig({ bgFillColor: hex })}
                  />
                ))}
                <label
                  className={`macos-custom-color ${
                    !BG_SWATCHES.includes(config.bgFillColor.toLowerCase()) ? 'is-selected' : ''
                  }`}
                  style={isBusy ? { opacity: 0.45, pointerEvents: 'none' } : undefined}
                  title="Color personalizado"
                >
                  <span
                    className="macos-custom-color-dot"
                    style={{ backgroundColor: config.bgFillColor }}
                  />
                  <input
                    type="color"
                    disabled={isBusy}
                    aria-label="Color de fondo personalizado"
                    value={config.bgFillColor}
                    onChange={(e) => onUpdateConfig({ bgFillColor: e.target.value })}
                  />
                </label>
                {config.blockBgStyle === 'gradient' && (
                  <label
                    className="macos-custom-color"
                    style={isBusy ? { opacity: 0.45, pointerEvents: 'none' } : undefined}
                    title="Segundo color del degradado"
                  >
                    <span
                      className="macos-custom-color-dot"
                      style={{ backgroundColor: config.bgFillColor2 }}
                    />
                    <input
                      type="color"
                      disabled={isBusy}
                      aria-label="Segundo color del degradado"
                      value={config.bgFillColor2}
                      onChange={(e) => onUpdateConfig({ bgFillColor2: e.target.value })}
                    />
                  </label>
                )}
              </div>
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
                Encuadre y posición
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
                    <span>Centrar sujeto</span>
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
                    <span>Reset encuadre</span>
                  </button>
                </div>

                <div className="macos-two-col">
                  <div className="macos-slider-group">
                    <div className="macos-slider-head">
                      <span>Margen</span>
                      <span className="macos-val-text">{config.imagePaddingPct}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Margen de imagen"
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
                      <span>Zoom</span>
                      <span className="macos-val-text">{config.imageZoom.toFixed(2)}×</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Zoom de imagen"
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
                      <span>Mover X</span>
                      <span className="macos-val-text">{config.imageOffsetX}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Mover imagen en X"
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
                      <span>Mover Y</span>
                      <span className="macos-val-text">{config.imageOffsetY}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Mover imagen en Y"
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
        {/* SECCIÓN 2: CABALLETE Y TEXTOS */}
        <section className="macos-section">
          <div className="macos-section-head">
            <h2 className="macos-section-title">Caballete y textos</h2>
            <span className="macos-meta-label">Taller 3D</span>
          </div>

          <div className="macos-prop-row">
            <label htmlFor="selPaintEnv" className="macos-prop-label">Ambiente</label>
            <div className="macos-select-wrap">
              <select
                id="selPaintEnv"
                className="macos-select"
                disabled={isBusy}
                value={config.environment}
                onChange={(e) => onUpdateConfig({ environment: e.target.value as SceneEnvironment })}
              >
                <option value="art_studio">Taller de Arte</option>
                <option value="warm_atelier">Atelier Cálido</option>
                <option value="clean_gallery">Galería Clara</option>
                <option value="dark_studio">Estudio Oscuro</option>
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
              <span>Mostrar contador (STROKES / %)</span>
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
                {tp.label}
              </button>
            ))}
          </div>

          <textarea
            id="inpPsTopText"
            className="macos-textarea"
            aria-label="Texto superior de la pintura"
            disabled={isBusy}
            value={config.topText}
            onChange={(e) => onUpdateConfig({ topText: e.target.value })}
            placeholder={`CAN YOU GUESS\nTHE PAINTING?`}
          />

          <input
            id="inpPsWatermark"
            type="text"
            className="macos-input"
            aria-label="Marca de agua de la pintura"
            disabled={isBusy}
            value={config.watermark}
            onChange={(e) => onUpdateConfig({ watermark: e.target.value })}
            placeholder="Marca de agua (@cuenta)"
          />

          <div className="macos-disclosure">
            <button
              type="button"
              className="macos-disclosure-btn"
              aria-expanded={openSceneAdv}
              onClick={() => setOpenSceneAdv((v) => !v)}
            >
              <span className="macos-disclosure-title">
                <span className={`macos-disclosure-arrow ${openSceneAdv ? 'is-open' : ''}`}>›</span>
                Colores del fondo y caballete
              </span>
              <span className="macos-disclosure-meta">
                {config.sceneBgColor === 'auto' ? 'Auto' : config.sceneBgColor}
              </span>
            </button>
            {openSceneAdv && (
              <div className="macos-disclosure-content">
                <div className="macos-two-col">
                  <div className="macos-slider-group">
                    <div className="macos-slider-head">
                      <span>Fondo 3D</span>
                    </div>
                    <div className="macos-inline-color-ctrl">
                      <button
                        type="button"
                        disabled={isBusy}
                        className={`macos-btn macos-btn-xs ${config.sceneBgColor === 'auto' ? 'is-active' : ''}`}
                        onClick={() => onUpdateConfig({ sceneBgColor: 'auto' })}
                      >
                        Auto
                      </button>
                      <label
                        className={`macos-custom-color ${config.sceneBgColor !== 'auto' ? 'is-selected' : ''}`}
                        style={isBusy ? { opacity: 0.45, pointerEvents: 'none' } : undefined}
                        title="Color fondo 3D"
                      >
                        {config.sceneBgColor !== 'auto' && (
                          <span
                            className="macos-custom-color-dot"
                            style={{ backgroundColor: config.sceneBgColor }}
                          />
                        )}
                        <input
                          type="color"
                          aria-label="Color personalizado del fondo 3D"
                          disabled={isBusy}
                          value={config.sceneBgColor === 'auto' ? '#464d4a' : config.sceneBgColor}
                          onChange={(e) => onUpdateConfig({ sceneBgColor: e.target.value })}
                        />
                      </label>
                    </div>
                  </div>
                  <div className="macos-slider-group">
                    <div className="macos-slider-head">
                      <span>Caballete</span>
                    </div>
                    <div className="macos-inline-color-ctrl">
                      <button
                        type="button"
                        disabled={isBusy}
                        className={`macos-btn macos-btn-xs ${config.easelColor === 'auto' ? 'is-active' : ''}`}
                        onClick={() => onUpdateConfig({ easelColor: 'auto' })}
                      >
                        Auto
                      </button>
                      <label
                        className={`macos-custom-color ${config.easelColor !== 'auto' ? 'is-selected' : ''}`}
                        style={isBusy ? { opacity: 0.45, pointerEvents: 'none' } : undefined}
                        title="Color de caballete"
                      >
                        {config.easelColor !== 'auto' && (
                          <span
                            className="macos-custom-color-dot"
                            style={{ backgroundColor: config.easelColor }}
                          />
                        )}
                        <input
                          type="color"
                          aria-label="Color personalizado del caballete"
                          disabled={isBusy}
                          value={config.easelColor === 'auto' ? '#b98856' : config.easelColor}
                          onChange={(e) => onUpdateConfig({ easelColor: e.target.value })}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
      <div className={activeTab === 'motor' ? undefined : 'studio-tab-hidden'}>
        {/* SECCIÓN 3: TÉCNICA DE PINTURA, RITMO Y AUDIO */}
        <section className="macos-section macos-section-last">
          <div className="macos-section-head">
            <h2 className="macos-section-title">Pinceladas y técnica</h2>
            <span className="macos-meta-label">
              {snapshot.totalStrokes > 0 ? `${snapshot.totalStrokes} trazos` : 'Capa 0 → 100%'}
            </span>
          </div>

          <div className="macos-prop-row">
            <label htmlFor="selPaintStyle" className="macos-prop-label">Técnica</label>
            <div className="macos-select-wrap">
              <select
                id="selPaintStyle"
                className="macos-select"
                disabled={isBusy}
                value={config.paintStyle}
                onChange={(e) => onUpdateConfig({ paintStyle: e.target.value as PaintStyle })}
              >
                <option value="oil_impasto">Óleo Impasto</option>
                <option value="watercolor">Acuarela Aguada</option>
                <option value="acrylic_bold">Acrílico Vivo</option>
                <option value="charcoal_sketch">Carboncillo / Sepia</option>
              </select>
            </div>
          </div>

          <div className="macos-prop-row">
            <label htmlFor="selPaintOrder" className="macos-prop-label">Progresión</label>
            <div className="macos-select-wrap">
              <select
                id="selPaintOrder"
                className="macos-select"
                disabled={isBusy}
                value={config.paintOrder}
                onChange={(e) => onUpdateConfig({ paintOrder: e.target.value as PaintOrder })}
              >
                <option value="layers">Por capas (clásico)</option>
                <option value="progressive">Desde el centro (realista)</option>
                <option value="sweep">Barrido gradual (arriba → abajo)</option>
                <option value="palette">Por tonos (sombras → luces)</option>
              </select>
            </div>
          </div>

          <div className="macos-prop-row">
            <label htmlFor="selDetailLevel" className="macos-prop-label">Detalle</label>
            <div className="macos-select-wrap">
              <select
                id="selDetailLevel"
                className="macos-select"
                disabled={isBusy}
                value={config.detailLevel}
                onChange={(e) => onUpdateConfig({ detailLevel: e.target.value as DetailLevel })}
              >
                <option value="fast">Rápido (fidelidad base)</option>
                <option value="medium">Medio (recomendado)</option>
                <option value="high">Alto (alta fidelidad)</option>
                <option value="ultra">Ultra (máximo detalle)</option>
              </select>
            </div>
          </div>

          <div className="macos-slider-group">
            <div className="macos-slider-head">
              <span>Velocidad del pincel</span>
              <span className="macos-val-text">{config.paintSpeed.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              aria-label="Velocidad del pincel"
              className="macos-range"
              style={rangeFillStyle(config.paintSpeed, 0.4, 2.5)}
              min={0.4}
              max={2.5}
              step={0.1}
              disabled={isBusy}
              value={config.paintSpeed}
              onChange={(e) => onUpdateConfig({ paintSpeed: parseFloat(e.target.value) })}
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
                Etapas, foto HD y audio ASMR
              </span>
              <span className="macos-disclosure-meta">
                {config.stagePauseSec <= 0.01 ? 'Fluido' : `${config.stagePauseSec.toFixed(2)}s`}
              </span>
            </button>
            {openAudioAdv && (
              <div className="macos-disclosure-content">
                <div className="macos-slider-group">
                  <div className="macos-slider-head">
                    <span>Pausa entre etapas</span>
                    <span className="macos-val-text">
                      {config.stagePauseSec <= 0.01 ? 'Fluido (0s)' : `${config.stagePauseSec.toFixed(2)}s`}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Pausa entre etapas"
                    className="macos-range"
                    style={rangeFillStyle(config.stagePauseSec, 0, 2.5)}
                    min={0}
                    max={2.5}
                    step={0.05}
                    disabled={isBusy}
                    value={config.stagePauseSec}
                    onChange={(e) => onUpdateConfig({ stagePauseSec: parseFloat(e.target.value) })}
                  />
                </div>

                <div className="macos-slider-group">
                  <div className="macos-slider-head">
                    <span>Pausa final (reveal)</span>
                    <span className="macos-val-text">{config.revealHoldSec.toFixed(1)}s</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Pausa final de revelación"
                    className="macos-range"
                    style={rangeFillStyle(config.revealHoldSec, 1.0, 10.0)}
                    min={1.0}
                    max={10.0}
                    step={0.5}
                    disabled={isBusy}
                    value={config.revealHoldSec}
                    onChange={(e) => onUpdateConfig({ revealHoldSec: parseFloat(e.target.value) })}
                  />
                </div>

                <label className="macos-toggle-row">
                  <span>Superponer foto HD al final</span>
                  <span className="macos-switch">
                    <input
                      type="checkbox"
                      disabled={isBusy}
                      checked={config.revealFinalPhoto}
                      onChange={(e) => onUpdateConfig({ revealFinalPhoto: e.target.checked })}
                    />
                    <span className="macos-switch-track" />
                  </span>
                </label>

                <div className="macos-audio-card">
                  <div className="macos-audio-head">
                    <span className="macos-prop-label">Sonido de pincel</span>
                    <button
                      type="button"
                      className="macos-btn macos-btn-xs"
                      disabled={isBusy || !config.soundEnabled}
                      onClick={onTestFinalSound}
                      title="Escuchar acorde final"
                    >
                      Probar
                    </button>
                  </div>
                  <div className="macos-select-wrap">
                    <select
                      id="selPsSoundPreset"
                      className="macos-select"
                      aria-label="Sonido de pincel"
                      value={config.soundPreset}
                      disabled={isBusy || !config.soundEnabled}
                      onChange={(e) => onUpdateConfig({ soundPreset: e.target.value as SoundPreset })}
                    >
                      <option value="canvas_brush">Cerdas en Tela</option>
                      <option value="watercolor_soft">Acuarela Suave</option>
                      <option value="impasto_palette">Óleo Espátula</option>
                      <option value="charcoal_dry">Carboncillo Seco</option>
                    </select>
                  </div>
                  <div className="macos-slider-group">
                    <div className="macos-slider-head">
                      <span>Volumen</span>
                      <span className="macos-val-text">{config.soundVol}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Volumen de audio"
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
