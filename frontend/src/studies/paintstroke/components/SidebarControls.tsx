import React, { useRef, useState } from 'react';
import { BUILTIN_PRESETS } from '../engine/presets';
import type {
  BgMode,
  BlockBgStyle,
  DetailLevel,
  ImageFitMode,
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
  onUpdateConfig: (patch: Partial<StudioConfig>) => void;
  onSelectPreset: (id: string) => void;
  onUploadFile: (file: File) => void;
  onLoadUrl: (url: string) => void;
  onAutoCenter: () => void;
  onAutoPickBlockColor: () => void;
  onGenerateSimulation: () => void;
  onTestFinalSound: () => void;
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
  onUpdateConfig,
  onSelectPreset,
  onUploadFile,
  onLoadUrl,
  onAutoCenter,
  onAutoPickBlockColor,
  onGenerateSimulation,
  onTestFinalSound,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [urlVal, setUrlVal] = useState('');

  const handlePaste = async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          const file = new File([blob], 'pegado.png', { type: imgType });
          onUploadFile(file);
          return;
        }
      }
    } catch {
      // Fallback handled by window paste listener
    }
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <div className="brand">
          <div className="brand-badge">🎨</div>
          <div>
            <div className="brand-title">PaintStroke Studio</div>
            <div className="brand-sub">3D Easel & Brush Reveal</div>
          </div>
        </div>
        <span className="brand-version">Óleo</span>
      </div>

      <div className="sidebar-scroll">
        {/* 1. Imagen y Lienzo */}
        <div className="card">
          <div className="card-title">
            <span>1. Imagen y Lienzo 3D</span>
            <span>{snapshot.canvasWorldW.toFixed(1)}×{snapshot.canvasWorldH.toFixed(1)}</span>
          </div>

          <div className="source-actions">
            <div className="upload-zone" onClick={() => fileInputRef.current?.click()}>
              Subir imagen
              <input
                id="paintstrokeFileInput"
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadFile(file);
                  e.target.value = '';
                }}
              />
            </div>
            <button type="button" className="pill-btn" onClick={handlePaste} title="Pegar (Cmd/Ctrl+V)">
              Pegar
            </button>
            <button type="button" className="pill-btn" onClick={() => setShowUrlInput((v) => !v)} title="Cargar desde URL">
              URL
            </button>
          </div>

          {showUrlInput && (
            <div style={{ display: 'flex', gap: '6px' }}>
              <input
                id="paintstrokeUrlInput"
                type="url"
                className="text-input"
                placeholder="https://..."
                value={urlVal}
                onChange={(e) => setUrlVal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && urlVal.trim()) {
                    e.preventDefault();
                    onLoadUrl(urlVal);
                    setShowUrlInput(false);
                  }
                }}
              />
              <button
                type="button"
                className="pill-btn active"
                onClick={() => {
                  onLoadUrl(urlVal);
                  setShowUrlInput(false);
                }}
              >
                Cargar
              </button>
            </div>
          )}

          <div className="preset-grid">
            {BUILTIN_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`pill-btn ${snapshot.imageName.startsWith(p.label) ? 'active' : ''}`}
                onClick={() => onSelectPreset(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="two-col">
            <div className="field">
              <div className="field-row">
                <span>Forma del lienzo</span>
              </div>
              <select
                className="select-input"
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
            <div className="field">
              <div className="field-row">
                <span>Encuadre</span>
              </div>
              <select
                className="select-input"
                value={config.fitMode}
                onChange={(e) => onUpdateConfig({ fitMode: e.target.value as ImageFitMode })}
              >
                <option value="contain">Ajustar completo</option>
                <option value="cover">Llenar (recortar)</option>
                <option value="stretch">Estirar al lienzo</option>
              </select>
            </div>
          </div>

          <div className="two-col">
            <div className="field">
              <div className="field-row">
                <span>Margen interior</span>
                <span className="field-val">{config.imagePaddingPct}%</span>
              </div>
              <input
                type="range"
                className="range-input"
                min={0}
                max={25}
                step={1}
                value={config.imagePaddingPct}
                onChange={(e) => onUpdateConfig({ imagePaddingPct: parseInt(e.target.value, 10) })}
              />
            </div>
            <div className="field">
              <div className="field-row">
                <span>Zoom imagen</span>
                <span className="field-val">{config.imageZoom.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                className="range-input"
                min={0.5}
                max={2.2}
                step={0.05}
                value={config.imageZoom}
                onChange={(e) => onUpdateConfig({ imageZoom: parseFloat(e.target.value) })}
              />
            </div>
          </div>

          <div className="two-col">
            <div className="field">
              <div className="field-row">
                <span>Mover X</span>
                <span className="field-val">{config.imageOffsetX}%</span>
              </div>
              <input
                type="range"
                className="range-input"
                min={-50}
                max={50}
                step={1}
                value={config.imageOffsetX}
                onChange={(e) => onUpdateConfig({ imageOffsetX: parseInt(e.target.value, 10) })}
              />
            </div>
            <div className="field">
              <div className="field-row">
                <span>Mover Y</span>
                <span className="field-val">{config.imageOffsetY}%</span>
              </div>
              <input
                type="range"
                className="range-input"
                min={-50}
                max={50}
                step={1}
                value={config.imageOffsetY}
                onChange={(e) => onUpdateConfig({ imageOffsetY: parseInt(e.target.value, 10) })}
              />
            </div>
          </div>

          <div className="chip-row">
            <button type="button" className="mini-chip" onClick={onAutoCenter}>
              ✨ Centrar sujeto
            </button>
            <button
              type="button"
              className="mini-chip"
              onClick={() => onUpdateConfig({ imageZoom: 1, imageOffsetX: 0, imageOffsetY: 0, imagePaddingPct: 0 })}
            >
              ↺ Reset encuadre
            </button>
          </div>

          <div className="two-col">
            <div className="field">
              <div className="field-row">
                <span>Quitar fondo</span>
              </div>
              <select
                className="select-input"
                value={config.bgMode}
                onChange={(e) => onUpdateConfig({ bgMode: e.target.value as BgMode })}
              >
                <option value="keep">Mantener original</option>
                <option value="auto">Auto (bordes/alpha)</option>
                <option value="remove">Quitar exterior</option>
                <option value="remove_holes">Quitar + huecos</option>
              </select>
            </div>
            <div className="field">
              <div className="field-row">
                <span>Fondo lienzo</span>
              </div>
              <select
                className="select-input"
                value={config.blockBgStyle}
                onChange={(e) => onUpdateConfig({ blockBgStyle: e.target.value as BlockBgStyle })}
              >
                <option value="solid">Color sólido</option>
                <option value="gradient">Degradado</option>
                <option value="blur">Blur espejo</option>
              </select>
            </div>
          </div>

          {config.bgMode !== 'keep' && (
            <div className="field">
              <div className="field-row">
                <span>Tolerancia de borrado</span>
                <span className="field-val">{config.bgTol}</span>
              </div>
              <input
                type="range"
                className="range-input"
                min={8}
                max={100}
                step={2}
                value={config.bgTol}
                onChange={(e) => onUpdateConfig({ bgTol: parseInt(e.target.value, 10) })}
              />
            </div>
          )}

          {config.blockBgStyle !== 'blur' && (
            <div className="field">
              <div className="field-row">
                <span>Color del lienzo base</span>
                <button type="button" className="mini-chip" onClick={onAutoPickBlockColor}>
                  🎨 Color auto
                </button>
              </div>
              <div className="swatch-bar">
                {BG_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className={`swatch-dot ${config.bgFillColor.toLowerCase() === hex ? 'is-selected' : ''}`}
                    style={{ backgroundColor: hex }}
                    onClick={() => onUpdateConfig({ bgFillColor: hex })}
                    title={hex}
                  />
                ))}
                <input
                  type="color"
                  className="swatch-color-input"
                  value={config.bgFillColor}
                  onChange={(e) => onUpdateConfig({ bgFillColor: e.target.value })}
                  title="Color principal"
                />
                {config.blockBgStyle === 'gradient' && (
                  <input
                    type="color"
                    className="swatch-color-input"
                    value={config.bgFillColor2}
                    onChange={(e) => onUpdateConfig({ bgFillColor2: e.target.value })}
                    title="Segundo color"
                  />
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            className={`cta-generate-btn ${
              !snapshot.hasGenerated
                ? ''
                : snapshot.needsRegenerate
                  ? 'is-dirty'
                  : 'is-synced'
            }`}
            disabled={snapshot.exporting}
            onClick={onGenerateSimulation}
          >
            {!snapshot.hasGenerated
              ? '▶ Generar Pintura 3D'
              : snapshot.needsRegenerate
                ? '↻ Actualizar Pintura 3D'
                : '✓ Pintura al día · Repintar'}
          </button>
        </div>

        {/* 2. Caballete, Colores y Textos */}
        <div className="card">
          <div className="card-title">2. Caballete, Colores y Textos</div>
          <div className="chip-row">
            {TITLE_PRESETS.map((tp) => (
              <button
                key={tp.label}
                type="button"
                className={`mini-chip ${config.topText === tp.text ? 'is-active' : ''}`}
                onClick={() => onUpdateConfig({ topText: tp.text })}
              >
                {tp.label}
              </button>
            ))}
          </div>
          <div className="field">
            <textarea
              className="textarea-input"
              value={config.topText}
              onChange={(e) => onUpdateConfig({ topText: e.target.value })}
              placeholder="CAN YOU GUESS\nTHE PAINTING?"
            />
          </div>
          <div className="field">
            <div className="field-row">
              <span>Marca de agua (@handle)</span>
            </div>
            <input
              type="text"
              className="text-input"
              value={config.watermark}
              onChange={(e) => onUpdateConfig({ watermark: e.target.value })}
              placeholder="@tu_cuenta"
            />
          </div>
          <label className="toggle-row">
            <span>Mostrar contador (STROKES / %)</span>
            <input
              type="checkbox"
              checked={config.showCounters}
              onChange={(e) => onUpdateConfig({ showCounters: e.target.checked })}
            />
          </label>
          <div className="field">
            <div className="field-row">
              <span>Ambiente del taller</span>
            </div>
            <select
              className="select-input"
              value={config.environment}
              onChange={(e) => onUpdateConfig({ environment: e.target.value as SceneEnvironment })}
            >
              <option value="art_studio">Taller de Arte (Referencia)</option>
              <option value="warm_atelier">Atelier Cálido</option>
              <option value="clean_gallery">Galería Clara</option>
              <option value="dark_studio">Estudio Oscuro</option>
            </select>
          </div>
          <div className="two-col">
            <div className="field">
              <div className="field-row">
                <span>Color fondo 3D</span>
              </div>
              <div className="color-row-inline">
                <button
                  type="button"
                  className={`mini-chip ${config.sceneBgColor === 'auto' ? 'is-active' : ''}`}
                  onClick={() => onUpdateConfig({ sceneBgColor: 'auto' })}
                >
                  Auto
                </button>
                <input
                  type="color"
                  className="swatch-color-input"
                  value={config.sceneBgColor === 'auto' ? '#464d4a' : config.sceneBgColor}
                  onChange={(e) => onUpdateConfig({ sceneBgColor: e.target.value })}
                />
              </div>
            </div>
            <div className="field">
              <div className="field-row">
                <span>Color caballete</span>
              </div>
              <div className="color-row-inline">
                <button
                  type="button"
                  className={`mini-chip ${config.easelColor === 'auto' ? 'is-active' : ''}`}
                  onClick={() => onUpdateConfig({ easelColor: 'auto' })}
                >
                  Auto
                </button>
                <input
                  type="color"
                  className="swatch-color-input"
                  value={config.easelColor === 'auto' ? '#b98856' : config.easelColor}
                  onChange={(e) => onUpdateConfig({ easelColor: e.target.value })}
                />
              </div>
            </div>
          </div>
        </div>

        {/* 3. Técnica de Pintura, Ritmo y Audio ASMR */}
        <div className="card">
          <div className="card-title">
            <span>3. Pinceladas y Audio ASMR</span>
            <button
              type="button"
              className="macos-btn-xs"
              disabled={!config.soundEnabled}
              onClick={onTestFinalSound}
              title="Escuchar acorde final"
            >
              Probar final
            </button>
          </div>
          <div className="two-col">
            <div className="field">
              <div className="field-row">
                <span>Técnica</span>
              </div>
              <select
                className="select-input"
                value={config.paintStyle}
                onChange={(e) => onUpdateConfig({ paintStyle: e.target.value as PaintStyle })}
              >
                <option value="oil_impasto">Óleo Impasto</option>
                <option value="watercolor">Acuarela Aguada</option>
                <option value="acrylic_bold">Acrílico Vivo</option>
                <option value="charcoal_sketch">Carboncillo / Sepia</option>
              </select>
            </div>
            <div className="field">
              <div className="field-row">
                <span>Nivel de detalle</span>
              </div>
              <select
                className="select-input"
                value={config.detailLevel}
                onChange={(e) => onUpdateConfig({ detailLevel: e.target.value as DetailLevel })}
              >
                <option value="fast">Rápido (fidelidad base)</option>
                <option value="high">Alto (recomendado)</option>
                <option value="ultra">Ultra (máximo detalle)</option>
              </select>
            </div>
          </div>
          <div className="field">
            <div className="field-row">
              <span>Velocidad del pincel</span>
              <span className="field-val">{config.paintSpeed.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              className="range-input"
              min={0.4}
              max={2.5}
              step={0.1}
              value={config.paintSpeed}
              onChange={(e) => onUpdateConfig({ paintSpeed: parseFloat(e.target.value) })}
            />
          </div>
          <div className="field">
            <div className="field-row">
              <span>Pausa entre etapas</span>
              <span className="field-val">
                {config.stagePauseSec <= 0.01 ? 'Fluido (0s)' : `${config.stagePauseSec.toFixed(2)}s`}
              </span>
            </div>
            <input
              type="range"
              className="range-input"
              min={0.0}
              max={2.5}
              step={0.05}
              value={config.stagePauseSec}
              onChange={(e) => onUpdateConfig({ stagePauseSec: parseFloat(e.target.value) })}
            />
          </div>
          <label className="toggle-row">
            <span>Superponer foto HD al final</span>
            <input
              type="checkbox"
              checked={config.revealFinalPhoto}
              onChange={(e) => onUpdateConfig({ revealFinalPhoto: e.target.checked })}
            />
          </label>
          <div className="two-col">
            <div className="field">
              <div className="field-row">
                <span>Sonido de pincel</span>
              </div>
              <select
                className="select-input"
                value={config.soundPreset}
                disabled={!config.soundEnabled}
                onChange={(e) => onUpdateConfig({ soundPreset: e.target.value as SoundPreset })}
              >
                <option value="canvas_brush">Cerdas en Tela</option>
                <option value="watercolor_soft">Acuarela Suave</option>
                <option value="impasto_palette">Óleo Espátula</option>
                <option value="charcoal_dry">Carboncillo Seco</option>
              </select>
            </div>
            <div className="field">
              <div className="field-row">
                <span>Volumen</span>
                <span className="field-val">{config.soundVol}%</span>
              </div>
              <input
                type="range"
                className="range-input"
                min={0}
                max={100}
                step={5}
                disabled={!config.soundEnabled}
                value={config.soundVol}
                onChange={(e) => onUpdateConfig({ soundVol: parseInt(e.target.value, 10) })}
              />
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
