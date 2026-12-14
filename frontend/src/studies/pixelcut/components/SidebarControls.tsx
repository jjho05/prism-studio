import React, { useRef, useState } from 'react';
import { BUILTIN_PRESETS } from '../engine/presets';
import type {
  BgMode,
  BlockBgStyle,
  BlockMaterial,
  ImageFitMode,
  SceneEnvironment,
  SlabAspectMode,
  SoundPreset,
  StudioConfig,
  StudioSnapshot,
} from '../types/pixelcut';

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
  onTestRevealSound: () => void;
}

const BG_SWATCHES = ['#1e293b', '#0f172a', '#8fa1b3', '#e2e8f0', '#ffffff', '#065f46', '#7c2d12'];

const TITLE_PRESETS: ReadonlyArray<{ label: string; text: string }> = [
  { label: 'General', text: 'CAN YOU GUESS\nWHAT THIS IS?' },
  { label: 'Imagen', text: 'CAN YOU GUESS\nTHE IMAGE?' },
  { label: 'Animal', text: 'CAN YOU GUESS\nTHE ANIMAL?' },
  { label: 'Logo', text: 'CAN YOU GUESS\nTHE LOGO?' },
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
  onTestRevealSound,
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
      // Fallback handled by global paste listener
    }
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <div className="brand">
          <div className="brand-badge">P</div>
          <div>
            <div className="brand-title">PixelCut Studio</div>
            <div className="brand-sub">3D ASMR Pixel Doubling</div>
          </div>
        </div>
        <span className="brand-version">2ⁿ</span>
      </div>

      <div className="sidebar-scroll">
        {/* 1. Imagen, Formato del Bloque y Fondo */}
        <div className="card">
          <div className="card-title">
            <span>1. Imagen y Bloque 3D</span>
            <span>{snapshot.slabWidth.toFixed(1)}×{snapshot.slabDepth.toFixed(1)}</span>
          </div>

          <div className="source-actions">
            <div
              className="upload-zone"
              onClick={() => fileInputRef.current?.click()}
            >
              Subir imagen
              <input
                id="pixelcutFileInput"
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
                id="pixelcutUrlInput"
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
                <span>Forma del bloque</span>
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
                <option value="stretch">Estirar al bloque</option>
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
                <option value="auto">Auto (bordes/alpha)</option>
                <option value="remove">Quitar exterior</option>
                <option value="remove_holes">Quitar + huecos</option>
                <option value="keep">Mantener original</option>
              </select>
            </div>
            <div className="field">
              <div className="field-row">
                <span>Fondo bloque</span>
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
                <span>Color del bloque</span>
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
                    title="Segundo color del degradado"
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
              ? '▶ Generar Simulación 3D'
              : snapshot.needsRegenerate
                ? '↻ Actualizar Simulación 3D'
                : '✓ Simulación al día · Recalcular'}
          </button>
        </div>

        {/* 2. Escena 3D, Colores y Textos */}
        <div className="card">
          <div className="card-title">2. Escena 3D, Colores y Textos</div>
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
              placeholder="CAN YOU GUESS\nWHAT THIS IS?"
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
            <span>Mostrar contador (CUTS / PIXELS)</span>
            <input
              type="checkbox"
              checked={config.showCounters}
              onChange={(e) => onUpdateConfig({ showCounters: e.target.checked })}
            />
          </label>
          <div className="two-col">
            <div className="field">
              <div className="field-row">
                <span>Entorno</span>
              </div>
              <select
                className="select-input"
                value={config.environment}
                onChange={(e) => {
                  const nextEnv = e.target.value as SceneEnvironment;
                  onUpdateConfig({
                    environment: nextEnv,
                    showGardenProps: nextEnv === 'garden_table',
                  });
                }}
              >
                <option value="garden_table">Jardín (Viral)</option>
                <option value="studio_clean">Estudio Limpio</option>
                <option value="wood_studio">Madera Cálida</option>
                <option value="dark_marble">Mármol Oscuro</option>
                <option value="pastel_minimal">Pastel</option>
              </select>
            </div>
            <div className="field">
              <div className="field-row">
                <span>Material</span>
              </div>
              <select
                className="select-input"
                value={config.material}
                onChange={(e) => onUpdateConfig({ material: e.target.value as BlockMaterial })}
              >
                <option value="clay_matte">Arcilla Mate</option>
                <option value="soap_glossy">Jabón Glossy</option>
                <option value="marble_stone">Mármol</option>
                <option value="cake_velvet">Pastel</option>
              </select>
            </div>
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
                  value={config.sceneBgColor === 'auto' ? '#151822' : config.sceneBgColor}
                  onChange={(e) => onUpdateConfig({ sceneBgColor: e.target.value })}
                />
              </div>
            </div>
            <div className="field">
              <div className="field-row">
                <span>Color mesa</span>
              </div>
              <div className="color-row-inline">
                <button
                  type="button"
                  className={`mini-chip ${config.tableColor === 'auto' ? 'is-active' : ''}`}
                  onClick={() => onUpdateConfig({ tableColor: 'auto' })}
                >
                  Auto
                </button>
                <input
                  type="color"
                  className="swatch-color-input"
                  value={config.tableColor === 'auto' ? '#c8a986' : config.tableColor}
                  onChange={(e) => onUpdateConfig({ tableColor: e.target.value })}
                />
              </div>
            </div>
          </div>

          <label className="toggle-row">
            <span>Mostrar pasto y macetas</span>
            <input
              type="checkbox"
              checked={config.showGardenProps}
              onChange={(e) => onUpdateConfig({ showGardenProps: e.target.checked })}
            />
          </label>
        </div>

        {/* 3. Cortes 1,2,4,8,16... y Audio ASMR */}
        <div className="card">
          <div className="card-title">
            <span>3. Rondas (1,2,4,8,16...) y Audio</span>
            <button
              type="button"
              className="macos-btn-xs"
              disabled={!config.soundEnabled}
              onClick={onTestRevealSound}
              title="Escuchar efecto final de revelación"
            >
              Probar final
            </button>
          </div>
          <div className="field">
            <div className="field-row">
              <span>Resolución final (potencias de 2)</span>
            </div>
            <select
              className="select-input"
              value={config.maxPixelsTarget}
              onChange={(e) => onUpdateConfig({ maxPixelsTarget: parseInt(e.target.value, 10) })}
            >
              <option value={64}>64 px (8×8 · 14 cortes)</option>
              <option value={128}>128 px (16×8 · 22 cortes)</option>
              <option value={256}>256 px (16×16 · 30 cortes)</option>
              <option value={512}>512 px (32×16 · 46 cortes)</option>
              <option value={1024}>1024 px (32×32 · 62 cortes)</option>
              <option value={2048}>2048 px (64×32 · 94 cortes)</option>
              <option value={4096}>4096 px (64×64 · 126 cortes)</option>
              <option value={8192}>8192 px (128×64 · 190 cortes)</option>
              <option value={16384}>16384 px (128×128 · 254 cortes)</option>
            </select>
          </div>
          <div className="field">
            <div className="field-row">
              <span>Velocidad de corte</span>
              <span className="field-val">{config.cutSpeed.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              className="range-input"
              min={0.3}
              max={2.5}
              step={0.1}
              value={config.cutSpeed}
              onChange={(e) => onUpdateConfig({ cutSpeed: parseFloat(e.target.value) })}
            />
          </div>
          <div className="field">
            <div className="field-row">
              <span>Pausa en cada ronda (×2)</span>
              <span className="field-val">{config.roundPauseSec.toFixed(2)}s</span>
            </div>
            <input
              type="range"
              className="range-input"
              min={0.0}
              max={2.5}
              step={0.05}
              value={config.roundPauseSec}
              onChange={(e) => onUpdateConfig({ roundPauseSec: parseFloat(e.target.value) })}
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
                <span>Timbre ASMR</span>
              </div>
              <select
                className="select-input"
                value={config.soundPreset}
                disabled={!config.soundEnabled}
                onChange={(e) => onUpdateConfig({ soundPreset: e.target.value as SoundPreset })}
              >
                <option value="soap_crisp">Jabón Crujiente</option>
                <option value="clay_soft">Arcilla Suave</option>
                <option value="wood_chop">Madera Seca</option>
                <option value="crystal_asmr">Cristal / Hielo</option>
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
